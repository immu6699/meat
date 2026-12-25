from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.exceptions import AppError, ConflictError, UnauthorizedError
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import (
    create_access_token,
    generate_otp,
    generate_refresh_token,
    get_current_user,
    hash_otp,
    hash_password,
    hash_token,
    verify_otp_hash,
    verify_password,
)
from app.db.session import get_db
from app.models.user import CustomerProfile, OTPChallenge, RefreshToken, User
from app.schemas.auth import (
    EmailLoginRequest,
    EmailRegisterRequest,
    MessageResponse,
    OTPRequest,
    OTPRequestResponse,
    OTPVerifyRequest,
    RefreshTokenRequest,
    TokenResponse,
    UserSummary,
)
from app.services.otp import send_otp
from app.services.pricing import get_store_config

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


def _normalize_phone(phone: str) -> str:
    cleaned = "".join(ch for ch in phone.strip() if ch.isdigit() or ch == "+")
    if len(cleaned) < 8:
        raise AppError("Please enter a valid mobile number.", status_code=400)
    return cleaned


def _issue_tokens(db: Session, user: User, device_name: str | None = None) -> TokenResponse:
    access_token = create_access_token(user.id, user.role)
    raw_refresh, refresh_hash, refresh_exp = generate_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=refresh_exp,
            device_name=device_name,
        )
    )
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserSummary.model_validate(user),
    )


@router.post("/otp/request", response_model=OTPRequestResponse)
def request_otp(payload: OTPRequest, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    identifier = _normalize_phone(payload.phone)
    rate_limiter.check(f"otp_ip:{ip}", max_requests=20, window_seconds=300)
    rate_limiter.check(f"otp_id:{identifier}", max_requests=5, window_seconds=300)

    code = generate_otp(6)
    challenge = OTPChallenge(
        identifier=identifier,
        channel=payload.channel,
        code_hash=hash_otp(identifier, code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.otp_expire_minutes),
    )
    db.add(challenge)
    db.commit()

    dispatch = send_otp(identifier, code, channel=payload.channel)
    show_debug = (not settings.is_production) and settings.otp_return_debug_code and dispatch["provider"] == "console"
    return OTPRequestResponse(
        message="Verification code sent successfully.",
        expires_in_seconds=settings.otp_expire_minutes * 60,
        provider=dispatch["provider"],
        debug_otp=code if show_debug else None,
    )


@router.post("/otp/verify", response_model=TokenResponse)
def verify_otp(payload: OTPVerifyRequest, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    identifier = _normalize_phone(payload.phone)
    rate_limiter.check(f"otp_verify:{ip}", max_requests=20, window_seconds=300)

    challenge = db.scalars(
        select(OTPChallenge)
        .where(
            OTPChallenge.identifier == identifier,
            OTPChallenge.is_used.is_(False),
        )
        .order_by(OTPChallenge.id.desc())
        .limit(1)
    ).first()
    if not challenge:
        raise UnauthorizedError("No active verification code found. Please request a new OTP.")

    now = datetime.now(timezone.utc)
    exp = challenge.expires_at if challenge.expires_at.tzinfo else challenge.expires_at.replace(tzinfo=timezone.utc)
    if now > exp:
        challenge.is_used = True
        db.commit()
        raise UnauthorizedError("Verification code expired. Please request a new OTP.")
    if challenge.attempts >= settings.otp_max_attempts:
        challenge.is_used = True
        db.commit()
        raise UnauthorizedError("Maximum OTP attempts exceeded. Please request a new code.")

    if not verify_otp_hash(identifier, payload.code.strip(), challenge.code_hash):
        challenge.attempts += 1
        db.commit()
        raise UnauthorizedError("Invalid verification code.")

    challenge.is_used = True

    user = db.scalars(select(User).where(User.phone == identifier)).first()
    if not user:
        user = User(
            full_name=(payload.full_name or "Valued Customer").strip(),
            phone=identifier,
            role="CUSTOMER",
            is_phone_verified=True,
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(CustomerProfile(user_id=user.id))
        record_audit_log(
            db, action="CUSTOMER_REGISTERED_OTP", entity_type="User", entity_id=user.id,
            actor_user_id=user.id, actor_role=user.role, ip_address=ip,
        )
    else:
        if not user.is_active:
            raise UnauthorizedError("Your account has been suspended. Please contact support.")
        user.is_phone_verified = True
        if payload.full_name and user.full_name == "Valued Customer":
            user.full_name = payload.full_name.strip()

    return _issue_tokens(db, user, payload.device_name)


@router.post("/register", response_model=TokenResponse, status_code=201)
def register_email(payload: EmailRegisterRequest, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    rate_limiter.check(f"register:{ip}", max_requests=15, window_seconds=300)
    config = get_store_config(db)
    if not config.get("email_login_enabled", True):
        raise AppError("Email registration is currently disabled.", status_code=403)

    email = payload.email.lower().strip()
    if db.scalars(select(User).where(User.email == email)).first():
        raise ConflictError("An account with this email already exists.")
    phone = _normalize_phone(payload.phone) if payload.phone else None
    if phone and db.scalars(select(User).where(User.phone == phone)).first():
        raise ConflictError("An account with this mobile number already exists.")

    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        phone=phone,
        password_hash=hash_password(payload.password),
        role="CUSTOMER",
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(CustomerProfile(user_id=user.id))
    record_audit_log(
        db, action="CUSTOMER_REGISTERED_EMAIL", entity_type="User", entity_id=user.id,
        actor_user_id=user.id, actor_role=user.role, ip_address=ip,
    )
    return _issue_tokens(db, user)


@router.post("/login", response_model=TokenResponse)
def login_email(payload: EmailLoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    rate_limiter.check(f"login:{ip}", max_requests=25, window_seconds=300)
    email = payload.email.lower().strip()
    user = db.scalars(select(User).where(User.email == email)).first()
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password.")
    if not user.is_active:
        raise UnauthorizedError("This account is disabled.")
    return _issue_tokens(db, user, payload.device_name)


@router.post("/refresh", response_model=TokenResponse)
def refresh_session(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    token_hash = hash_token(payload.refresh_token)
    rt = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == token_hash)).first()
    if not rt or rt.revoked_at is not None:
        raise UnauthorizedError("Refresh token is invalid or revoked.")
    now = datetime.now(timezone.utc)
    exp = rt.expires_at if rt.expires_at.tzinfo else rt.expires_at.replace(tzinfo=timezone.utc)
    if now > exp:
        raise UnauthorizedError("Refresh token expired. Please sign in again.")

    user = db.get(User, rt.user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("Account is inactive.")

    rt.revoked_at = now
    return _issue_tokens(db, user, rt.device_name)


@router.post("/logout", response_model=MessageResponse)
def logout(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    token_hash = hash_token(payload.refresh_token)
    rt = db.scalars(select(RefreshToken).where(RefreshToken.token_hash == token_hash)).first()
    if rt and rt.revoked_at is None:
        rt.revoked_at = datetime.now(timezone.utc)
        db.commit()
    return MessageResponse(message="Signed out successfully.")


@router.get("/me", response_model=UserSummary)
def me(user: User = Depends(get_current_user)):
    return UserSummary.model_validate(user)
