"""Read PETLIBRO feeders and fountains.

PETLIBRO has no official API. These calls follow the community Home Assistant
integration (github.com/jjjonesjr33/petlibro) and are read-only.
"""

from __future__ import annotations

import hashlib
import os
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import aiohttp

from attribution import KEEP_DAYS, iso, public_id

BASE = "https://api.us.petlibro.com"
APP = {"appId": 1, "appSn": "c35772530d1041699c87fe62348507a8"}
PORTION_KEYS = ("actualGrainNum", "grainNum", "expectGrainNum")
PLAN_TIME_KEYS = ("executionTime", "time", "feedTime", "planTime", "executeTime")
CAMERA_KEYS = ("resolution", "videoRecordSwitch", "enableVideoRecord", "nightVision")


def parse_plan(raw) -> list[dict]:
    """Today's scheduled meals, from whatever shape the feeding plan comes back in."""
    meals = []

    def walk(node):
        if isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            when = next((node[k] for k in PLAN_TIME_KEYS
                         if isinstance(node.get(k), str) and re.match(r"^\d{1,2}:\d{2}", node[k])), None)
            if when:
                hours, minutes = when.split(":")[:2]
                meal = {"time": f"{int(hours):02d}:{minutes[:2]}"}
                portions = next((node[k] for k in PORTION_KEYS if isinstance(node.get(k), (int, float))), None)
                if portions is not None:
                    meal["portions"] = portions
                if node.get("isSkipped") or node.get("skip") or node.get("skipped"):
                    meal["skipped"] = True
                meals.append(meal)
            else:
                for value in node.values():
                    walk(value)

    walk(raw)
    return sorted({m["time"]: m for m in meals}.values(), key=lambda m: m["time"])


class Client:
    def __init__(self, session: aiohttp.ClientSession, tz: str) -> None:
        self.session = session
        self.headers = {"source": "ANDROID", "language": "EN", "timezone": tz, "version": "1.3.45"}

    async def post(self, path: str, body: dict):
        async with self.session.post(BASE + path, json=body, headers=self.headers) as resp:
            resp.raise_for_status()
            data = await resp.json()
        if data.get("code") != 0:
            raise RuntimeError(f"PETLIBRO {path}: {data.get('msg') or data.get('code')}")
        return data.get("data")

    async def login(self, email: str, password: str) -> None:
        data = await self.post("/member/auth/login", {
            **APP, "country": "US", "email": email,
            # The service expects the password as an MD5 digest.
            "password": hashlib.md5(password.encode()).hexdigest(),
            "phoneBrand": "", "phoneSystemVersion": "",
            "timezone": self.headers["timezone"], "thirdId": None, "type": None,
        })
        self.headers["token"] = data["token"]


def describe(device: dict, real: dict, grain: dict, plan=None) -> dict:
    """One feeder or fountain, reduced to what the dashboard shows."""
    name = device.get("name") or device.get("productName") or "PETLIBRO device"
    out = {
        "id": public_id(device["deviceSn"]),
        "name": name,
        "model": device.get("productName"),
        "online": bool(real.get("online", device.get("online", False))),
    }
    if "todayTotalMl" in real or "fountain" in (device.get("productName") or "").lower():
        out.update(
            kind="fountain",
            water_ml_today=real.get("todayTotalMl"),
            water_level=real.get("weightPercent"),
            filter_days=real.get("remainingReplacementDays"),
            cleaning_days=real.get("remainingCleaningDays"),
        )
    else:
        out.update(
            kind="feeder",
            meals_today=grain.get("todayFeedingTimes"),
            portions_today=grain.get("todayFeedingQuantity"),
            eating_times_today=grain.get("todayEatingTimes"),
            food_ok=real.get("surplusGrain"),
            desiccant_days=real.get("remainingDesiccantDays"),
            battery=real.get("electricQuantity") if real.get("batteryState") else None,
            camera=any(k in real for k in CAMERA_KEYS),
            schedule=parse_plan(plan) if plan else [],
        )
        bowls = grain.get("todayFeedingQuantities")
        if isinstance(bowls, list) and len(bowls) >= 2 and all(isinstance(b, (int, float)) for b in bowls):
            out["bowls_today"] = bowls
    return out


