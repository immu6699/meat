from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.catalog import Festival, MeatProduct
from app.models.operations import BookingSlot, DeliveryZone, PickupLocation
from app.models.order import Order
from app.models.user import User
from app.schemas.catalog import (
    BookingSlotOut,
    FestivalCampaignOut,
    FestivalOut,
    PrepOptionOut,
    ProductImageOut,
    ProductOut,
)
from app.schemas.order import (
    DeliveryAssignmentOut,
    OrderItemOut,
    OrderOut,
    OrderStatusHistoryOut,
    PaymentOut,
    PrepDetailOut,
)


def serialize_festival(fest: Festival) -> FestivalOut:
    now = datetime.now(timezone.utc)
    cutoff = fest.cutoff_datetime if fest.cutoff_datetime.tzinfo else fest.cutoff_datetime.replace(tzinfo=timezone.utc)
    remaining = max(0, fest.max_orders - fest.booked_orders)
    is_open = fest.is_active and now <= cutoff and remaining > 0
    return FestivalOut(
        id=fest.id,
        name=fest.name,
        slug=fest.slug,
        occasion_type=fest.occasion_type,
        description=fest.description,
        banner_image_url=fest.banner_image_url,
        event_date=fest.event_date,
        booking_start_date=fest.booking_start_date,
        booking_end_date=fest.booking_end_date,
        cutoff_datetime=fest.cutoff_datetime,
        max_orders=fest.max_orders,
        booked_orders=fest.booked_orders,
        deposit_required_pct=fest.deposit_required_pct,
        is_featured=fest.is_featured,
        is_active=fest.is_active,
        campaigns=[FestivalCampaignOut.model_validate(c) for c in fest.campaigns if c.is_active],
        remaining_orders=remaining,
        is_booking_open=is_open,
    )


def serialize_product(product: MeatProduct) -> ProductOut:
    inv = product.inventory
    avail = Decimal(str(inv.available_qty_kg)) if inv else Decimal("0.000")
    threshold = Decimal(str(inv.low_stock_threshold_kg)) if inv else Decimal("0.000")
    images = [ProductImageOut.model_validate(img) for img in product.images]
    primary_url = next((img.image_url for img in product.images if img.is_primary), None)
    if not primary_url and product.images:
        primary_url = product.images[0].image_url

    preps: list[PrepOptionOut] = []
    for mapping in product.prep_mappings:
        opt = mapping.preparation_option
        if not mapping.is_active or not opt.is_active:
            continue
        preps.append(
            PrepOptionOut(
                id=opt.id,
                name=opt.name,
                code=opt.code,
                description=opt.description,
                charge_type=mapping.override_charge_type or opt.charge_type,
                charge_amount=(
                    mapping.override_charge_amount
                    if mapping.override_charge_amount is not None
                    else opt.charge_amount
                ),
                tier_threshold_kg=opt.tier_threshold_kg,
                allows_custom_instructions=opt.allows_custom_instructions,
                prep_time_minutes=opt.prep_time_minutes,
                is_default=mapping.is_default,
            )
        )
    preps.sort(key=lambda p: (not p.is_default, p.name))

    return ProductOut(
        id=product.id,
        category_id=product.category_id,
        category_name=product.category.name,
        category_slug=product.category.slug,
        name=product.name,
        slug=product.slug,
        sku=product.sku,
        short_description=product.short_description,
        description=product.description,
        origin_label=product.origin_label,
        price_per_kg=product.price_per_kg,
        min_qty_kg=product.min_qty_kg,
        max_qty_kg=product.max_qty_kg,
        step_qty_kg=product.step_qty_kg,
        tax_rate_pct=product.tax_rate_pct,
        extra_charge_per_order=product.extra_charge_per_order,
        is_festival_special=product.is_festival_special,
        is_available=product.is_available and avail >= Decimal(str(product.min_qty_kg)),
        is_active=product.is_active,
        requires_legal_permit=product.category.requires_legal_permit,
        permitted_regions=list(product.category.permitted_regions or []),
        available_qty_kg=avail,
        is_low_stock=avail <= threshold,
        primary_image_url=primary_url,
        images=images,
        preparation_options=preps,
    )


