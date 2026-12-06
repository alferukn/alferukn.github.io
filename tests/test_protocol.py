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
    "sex": None,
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
        self.assertIsNone(m1["user"]["sex"])
        self.assertEqual(len(m1["signature"]), 12)

    def test_completion_report_vandal_always_has_closing(self):
        report = build_completion_report(
            {**TEST_USER, "display_name": "Николай", "sex": "male"},
            {"title_broken": 3, "broken_elements": 12},
            started_at=time.time() - 50.0,
        )
        self.assertTrue(report["unlocked"])
        self.assertEqual(report["verdict"]["title_en"], "Total UI Vandal")
        self.assertIn("разобрал", report["verdict"]["summary_ru"])
        self.assertIn(
            "Молодец, Николай, ты победил. Вот теперь будет настоящая магия — спасибо, что не закрыл вкладку.",
            report["verdict"]["summary_ru"],
        )

    def test_completion_report_female_and_neutral_gender(self):
        female_report = build_completion_report(
            {**TEST_USER, "display_name": "Анна", "sex": "female"},
            {"exit_attempts": 0, "back_attempts": 0, "clicks": 35},
            started_at=time.time() - 40.0,
        )
        self.assertEqual(female_report["verdict"]["title_en"], "Fourth-Wall Speedrunner")
        self.assertIn("обошла", female_report["verdict"]["summary_ru"])
        self.assertIn(
            "Молодец, Анна, ты победила. Вот теперь будет настоящая магия — спасибо, что не закрыла вкладку.",
            female_report["verdict"]["summary_ru"],
        )

        neutral_report = build_completion_report(
            {**TEST_USER, "display_name": "Николай", "sex": None},
            {"exit_attempts": 0, "back_attempts": 0, "clicks": 35},
            started_at=time.time() - 95.0,
        )
        self.assertEqual(neutral_report["verdict"]["title_en"], "Relentless Tester")
        self.assertEqual(
            neutral_report["verdict"]["summary_ru"],
            "Молодец, Николай, ты победил(а). Вот теперь будет настоящая магия — спасибо, что не закрыл(а) вкладку.",
        )

    def test_completion_report_escape_artist(self):
        report = build_completion_report(
            TEST_USER,
            {"exit_attempts": 2, "back_attempts": 1},
            started_at=time.time() - 90.0,
        )
        self.assertEqual(report["verdict"]["title_en"], "Chronic Escape Artist")
        self.assertIn("пытался(ась)", report["verdict"]["summary_ru"])
        self.assertIn("ты победил(а)", report["verdict"]["summary_ru"])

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
        r_home = self.client.get("/")
        self.assertNotIn(b"md:col-span-2", r_home.data)
        r = self.client.get("/magic")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"/auth/yandex", r.data)
        self.assertNotIn(b"ACCESS RESTRICTED", r.data)

    def test_api_requires_auth(self):
        self.assertEqual(self.client.get("/api/magic/init").status_code, 401)
        self.assertEqual(self.client.post("/api/magic/complete", json={}).status_code, 401)

    def test_full_auth_and_complete_flow(self):
        r = self.client.get("/auth/dev-login?sex=female", follow_redirects=True)
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"matter-js", r.data)
        self.assertNotIn(b"header-home-btn", r.data)
        self.assertIn(b"brand-trap", r.data)

        init_r = self.client.get("/api/magic/init")
        self.assertEqual(init_r.status_code, 200)
        self.assertEqual(init_r.get_json()["user"]["sex"], "female")

        done_r = self.client.post(
            "/api/magic/complete",
            json={"telemetry": {"exit_attempts": 1, "broken_elements": 9}},
        )
        self.assertEqual(done_r.status_code, 200)
        payload = done_r.get_json()
        self.assertTrue(payload["unlocked"])
        self.assertIn("MRCHIX-404-", payload["clearance_code"])
        self.assertIn("ты победила", payload["verdict"]["summary_ru"])

    def test_portal_requires_auth_and_unlock(self):
        # Без входа — редирект на /magic
        r_anon = self.client.get("/magic/portal")
        self.assertEqual(r_anon.status_code, 302)

        # Залогинен, но квест ещё не пройден — редирект на /magic
        self.client.get("/auth/dev-login")
        r_locked = self.client.get("/magic/portal")
        self.assertEqual(r_locked.status_code, 302)

        # После завершения квеста портал открывается
        self.client.post("/api/magic/complete", json={"telemetry": {}})
        r_open = self.client.get("/magic/portal")
        self.assertEqual(r_open.status_code, 200)
        self.assertIn(b"portal_scene.js", r_open.data)
        self.assertIn(b"?v=", r_open.data)

        # Dev-обход ?portal=1 открывает портал сразу при DEV_MOCK_AUTH=1
        self.client.get("/auth/logout")
        r_dev = self.client.get("/auth/dev-login?portal=1", follow_redirects=True)
        self.assertEqual(r_dev.status_code, 200)
        self.assertIn(b"portal-canvas", r_dev.data)


if __name__ == "__main__":
    unittest.main()
