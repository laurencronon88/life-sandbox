import json
import tempfile
import unittest
from pathlib import Path

import storage


class StorageTest(unittest.TestCase):
    def test_round_trip_keeps_salt_and_hides_contents(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "visits.json"
            storage.write(path, {"cats": [{"name": "Walter"}]}, "hunter2")
            self.assertNotIn("Walter", path.read_text())
            data, salt = storage.read(path, "hunter2")
            self.assertEqual(data, {"cats": [{"name": "Walter"}]})
            storage.write(path, data, "hunter2", salt)
            self.assertEqual(json.loads(path.read_text())["salt"], storage.b64(salt))
            with self.assertRaises(RuntimeError):
                storage.read(path, "wrong")

    def test_without_password_stays_plain(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "visits.json"
            storage.write(path, {"a": 1}, None)
            self.assertEqual(storage.read(path, None), ({"a": 1}, None))


if __name__ == "__main__":
    unittest.main()