def serialize_slot(slot: BookingSlot) -> BookingSlotOut:
    rem_orders = max(0, slot.max_orders - slot.booked_orders)
    rem_kg = max(
        Decimal("0.000"),
        Decimal(str(slot.max_prep_capacity_kg)) - Decimal(str(slot.booked_prep_capacity_kg)),
    )
    return BookingSlotOut(
        id=slot.id,
        festival_id=slot.festival_id,
        pickup_location_id=slot.pickup_location_id,
        slot_date=slot.slot_date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        label=slot.label,
        fulfillment_mode=slot.fulfillment_mode,
        max_orders=slot.max_orders,
        booked_orders=slot.booked_orders,
        max_prep_capacity_kg=slot.max_prep_capacity_kg,
        booked_prep_capacity_kg=slot.booked_prep_capacity_kg,
        remaining_orders=rem_orders,
        remaining_capacity_kg=rem_kg,
        is_available=slot.is_active and rem_orders > 0 and rem_kg > 0,
        is_active=slot.is_active,
    )


def serialize_order(db: Session, order: Order) -> OrderOut:
    user = db.get(User, order.user_id)
    fest = db.get(Festival, order.festival_id) if order.festival_id else None
    slot = db.get(BookingSlot, order.slot_id) if order.slot_id else None
    pickup = db.get(PickupLocation, order.pickup_location_id) if order.pickup_location_id else None
    zone = db.get(DeliveryZone, order.delivery_zone_id) if order.delivery_zone_id else None

    items_out = [
        OrderItemOut(
            id=it.id,
            product_id=it.product_id,
            product_name=it.product_name,
            category_name=it.category_name,
            unit_price_per_kg=it.unit_price_per_kg,
            quantity_kg=it.quantity_kg,
            fulfilled_qty_kg=it.fulfilled_qty_kg,
            meat_amount=it.meat_amount,
            preparation_charge=it.preparation_charge,
            extra_charge=it.extra_charge,
            tax_rate_pct=it.tax_rate_pct,
            tax_amount=it.tax_amount,
            line_total=it.line_total,
            preparation_detail=(
                PrepDetailOut.model_validate(it.preparation_detail)
                if it.preparation_detail
                else None
            ),
        )
        for it in order.items
    ]
    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        user_id=order.user_id,
        customer_name=user.full_name if user else None,
        customer_phone=user.phone if user else None,
        festival_id=order.festival_id,
        festival_name=fest.name if fest else None,
        slot_id=order.slot_id,
        slot_label=slot.label if slot else None,
        slot_date=slot.slot_date.isoformat() if slot else None,
        fulfillment_type=order.fulfillment_type,
        pickup_location_id=order.pickup_location_id,
        pickup_location_name=pickup.name if pickup else None,
        delivery_zone_id=order.delivery_zone_id,
        delivery_zone_name=zone.name if zone else None,
        address_snapshot=order.address_snapshot,
        promo_code=order.promo_code,
        status=order.status,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        total_weight_kg=order.total_weight_kg,
        meat_subtotal=order.meat_subtotal,
        preparation_total=order.preparation_total,
        service_charge=order.service_charge,
        delivery_charge=order.delivery_charge,
        discount_amount=order.discount_amount,
        tax_amount=order.tax_amount,
        grand_total=order.grand_total,
        deposit_required=order.deposit_required,
        amount_paid=order.amount_paid,
        customer_notes=order.customer_notes,
        cancellation_reason=order.cancellation_reason,
        confirmed_at=order.confirmed_at,
        completed_at=order.completed_at,
        created_at=order.created_at,
        items=items_out,
        status_history=[OrderStatusHistoryOut.model_validate(h) for h in order.status_history],
        payments=[PaymentOut.model_validate(p) for p in order.payments],
        delivery_assignment=(
            DeliveryAssignmentOut.model_validate(order.delivery_assignment)
            if order.delivery_assignment
            else None
        ),
    )
