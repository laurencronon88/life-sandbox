import unittest
from datetime import datetime, timedelta, timezone

from attribution import assign_unknown, build_visits, guess_by_weight, iso, merge

T0 = datetime(2026, 12, 1, 8, 0, tzinfo=timezone.utc)


def at(minutes):
    return T0 + timedelta(minutes=minutes)


class AttributionTest(unittest.TestCase):
    def test_whisker_entry_claims_matching_robot_event(self):
        visits = build_visits([(at(0), 10.2), (at(60), 10.6)], {"a": [(at(1), 10.2)]})
        self.assertEqual(len(visits), 2)
        self.assertEqual([v["source"] for v in visits], ["whisker", "unknown"])

    def test_close_weights_are_flagged_uncertain(self):
        refs = {"a": 10.2, "b": 10.5}
        self.assertEqual(guess_by_weight(10.3, refs), ("a", False))
        self.assertEqual(guess_by_weight(10.3, {"a": 10.2, "b": 13.0}), ("a", True))
        self.assertEqual(guess_by_weight(4.0, refs), (None, False))

    def test_unknown_visit_gets_nearest_cat_by_recent_median(self):
        cats = [{"id": "a", "name": "A", "weight": 9.0}, {"id": "b", "name": "B", "weight": 14.0}]
        visits = build_visits(
            [(at(500), 13.8)],
            {"a": [(at(0), 9.1), (at(100), 9.3)], "b": [(at(50), 14.1)]},
        )
        refs = assign_unknown(visits, cats)
        guessed = next(v for v in visits if v["source"] == "weight")
        self.assertEqual((guessed["cat_id"], guessed["confident"]), ("b", True))
        self.assertEqual(refs, {"a": 9.2, "b": 14.1})

    def test_merge_dedupes_upgrades_and_expires(self):
        old = [
            {"t": iso(at(0)), "weight": 10.2, "cat_id": "b", "source": "weight", "confident": False},
            {"t": iso(at(-60 * 24 * 200)), "weight": 10.0, "cat_id": "a", "source": "whisker", "confident": True},
        ]
        new = [
            {"t": iso(at(1)), "weight": 10.2, "cat_id": "a", "source": "whisker", "confident": True},
            {"t": iso(at(90)), "weight": 10.4, "cat_id": None, "source": "unknown", "confident": False},
        ]
        merged = merge(old, new, at(120))
        self.assertEqual(len(merged), 2)
        self.assertEqual(merged[0]["weight"], 10.4)
        self.assertEqual((merged[1]["cat_id"], merged[1]["source"]), ("a", "whisker"))
        self.assertEqual(merge(merged, new, at(120)), merged)


if __name__ == "__main__":
    unittest.main()
