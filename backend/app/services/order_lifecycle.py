from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy.orm import Session

from app.core.audit import record_audit_log
from app.core.exceptions import AppError
from app.models.order import Order, OrderStatusHistory
from app.services.inventory import (
    confirm_order_reservations,
    release_festival_capacity,
    release_order_reservations,
    release_slot_capacity,
)
from app.services.notifications import notify_user

ORDER_STATUSES = [
    "BOOKING_CREATED",
    "BOOKING_CONFIRMED",
    "PAYMENT_PENDING",
    "PAYMENT_CONFIRMED",
    "PREPARATION_PENDING",
    "PREPARING",
    "READY_FOR_PICKUP",
    "READY_FOR_DISPATCH",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "PICKED_UP",
    "COMPLETED",
    "PARTIALLY_FULFILLED",
    "CANCELLED",
    "REJECTED",
    "PAYMENT_FAILED",
    "REFUNDED",
]

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "BOOKING_CREATED": {"BOOKING_CONFIRMED", "PAYMENT_PENDING", "PAYMENT_CONFIRMED", "CANCELLED", "REJECTED"},
    "BOOKING_CONFIRMED": {"PAYMENT_PENDING", "PAYMENT_CONFIRMED", "PREPARATION_PENDING", "CANCELLED", "REJECTED"},
    "PAYMENT_PENDING": {"PAYMENT_CONFIRMED", "PAYMENT_FAILED", "CANCELLED"},
    "PAYMENT_FAILED": {"PAYMENT_PENDING", "PAYMENT_CONFIRMED", "CANCELLED"},
    "PAYMENT_CONFIRMED": {"PREPARATION_PENDING", "PREPARING", "CANCELLED", "REFUNDED"},
    "PREPARATION_PENDING": {"PREPARING", "CANCELLED", "REJECTED"},
    "PREPARING": {"READY_FOR_PICKUP", "READY_FOR_DISPATCH", "PARTIALLY_FULFILLED", "CANCELLED"},
    "PARTIALLY_FULFILLED": {"READY_FOR_PICKUP", "READY_FOR_DISPATCH", "DELIVERED", "PICKED_UP", "COMPLETED"},
    "READY_FOR_PICKUP": {"PICKED_UP", "COMPLETED", "CANCELLED"},
    "READY_FOR_DISPATCH": {"OUT_FOR_DELIVERY", "CANCELLED"},
    "OUT_FOR_DELIVERY": {"DELIVERED", "CANCELLED"},
    "DELIVERED": {"COMPLETED", "REFUNDED"},
    "PICKED_UP": {"COMPLETED", "REFUNDED"},
    "CANCELLED": {"REFUNDED"},
    "REJECTED": {"REFUNDED"},
    "COMPLETED": {"REFUNDED"},
    "REFUNDED": set(),
}

CUSTOMER_FRIENDLY_MESSAGES = {
    "BOOKING_CONFIRMED": "Your festival pre-booking is confirmed.",
    "PAYMENT_CONFIRMED": "Payment verified. Your order is queued for butcher preparation.",
    "PAYMENT_FAILED": "Payment could not be verified. Please retry to secure your slot.",
    "PREPARATION_PENDING": "Your order is scheduled with our butcher team.",
    "PREPARING": "Our master butchers are preparing and cutting your order.",
    "READY_FOR_PICKUP": "Your freshly packed order is ready for store pickup!",
    "READY_FOR_DISPATCH": "Your chilled order is packed and awaiting dispatch.",
    "OUT_FOR_DELIVERY": "Your order is out for delivery in a temperature-controlled bag.",
    "DELIVERED": "Your order has been delivered. Enjoy your feast!",
    "PICKED_UP": "Your order has been picked up. Thank you for booking with us!",
    "COMPLETED": "Your order is complete. Thank you for choosing PrimeCut Reserve.",
    "CANCELLED": "Your booking has been cancelled.",
    "REJECTED": "Your booking could not be fulfilled and has been declined.",
    "REFUNDED": "Your refund has been processed.",
}


def transition_order_status(
    db: Session,
    order: Order,
    to_status: str,
    *,
    actor_user_id: Optional[int] = None,
    actor_role: Optional[str] = None,
    note: Optional[str] = None,
    notify: bool = True,
    force: bool = False,
) -> Order:
    if to_status not in ORDER_STATUSES:
        raise AppError(f"Unknown order status: {to_status}", status_code=400)
    current = order.status
    if current == to_status:
        return order
    if not force and to_status not in ALLOWED_TRANSITIONS.get(current, set()):
        raise AppError(
            f"Cannot transition order {order.order_number} from {current} to {to_status}.",
            status_code=400,
            code="INVALID_STATUS_TRANSITION",
        )

    order.status = to_status
    now = datetime.now(timezone.utc)

    if to_status in {"BOOKING_CONFIRMED", "PAYMENT_CONFIRMED"}:
        if order.confirmed_at is None:
            order.confirmed_at = now
        confirm_order_reservations(db, order.id)
    elif to_status in {"CANCELLED", "REJECTED"}:
        release_order_reservations(db, order.id)
        release_slot_capacity(db, order.slot_id, Decimal(str(order.total_weight_kg)))
        release_festival_capacity(db, order.festival_id)
        if note and not order.cancellation_reason:
            order.cancellation_reason = note
    elif to_status == "COMPLETED":
        order.completed_at = now

    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=current,
            to_status=to_status,
            changed_by_user_id=actor_user_id,
            changed_by_role=actor_role,
            note=note,
        )
    )
    record_audit_log(
        db,
        action=f"ORDER_STATUS_{to_status}",
        entity_type="Order",
        entity_id=order.id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        details={"order_number": order.order_number, "from": current, "to": to_status, "note": note},
    )

    if notify and to_status in CUSTOMER_FRIENDLY_MESSAGES:
        notify_user(
            db,
            user_id=order.user_id,
            order_id=order.id,
            title=f"Order {order.order_number} — {to_status.replace('_', ' ').title()}",
            message=note or CUSTOMER_FRIENDLY_MESSAGES[to_status],
        )
    return order
