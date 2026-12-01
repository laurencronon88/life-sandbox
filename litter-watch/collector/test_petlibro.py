import unittest
from datetime import datetime, timezone

from petlibro import describe, merge_feeding, parse_meals

NOW = datetime(2026, 12, 1, 15, 0, tzinfo=timezone.utc)


class PetlibroTest(unittest.TestCase):
    def test_describe_tells_fountain_from_feeder_and_hides_serial(self):
        fountain = describe({"deviceSn": "SN1", "name": "Kitchen"}, {"todayTotalMl": 180, "weightPercent": 60, "online": True}, {})
        feeder = describe({"deviceSn": "SN2", "productName": "Granary Smart Feeder"}, {"surplusGrain": True}, {"todayFeedingTimes": 2, "todayFeedingQuantity": 4})
        self.assertEqual((fountain["kind"], fountain["water_ml_today"]), ("fountain", 180))
        self.assertEqual((feeder["kind"], feeder["meals_today"], feeder["food_ok"]), ("feeder", 2, True))
        self.assertNotIn("SN1", str(fountain))

    def test_camera_feeder_with_two_bowls_and_schedule(self):
        plan = {"plans": [{"executionTime": "18:00", "grainNum": 2}, {"executionTime": "7:00", "grainNum": 2, "isSkipped": True}]}
        feeder = describe({"deviceSn": "SN3", "name": "Kitchen"}, {"surplusGrain": True, "resolution": "1080P"},
                          {"todayFeedingTimes": 1, "todayFeedingQuantities": [2, 2]}, plan)
        self.assertTrue(feeder["camera"])
        self.assertEqual(feeder["bowls_today"], [2, 2])
        self.assertEqual(feeder["schedule"], [{"time": "07:00", "portions": 2, "skipped": True}, {"time": "18:00", "portions": 2}])

    def test_parse_meals(self):
        days = [{"workRecords": [
            {"type": "GRAIN_OUTPUT_SUCCESS", "recordTime": 1796137200000, "actualGrainNum": 2, "petName": "Miso"},
            {"type": "OTHER", "recordTime": 1796137200000},
        ]}, None]
        self.assertEqual(parse_meals("d1", days), [{"t": "2026-12-01T15:00:00Z", "device": "d1", "portions": 2, "cat": "Miso"}])

    def test_merge_keeps_daily_peak_and_dedupes_meals(self):
        meal = {"t": "2026-12-01T13:00:00Z", "device": "d1"}
        dev = {"id": "d1", "kind": "fountain", "water_ml_today": 120}
        first = merge_feeding({}, [dev], [meal], NOW, "America/New_York")
        second = merge_feeding(first, [{**dev, "water_ml_today": 90}], [meal], NOW, "America/New_York")
        self.assertEqual(second["daily"], {"2026-12-01": {"d1": {"water_ml": 120}}})
        self.assertEqual(len(second["meals"]), 1)


if __name__ == "__main__":
    unittest.main()
