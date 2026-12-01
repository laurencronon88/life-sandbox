"""Regenerate ../data/sample.json, the made-up data the page shows before setup."""

import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import collect
import petlibro
from attribution import iso

random.seed(7)
now = datetime.now(timezone.utc).replace(microsecond=0)
# Close to the boys' real Whisker profiles.
cats = [{"id": "c0ffee01", "name": "Walter", "weight": 15.0, "gender": "male", "breed": "Snowshoe", "environment": "indoor/outdoor", "fixed": True},
        {"id": "c0ffee02", "name": "Wylie", "weight": 14.3, "gender": "male", "breed": "Siamese", "environment": "indoor/outdoor", "fixed": True}]
robot_weights, histories = [], {c["id"]: [] for c in cats}
for day in range(40):
    for cat in cats:
        base = cat["weight"]
        for _ in range(random.choice([3, 3, 4] if cat["name"] == "Walter" else [3, 4, 4])):
            ts = now - timedelta(days=day, hours=random.uniform(0, 24))
            weight = round(random.gauss(base, 0.1), 1)
            robot_weights.append((ts, weight))
            if random.random() < 0.8:
                histories[cat["id"]].append((ts + timedelta(seconds=40), weight))
robots = [{"name": "Litter-Robot 4", "online": True, "status": "Ready",
           "litter_level": 82, "waste_drawer_level": 35}]


async def fake_litter():
    return robots, cats, robot_weights, histories


devices = [
    {"id": "feed0001", "name": "Kitchen feeder", "model": "Granary Smart Camera Feeder", "online": True,
     "kind": "feeder", "meals_today": 2, "portions_today": 4, "eating_times_today": None,
     "food_ok": True, "desiccant_days": 12, "battery": None, "camera": True, "bowls_today": [2, 2],
     "schedule": [{"time": "07:00", "portions": 2}, {"time": "12:00", "portions": 2}, {"time": "18:00", "portions": 2}, {"time": "23:00", "portions": 2}]},
    {"id": "feed0002", "name": "Office feeder", "model": "Granary Smart Feeder", "online": True,
     "kind": "feeder", "meals_today": 2, "portions_today": 4, "eating_times_today": None,
     "food_ok": True, "desiccant_days": 18, "battery": None, "camera": False,
     "schedule": [{"time": "12:00", "portions": 2}, {"time": "23:00", "portions": 2}]},
    {"id": "font0001", "name": "Fountain", "model": "Dockstream Smart Fountain", "online": True,
     "kind": "fountain", "water_ml_today": 205, "water_level": 64, "filter_days": 9, "cleaning_days": 2},
]
feeding = {}
for day in range(30, 0, -1):
    then = now - timedelta(days=day)
    past = [dict(d) for d in devices]
    past[2]["water_ml_today"] = random.randint(180, 230)
    meals = [{"t": iso(then.replace(hour=h, minute=0, second=0)), "device": d["id"], "portions": 2}
             for d in past[:2] for h in ((7, 12, 18, 23) if d["id"] == "feed0001" else (12, 23))]
    feeding = petlibro.merge_feeding(feeding, past, meals, then, "America/New_York")
out = Path(__file__).parent.parent / "data" / "sample.json"
out.unlink(missing_ok=True)
out.write_text('{"feeding": %s}' % __import__("json").dumps(feeding))


async def fake_feeding(tz):
    return devices, [{"t": iso(now - timedelta(hours=3)), "device": d["id"], "portions": 2} for d in devices[:2]]


with mock.patch.object(collect, "fetch", fake_litter), mock.patch.object(petlibro, "fetch", fake_feeding), \
        mock.patch.dict("os.environ", {"PETLIBRO_EMAIL": "x"}):
    collect.main(out)
