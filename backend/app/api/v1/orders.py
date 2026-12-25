from datetime import datetime, timezone
from decimal import Decimal
import secrets

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.serializers import serialize_order
from app.core.audit import record_audit_log
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.core.rate_limit import client_ip, rate_limiter
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.operations import BookingSlot
from app.models.order import (
    DeliveryAssignment,
    Order,
    OrderItem,
    OrderPreparationDetail,
    OrderStatusHistory,
)
from app.models.user import Address, User
from app.schemas.order import (
    OrderCancelRequest,
    OrderCreateRequest,
    OrderOut,
    PriceCalcRequest,
    PriceCalcResponse,
    PriceLineOut,
)
from app.services.inventory import (
    confirm_order_reservations,
    reserve_festival_capacity_atomic,
    reserve_slot_atomic,
    reserve_stock_atomic,
)
from app.services.notifications import notify_user
from app.services.order_lifecycle import transition_order_status
from app.services.pricing import LineInput, calculate_order_pricing, get_store_config

router = APIRouter(tags=["Pricing & Orders"])


def _generate_order_number() -> str:
    stamp = datetime.now(timezone.utc).strftime("%y%m%d")
    return f"PCR-{stamp}-{secrets.token_hex(3).upper()}"


@router.post("/pricing/calculate", response_model=PriceCalcResponse)
def preview_pricing(payload: PriceCalcRequest, db: Session = Depends(get_db)):
    breakdown = calculate_order_pricing(
        db,
        items=[
            LineInput(
                product_id=it.product_id,
                quantity_kg=it.quantity_kg,
                preparation_option_id=it.preparation_option_id,
                custom_instructions=it.custom_instructions,
            )
            for it in payload.items
        ],
        fulfillment_type=payload.fulfillment_type,
        festival_id=payload.festival_id,
        pickup_location_id=payload.pickup_location_id,
        delivery_zone_id=payload.delivery_zone_id,
        pincode=payload.pincode,
        distance_km=payload.distance_km,
        promo_code=payload.promo_code,
    )
    return PriceCalcResponse(
        currency_code=breakdown.currency_code,
        currency_symbol=breakdown.currency_symbol,
        lines=[
            PriceLineOut(
                product_id=l.product.id,
                product_name=l.product.name,
                category_name=l.category_name,
                quantity_kg=l.quantity_kg,
                unit_price_per_kg=l.unit_price_per_kg,
                meat_amount=l.meat_amount,
                preparation_option_id=l.preparation_option.id if l.preparation_option else None,
                preparation_name=l.preparation_name,
                charge_type=l.charge_type,
                charge_unit_amount=l.charge_unit_amount,
                preparation_charge=l.preparation_charge,
                extra_charge=l.extra_charge,
                tax_rate_pct=l.tax_rate_pct,
                tax_amount=l.tax_amount,
                line_total=l.line_total,
                custom_instructions=l.custom_instructions,
            )
            for l in breakdown.lines
        ],
        total_weight_kg=breakdown.total_weight_kg,
        meat_subtotal=breakdown.meat_subtotal,
        preparation_total=breakdown.preparation_total,
        service_charge=breakdown.service_charge,
        delivery_charge=breakdown.delivery_charge,
        discount_amount=breakdown.discount_amount,
        tax_amount=breakdown.tax_amount,
        grand_total=breakdown.grand_total,
        deposit_required=breakdown.deposit_required,
        tax_inclusive=breakdown.tax_inclusive,
        delivery_zone_id=breakdown.delivery_zone.id if breakdown.delivery_zone else None,
        delivery_zone_name=breakdown.delivery_zone.name if breakdown.delivery_zone else None,
        pickup_location_id=breakdown.pickup_location.id if breakdown.pickup_location else None,
        pickup_location_name=breakdown.pickup_location.name if breakdown.pickup_location else None,
        estimated_delivery_text=breakdown.estimated_delivery_text,
        applied_promo_code=breakdown.campaign.promo_code if breakdown.campaign else None,
    )


