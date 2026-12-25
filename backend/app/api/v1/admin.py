from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.serializers import serialize_festival, serialize_order, serialize_product, serialize_slot
from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.exceptions import AppError, ConflictError, NotFoundError
from app.core.security import (
    require_admin,
    require_delivery_or_admin,
    require_prep_or_admin,
)
from app.db.session import get_db
from app.models.catalog import (
    Festival,
    FestivalCampaign,
    MeatCategory,
    MeatProduct,
    PreparationOption,
    ProductImage,
    ProductPreparationOption,
)
from app.models.operations import (
    BookingSlot,
    DeliveryZone,
    Inventory,
    PickupLocation,
)
from app.models.order import (
    AuditLog,
    DeliveryAssignment,
    Order,
    OrderItem,
    OrderPreparationDetail,
    StoreSetting,
)
from app.models.user import User
from app.schemas.catalog import (
    BookingSlotCreate,
    BookingSlotOut,
    CategoryCreate,
    CategoryOut,
    DeliveryZoneCreate,
    DeliveryZoneOut,
    FestivalCampaignCreate,
    FestivalCampaignOut,
    FestivalCreate,
    FestivalOut,
    InventoryAdjustRequest,
    PickupLocationCreate,
    PickupLocationOut,
    PrepOptionCreate,
    PrepOptionOut,
    ProductCreate,
    ProductOut,
    ProductUpdate,
)
from app.schemas.order import (
    DeliveryAssignRequest,
    OrderOut,
    OrderStatusUpdateRequest,
    PrepAssignRequest,
    RefundCreateRequest,
    StoreSettingUpdate,
)
from app.services.order_lifecycle import transition_order_status
from app.services.payments import process_refund
from app.services.pricing import get_store_config

router = APIRouter(prefix="/admin", tags=["Admin & Operations"])
settings = get_settings()


@router.get("/dashboard")
def dashboard_overview(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    today = date.today()
    total_bookings = db.scalar(select(func.count(Order.id))) or 0
    todays_orders = db.scalar(
        select(func.count(Order.id)).where(func.date(Order.created_at) == today.isoformat())
    ) or 0
    upcoming_festival_bookings = db.scalar(
        select(func.count(Order.id)).where(Order.festival_id.is_not(None))
    ) or 0
    pending_payments = db.scalar(
        select(func.count(Order.id)).where(Order.payment_status.in_(["PENDING", "FAILED"]))
    ) or 0
    orders_preparing = db.scalar(
        select(func.count(Order.id)).where(Order.status.in_(["PREPARATION_PENDING", "PREPARING"]))
    ) or 0
    ready_pickup = db.scalar(
        select(func.count(Order.id)).where(Order.status == "READY_FOR_PICKUP")
    ) or 0
    delivery_orders = db.scalar(
        select(func.count(Order.id)).where(Order.fulfillment_type == "HOME_DELIVERY")
    ) or 0
    total_sales = db.scalar(
        select(func.coalesce(func.sum(Order.grand_total), 0)).where(
            Order.status.not_in(["CANCELLED", "REJECTED", "REFUNDED"])
        )
    ) or Decimal("0.00")

    inventories = db.scalars(select(Inventory).options(joinedload(Inventory.product))).all()
    low_stock_alerts = [
        {
            "product_id": inv.product_id,
            "product_name": inv.product.name if inv.product else f"#{inv.product_id}",
            "available_qty_kg": str(inv.available_qty_kg),
            "reserved_qty_kg": str(inv.reserved_qty_kg),
            "low_stock_threshold_kg": str(inv.low_stock_threshold_kg),
        }
        for inv in inventories
        if Decimal(str(inv.available_qty_kg)) <= Decimal(str(inv.low_stock_threshold_kg))
    ]

    status_counts_rows = db.execute(
        select(Order.status, func.count(Order.id)).group_by(Order.status)
    ).all()
    status_counts = {row[0]: row[1] for row in status_counts_rows}

    recent_orders = db.scalars(
        select(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.preparation_detail),
            joinedload(Order.status_history),
            joinedload(Order.payments),
            joinedload(Order.delivery_assignment),
        )
        .order_by(Order.created_at.desc())
        .limit(8)
    ).unique().all()

    return {
        "kpis": {
            "total_bookings": total_bookings,
            "todays_orders": todays_orders,
            "upcoming_festival_bookings": upcoming_festival_bookings,
            "pending_payments": pending_payments,
            "orders_under_preparation": orders_preparing,
            "ready_for_pickup": ready_pickup,
            "delivery_orders": delivery_orders,
            "total_sales": float(total_sales),
            "low_stock_count": len(low_stock_alerts),
        },
        "status_breakdown": status_counts,
        "low_stock_alerts": low_stock_alerts,
        "recent_orders": [serialize_order(db, o) for o in recent_orders],
    }


