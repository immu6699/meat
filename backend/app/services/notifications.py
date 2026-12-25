import logging
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.order import Notification
from app.models.user import DeviceToken

logger = logging.getLogger("primecut.notifications")
settings = get_settings()


def _send_expo_push(tokens: list[str], title: str, message: str, data: Optional[dict] = None) -> None:
    if not tokens:
        return
    if settings.push_provider.lower() != "expo":
        logger.info("[PUSH:%s] To %d device(s): %s — %s", settings.push_provider, len(tokens), title, message)
        return
    import httpx

    headers = {"Content-Type": "application/json"}
    if settings.expo_access_token:
        headers["Authorization"] = f"Bearer {settings.expo_access_token}"
    messages = [
        {"to": t, "title": title, "body": message, "sound": "default", "data": data or {}}
        for t in tokens
    ]
    try:
        httpx.post("https://exp.host/--/api/v2/push/send", json=messages, headers=headers, timeout=5.0)
    except Exception as exc:
        logger.warning("Expo push delivery failed: %s", exc)


def notify_user(
    db: Session,
    *,
    user_id: int,
    title: str,
    message: str,
    order_id: Optional[int] = None,
    channel: str = "IN_APP",
) -> Notification:
    notif = Notification(
        user_id=user_id,
        order_id=order_id,
        channel=channel,
        title=title[:160],
        message=message,
        is_read=False,
        delivery_status="SENT",
    )
    db.add(notif)

    tokens = db.scalars(
        select(DeviceToken.token).where(
            DeviceToken.user_id == user_id,
            DeviceToken.is_active.is_(True),
        )
    ).all()
    if tokens:
        _send_expo_push(list(tokens), title, message, {"order_id": order_id})

    logger.info("[NOTIFY user=%s order=%s] %s: %s", user_id, order_id, title, message)
    return notif