@router.post("/orders", response_model=OrderOut, status_code=201)
def create_order(
    payload: OrderCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rate_limiter.check(f"order_create:{user.id}", max_requests=15, window_seconds=60)
    if payload.idempotency_key:
        existing = db.scalars(
            select(Order).where(
                Order.idempotency_key == payload.idempotency_key,
                Order.user_id == user.id,
            )
        ).first()
        if existing:
            return serialize_order(db, existing)

    config = get_store_config(db)
    if payload.payment_method == "CASH_ON_DELIVERY" and (
        not config.get("cod_enabled", True) or payload.fulfillment_type != "HOME_DELIVERY"
    ):
        raise AppError("Cash on Delivery is not available for this order.", status_code=400)
    if payload.payment_method == "CASH_ON_PICKUP" and (
        not config.get("cop_enabled", True) or payload.fulfillment_type != "STORE_PICKUP"
    ):
        raise AppError("Cash on Pickup is not available for this order.", status_code=400)
    if payload.payment_method == "ONLINE" and not config.get("online_payment_enabled", True):
        raise AppError("Online payment is temporarily unavailable.", status_code=400)

    address_snapshot = None
    pincode = payload.pincode
    if payload.fulfillment_type == "HOME_DELIVERY":
        if payload.address_id is not None:
            addr = db.scalars(
                select(Address).where(Address.id == payload.address_id, Address.user_id == user.id)
            ).first()
            if not addr:
                raise NotFoundError("Selected delivery address was not found.")
            pincode = addr.pincode
            address_snapshot = {
                "label": addr.label,
                "recipient_name": addr.recipient_name,
                "phone": addr.phone,
                "line1": addr.line1,
                "line2": addr.line2,
                "landmark": addr.landmark,
                "city": addr.city,
                "state": addr.state,
                "pincode": addr.pincode,
            }
        elif not pincode:
            raise AppError("Please select a delivery address or provide a pincode.", status_code=400)

    slot = db.get(BookingSlot, payload.slot_id)
    if not slot or not slot.is_active:
        raise NotFoundError("Selected booking time slot is unavailable.")
    if payload.fulfillment_type == "STORE_PICKUP" and slot.fulfillment_mode == "DELIVERY":
        raise AppError("Selected slot is only available for Home Delivery.", status_code=400)
    if payload.fulfillment_type == "HOME_DELIVERY" and slot.fulfillment_mode == "PICKUP":
        raise AppError("Selected slot is only available for Store Pickup.", status_code=400)

    # Server-authoritative price calculation
    breakdown = calculate_order_pricing(
        db,
        items=[
            LineInput(
                product_id=it.product_id,
                quantity_kg=it.quantity_kg,
                preparation_option_id=it.preparation_option_id,
                custom_instructions=it.custom_instructions,
            )
            for it in payload.items
        ],
        fulfillment_type=payload.fulfillment_type,
        festival_id=payload.festival_id,
        pickup_location_id=payload.pickup_location_id,
        delivery_zone_id=payload.delivery_zone_id,
        pincode=pincode,
        distance_km=payload.distance_km,
        promo_code=payload.promo_code,
    )

    # Check festival booking window & cutoff
    if breakdown.festival:
        now = datetime.now(timezone.utc)
        cutoff = (
            breakdown.festival.cutoff_datetime
            if breakdown.festival.cutoff_datetime.tzinfo
            else breakdown.festival.cutoff_datetime.replace(tzinfo=timezone.utc)
        )
        if now > cutoff:
            raise AppError(
                f"Booking window for {breakdown.festival.name} has closed.",
                status_code=400,
                code="FESTIVAL_CUTOFF_PASSED",
            )

    order = Order(
        order_number=_generate_order_number(),
        user_id=user.id,
        festival_id=breakdown.festival.id if breakdown.festival else None,
        campaign_id=breakdown.campaign.id if breakdown.campaign else None,
        slot_id=slot.id,
        fulfillment_type=payload.fulfillment_type,
        pickup_location_id=breakdown.pickup_location.id if breakdown.pickup_location else None,
        delivery_zone_id=breakdown.delivery_zone.id if breakdown.delivery_zone else None,
        address_id=payload.address_id,
        address_snapshot=address_snapshot,
        promo_code=breakdown.campaign.promo_code if breakdown.campaign else None,
        status="BOOKING_CREATED",
        payment_method=payload.payment_method,
        payment_status="PENDING",
        total_weight_kg=breakdown.total_weight_kg,
        meat_subtotal=breakdown.meat_subtotal,
        preparation_total=breakdown.preparation_total,
        service_charge=breakdown.service_charge,
        delivery_charge=breakdown.delivery_charge,
        discount_amount=breakdown.discount_amount,
        tax_amount=breakdown.tax_amount,
        grand_total=breakdown.grand_total,
        deposit_required=breakdown.deposit_required,
        amount_paid=Decimal("0.00"),
        customer_notes=payload.customer_notes,
        idempotency_key=payload.idempotency_key,
        estimated_distance_km=payload.distance_km,
    )
    db.add(order)
    db.flush()

    qty_by_product: dict[int, Decimal] = {}
    for line in breakdown.lines:
        oi = OrderItem(
            order_id=order.id,
            product_id=line.product.id,
            product_name=line.product.name,
            category_name=line.category_name,
            unit_price_per_kg=line.unit_price_per_kg,
            quantity_kg=line.quantity_kg,
            meat_amount=line.meat_amount,
            preparation_charge=line.preparation_charge,
            extra_charge=line.extra_charge,
            tax_rate_pct=line.tax_rate_pct,
            tax_amount=line.tax_amount,
            line_total=line.line_total,
        )
        db.add(oi)
        db.flush()
        db.add(
            OrderPreparationDetail(
                order_item_id=oi.id,
                preparation_option_id=line.preparation_option.id if line.preparation_option else None,
                preparation_name=line.preparation_name,
                custom_instructions=line.custom_instructions,
                charge_type=line.charge_type,
                charge_amount=line.preparation_charge,
                prep_status="PENDING",
            )
        )
        qty_by_product[line.product.id] = qty_by_product.get(line.product.id, Decimal("0.000")) + line.quantity_kg

    # Atomic capacity and stock reservations (raises 409 and rolls back if oversold!)
    try:
        reserve_festival_capacity_atomic(db, order.festival_id)
        reserve_slot_atomic(db, slot.id, breakdown.total_weight_kg)
        reserve_stock_atomic(db, order_id=order.id, product_qty_map=qty_by_product)
    except Exception:
        db.rollback()
        raise

    if breakdown.campaign:
        breakdown.campaign.used_count += 1

    if payload.fulfillment_type == "HOME_DELIVERY":
        db.add(DeliveryAssignment(order_id=order.id, status="UNASSIGNED"))

    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=None,
            to_status="BOOKING_CREATED",
            changed_by_user_id=user.id,
            changed_by_role=user.role,
            note=f"Pre-booking created ({payload.fulfillment_type.replace('_', ' ').title()}).",
        )
    )

    if payload.payment_method in {"CASH_ON_PICKUP", "CASH_ON_DELIVERY"}:
        transition_order_status(
            db,
            order,
            "BOOKING_CONFIRMED",
            actor_user_id=user.id,
            actor_role=user.role,
            note=f"Confirmed with {payload.payment_method.replace('_', ' ').title()}.",
            notify=True,
        )
        confirm_order_reservations(db, order.id)
    else:
        notify_user(
            db,
            user_id=user.id,
            order_id=order.id,
            title=f"Booking {order.order_number} Created",
            message="Complete online payment to confirm your butcher slot.",
        )

    record_audit_log(
        db,
        action="ORDER_CREATED",
        entity_type="Order",
        entity_id=order.id,
        actor_user_id=user.id,
        actor_role=user.role,
        details={"order_number": order.order_number, "grand_total": str(order.grand_total)},
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


@router.get("/orders", response_model=list[OrderOut])
def list_my_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.scalars(
        select(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.preparation_detail),
            joinedload(Order.status_history),
            joinedload(Order.payments),
            joinedload(Order.delivery_assignment),
        )
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
    ).unique().all()
    return [serialize_order(db, o) for o in orders]


