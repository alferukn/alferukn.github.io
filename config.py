import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("FLASK_SECRET_KEY", "")
    YANDEX_CLIENT_ID = os.getenv("YANDEX_CLIENT_ID", "")
    YANDEX_CLIENT_SECRET = os.getenv("YANDEX_CLIENT_SECRET", "")
    YANDEX_REDIRECT_URI = os.getenv(
        "YANDEX_REDIRECT_URI", "http://127.0.0.1:5000/auth/callback"
    )
    DEV_MOCK_AUTH = os.getenv("DEV_MOCK_AUTH", "0") == "1"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "1" if os.getenv("YANDEX_REDIRECT_URI", "").startswith("https://") else "0") == "1"
    MAGIC_MIN_DURATION_SEC = float(os.getenv("MAGIC_MIN_DURATION_SEC", "20"))