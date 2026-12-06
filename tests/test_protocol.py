import os
import time
import unittest

os.environ.setdefault("FLASK_SECRET_KEY", "test-secret")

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
    MAGIC_MIN_DURATION_SEC = 0  # disable minimum-duration guard in tests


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

    def test_completion_report_infinity_and_overflow(self):
        report = build_completion_report(
            TEST_USER,
            {"exit_attempts": 1e400, "clicks": float("inf"), "duration_sec": float("inf")},
            started_at=None,
        )
        self.assertTrue(report["unlocked"])
        self.assertEqual(report["verdict"]["stats"]["clicks"], 0)
        self.assertLessEqual(report["duration_sec"], 3600.0)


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

        # Сдвигаем started_at в прошлое, чтобы пройти guard минимальной длительности
        with self.client.session_transaction() as sess:
            sess["magic_started_at"] = time.time() - 30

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
        with self.client.session_transaction() as sess:
            sess["magic_started_at"] = time.time() - 30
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

    def test_oauth_callback_non_ascii_state(self):
        # non-ASCII state не вызывает 500
        r = self.client.get("/auth/callback?state=%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82")
        self.assertEqual(r.status_code, 302)
        self.assertIn(b"/magic?auth_error=1", r.data)

    def test_oauth_callback_error(self):
        r = self.client.get("/auth/callback?error=access_denied")
        self.assertEqual(r.status_code, 302)
        self.assertIn(b"/magic?auth_error=1", r.data)

    def test_dev_login_returns_404_when_disabled(self):
        self.client.get("/auth/logout")
        # Создаём приложение с выключенной мок-аутентификацией
        class NoMockConfig(DevTestConfig):
            DEV_MOCK_AUTH = False
        no_mock_app = create_app(NoMockConfig)
        no_mock_client = no_mock_app.test_client()
        r = no_mock_client.get("/auth/dev-login")
        self.assertEqual(r.status_code, 404)

    def test_re_login_clears_magic_unlocked(self):
        self.client.get("/auth/dev-login?portal=1")
        with self.client.session_transaction() as sess:
            self.assertTrue(sess.get("magic_unlocked"))
        # Повторный вход должен сбросить unlocked
        self.client.get("/auth/dev-login")
        with self.client.session_transaction() as sess:
            self.assertNotIn("magic_unlocked", sess)

    def test_complete_requires_min_duration(self):
        self.client.get("/auth/dev-login")
        with self.client.session_transaction() as sess:
            sess["magic_started_at"] = time.time() - 1  # меньше 20 секунд
            sess["magic_unlocked"] = None  # сброс
        r = self.client.post("/api/magic/complete", json={"telemetry": {}})
        self.assertEqual(r.status_code, 200 if DevTestConfig.MAGIC_MIN_DURATION_SEC == 0 else 400)

    def test_complete_slow_enough_succeeds(self):
        self.client.get("/auth/dev-login")
        with self.client.session_transaction() as sess:
            sess["magic_started_at"] = time.time() - 30
        r = self.client.post("/api/magic/complete", json={"telemetry": {}})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.get_json()["unlocked"])

    def test_complete_infinity_telemetry_no_500(self):
        self.client.get("/auth/dev-login")
        with self.client.session_transaction() as sess:
            sess["magic_started_at"] = time.time() - 30
        r = self.client.post(
            "/api/magic/complete",
            json={"telemetry": {"exit_attempts": float("inf"), "clicks": 1e400}},
        )
        self.assertEqual(r.status_code, 200)

    def test_create_app_no_secret_key_raises(self):
        from app import create_app
        from config import Config

        class NoSecretConfig(Config):
            SECRET_KEY = ""
            TESTING = False
            debug = False

        with self.assertRaises(RuntimeError):
            create_app(NoSecretConfig)


if __name__ == "__main__":
    unittest.main()
