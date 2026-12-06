import secrets
import time
from functools import wraps
from urllib.parse import urlencode

import requests
from flask import (
    Blueprint,
    abort,
    current_app,
    jsonify,
    redirect,
    request,
    session,
)

auth_bp = Blueprint("auth", __name__)

YANDEX_AUTHORIZE_URL = "https://oauth.yandex.ru/authorize"
YANDEX_TOKEN_URL = "https://oauth.yandex.ru/token"
YANDEX_INFO_URL = "https://login.yandex.ru/info?format=json"

AUTH_ERROR_REDIRECT = "/magic?auth_error=1"


def get_current_user():
    return session.get("user")


def login_required_api(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not get_current_user():
            return jsonify({"error": "unauthorized"}), 401
        return view(*args, **kwargs)

    return wrapper


def _build_avatar_url(info):
    avatar_id = info.get("default_avatar_id")
    if avatar_id and not info.get("is_avatar_empty"):
        return f"https://avatars.yandex.net/get-yapic/{avatar_id}/islands-200"
    return None


def _normalize_sex(raw_sex):
    if isinstance(raw_sex, str):
        norm = raw_sex.strip().lower()
        if norm in ("male", "female"):
            return norm
    return None


@auth_bp.get("/auth/yandex")
def yandex_login():
    client_id = current_app.config.get("YANDEX_CLIENT_ID")
    if not client_id:
        return redirect(AUTH_ERROR_REDIRECT)

    state = secrets.token_urlsafe(24)
    session["oauth_state"] = state

    params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": current_app.config["YANDEX_REDIRECT_URI"],
        "state": state,
    }
    return redirect(f"{YANDEX_AUTHORIZE_URL}?{urlencode(params)}")


@auth_bp.get("/auth/callback")
def yandex_callback():
    expected_state = session.pop("oauth_state", None)
    received_state = request.args.get("state")
    code = request.args.get("code")

    if (
        request.args.get("error")
        or not expected_state
        or not received_state
        or not secrets.compare_digest(expected_state.encode("utf-8"), received_state.encode("utf-8"))
        or not code
    ):
        if request.args.get("error"):
            current_app.logger.warning("Yandex OAuth error: %s", request.args.get("error"))
        elif not expected_state or not received_state:
            current_app.logger.warning("OAuth state mismatch: missing state")
        elif not secrets.compare_digest(expected_state.encode("utf-8"), received_state.encode("utf-8")):
            current_app.logger.warning("OAuth state mismatch: values differ")
        if not code:
            current_app.logger.warning("OAuth missing authorization code")
        return redirect(AUTH_ERROR_REDIRECT)

    try:
        token_resp = requests.post(
            YANDEX_TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "client_id": current_app.config["YANDEX_CLIENT_ID"],
                "client_secret": current_app.config["YANDEX_CLIENT_SECRET"],
            },
            timeout=10,
        )
        token_resp.raise_for_status()
        access_token = token_resp.json().get("access_token")
        if not access_token:
            current_app.logger.warning("OAuth missing access_token in response")
            return redirect(AUTH_ERROR_REDIRECT)

        info_resp = requests.get(
            YANDEX_INFO_URL,
            headers={"Authorization": f"OAuth {access_token}"},
            timeout=10,
        )
        info_resp.raise_for_status()
        info = info_resp.json()
    except (requests.RequestException, ValueError) as exc:
        current_app.logger.warning("OAuth request failed: %s", exc)
        return redirect(AUTH_ERROR_REDIRECT)

    if not info.get("id"):
        current_app.logger.warning("OAuth info missing user id")
        return redirect(AUTH_ERROR_REDIRECT)

    session.clear()
    login = info.get("login")
    real_name = info.get("real_name")
    session["user"] = {
        "id": str(info["id"]),
        "login": login,
        "display_name": info.get("display_name") or real_name or login,
        "real_name": real_name,
        "avatar_url": _build_avatar_url(info),
        "sex": _normalize_sex(info.get("sex")),
    }
    session["magic_started_at"] = time.time()
    return redirect("/magic")


@auth_bp.get("/auth/logout")
def logout():
    session.clear()
    return redirect("/magic")


@auth_bp.get("/auth/dev-login")
def dev_login():
    if not current_app.config.get("DEV_MOCK_AUTH"):
        abort(404)

    session.clear()
    session["user"] = {
        "id": "dev_42",
        "login": "mrchix_dev",
        "display_name": "Test Operator",
        "real_name": "Test Operator",
        "avatar_url": None,
        "sex": _normalize_sex(request.args.get("sex")),
    }
    session["magic_started_at"] = time.time()
    if request.args.get("portal") == "1":
        session["magic_unlocked"] = True
        return redirect("/magic/portal")
    return redirect("/magic")