# ---------- Upload ----------
@router.post("/uploads/image")
async def upload_image(
    file: UploadFile = File(...),
    user: User = Depends(require_admin),
):
    allowed_ext = {".jpg", ".jpeg", ".png", ".webp"}
    suffix = Path(file.filename or "upload.jpg").suffix.lower()
    if suffix not in allowed_ext:
        raise AppError("Only JPG, PNG, and WebP images are permitted.", status_code=400)

    data = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise AppError(f"Image exceeds {settings.max_upload_mb} MB limit.", status_code=400)

    upload_dir = settings.base_dir / settings.upload_dir
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{secrets.token_hex(12)}{suffix}"
    dest = upload_dir / filename
    dest.write_bytes(data)
    return {"image_url": f"/{settings.upload_dir.strip('/')}/{filename}", "filename": filename}


# ---------- Festivals & Campaigns ----------
@router.get("/festivals", response_model=list[FestivalOut])
def admin_list_festivals(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Festival).options(joinedload(Festival.campaigns)).order_by(Festival.event_date.asc())
    ).unique().all()
    return [serialize_festival(f) for f in rows]


@router.post("/festivals", response_model=FestivalOut, status_code=201)
def admin_create_festival(
    payload: FestivalCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.scalars(select(Festival).where(Festival.slug == payload.slug)).first():
        raise ConflictError("Festival slug already exists.")
    fest = Festival(**payload.model_dump())
    db.add(fest)
    db.flush()
    record_audit_log(db, action="FESTIVAL_CREATED", entity_type="Festival", entity_id=fest.id, actor_user_id=user.id, actor_role=user.role)
    db.commit()
    db.refresh(fest)
    return serialize_festival(fest)


@router.put("/festivals/{festival_id}", response_model=FestivalOut)
def admin_update_festival(
    festival_id: int,
    payload: FestivalCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fest = db.get(Festival, festival_id)
    if not fest:
        raise NotFoundError("Festival not found.")
    for k, v in payload.model_dump().items():
        setattr(fest, k, v)
    record_audit_log(db, action="FESTIVAL_UPDATED", entity_type="Festival", entity_id=fest.id, actor_user_id=user.id, actor_role=user.role)
    db.commit()
    db.refresh(fest)
    return serialize_festival(fest)


@router.post("/campaigns", response_model=FestivalCampaignOut, status_code=201)
def admin_create_campaign(
    payload: FestivalCampaignCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not db.get(Festival, payload.festival_id):
        raise NotFoundError("Festival not found.")
    data = payload.model_dump()
    if data.get("promo_code"):
        data["promo_code"] = data["promo_code"].strip().upper()
    camp = FestivalCampaign(**data)
    db.add(camp)
    db.commit()
    db.refresh(camp)
    return FestivalCampaignOut.model_validate(camp)


# ---------- Categories ----------
@router.get("/categories", response_model=list[CategoryOut])
def admin_list_categories(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(MeatCategory).order_by(MeatCategory.display_order.asc())).all()
    return [CategoryOut.model_validate(c) for c in rows]


@router.post("/categories", response_model=CategoryOut, status_code=201)
def admin_create_category(
    payload: CategoryCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.scalars(select(MeatCategory).where(MeatCategory.slug == payload.slug)).first():
        raise ConflictError("Category slug already exists.")
    cat = MeatCategory(**payload.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return CategoryOut.model_validate(cat)


# ---------- Preparation Options ----------
@router.get("/preparation-options", response_model=list[PrepOptionOut])
def admin_list_prep_options(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(PreparationOption).order_by(PreparationOption.display_order.asc())).all()
    return [PrepOptionOut.model_validate(p) for p in rows]


@router.post("/preparation-options", response_model=PrepOptionOut, status_code=201)
def admin_create_prep_option(
    payload: PrepOptionCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if db.scalars(select(PreparationOption).where(PreparationOption.code == payload.code)).first():
        raise ConflictError("Preparation code already exists.")
    opt = PreparationOption(**payload.model_dump())
    db.add(opt)
    db.commit()
    db.refresh(opt)
    return PrepOptionOut.model_validate(opt)


@router.put("/preparation-options/{option_id}", response_model=PrepOptionOut)
def admin_update_prep_option(
    option_id: int,
    payload: PrepOptionCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    opt = db.get(PreparationOption, option_id)
    if not opt:
        raise NotFoundError("Preparation option not found.")
    for k, v in payload.model_dump().items():
        setattr(opt, k, v)
    db.commit()
    db.refresh(opt)
    return PrepOptionOut.model_validate(opt)


# ---------- Products ----------
@router.get("/products", response_model=list[ProductOut])
def admin_list_products(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(MeatProduct)
        .options(
            joinedload(MeatProduct.category),
            joinedload(MeatProduct.images),
            joinedload(MeatProduct.inventory),
            joinedload(MeatProduct.prep_mappings).joinedload(ProductPreparationOption.preparation_option),
        )
        .order_by(MeatProduct.id.desc())
    ).unique().all()
    return [serialize_product(p) for p in rows]


@router.post("/products", response_model=ProductOut, status_code=201)
def admin_create_product(
    payload: ProductCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not db.get(MeatCategory, payload.category_id):
        raise NotFoundError("Category not found.")
    if db.scalars(select(MeatProduct).where(MeatProduct.slug == payload.slug)).first():
        raise ConflictError("Product slug already exists.")
    if db.scalars(select(MeatProduct).where(MeatProduct.sku == payload.sku)).first():
        raise ConflictError("Product SKU already exists.")

    fields = payload.model_dump(exclude={"initial_stock_kg", "low_stock_threshold_kg", "image_url", "preparation_options"})
    prod = MeatProduct(**fields)
    db.add(prod)
    db.flush()

    db.add(
        Inventory(
            product_id=prod.id,
            available_qty_kg=payload.initial_stock_kg,
            low_stock_threshold_kg=payload.low_stock_threshold_kg,
        )
    )
    if payload.image_url:
        db.add(ProductImage(product_id=prod.id, image_url=payload.image_url, alt_text=prod.name, is_primary=True))
    for binding in payload.preparation_options:
        db.add(ProductPreparationOption(product_id=prod.id, **binding.model_dump()))

    record_audit_log(
        db, action="PRODUCT_CREATED", entity_type="MeatProduct", entity_id=prod.id,
        actor_user_id=user.id, actor_role=user.role, details={"name": prod.name, "price": str(prod.price_per_kg)},
    )
    db.commit()
    db.refresh(prod)
    return serialize_product(prod)


@router.put("/products/{product_id}", response_model=ProductOut)
def admin_update_product(
    product_id: int,
    payload: ProductUpdate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prod = db.get(MeatProduct, product_id)
    if not prod:
        raise NotFoundError("Product not found.")
    data = payload.model_dump(exclude_unset=True, exclude={"image_url", "preparation_options"})
    for k, v in data.items():
        setattr(prod, k, v)
    if payload.image_url is not None:
        primary = db.scalars(
            select(ProductImage).where(ProductImage.product_id == prod.id, ProductImage.is_primary.is_(True))
        ).first()
        if primary:
            primary.image_url = payload.image_url
        else:
            db.add(ProductImage(product_id=prod.id, image_url=payload.image_url, alt_text=prod.name, is_primary=True))
    if payload.preparation_options is not None:
        for old in list(prod.prep_mappings):
            db.delete(old)
        db.flush()
        for binding in payload.preparation_options:
            db.add(ProductPreparationOption(product_id=prod.id, **binding.model_dump()))
    record_audit_log(
        db, action="PRODUCT_UPDATED", entity_type="MeatProduct", entity_id=prod.id,
        actor_user_id=user.id, actor_role=user.role, details={"fields": list(data.keys())},
    )
    db.commit()
    db.refresh(prod)
    return serialize_product(prod)


# ---------- Inventory ----------
@router.get("/inventory")
def admin_list_inventory(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Inventory).options(joinedload(Inventory.product).joinedload(MeatProduct.category))
    ).all()
    return [
        {
            "id": inv.id,
            "product_id": inv.product_id,
            "product_name": inv.product.name if inv.product else "",
            "sku": inv.product.sku if inv.product else "",
            "category_name": inv.product.category.name if inv.product and inv.product.category else "",
            "available_qty_kg": float(inv.available_qty_kg),
            "reserved_qty_kg": float(inv.reserved_qty_kg),
            "confirmed_qty_kg": float(inv.confirmed_qty_kg),
            "low_stock_threshold_kg": float(inv.low_stock_threshold_kg),
            "is_low_stock": Decimal(str(inv.available_qty_kg)) <= Decimal(str(inv.low_stock_threshold_kg)),
            "updated_at": inv.updated_at.isoformat(),
        }
        for inv in rows
    ]


@router.patch("/inventory/{product_id}")
def admin_adjust_inventory(
    product_id: int,
    payload: InventoryAdjustRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inv = db.scalars(select(Inventory).where(Inventory.product_id == product_id)).first()
    if not inv:
        raise NotFoundError("Inventory record not found for product.")
    old_avail = Decimal(str(inv.available_qty_kg))
    if payload.available_qty_kg is not None:
        inv.available_qty_kg = payload.available_qty_kg
    elif payload.delta_qty_kg is not None:
        new_qty = old_avail + payload.delta_qty_kg
        if new_qty < 0:
            raise AppError("Available stock cannot go below zero.", status_code=400)
        inv.available_qty_kg = new_qty
    if payload.low_stock_threshold_kg is not None:
        inv.low_stock_threshold_kg = payload.low_stock_threshold_kg
    inv.version += 1
    record_audit_log(
        db,
        action="INVENTORY_ADJUSTED",
        entity_type="Inventory",
        entity_id=inv.id,
        actor_user_id=user.id,
        actor_role=user.role,
        details={"old_qty": str(old_avail), "new_qty": str(inv.available_qty_kg), "reason": payload.reason},
    )
    db.commit()
    db.refresh(inv)
    return {
        "product_id": inv.product_id,
        "available_qty_kg": float(inv.available_qty_kg),
        "reserved_qty_kg": float(inv.reserved_qty_kg),
        "confirmed_qty_kg": float(inv.confirmed_qty_kg),
        "low_stock_threshold_kg": float(inv.low_stock_threshold_kg),
    }


# ---------- Pickup Locations, Zones & Slots ----------
@router.post("/pickup-locations", response_model=PickupLocationOut, status_code=201)
def admin_create_pickup_location(
    payload: PickupLocationCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    loc = PickupLocation(**payload.model_dump())
    db.add(loc)
    db.commit()
    db.refresh(loc)
    return PickupLocationOut.model_validate(loc)


@router.get("/delivery-zones", response_model=list[DeliveryZoneOut])
def admin_list_zones(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(DeliveryZone).options(joinedload(DeliveryZone.pricing_tiers))).unique().all()
    return [DeliveryZoneOut.model_validate(z) for z in rows]


@router.post("/delivery-zones", response_model=DeliveryZoneOut, status_code=201)
def admin_create_zone(
    payload: DeliveryZoneCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    zone = DeliveryZone(**payload.model_dump())
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return DeliveryZoneOut.model_validate(zone)


@router.get("/booking-slots", response_model=list[BookingSlotOut])
def admin_list_slots(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(BookingSlot).order_by(BookingSlot.slot_date.asc(), BookingSlot.start_time.asc())
    ).all()
    return [serialize_slot(s) for s in rows]


@router.post("/booking-slots", response_model=BookingSlotOut, status_code=201)
def admin_create_slot(
    payload: BookingSlotCreate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    slot = BookingSlot(**payload.model_dump())
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return serialize_slot(slot)


# ---------- Orders ----------
@router.get("/orders", response_model=list[OrderOut])
def admin_list_orders(
    status: Optional[str] = None,
    festival_id: Optional[int] = None,
    fulfillment_type: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(default=100, le=500),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(
            joinedload(Order.items).joinedload(OrderItem.preparation_detail),
            joinedload(Order.status_history),
            joinedload(Order.payments),
            joinedload(Order.delivery_assignment),
        )
        .order_by(Order.created_at.desc())
        .limit(limit)
    )
    if status:
        stmt = stmt.where(Order.status == status)
    if festival_id is not None:
        stmt = stmt.where(Order.festival_id == festival_id)
    if fulfillment_type:
        stmt = stmt.where(Order.fulfillment_type == fulfillment_type)
    if search:
        stmt = stmt.where(Order.order_number.ilike(f"%{search.strip()}%"))
    orders = db.scalars(stmt).unique().all()
    return [serialize_order(db, o) for o in orders]


@router.post("/orders/{order_id}/status", response_model=OrderOut)
def admin_update_order_status(
    order_id: int,
    payload: OrderStatusUpdateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order:
        raise NotFoundError("Order not found.")
    transition_order_status(
        db,
        order,
        payload.status,
        actor_user_id=user.id,
        actor_role=user.role,
        note=payload.note,
    )
    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


@router.post("/orders/{order_id}/refund")
def admin_refund_order(
    order_id: int,
    payload: RefundCreateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order:
        raise NotFoundError("Order not found.")
    refund = process_refund(
        db,
        order=order,
        amount=payload.amount,
        reason=payload.reason,
        admin_user_id=user.id,
        admin_role=user.role,
    )
    db.commit()
    db.refresh(refund)
    return {
        "id": refund.id,
        "order_id": refund.order_id,
        "amount": float(refund.amount),
        "status": refund.status,
        "provider_refund_id": refund.provider_refund_id,
    }


# ---------- Preparation Queue ----------
@router.get("/preparation-queue")
def prep_queue(
    user: User = Depends(require_prep_or_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(OrderPreparationDetail)
        .options(joinedload(OrderPreparationDetail.order_item).joinedload(OrderItem.order))
        .order_by(OrderPreparationDetail.id.desc())
        .limit(150)
    )
    if user.role == "STAFF_PREP":
        stmt = stmt.where(OrderPreparationDetail.assigned_staff_id == user.id)
    rows = db.scalars(stmt).all()
    out = []
    for d in rows:
        item = d.order_item
        order = item.order if item else None
        if not order or order.status in {"CANCELLED", "REJECTED", "REFUNDED"}:
            continue
        out.append(
            {
                "id": d.id,
                "order_id": order.id,
                "order_number": order.order_number,
                "order_status": order.status,
                "product_name": item.product_name,
                "quantity_kg": float(item.quantity_kg),
                "preparation_name": d.preparation_name,
                "custom_instructions": d.custom_instructions,
                "assigned_staff_id": d.assigned_staff_id,
                "prep_status": d.prep_status,
                "staff_notes": d.staff_notes,
                "fulfillment_type": order.fulfillment_type,
            }
        )
    return out


@router.patch("/preparation-queue/{detail_id}")
def update_prep_item(
    detail_id: int,
    payload: PrepAssignRequest,
    user: User = Depends(require_prep_or_admin),
    db: Session = Depends(get_db),
):
    detail = db.get(OrderPreparationDetail, detail_id)
    if not detail:
        raise NotFoundError("Preparation task not found.")
    now = datetime.now(timezone.utc)
    if payload.assigned_staff_id is not None:
        detail.assigned_staff_id = payload.assigned_staff_id
    detail.prep_status = payload.prep_status
    if payload.staff_notes is not None:
        detail.staff_notes = payload.staff_notes
    if payload.prep_status == "IN_PROGRESS" and detail.started_at is None:
        detail.started_at = now
    if payload.prep_status == "COMPLETED":
        detail.completed_at = now

    order = detail.order_item.order
    if payload.prep_status == "IN_PROGRESS" and order.status in {"PAYMENT_CONFIRMED", "BOOKING_CONFIRMED", "PREPARATION_PENDING"}:
        transition_order_status(db, order, "PREPARING", actor_user_id=user.id, actor_role=user.role, note="Butcher started preparation.")
    elif payload.prep_status == "COMPLETED":
        all_done = all(
            (it.preparation_detail and it.preparation_detail.prep_status == "COMPLETED")
            for it in order.items
        )
        if all_done and order.status == "PREPARING":
            target = "READY_FOR_PICKUP" if order.fulfillment_type == "STORE_PICKUP" else "READY_FOR_DISPATCH"
            transition_order_status(db, order, target, actor_user_id=user.id, actor_role=user.role, note="All cuts completed and quality-checked.")
    db.commit()
    return {"id": detail.id, "prep_status": detail.prep_status, "order_status": order.status}


# ---------- Delivery Queue ----------
@router.get("/deliveries")
def list_deliveries(
    user: User = Depends(require_delivery_or_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(DeliveryAssignment)
        .options(joinedload(DeliveryAssignment.order))
        .order_by(DeliveryAssignment.id.desc())
        .limit(150)
    )
    if user.role == "STAFF_DELIVERY":
        stmt = stmt.where(DeliveryAssignment.delivery_staff_id == user.id)
    rows = db.scalars(stmt).all()
    return [
        {
            "id": da.id,
            "order_id": da.order_id,
            "order_number": da.order.order_number if da.order else "",
            "order_status": da.order.status if da.order else "",
            "address_snapshot": da.order.address_snapshot if da.order else None,
            "delivery_charge": float(da.order.delivery_charge) if da.order else 0.0,
            "delivery_staff_id": da.delivery_staff_id,
            "status": da.status,
            "dispatched_at": da.dispatched_at.isoformat() if da.dispatched_at else None,
            "delivered_at": da.delivered_at.isoformat() if da.delivered_at else None,
            "proof_of_delivery_url": da.proof_of_delivery_url,
            "proof_note": da.proof_note,
            "recipient_signature_name": da.recipient_signature_name,
        }
        for da in rows
    ]


@router.patch("/deliveries/{order_id}")
def update_delivery(
    order_id: int,
    payload: DeliveryAssignRequest,
    user: User = Depends(require_delivery_or_admin),
    db: Session = Depends(get_db),
):
    da = db.scalars(select(DeliveryAssignment).where(DeliveryAssignment.order_id == order_id)).first()
    if not da:
        raise NotFoundError("Delivery assignment not found for this order.")
    now = datetime.now(timezone.utc)
    if payload.delivery_staff_id is not None:
        da.delivery_staff_id = payload.delivery_staff_id
        da.assigned_at = now
    da.status = payload.status
    if payload.proof_of_delivery_url is not None:
        da.proof_of_delivery_url = payload.proof_of_delivery_url
    if payload.proof_note is not None:
        da.proof_note = payload.proof_note
    if payload.recipient_signature_name is not None:
        da.recipient_signature_name = payload.recipient_signature_name

    order = da.order
    if payload.status == "OUT_FOR_DELIVERY":
        da.dispatched_at = now
        if order.status == "READY_FOR_DISPATCH":
            transition_order_status(db, order, "OUT_FOR_DELIVERY", actor_user_id=user.id, actor_role=user.role, note="Order dispatched for delivery.")
    elif payload.status == "DELIVERED":
        da.delivered_at = now
        if order.status in {"OUT_FOR_DELIVERY", "READY_FOR_DISPATCH"}:
            transition_order_status(
                db, order, "DELIVERED", actor_user_id=user.id, actor_role=user.role,
                note=f"Delivered ({payload.recipient_signature_name or 'Customer confirmed'}).",
                force=order.status == "READY_FOR_DISPATCH",
            )
    db.commit()
    return {"order_id": order.id, "delivery_status": da.status, "order_status": order.status}


# ---------- Staff, Settings & Audit Logs ----------
@router.get("/staff")
def list_staff(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(User).where(User.role.in_(["ADMIN", "SUPER_ADMIN", "STAFF_PREP", "STAFF_DELIVERY"]))
    ).all()
    return [
        {"id": u.id, "full_name": u.full_name, "email": u.email, "phone": u.phone, "role": u.role, "is_active": u.is_active}
        for u in rows
    ]


@router.get("/settings")
def get_settings_all(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return get_store_config(db)


@router.put("/settings/{key}")
def update_setting(
    key: str,
    payload: StoreSettingUpdate,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.scalars(select(StoreSetting).where(StoreSetting.key == key)).first()
    if not row:
        row = StoreSetting(key=key, value_json={"value": payload.value}, description=payload.description)
        db.add(row)
    else:
        row.value_json = {"value": payload.value}
        if payload.description is not None:
            row.description = payload.description
    record_audit_log(
        db, action="SETTING_UPDATED", entity_type="StoreSetting", entity_id=key,
        actor_user_id=user.id, actor_role=user.role, details={"value": payload.value},
    )
    db.commit()
    return {"key": key, "value": payload.value}


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=100, le=300),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return [
        {
            "id": a.id,
            "actor_user_id": a.actor_user_id,
            "actor_role": a.actor_role,
            "action": a.action,
            "entity_type": a.entity_type,
            "entity_id": a.entity_id,
            "details": a.details,
            "ip_address": a.ip_address,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]
