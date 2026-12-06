import hashlib
import time
from typing import Any


def _safe_int(value: Any, minimum: int = 0, maximum: int = 9999) -> int:
    try:
        n = int(value)
    except (TypeError, ValueError, OverflowError):
        return minimum
    return max(minimum, min(maximum, n))


def _safe_float(value: Any, minimum: float = 0.0, maximum: float = 36000.0) -> float:
    try:
        f = float(value)
    except (TypeError, ValueError, OverflowError):
        return minimum
    if f != f:  # NaN guard
        return minimum
    return max(minimum, min(maximum, f))


def _normalize_sex(value: Any) -> str | None:
    if isinstance(value, str):
        norm = value.strip().lower()
        if norm in ("male", "female"):
            return norm
    return None


def _gender(sex: str | None, male: str, female: str, neutral: str) -> str:
    if sex == "male":
        return male
    if sex == "female":
        return female
    return neutral


def generate_session_meta(user: dict) -> dict[str, Any]:
    """Return safe user profile and deterministic session signature."""
    uid = str(user.get("id", "unknown"))
    digest = hashlib.sha256(f"mrchix-session:{uid}".encode()).hexdigest()
    return {
        "user": {
            "id": uid,
            "login": user.get("login") or "operator",
            "display_name": user.get("display_name") or user.get("login") or "Operator",
            "avatar_url": user.get("avatar_url"),
            "sex": _normalize_sex(user.get("sex")),
        },
        "signature": digest[:12].upper(),
    }


def build_completion_report(
    user: dict,
    telemetry: dict | None,
    started_at: float | None,
) -> dict[str, Any]:
    """Generate a personalized clearance code and concise verdict
    from the player's interaction telemetry."""
    t = telemetry if isinstance(telemetry, dict) else {}

    exit_attempts = _safe_int(t.get("exit_attempts"), 0, 999)
    back_attempts = _safe_int(t.get("back_attempts"), 0, 999)
    broken_elements = _safe_int(t.get("broken_elements"), 0, 999)
    total_clicks = _safe_int(t.get("clicks"), 0, 9999)
    inspect_attempts = _safe_int(t.get("inspect_attempts"), 0, 99)
    sfx_fights = _safe_int(t.get("sfx_fights"), 0, 99)
    title_broken = _safe_int(t.get("title_broken"), 0, 99)

    if started_at is not None:
        duration_sec = round(max(1.0, min(3600.0, time.time() - started_at)), 1)
    else:
        duration_sec = round(_safe_float(t.get("duration_sec"), 1.0, 3600.0), 1)

    escape_total = exit_attempts + back_attempts
    name = user.get("display_name") or user.get("login") or "Operator"
    login = user.get("login") or "operator"
    sex = _normalize_sex(user.get("sex"))

    won_ru = _gender(sex, "победил", "победила", "победил(а)")
    closed_ru = _gender(sex, "закрыл", "закрыла", "закрыл(а)")
    closing_ru = (
        f"Молодец, {name}, ты {won_ru}. Вот теперь будет настоящая магия — "
        f"спасибо, что не {closed_ru} вкладку."
    )
    closing_en = (
        f"Nice work, {name}, you win. Now here is the real magic — "
        f"thanks for not closing the tab."
    )

    if title_broken >= 3:
        title_ru = "Абсолютный вандал"
        title_en = "Total UI Vandal"
        lead_ru = (
            f"{name} {_gender(sex, 'разобрал', 'разобрала', 'разобрал(а)')} даже заголовок 404 "
            f"и {_gender(sex, 'прорвался', 'прорвалась', 'прорвался(лась)')} к магии. "
            "Страница восстановлению не подлежит."
        )
        lead_en = f"{name} dismantled even the 404 heading and broke through to the magic. Page is beyond repair."
    elif back_attempts >= 1 and exit_attempts >= 1:
        title_ru = "Хронический беглец"
        title_en = "Chronic Escape Artist"
        lead_ru = (
            f"{name} {_gender(sex, 'пытался', 'пыталась', 'пытался(ась)')} сбежать со страницы, "
            f"но всё равно {_gender(sex, 'прошёл', 'прошла', 'прошёл(а)')} темноту, "
            f"файрвол и {_gender(sex, 'добрался', 'добралась', 'добрался(лась)')} до магии."
        )
        lead_en = f"{name} tried fleeing the page, yet still beat the blackout, passed the firewall, and reached the magic."
    elif inspect_attempts >= 1:
        title_ru = "Любитель заглянуть под капот"
        title_en = "Under-the-Hood Inspector"
        lead_ru = (
            f"{name} {_gender(sex, 'пробовал', 'пробовала', 'пробовал(а)')} подглядеть в код, "
            f"но всё равно честно {_gender(sex, 'взломал', 'взломала', 'взломал(а)')} протокол /magic."
        )
        lead_en = f"{name} tried peeking under the hood, then still beat the /magic protocol."
    elif duration_sec <= 65.0:
        title_ru = "Спидраннер четвёртой стены"
        title_en = "Fourth-Wall Speedrunner"
        lead_ru = (
            f"{name} за {duration_sec} сек {_gender(sex, 'обошёл', 'обошла', 'обошёл(а)')} все ловушки, "
            f"{_gender(sex, 'отключил', 'отключила', 'отключил(а)')} гравитацию "
            f"и {_gender(sex, 'пронёс', 'пронесла', 'пронёс(ла)')} ключ через файрвол."
        )
        lead_en = f"In just {duration_sec}s, {name} beat every trap, killed gravity, and slipped the key past the firewall."
    else:
        title_ru = "Упрямый испытатель"
        title_en = "Relentless Tester"
        lead_ru = None
        lead_en = None

    summary_ru = f"{lead_ru}\n\n{closing_ru}" if lead_ru else closing_ru
    summary_en = f"{lead_en}\n\n{closing_en}" if lead_en else closing_en

    code_hash = hashlib.sha256(
        f"{user.get('id')}:{login}:{duration_sec}:{total_clicks}:{sfx_fights}".encode()
    ).hexdigest()[:8].upper()
    clearance_code = f"MRCHIX-404-{code_hash[:4]}-{code_hash[4:]}"

    return {
        "unlocked": True,
        "clearance_code": clearance_code,
        "duration_sec": duration_sec,
        "user": generate_session_meta(user)["user"],
        "verdict": {
            "title_ru": title_ru,
            "title_en": title_en,
            "summary_ru": summary_ru,
            "summary_en": summary_en,
            "stats": {
                "duration_sec": duration_sec,
                "escape_attempts": escape_total,
                "broken_elements": broken_elements,
                "clicks": total_clicks,
            },
        },
    }
