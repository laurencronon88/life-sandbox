"""Fetch Litter-Robot 4 visits from the Whisker account and write visits.json.

Usage: WHISKER_EMAIL=... WHISKER_PASSWORD=... python collect.py path/to/visits.json
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from attribution import assign_unknown, build_visits, merge, public_id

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
            cats.append({"id": cat_id, "name": pet.name, "weight": pet.weight})
            history = await pet.fetch_weight_history(limit=200)
            histories[cat_id] = [(m.timestamp, m.weight) for m in history]
        return robots, cats, robot_weights, histories
    finally:
        await account.disconnect()


def main(path: Path) -> None:
    robots, cats, robot_weights, histories = asyncio.run(fetch())
    if not robots:
        sys.exit("No Litter-Robot 4 found on this Whisker account.")
    now = datetime.now(timezone.utc)
    old = json.loads(path.read_text())["visits"] if path.exists() else []
    visits = merge(old, build_visits(robot_weights, histories), now)
    refs = assign_unknown(visits, cats)
    for cat in cats:
        cat["typical_weight"] = refs.get(cat["id"])

    changed = visits != old
    if changed or not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(
            {"updated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "robots": robots,
             "cats": cats, "visits": visits}, indent=1) + "\n")
    print(f"{len(robots)} robot(s), {len(cats)} cat(s), "
          f"{len(robot_weights)} robot weight events, "
          f"{sum(len(h) for h in histories.values())} Whisker-assigned entries, "
          f"{len(visits)} visits stored, changed={changed}")


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "visits.json"))
