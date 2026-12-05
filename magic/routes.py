import time

from flask import (
    Blueprint,
    current_app,
    jsonify,
    redirect,
    render_template,
    request,
    session,
)

from .auth import get_current_user, login_required_api
from .protocol import build_completion_report, generate_session_meta

magic_bp = Blueprint("magic", __name__)


@magic_bp.get("/magic")
def magic_index():
    user = get_current_user()
    if not user:
        return render_template(
            "magic_gate.html",
            auth_error=request.args.get("auth_error") == "1",
            dev_mock_auth=bool(current_app.config.get("DEV_MOCK_AUTH")),
        )
    session["magic_started_at"] = time.time()
    return render_template("magic_stage.html", user=user)


@magic_bp.get("/magic/portal")
def magic_portal():
    user = get_current_user()
    if not user:
        return redirect("/magic")
    if not session.get("magic_unlocked"):
        return redirect("/magic")
    return render_template("magic_portal.html", user=user)


@magic_bp.get("/api/magic/init")
@login_required_api
def api_magic_init():
    user = get_current_user()
    if request.args.get("reset") == "1" or "magic_started_at" not in session:
        session["magic_started_at"] = time.time()
    return jsonify(generate_session_meta(user))


@magic_bp.post("/api/magic/complete")
@login_required_api
def api_magic_complete():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    telemetry = data.get("telemetry") if isinstance(data, dict) else {}
    started_at = session.get("magic_started_at")
    report = build_completion_report(user, telemetry, started_at)
    session["magic_unlocked"] = True
    report["portal_url"] = "/magic/portal"
    return jsonify(report), 200
