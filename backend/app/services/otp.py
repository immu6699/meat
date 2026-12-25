import logging

from app.core.config import get_settings

logger = logging.getLogger("primecut.otp")
settings = get_settings()


def send_otp(identifier: str, code: str, channel: str = "sms") -> dict:
    """Configurable OTP dispatcher supporting console (dev), Twilio, and MSG91."""
    provider = settings.otp_provider.lower()
    if provider == "twilio" and settings.twilio_account_sid and settings.twilio_auth_token:
        import httpx

        url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
        resp = httpx.post(
            url,
            data={
                "To": identifier,
                "From": settings.twilio_from_number,
                "Body": f"Your PrimeCut Reserve verification code is {code}. Valid for {settings.otp_expire_minutes} minutes.",
            },
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
            timeout=8.0,
        )
        resp.raise_for_status()
        return {"provider": "twilio", "dispatched": True}

    if provider == "msg91" and settings.msg91_auth_key and settings.msg91_template_id:
        import httpx

        resp = httpx.post(
            "https://control.msg91.com/api/v5/otp",
            params={"template_id": settings.msg91_template_id, "mobile": identifier},
            headers={"authkey": settings.msg91_auth_key},
            json={"OTP": code},
            timeout=8.0,
        )
        resp.raise_for_status()
        return {"provider": "msg91", "dispatched": True}

    logger.info("[OTP:%s channel=%s] %s -> %s", provider, channel, identifier, code)
    return {"provider": "console", "dispatched": True}