def parse_meals(device_id: str, record_days) -> list[dict]:
    meals = []
    for day in record_days or []:
        for rec in (day or {}).get("workRecords") or []:
            if rec.get("type") != "GRAIN_OUTPUT_SUCCESS" or not rec.get("recordTime"):
                continue
            when = datetime.fromtimestamp(rec["recordTime"] / 1000, timezone.utc)
            meal = {"t": iso(when), "device": device_id}
            portions = next((rec[k] for k in PORTION_KEYS if rec.get(k) is not None), None)
            if portions is not None:
                meal["portions"] = portions
            if rec.get("petName"):
                meal["cat"] = rec["petName"]
            meals.append(meal)
    return meals


def merge_feeding(old: dict, devices: list[dict], meals: list[dict], now: datetime, tz: str) -> dict:
    """Add this run to the stored history: meal log plus one totals row per day."""
    cutoff = now - timedelta(days=KEEP_DAYS)
    seen = {(m["t"], m["device"]): m for m in old.get("meals", [])}
    seen.update({(m["t"], m["device"]): m for m in meals})
    daily = dict(old.get("daily", {}))
    today = now.astimezone(ZoneInfo(tz)).strftime("%Y-%m-%d")
    row = {k: dict(v) for k, v in daily.get(today, {}).items()}
    for dev in devices:
        totals = row.setdefault(dev["id"], {})
        for src, dst in (("water_ml_today", "water_ml"), ("meals_today", "meals"),
                         ("portions_today", "portions"), ("eating_times_today", "eating_times")):
            if dev.get(src) is not None:
                # Counters reset at midnight, so the day's total is the highest seen.
                totals[dst] = max(totals.get(dst, 0), dev[src])
    daily[today] = row
    return {
        "devices": devices,
        "meals": sorted((m for m in seen.values() if m["t"] >= iso(cutoff)),
                        key=lambda m: m["t"], reverse=True),
        "daily": {d: v for d, v in sorted(daily.items()) if d >= cutoff.strftime("%Y-%m-%d")},
    }


def _field_names(node, out=None) -> list[str]:
    out = set() if out is None else out
    if isinstance(node, dict):
        for key, value in node.items():
            out.add(key)
            _field_names(value, out)
    elif isinstance(node, list):
        for item in node:
            _field_names(item, out)
    return sorted(out)


async def fetch(tz: str) -> tuple[list[dict], list[dict]]:
    now = datetime.now(timezone.utc)
    devices, meals, record_fields = [], [], set()
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=60)) as session:
        client = Client(session, tz)
        await client.login(os.environ["PETLIBRO_EMAIL"], os.environ["PETLIBRO_PASSWORD"])
        for device in await client.post("/device/device/list", {}) or []:
            sn = device["deviceSn"]
            ident = {"id": sn, "deviceSn": sn}
            real = await client.post("/device/device/realInfo", ident) or {}
            try:
                grain = await client.post("/device/data/grainStatus", ident) or {}
            except Exception:  # fountains have no food data
                grain = {}
            plan = None
            if "todayFeedingTimes" in grain or "surplusGrain" in real:
                try:
                    plan = await client.post("/device/feedingPlan/todayNew", ident)
                except Exception:  # schedules are a nice-to-have
                    plan = None
            info = describe(device, real, grain, plan)
            if plan and not info.get("schedule"):
                print(f"PETLIBRO: feeding plan for {info['name']} not understood; fields: {_field_names(plan)}")
            devices.append(info)
            if info["kind"] == "feeder":
                records = await client.post("/device/workRecord/list", {
                    "deviceSn": sn, "size": 50, "type": ["GRAIN_OUTPUT_SUCCESS"],
                    "startTime": int((now - timedelta(days=7)).timestamp() * 1000),
                    "endTime": int(now.timestamp() * 1000),
                })
                meals += parse_meals(info["id"], records)
                for day in records or []:
                    for rec in (day or {}).get("workRecords") or []:
                        record_fields.update(rec)
    # Field names only (no values), to help tune the parser for new models.
    print(f"PETLIBRO: {len(devices)} device(s), {len(meals)} meal record(s), "
          f"record fields: {sorted(record_fields)}")
    return devices, meals
