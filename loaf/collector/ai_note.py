"""Claude's daily note: once a day, Claude reads the cats' data and writes a short check-in.

Runs inside the collector when the ANTHROPIC_API_KEY secret is set. A failure here
never stops the litter box, feeder or fountain data from updating.
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timedelta
from statistics import median
from zoneinfo import ZoneInfo

import anthropic

from attribution import parse

MODEL = "claude-opus-5-5"
WRITE_AFTER_HOUR = 7  # local time, so the note covers a full night

SYSTEM = """You write the daily check-in note inside Loaf, a personal wellness app for the owner's cats. The owner loves them and reads this on their phone, often away from home.

You get a JSON summary: per cat, litter box visits per day and daily median weight from a Litter-Robot 4 (it weighs each cat on every visit); for the household, water drunk per day from a PETLIBRO fountain and meals dispensed from PETLIBRO feeders (neither can tell which cat ate or drank); and device status.

Write two to four warm, plain sentences, using the cats' names. Say how each cat seems against his own normal, with the one or two numbers that matter. If something changed (more or fewer litter box visits, weight moving, water up or down, a device needing attention), say so calmly and say what to watch. You are not a vet and do not diagnose. If a male cat is making many more litter box trips than usual, say that frequent trips in male cats can mean a urinary blockage, which is an emergency, and to call a vet if he is straining or little comes out. A cat who lives indoors and outdoors may also go outside, so fewer litter box visits matter less for him. Lead with each cat's day, name where the data comes from and what it can't show, and treat device numbers as routines, not mood. No greeting, no sign-off, no headings, no lists, no emoji."""


def summarize(data: dict, tz: str) -> dict:
    zone = ZoneInfo(tz)
    local_day = lambda t: parse(t).astimezone(zone).strftime("%Y-%m-%d")
    cats = []
    for cat in data.get("cats", []):
        visits = [v for v in data.get("visits", []) if v.get("cat_id") == cat["id"]]
        per_day = defaultdict(int)
        weights = defaultdict(list)
        for v in visits:
            per_day[local_day(v["t"])] += 1
            if v.get("confident"):
                weights[local_day(v["t"])].append(v["weight"])
        days = sorted(per_day)[-15:]
        cats.append({
            "name": cat["name"],
            "gender": cat.get("gender"),
            "breed": cat.get("breed"),
            "lives": cat.get("environment"),
            "typical_weight_lb": cat.get("typical_weight"),
            "last_visit": visits[0]["t"] if visits else None,
            "litter_visits_per_day": {d: per_day[d] for d in days},
            "daily_median_weight_lb": {d: round(median(ws), 2) for d, ws in sorted(weights.items())[-35:]},
        })
    feeding = data.get("feeding") or {}
    fountains = {d["id"] for d in feeding.get("devices", []) if d.get("kind") == "fountain"}
    water = {day: sum(t.get("water_ml", 0) for dev, t in row.items() if dev in fountains)
             for day, row in sorted((feeding.get("daily") or {}).items())[-15:]} if fountains else None
    meals = defaultdict(int)
    for meal in feeding.get("meals", []):
        meals[local_day(meal["t"])] += 1
    return {
        "now_local": datetime.now(zone).strftime("%Y-%m-%d %H:%M"),
        "note_on_today": "The current day is still in progress; its counts are partial.",
        "cats": cats,
        "household": {
            "water_ml_per_day": water,
            "meals_dispensed_per_day": dict(sorted(meals.items())[-15:]) if meals else None,
            "devices": feeding.get("devices", []),
            "litter_robots": data.get("robots", []),
        },
    }


def write_note(data: dict, now: datetime, tz: str, client: anthropic.Anthropic | None = None) -> str:
    """Add data["ai"] = {"date", "text"} once per local day. Returns what happened, for the log."""
    local = now.astimezone(ZoneInfo(tz))
    today = local.strftime("%Y-%m-%d")
    if (data.get("ai") or {}).get("date") == today:
        return "already written today"
    if local.hour < WRITE_AFTER_HOUR:
        return f"waiting until {WRITE_AFTER_HOUR}:00"
    if not data.get("cats"):
        return "no cats yet"
    client = client or anthropic.Anthropic()
    response = client.beta.messages.create(
        model=MODEL,
        max_tokens=16000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "medium"},
        system=SYSTEM,
        messages=[{"role": "user", "content": json.dumps(summarize(data, tz))}],
    )
    if response.stop_reason == "refusal":
        return "declined"
    text = "".join(block.text for block in response.content if block.type == "text").strip()
    if not text:
        return f"empty reply ({response.stop_reason})"
    data["ai"] = {"date": today, "text": text}
    return "written"
