import hashlib
import hmac
import secrets
from decimal import Decimal
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError, ConflictError
from app.models.order import Order, Payment, Refund
from app.services.order_lifecycle import transition_order_status
from app.services.pricing import money

settings = get_settings()


def _create_provider_order(order: Order, amount: Decimal, idempotency_key: str) -> tuple[str, str, dict]:
    provider = settings.payment_provider.lower()
    if provider == "razorpay" and settings.razorpay_key_id and settings.razorpay_key_secret:
        import razorpay

        client = razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))
        rp_order = client.order.create(
            {
                "amount": int(money(amount) * 100),
                "currency": "INR",
                "receipt": order.order_number,
                "notes": {"order_id": str(order.id), "idempotency_key": idempotency_key},
            }
        )
        return "razorpay", rp_order["id"], {"key_id": settings.razorpay_key_id, "amount_paise": rp_order["amount"]}

    # Sandbox provider for local testing/staging: NEVER bypasses HMAC signature verification!
    sandbox_order_id = f"sbx_ord_{secrets.token_hex(8)}"
    return (
        "sandbox",
        sandbox_order_id,
        {
            "sandbox_mode": True,
            "note": "Use /payments/verify with HMAC-SHA256 signature computed using server PAYMENT_WEBHOOK_SECRET.",
        },
    )


def compute_signature(provider_order_id: str, provider_payment_id: str, secret: Optional[str] = None) -> str:
    key = secret or (
        settings.razorpay_key_secret
        if settings.payment_provider.lower() == "razorpay" and settings.razorpay_key_secret
        else settings.payment_webhook_secret
    )
    payload = f"{provider_order_id}|{provider_payment_id}".encode("utf-8")
    return hmac.new(key.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def verify_hmac_signature(provider_order_id: str, provider_payment_id: str, provided_signature: str) -> bool:
    expected = compute_signature(provider_order_id, provider_payment_id)
    return hmac.compare_digest(expected, provided_signature or "")


def initiate_payment(
    db: Session,
    order: Order,
    *,
    payment_kind: str = "FULL",
    idempotency_key: Optional[str] = None,
) -> Payment:
    if order.status in {"CANCELLED", "REJECTED", "REFUNDED"}:
        raise AppError("Cannot initiate payment for a cancelled or refunded order.", status_code=400)
    remaining = max(Decimal("0.00"), money(order.grand_total) - money(order.amount_paid))
    if remaining <= Decimal("0.00"):
        raise ConflictError("This order is already fully paid.")

    if payment_kind == "DEPOSIT":
        due = max(Decimal("0.00"), money(order.deposit_required) - money(order.amount_paid))
        charge_amount = due if due > 0 else remaining
    else:
        charge_amount = remaining

    idem_key = idempotency_key or f"pay_{order.order_number}_{payment_kind}_{secrets.token_hex(4)}"
    existing = db.scalars(select(Payment).where(Payment.idempotency_key == idem_key)).first()
    if existing:
        return existing

    provider, provider_order_id, meta = _create_provider_order(order, charge_amount, idem_key)
    payment = Payment(
        order_id=order.id,
        provider=provider,
        provider_order_id=provider_order_id,
        idempotency_key=idem_key,
        amount=money(charge_amount),
        currency="INR",
        payment_kind=payment_kind,
        status="INITIATED",
        signature_verified=False,
        meta_json=meta,
    )
    db.add(payment)
    if order.status in {"BOOKING_CREATED", "BOOKING_CONFIRMED", "PAYMENT_FAILED"}:
        transition_order_status(
            db,
            order,
            "PAYMENT_PENDING",
            actor_role="SYSTEM",
            note=f"Payment intent {provider_order_id} created for ₹{money(charge_amount)}",
            notify=False,
        )
    db.flush()
    return payment


def verify_and_capture_payment(
    db: Session,
    *,
    provider_order_id: str,
    provider_payment_id: str,
    signature: str,
    actor_user_id: Optional[int] = None,
    actor_role: str = "SYSTEM",
) -> Payment:
    payment = db.scalars(
        select(Payment).where(Payment.provider_order_id == provider_order_id)
    ).first()
    if not payment:
        raise AppError("Payment intent not found.", status_code=404)

    # Idempotency: duplicate confirmation of an already-captured payment returns cleanly without double counting
    if payment.status == "CAPTURED":
        return payment

    if not verify_hmac_signature(provider_order_id, provider_payment_id, signature):
        payment.status = "FAILED"
        payment.failure_reason = "Invalid payment gateway signature."
        order = db.get(Order, payment.order_id)
        if order:
            order.payment_status = "FAILED"
            transition_order_status(
                db, order, "PAYMENT_FAILED", actor_user_id=actor_user_id, actor_role=actor_role,
                note="Payment verification failed (invalid signature).",
            )
        db.commit()
        raise AppError("Payment signature verification failed.", status_code=400, code="INVALID_SIGNATURE")

    payment.provider_payment_id = provider_payment_id
    payment.signature_verified = True
    payment.status = "CAPTURED"

    order = db.get(Order, payment.order_id)
    assert order is not None
    order.amount_paid = money(Decimal(str(order.amount_paid)) + Decimal(str(payment.amount)))
    if order.amount_paid >= money(order.grand_total):
        order.payment_status = "PAID"
    else:
        order.payment_status = "PARTIAL"

    if order.status in {"BOOKING_CREATED", "BOOKING_CONFIRMED", "PAYMENT_PENDING", "PAYMENT_FAILED"}:
        transition_order_status(
            db,
            order,
            "PAYMENT_CONFIRMED",
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            note=f"Payment {provider_payment_id} verified (₹{money(payment.amount)}).",
        )
        transition_order_status(
            db,
            order,
            "PREPARATION_PENDING",
            actor_user_id=actor_user_id,
            actor_role="SYSTEM",
            note="Queued for butcher preparation.",
            notify=False,
        )
    return payment


def process_refund(
    db: Session,
    *,
    order: Order,
    amount: Decimal,
    reason: str,
    admin_user_id: int,
    admin_role: str,
) -> Refund:
    captured = db.scalars(
        select(Payment).where(
            Payment.order_id == order.id,
            Payment.status == "CAPTURED",
        ).order_by(Payment.id.desc())
    ).first()
    if not captured:
        raise AppError("No captured payment found for this order to refund.", status_code=400)

    refund_amt = money(amount)
    already_refunded = sum(Decimal(str(r.amount)) for r in captured.refunds if r.status == "PROCESSED")
    max_refundable = money(Decimal(str(captured.amount)) - already_refunded)
    if refund_amt <= 0 or refund_amt > max_refundable:
        raise AppError(f"Refund amount must be between ₹0.01 and ₹{max_refundable}.", status_code=400)

    provider_refund_id = f"rfnd_{secrets.token_hex(8)}"
    refund = Refund(
        payment_id=captured.id,
        order_id=order.id,
        amount=refund_amt,
        reason=reason.strip(),
        status="PROCESSED",
        provider_refund_id=provider_refund_id,
        processed_by_user_id=admin_user_id,
    )
    db.add(refund)

    order.amount_paid = max(Decimal("0.00"), money(Decimal(str(order.amount_paid)) - refund_amt))
    if refund_amt >= max_refundable:
        captured.status = "REFUNDED"
        order.payment_status = "REFUNDED"
        transition_order_status(
            db,
            order,
            "REFUNDED",
            actor_user_id=admin_user_id,
            actor_role=admin_role,
            note=f"Refunded ₹{refund_amt} ({provider_refund_id}): {reason}",
            force=True,
        )
    else:
        order.payment_status = "PARTIAL"
    return refund
