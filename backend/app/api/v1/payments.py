import hashlib
import hmac
import json

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.order import Order, Payment
from app.models.user import User
from app.schemas.order import PaymentIntentRequest, PaymentOut, PaymentVerifyRequest
from app.services.payments import (
    compute_signature,
    initiate_payment,
    verify_and_capture_payment,
)

router = APIRouter(prefix="/payments", tags=["Payments"])
settings = get_settings()


@router.post("/create-intent", response_model=PaymentOut, status_code=201)
def create_payment_intent(
    payload: PaymentIntentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, payload.order_id)
    if not order:
        raise NotFoundError("Order not found.")
    if order.user_id != user.id and user.role not in {"ADMIN", "SUPER_ADMIN"}:
        raise ForbiddenError("Not authorized to pay for this order.")
    payment = initiate_payment(
        db,
        order,
        payment_kind=payload.payment_kind,
        idempotency_key=payload.idempotency_key,
    )
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)


@router.post("/verify", response_model=PaymentOut)
def verify_payment(
    payload: PaymentVerifyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment = db.scalars(
        select(Payment).where(Payment.provider_order_id == payload.provider_order_id)
    ).first()
    if not payment:
        raise NotFoundError("Payment record not found.")
    order = db.get(Order, payment.order_id)
    if not order or (order.user_id != user.id and user.role not in {"ADMIN", "SUPER_ADMIN"}):
        raise ForbiddenError("Not authorized to verify this payment.")

    verified = verify_and_capture_payment(
        db,
        provider_order_id=payload.provider_order_id,
        provider_payment_id=payload.provider_payment_id,
        signature=payload.signature,
        actor_user_id=user.id,
        actor_role=user.role,
    )
    db.commit()
    db.refresh(verified)
    return PaymentOut.model_validate(verified)


@router.post("/sandbox/simulate-signature")
def sandbox_sign(
    payload: dict,
    user: User = Depends(get_current_user),
):
    """Development-only helper to emulate gateway webhook signing in sandbox mode.
    Strictly disabled in production so secrets can never be queried.
    """
    if settings.is_production or settings.payment_provider.lower() != "sandbox":
        raise ForbiddenError("Sandbox signing helper is disabled.")
    provider_order_id = str(payload.get("provider_order_id", ""))
    provider_payment_id = str(payload.get("provider_payment_id", ""))
    if not provider_order_id or not provider_payment_id:
        raise AppError("provider_order_id and provider_payment_id are required.", status_code=400)
    return {"signature": compute_signature(provider_order_id, provider_payment_id)}


@router.post("/webhook/{provider}")
async def payment_webhook(
    provider: str,
    request: Request,
    db: Session = Depends(get_db),
    x_webhook_signature: str | None = Header(default=None),
    x_razorpay_signature: str | None = Header(default=None),
):
    raw_body = await request.body()
    secret = (
        settings.razorpay_webhook_secret
        if provider.lower() == "razorpay" and settings.razorpay_webhook_secret
        else settings.payment_webhook_secret
    )
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    provided = x_razorpay_signature or x_webhook_signature or ""
    if not hmac.compare_digest(expected, provided):
        raise AppError("Invalid webhook signature.", status_code=401, code="INVALID_WEBHOOK_SIG")

    body = json.loads(raw_body.decode("utf-8"))
    provider_order_id = body.get("provider_order_id") or (
        body.get("payload", {}).get("payment", {}).get("entity", {}).get("order_id")
    )
    provider_payment_id = body.get("provider_payment_id") or (
        body.get("payload", {}).get("payment", {}).get("entity", {}).get("id")
    )
    if not provider_order_id or not provider_payment_id:
        return {"status": "ignored", "reason": "missing_order_or_payment_id"}

    sig = compute_signature(provider_order_id, provider_payment_id)
    payment = verify_and_capture_payment(
        db,
        provider_order_id=provider_order_id,
        provider_payment_id=provider_payment_id,
        signature=sig,
        actor_role="WEBHOOK",
    )
    db.commit()
    return {"status": "processed", "payment_id": payment.id, "order_id": payment.order_id}


@router.get("/order/{order_id}", response_model=list[PaymentOut])
def order_payments(
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order:
        raise NotFoundError("Order not found.")
    if order.user_id != user.id and user.role not in {"ADMIN", "SUPER_ADMIN"}:
        raise ForbiddenError("Not authorized.")
    rows = db.scalars(
        select(Payment).where(Payment.order_id == order_id).order_by(Payment.created_at.desc())
    ).all()
    return [PaymentOut.model_validate(p) for p in rows]
