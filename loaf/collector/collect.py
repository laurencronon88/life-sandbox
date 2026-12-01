"""Fetch Litter-Robot 4 visits (Whisker) and feeder/fountain data (PETLIBRO).

Usage: python collect.py path/to/visits.json
Needs WHISKER_EMAIL and WHISKER_PASSWORD. PETLIBRO_EMAIL and PETLIBRO_PASSWORD
are optional; without them the feeders and fountain are skipped.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import ai_note
import petlibro
import storage
from attribution import assign_unknown, build_visits, iso, merge, public_id

def _day(read):
    """A profile date as YYYY-MM-DD, or None if it is missing or unreadable."""
    try:
        value = read()
        return value.isoformat() if value else None
    except (TypeError, ValueError):
        return None


def safe_error(err) -> str:
    """Error text for the public Actions log: no URL parameters, and kept short."""
    text = re.sub(r"(https?://[^\s?#]+)[?#][^\s]*", r"\1", str(err))
    return text[:300]


def _text(read):
    """A profile field, or None if it is missing or unreadable."""
    try:
        return read()
    except (TypeError, ValueError, KeyError):
        return None


WEIGHT_EVENT = re.compile(r"Pet Weight Recorded: ([\d.]+)")


async def fetch() -> tuple[list[dict], list[dict], list, dict]:
    from pylitterbot import Account
    from pylitterbot.robot.litterrobot4 import LitterRobot4

    account = Account()
    try:
        await account.connect(
            username=os.environ["WHISKER_EMAIL"],
            password=os.environ["WHISKER_PASSWORD"],
            load_robots=True,
            load_pets=True,
        )
        robots, robot_weights = [], []
        start = datetime.now(timezone.utc) - timedelta(days=7)
        for robot in account.robots:
            if not isinstance(robot, LitterRobot4):
                continue
            robots.append({
                "name": robot.name,
                "online": bool(robot.is_online),
                "status": getattr(robot.status, "text", str(robot.status)),
                "litter_level": round(robot.litter_level),
                "waste_drawer_level": round(robot.waste_drawer_level),
            })
            for activity in await robot.get_activity_history(limit=500, start=start):
                found = WEIGHT_EVENT.match(str(activity.action))
                if found and isinstance(activity.timestamp, datetime):
                    robot_weights.append((activity.timestamp, float(found.group(1))))

        cats, histories = [], {}
        for pet in account.pets:
            if pet.is_deceased or str(pet.pet_type) != "cat":
                continue
            cat_id = public_id(pet.id)
            cats.append({"id": cat_id, "name": pet.name, "weight": pet.weight,
                         "gender": str(pet.gender) if pet.gender else None,
                         "breed": _text(lambda: pet.breed if pet.breeds else None),
                         "environment": _text(lambda: str(pet.environment_type) if pet.environment_type else None),
                         "fixed": _text(lambda: pet.is_fixed),
                         "birthday": _day(lambda: pet.birthday),
                         "adopted": _day(lambda: pet.adoption_date)})
            history = await pet.fetch_weight_history(limit=200)
            histories[cat_id] = [(m.timestamp, m.weight) for m in history]
        return robots, cats, robot_weights, histories
    finally:
        await account.disconnect()


def collect_litter(data: dict, now: datetime) -> None:
    robots, cats, robot_weights, histories = asyncio.run(fetch())
    if not robots:
        raise RuntimeError("No Litter-Robot 4 found on this Whisker account.")
    visits = merge(data.get("visits", []), build_visits(robot_weights, histories), now)
    refs = assign_unknown(visits, cats)
    for cat in cats:
        cat["typical_weight"] = refs.get(cat["id"])
    data.update(robots=robots, cats=cats, visits=visits)
    print(f"Whisker: {len(robots)} robot(s), {len(cats)} cat(s), "
          f"{len(robot_weights)} robot weight events, "
          f"{sum(len(h) for h in histories.values())} Whisker-assigned entries, "
          f"{len(visits)} visits stored")


def collect_feeding(data: dict, now: datetime) -> None:
    tz = os.environ.get("TIMEZONE") or "America/New_York"
    devices, meals = asyncio.run(petlibro.fetch(tz))
    data["feeding"] = petlibro.merge_feeding(data.get("feeding", {}), devices, meals, now, tz)


def main(path: Path) -> None:
    now = datetime.now(timezone.utc)
    password = os.environ.get("DATA_PASSWORD") or None
    if not password and os.environ.get("GITHUB_ACTIONS"):
        sys.exit("DATA_PASSWORD is not set. Refusing to publish unencrypted data from a public repository.")
    data, salt = storage.read(path, password)
    data.setdefault("robots", []), data.setdefault("cats", []), data.setdefault("visits", [])
    sources = data.setdefault("sources", {})
    jobs = {"whisker": collect_litter}
    if os.environ.get("PETLIBRO_EMAIL"):
        jobs["petlibro"] = collect_feeding
    failed = []
    for name, job in jobs.items():
        # One service being down must not stop the other from updating.
        try:
            job(data, now)
            sources[name] = iso(now)
        except Exception as err:  # noqa: BLE001
            failed.append(name)
            print(f"{name} failed: {type(err).__name__}: {safe_error(err)}", file=sys.stderr)
    # Claude's daily note. Optional, once a day, and never fails the run.
    if os.environ.get("ANTHROPIC_API_KEY"):
        try:
            print("Claude note:", ai_note.write_note(data, now, os.environ.get("TIMEZONE") or "America/New_York"))
        except Exception as err:  # noqa: BLE001
            print(f"Claude note skipped: {type(err).__name__}: {safe_error(err)}", file=sys.stderr)
    data["updated"] = iso(now)
    storage.write(path, data, password, salt)
    if failed:
        sys.exit(f"Failed: {', '.join(failed)}")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "visits.json"))
