from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.serializers import serialize_festival, serialize_product, serialize_slot
from app.core.exceptions import NotFoundError
from app.db.session import get_db
from app.models.catalog import (
    Festival,
    MeatCategory,
    MeatProduct,
    PreparationOption,
    ProductPreparationOption,
)
from app.models.operations import BookingSlot, DeliveryZone, PickupLocation
from app.schemas.catalog import (
    BookingSlotOut,
    CategoryOut,
    DeliveryZoneOut,
    FestivalOut,
    PickupLocationOut,
    PrepOptionOut,
    ProductOut,
)
from app.services.pricing import get_store_config

router = APIRouter(prefix="/catalog", tags=["Catalog & Availability"])


@router.get("/settings/public")
def public_settings(db: Session = Depends(get_db)):
    cfg = get_store_config(db)
    return {
        "currency_code": cfg["currency_code"],
        "currency_symbol": cfg["currency_symbol"],
        "store_name": cfg["store_name"],
        "service_charge_label": cfg["service_charge_label"],
        "default_service_charge": cfg["default_service_charge"],
        "tax_inclusive": cfg["tax_inclusive"],
        "cod_enabled": cfg["cod_enabled"],
        "cop_enabled": cfg["cop_enabled"],
        "online_payment_enabled": cfg["online_payment_enabled"],
        "default_deposit_pct": cfg["default_deposit_pct"],
        "email_login_enabled": cfg["email_login_enabled"],
        "support_phone": cfg["support_phone"],
        "support_email": cfg["support_email"],
    }


@router.get("/festivals", response_model=list[FestivalOut])
def list_festivals(
    featured_only: bool = False,
    db: Session = Depends(get_db),
):
    stmt = (
        select(Festival)
        .options(joinedload(Festival.campaigns))
        .where(Festival.is_active.is_(True))
        .order_by(Festival.is_featured.desc(), Festival.event_date.asc())
    )
    if featured_only:
        stmt = stmt.where(Festival.is_featured.is_(True))
    festivals = db.scalars(stmt).unique().all()
    return [serialize_festival(f) for f in festivals]


@router.get("/festivals/{slug_or_id}", response_model=FestivalOut)
def get_festival(slug_or_id: str, db: Session = Depends(get_db)):
    stmt = select(Festival).options(joinedload(Festival.campaigns))
    if slug_or_id.isdigit():
        fest = db.scalars(stmt.where(Festival.id == int(slug_or_id))).unique().first()
    else:
        fest = db.scalars(stmt.where(Festival.slug == slug_or_id)).unique().first()
    if not fest:
        raise NotFoundError("Festival not found.")
    return serialize_festival(fest)


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(MeatCategory)
        .where(MeatCategory.is_active.is_(True))
        .order_by(MeatCategory.display_order.asc(), MeatCategory.name.asc())
    ).all()
    return [CategoryOut.model_validate(c) for c in rows]


@router.get("/products", response_model=list[ProductOut])
def list_products(
    category: Optional[str] = None,
    search: Optional[str] = None,
    festival_special: Optional[bool] = None,
    available_only: bool = False,
    db: Session = Depends(get_db),
):
    stmt = (
        select(MeatProduct)
        .options(
            joinedload(MeatProduct.category),
            joinedload(MeatProduct.images),
            joinedload(MeatProduct.inventory),
            joinedload(MeatProduct.prep_mappings).joinedload(ProductPreparationOption.preparation_option),
        )
        .where(MeatProduct.is_active.is_(True))
        .order_by(MeatProduct.is_festival_special.desc(), MeatProduct.name.asc())
    )
    if category:
        if category.isdigit():
            stmt = stmt.where(MeatProduct.category_id == int(category))
        else:
            stmt = stmt.join(MeatCategory).where(MeatCategory.slug == category.lower())
    if festival_special is not None:
        stmt = stmt.where(MeatProduct.is_festival_special.is_(festival_special))
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                MeatProduct.name.ilike(like),
                MeatProduct.short_description.ilike(like),
                MeatProduct.description.ilike(like),
            )
        )
    products = db.scalars(stmt).unique().all()
    out = [serialize_product(p) for p in products]
    if available_only:
        out = [p for p in out if p.is_available]
    return out


