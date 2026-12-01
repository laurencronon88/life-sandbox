"""Turn raw Litter-Robot readings into per-cat visits. Pure functions, no network."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from statistics import median

# A robot weight event and a Whisker pet-profile entry are the same visit when
# they are this close in time and weight.
MATCH_WINDOW = timedelta(minutes=5)
MATCH_WEIGHT_LBS = 0.15
# Below this gap between the best and second-best cat, a weight-only guess is
# flagged as uncertain.
CONFIDENT_GAP_LBS = 0.5
# Readings further than this from every cat are left unassigned.
MAX_DISTANCE_LBS = 2.5
KEEP_DAYS = 120


def public_id(pet_id: str) -> str:
    """Short stable id, so the account's real pet id is never published."""
    return hashlib.sha1(pet_id.encode()).hexdigest()[:8]


def iso(ts: datetime) -> str:
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return ts.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse(ts: str) -> datetime:
    return datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def reference_weights(cats: list[dict], visits: list[dict], sample: int = 12) -> dict:
    """Typical weight per cat: median of its recent Whisker-confirmed visits."""
    refs = {}
    for cat in cats:
        confirmed = [
            v["weight"]
            for v in sorted(visits, key=lambda v: v["t"])
            if v.get("cat_id") == cat["id"] and v.get("source") == "whisker"
        ][-sample:]
        ref = median(confirmed) if confirmed else cat.get("weight")
        if ref:
            refs[cat["id"]] = round(float(ref), 2)
    return refs


def guess_by_weight(weight: float, refs: dict) -> tuple[str | None, bool]:
    """Nearest cat by weight, and whether the call is clear-cut."""
    ranked = sorted((abs(weight - ref), cat_id) for cat_id, ref in refs.items())
    if not ranked or ranked[0][0] > MAX_DISTANCE_LBS:
        return None, False
    if len(ranked) == 1:
        return ranked[0][1], True
    return ranked[0][1], (ranked[1][0] - ranked[0][0]) >= CONFIDENT_GAP_LBS


def build_visits(robot_weights: list[tuple[datetime, float]], pet_histories: dict) -> list[dict]:
    """Combine the robot's weight events with Whisker's per-pet weight history.

    robot_weights: (timestamp, lbs) for every weight the robot recorded.
    pet_histories: {cat_id: [(timestamp, lbs), ...]} as assigned by Whisker.
    """
    visits = []
    unclaimed = sorted(robot_weights)
    for cat_id, history in pet_histories.items():
        for ts, weight in history:
            visits.append(
                {"t": iso(ts), "weight": round(weight, 2), "cat_id": cat_id,
                 "source": "whisker", "confident": True}
            )
            # Drop the robot event this entry came from, so it is not counted twice.
            best = None
            for i, (rts, rweight) in enumerate(unclaimed):
                gap = abs(rts - ts)
                if gap <= MATCH_WINDOW and abs(rweight - weight) <= MATCH_WEIGHT_LBS:
                    if best is None or gap < best[0]:
                        best = (gap, i)
            if best:
                unclaimed.pop(best[1])
    for ts, weight in unclaimed:
        visits.append(
            {"t": iso(ts), "weight": round(weight, 2), "cat_id": None,
             "source": "unknown", "confident": False}
        )
    return visits


def merge(old: list[dict], new: list[dict], now: datetime) -> list[dict]:
    """Add new visits to the stored ones, without duplicates, newest first."""
    merged = list(old)
    for visit in new:
        twin = next(
            (o for o in merged
             if abs(parse(o["t"]) - parse(visit["t"])) <= MATCH_WINDOW
             and abs(o["weight"] - visit["weight"]) <= MATCH_WEIGHT_LBS),
            None,
        )
        if twin is None:
            merged.append(visit)
        elif visit["source"] == "whisker" and twin["source"] != "whisker":
            twin.update(visit)  # Whisker has since said whose visit this was.
    cutoff = iso(now - timedelta(days=KEEP_DAYS))
    return sorted((v for v in merged if v["t"] >= cutoff), key=lambda v: v["t"], reverse=True)


def assign_unknown(visits: list[dict], cats: list[dict]) -> dict:
    """Guess a cat for visits Whisker did not assign. Returns the reference weights."""
    refs = reference_weights(cats, visits)
    for visit in visits:
        if visit["source"] != "whisker":
            cat_id, confident = guess_by_weight(visit["weight"], refs)
            visit.update(cat_id=cat_id, confident=confident,
                         source="weight" if cat_id else "unknown")
    return refs
