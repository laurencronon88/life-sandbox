import json
import threading
import unittest
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

import anthropic

import ai_note

DATA = {
    "cats": [{"id": "a", "name": "Walter", "gender": "male", "typical_weight": 11.6}],
    "visits": [
        {"t": "2026-12-01T13:00:00Z", "weight": 11.6, "cat_id": "a", "source": "whisker", "confident": True},
        {"t": "2026-11-30T13:00:00Z", "weight": 11.5, "cat_id": "a", "source": "weight", "confident": False},
    ],
    "robots": [],
    "feeding": {"devices": [{"id": "f", "kind": "fountain"}], "daily": {"2026-11-30": {"f": {"water_ml": 210}}}, "meals": []},
}
SEEN = {}


class FakeAnthropic(BaseHTTPRequestHandler):
    def do_POST(self):
        SEEN["path"] = self.path
        SEEN["headers"] = dict(self.headers)
        SEEN["body"] = json.loads(self.rfile.read(int(self.headers["content-length"])))
        reply = {"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
                 "content": [{"type": "text", "text": "Walter is right on his usual routine."}],
                 "stop_reason": "end_turn", "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1}}
        out = json.dumps(reply).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *args):
        pass


class AiNoteTest(unittest.TestCase):
    def test_summary_uses_local_days_and_confident_weights(self):
        summary = ai_note.summarize(DATA, "America/Chicago")
        cat = summary["cats"][0]
        self.assertEqual(cat["litter_visits_per_day"], {"2026-11-30": 1, "2026-12-01": 1})
        self.assertEqual(cat["daily_median_weight_lb"], {"2026-12-01": 11.6})
        self.assertEqual(summary["household"]["water_ml_per_day"], {"2026-11-30": 210})

    def test_writes_once_a_day_after_seven(self):
        server = HTTPServer(("127.0.0.1", 0), FakeAnthropic)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        client = anthropic.Anthropic(api_key="test", base_url=f"http://127.0.0.1:{server.server_port}", max_retries=0)
        data = json.loads(json.dumps(DATA))
        early = datetime(2026, 12, 1, 11, 0, tzinfo=timezone.utc)  # 05:00 in Chicago
        self.assertIn("waiting", ai_note.write_note(data, early, "America/Chicago", client))
        later = datetime(2026, 12, 1, 15, 0, tzinfo=timezone.utc)
        self.assertEqual(ai_note.write_note(data, later, "America/Chicago", client), "written")
        self.assertEqual(data["ai"], {"date": "2026-12-01", "text": "Walter is right on his usual routine."})
        self.assertEqual(SEEN["body"]["model"], "claude-opus-5-5")
        self.assertEqual(SEEN["body"]["fallbacks"], "default")
        self.assertIn("server-side-fallback-2026-07-01", SEEN["headers"].get("anthropic-beta", ""))
        self.assertEqual(ai_note.write_note(data, later, "America/Chicago", client), "already written today")
        server.shutdown()


if __name__ == "__main__":
    unittest.main()