@router.get("/products/{slug_or_id}", response_model=ProductOut)
def get_product(slug_or_id: str, db: Session = Depends(get_db)):
    stmt = (
        select(MeatProduct)
        .options(
            joinedload(MeatProduct.category),
            joinedload(MeatProduct.images),
            joinedload(MeatProduct.inventory),
            joinedload(MeatProduct.prep_mappings).joinedload(ProductPreparationOption.preparation_option),
        )
        .where(MeatProduct.is_active.is_(True))
    )
    if slug_or_id.isdigit():
        prod = db.scalars(stmt.where(MeatProduct.id == int(slug_or_id))).unique().first()
    else:
        prod = db.scalars(stmt.where(MeatProduct.slug == slug_or_id)).unique().first()
    if not prod:
        raise NotFoundError("Product not found.")
    return serialize_product(prod)


@router.get("/preparation-options", response_model=list[PrepOptionOut])
def list_prep_options(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(PreparationOption)
        .where(PreparationOption.is_active.is_(True))
        .order_by(PreparationOption.display_order.asc(), PreparationOption.name.asc())
    ).all()
    return [PrepOptionOut.model_validate(o) for o in rows]


@router.get("/pickup-locations", response_model=list[PickupLocationOut])
def list_pickup_locations(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(PickupLocation).where(PickupLocation.is_active.is_(True)).order_by(PickupLocation.name.asc())
    ).all()
    return [PickupLocationOut.model_validate(p) for p in rows]


@router.get("/delivery-zones", response_model=list[DeliveryZoneOut])
def list_delivery_zones(
    pincode: Optional[str] = None,
    db: Session = Depends(get_db),
):
    zones = db.scalars(
        select(DeliveryZone)
        .options(joinedload(DeliveryZone.pricing_tiers))
        .where(DeliveryZone.is_active.is_(True))
        .order_by(DeliveryZone.name.asc())
    ).unique().all()
    if pincode:
        pin = pincode.strip()
        zones = [
            z for z in zones
            if pin in [str(p).strip() for p in (z.pincodes or [])]
            or any(str(p).endswith("*") and pin.startswith(str(p)[:-1]) for p in (z.pincodes or []))
        ]
    return [DeliveryZoneOut.model_validate(z) for z in zones]


@router.get("/booking-slots", response_model=list[BookingSlotOut])
def list_booking_slots(
    festival_id: Optional[int] = None,
    slot_date: Optional[date] = None,
    fulfillment_type: Optional[str] = Query(default=None, pattern="^(STORE_PICKUP|HOME_DELIVERY)$"),
    pickup_location_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    stmt = select(BookingSlot).where(BookingSlot.is_active.is_(True))
    if festival_id is not None:
        stmt = stmt.where(or_(BookingSlot.festival_id == festival_id, BookingSlot.festival_id.is_(None)))
    if slot_date is not None:
        stmt = stmt.where(BookingSlot.slot_date == slot_date)
    else:
        stmt = stmt.where(BookingSlot.slot_date >= date.today())
    if fulfillment_type == "STORE_PICKUP":
        stmt = stmt.where(BookingSlot.fulfillment_mode.in_(["PICKUP", "BOTH"]))
    elif fulfillment_type == "HOME_DELIVERY":
        stmt = stmt.where(BookingSlot.fulfillment_mode.in_(["DELIVERY", "BOTH"]))
    if pickup_location_id is not None:
        stmt = stmt.where(
            or_(
                BookingSlot.pickup_location_id == pickup_location_id,
                BookingSlot.pickup_location_id.is_(None),
            )
        )
    stmt = stmt.order_by(BookingSlot.slot_date.asc(), BookingSlot.start_time.asc())
    rows = db.scalars(stmt).all()
    return [serialize_slot(s) for s in rows]