@router.get("/orders/{order_id}", response_model=OrderOut)
def get_order_detail(
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalars(
        select(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.preparation_detail),
            joinedload(Order.status_history),
            joinedload(Order.payments),
            joinedload(Order.delivery_assignment),
        )
        .where(Order.id == order_id)
    ).unique().first()
    if not order:
        raise NotFoundError("Order not found.")
    if order.user_id != user.id and user.role not in {"ADMIN", "SUPER_ADMIN", "STAFF_PREP", "STAFF_DELIVERY"}:
        raise ForbiddenError("You can only view your own orders.")
    return serialize_order(db, order)


@router.post("/orders/{order_id}/cancel", response_model=OrderOut)
def cancel_my_order(
    order_id: int,
    payload: OrderCancelRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order:
        raise NotFoundError("Order not found.")
    if order.user_id != user.id and user.role not in {"ADMIN", "SUPER_ADMIN"}:
        raise ForbiddenError("You cannot cancel another customer's order.")
    if user.role == "CUSTOMER" and order.status in {
        "PREPARING", "READY_FOR_PICKUP", "READY_FOR_DISPATCH", "OUT_FOR_DELIVERY", "DELIVERED", "PICKED_UP", "COMPLETED"
    }:
        raise AppError(
            "Orders already under preparation or dispatch cannot be self-cancelled. Please contact support.",
            status_code=400,
        )
    transition_order_status(
        db,
        order,
        "CANCELLED",
        actor_user_id=user.id,
        actor_role=user.role,
        note=payload.reason,
    )
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)
