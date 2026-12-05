import time
import unittest

from app import create_app
from config import Config
from magic.protocol import build_completion_report, generate_session_meta

TEST_USER = {
    "id": "dev_42",
    "login": "mrchix_dev",
    "display_name": "Test Operator",
    "avatar_url": None,
}


class DevTestConfig(Config):
    TESTING = True
    SECRET_KEY = "test-secret"
    DEV_MOCK_AUTH = True


class TestMagicProtocol(unittest.TestCase):
    def test_session_meta_deterministic(self):
        m1 = generate_session_meta(TEST_USER)
        m2 = generate_session_meta(TEST_USER)
        self.assertEqual(m1, m2)
        self.assertEqual(m1["user"]["login"], "mrchix_dev")
        self.assertEqual(len(m1["signature"]), 12)

    def test_completion_report_vandal(self):
        report = build_completion_report(
            TEST_USER,
            {"title_broken": 3, "broken_elements": 12},
            started_at=time.time() - 50.0,
        )
        self.assertTrue(report["unlocked"])
        self.assertEqual(report["verdict"]["title_en"], "Total UI Vandal")
        self.assertNotIn("DOM", report["verdict"]["title_ru"])

    def test_completion_report_speedrunner(self):
        report = build_completion_report(
            TEST_USER,
            {"exit_attempts": 0, "back_attempts": 0, "broken_elements": 8, "clicks": 35},
            started_at=time.time() - 40.0,
        )
        self.assertEqual(report["verdict"]["title_en"], "Fourth-Wall Speedrunner")

    def test_completion_report_escape_artist(self):
        report = build_completion_report(
            TEST_USER,
            {"exit_attempts": 2, "back_attempts": 1},
            started_at=time.time() - 90.0,
        )
        self.assertEqual(report["verdict"]["title_en"], "Chronic Escape Artist")

    def test_completion_report_malformed_telemetry(self):
        report = build_completion_report(
            TEST_USER,
            {"exit_attempts": "not-a-num", "clicks": -50, "duration_sec": "nan"},
            started_at=None,
        )
        self.assertTrue(report["unlocked"])
        self.assertEqual(report["verdict"]["stats"]["clicks"], 0)
        self.assertGreaterEqual(report["duration_sec"], 1.0)


class TestMagicRoutes(unittest.TestCase):
    def setUp(self):
        self.app = create_app(DevTestConfig)
        self.client = self.app.test_client()

    def test_home_and_gate(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        r = self.client.get("/magic")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"ACCESS RESTRICTED", r.data)

    def test_api_requires_auth(self):
        self.assertEqual(self.client.get("/api/magic/init").status_code, 401)
        self.assertEqual(self.client.post("/api/magic/complete", json={}).status_code, 401)

    def test_full_auth_and_complete_flow(self):
        r = self.client.get("/auth/dev-login", follow_redirects=True)
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"matter-js", r.data)

        done_r = self.client.post(
            "/api/magic/complete",
            json={"telemetry": {"exit_attempts": 1, "broken_elements": 9}},
        )
        self.assertEqual(done_r.status_code, 200)
        payload = done_r.get_json()
        self.assertTrue(payload["unlocked"])
        self.assertIn("MRCHIX-404-", payload["clearance_code"])


if __name__ == "__main__":
    unittest.main()