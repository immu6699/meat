from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError, NotFoundError
from app.models.catalog import (
    Festival,
    FestivalCampaign,
    MeatProduct,
    PreparationOption,
    ProductPreparationOption,
)
from app.models.operations import DeliveryZone, PickupLocation
from app.models.order import StoreSetting

TWO_PLACES = Decimal("0.01")
THREE_PLACES = Decimal("0.001")


def money(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def qty3(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(THREE_PLACES, rounding=ROUND_HALF_UP)


def get_store_config(db: Session) -> dict:
    defaults = {
        "currency_code": "INR",
        "currency_symbol": "₹",
        "store_name": "PrimeCut Reserve",
        "default_service_charge": 0.0,
        "service_charge_label": "Cold-Chain Packaging & Hygiene",
        "delivery_tax_rate_pct": 0.0,
        "tax_inclusive": False,
        "cod_enabled": True,
        "cop_enabled": True,
        "online_payment_enabled": True,
        "default_deposit_pct": 0.0,
        "email_login_enabled": True,
        "permitted_beef_regions": ["Kerala", "West Bengal", "Goa", "Tamil Nadu", "Assam", "Karnataka"],
        "support_phone": "+91-80-4000-1920",
        "support_email": "concierge@primecutreserve.com",
    }
    rows = db.scalars(select(StoreSetting)).all()
    for row in rows:
        if isinstance(row.value_json, dict) and "value" in row.value_json:
            defaults[row.key] = row.value_json["value"]
        elif row.value_json is not None:
            defaults[row.key] = row.value_json
    return defaults


@dataclass
class LineInput:
    product_id: int
    quantity_kg: Decimal
    preparation_option_id: Optional[int] = None
    custom_instructions: Optional[str] = None


@dataclass
class CalculatedLine:
    product: MeatProduct
    category_name: str
    quantity_kg: Decimal
    unit_price_per_kg: Decimal
    meat_amount: Decimal
    preparation_option: Optional[PreparationOption]
    preparation_name: str
    charge_type: str
    charge_unit_amount: Decimal
    preparation_charge: Decimal
    extra_charge: Decimal
    tax_rate_pct: Decimal
    tax_amount: Decimal
    line_total: Decimal
    custom_instructions: Optional[str]


@dataclass
class PriceBreakdown:
    currency_code: str
    currency_symbol: str
    lines: list[CalculatedLine]
    total_weight_kg: Decimal
    meat_subtotal: Decimal
    preparation_total: Decimal
    service_charge: Decimal
    delivery_charge: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    grand_total: Decimal
    deposit_required: Decimal
    delivery_zone: Optional[DeliveryZone]
    pickup_location: Optional[PickupLocation]
    campaign: Optional[FestivalCampaign]
    festival: Optional[Festival]
    estimated_delivery_text: Optional[str]
    tax_inclusive: bool


def _compute_prep_charge(
    charge_type: str,
    charge_amount: Decimal,
    quantity_kg: Decimal,
    tier_threshold_kg: Decimal,
) -> Decimal:
    charge_amount = money(charge_amount)
    if charge_amount <= Decimal("0.00"):
        return Decimal("0.00")
    if charge_type == "PER_KG":
        return money(charge_amount * quantity_kg)
    if charge_type == "TIERED":
        threshold = tier_threshold_kg if tier_threshold_kg > 0 else Decimal("2.000")
        if quantity_kg <= threshold:
            return charge_amount
        extra_tiers = int(((quantity_kg - threshold) / threshold).to_integral_value(rounding="ROUND_CEILING"))
        return money(charge_amount + (charge_amount * Decimal("0.5") * extra_tiers))
    return charge_amount


def _resolve_region_compliance(
    product: MeatProduct,
    fulfillment_type: str,
    delivery_zone: Optional[DeliveryZone],
    pickup_location: Optional[PickupLocation],
    config: dict,
) -> None:
    cat = product.category
    if not cat.requires_legal_permit:
        return
    region_state = None
    if fulfillment_type == "HOME_DELIVERY" and delivery_zone:
        region_state = delivery_zone.state
    elif fulfillment_type == "STORE_PICKUP" and pickup_location:
        region_state = pickup_location.state
    if not region_state:
        return
    allowed = [r.strip().lower() for r in (cat.permitted_regions or config.get("permitted_beef_regions", []))]
    if allowed and region_state.strip().lower() not in allowed:
        raise AppError(
            f"{cat.name} orders are not legally permitted for delivery/pickup in {region_state}.",
            status_code=400,
            code="REGION_RESTRICTED",
        )


def _match_delivery_zone(
    db: Session,
    delivery_zone_id: Optional[int],
    pincode: Optional[str],
) -> DeliveryZone:
    zone: Optional[DeliveryZone] = None
    if delivery_zone_id is not None:
        zone = db.get(DeliveryZone, delivery_zone_id)
        if not zone or not zone.is_active:
            raise AppError("Selected delivery zone is unavailable.", status_code=400, code="INVALID_ZONE")
        if pincode and zone.pincodes and pincode.strip() not in [str(p).strip() for p in zone.pincodes]:
            raise AppError(
                f"Pincode {pincode} is outside delivery zone '{zone.name}'.",
                status_code=400,
                code="OUT_OF_DELIVERY_ZONE",
            )
        return zone

    if not pincode:
        raise AppError(
            "A delivery zone or pincode is required for home delivery.",
            status_code=400,
            code="DELIVERY_ZONE_REQUIRED",
        )
    pin = pincode.strip()
    zones = db.scalars(select(DeliveryZone).where(DeliveryZone.is_active.is_(True))).all()
    for z in zones:
        pins = [str(p).strip() for p in (z.pincodes or [])]
        if pin in pins:
            return z
    for z in zones:
        pins = [str(p).strip() for p in (z.pincodes or [])]
        if any(len(p) >= 3 and pin.startswith(p) for p in pins if p.endswith("*")):
            return z
        for p in pins:
            if p.endswith("*") and pin.startswith(p[:-1]):
                return z
    raise AppError(
        f"Home delivery is currently not available for pincode {pin}. You can select Store Pickup instead.",
        status_code=400,
        code="PINCODE_NOT_SERVICEABLE",
    )


def _compute_delivery_fee(
    zone: DeliveryZone,
    subtotal: Decimal,
    total_weight_kg: Decimal,
    distance_km: Decimal,
) -> Decimal:
    if subtotal < Decimal(str(zone.min_order_amount)):
        raise AppError(
            f"Minimum order for delivery to {zone.name} is ₹{money(zone.min_order_amount)}.",
            status_code=400,
            code="BELOW_MIN_DELIVERY_ORDER",
        )
    if zone.free_delivery_above is not None and subtotal >= Decimal(str(zone.free_delivery_above)):
        return Decimal("0.00")

    fee = money(zone.base_fee)
    extra_weight_fee = Decimal("0.00")
    for tier in zone.pricing_tiers:
        if Decimal(str(tier.min_distance_km)) <= distance_km <= Decimal(str(tier.max_distance_km)):
            fee = money(tier.fee)
            threshold = Decimal(str(tier.weight_threshold_kg))
            if total_weight_kg > threshold and Decimal(str(tier.per_extra_kg_fee)) > 0:
                extra_kg = (total_weight_kg - threshold).to_integral_value(rounding="ROUND_CEILING")
                extra_weight_fee = money(extra_kg * Decimal(str(tier.per_extra_kg_fee)))
            break
    return money(fee + extra_weight_fee)


def calculate_order_pricing(
    db: Session,
    *,
    items: list[LineInput],
    fulfillment_type: str,
    festival_id: Optional[int] = None,
    pickup_location_id: Optional[int] = None,
    delivery_zone_id: Optional[int] = None,
    pincode: Optional[str] = None,
    distance_km: Decimal = Decimal("3.0"),
    promo_code: Optional[str] = None,
) -> PriceBreakdown:
    if not items:
        raise AppError("Add at least one meat product to calculate pricing.", status_code=400, code="EMPTY_CART")
    if fulfillment_type not in {"STORE_PICKUP", "HOME_DELIVERY"}:
        raise AppError("Fulfillment type must be STORE_PICKUP or HOME_DELIVERY.", status_code=400)

    config = get_store_config(db)
    tax_inclusive = bool(config.get("tax_inclusive", False))

    festival: Optional[Festival] = None
    if festival_id is not None:
        festival = db.get(Festival, festival_id)
        if not festival or not festival.is_active:
            raise NotFoundError("Selected festival campaign is not available.")

    pickup_location: Optional[PickupLocation] = None
    delivery_zone: Optional[DeliveryZone] = None
    if fulfillment_type == "STORE_PICKUP":
        if pickup_location_id is not None:
            pickup_location = db.get(PickupLocation, pickup_location_id)
            if not pickup_location or not pickup_location.is_active:
                raise AppError("Selected pickup location is unavailable.", status_code=400)
        else:
            pickup_location = db.scalars(
                select(PickupLocation).where(PickupLocation.is_active.is_(True)).limit(1)
            ).first()
    else:
        delivery_zone = _match_delivery_zone(db, delivery_zone_id, pincode)

    calculated_lines: list[CalculatedLine] = []
    meat_subtotal = Decimal("0.00")
    preparation_total = Decimal("0.00")
    item_extra_total = Decimal("0.00")
    total_weight = Decimal("0.000")

    for line in items:
        qty = qty3(line.quantity_kg)
        product = db.get(MeatProduct, line.product_id)
        if not product or not product.is_active or not product.is_available:
            raise AppError(f"Product ID {line.product_id} is currently unavailable.", status_code=400, code="PRODUCT_UNAVAILABLE")
        if qty < Decimal(str(product.min_qty_kg)):
            raise AppError(
                f"Minimum booking quantity for {product.name} is {product.min_qty_kg} kg.",
                status_code=400,
                code="QTY_BELOW_MIN",
            )
        if qty > Decimal(str(product.max_qty_kg)):
            raise AppError(
                f"Maximum booking quantity for {product.name} is {product.max_qty_kg} kg.",
                status_code=400,
                code="QTY_ABOVE_MAX",
            )
        if product.inventory and Decimal(str(product.inventory.available_qty_kg)) < qty:
            raise AppError(
                f"Only {product.inventory.available_qty_kg} kg of {product.name} is currently available.",
                status_code=409,
                code="INSUFFICIENT_STOCK",
            )

        _resolve_region_compliance(product, fulfillment_type, delivery_zone, pickup_location, config)

        prep_option: Optional[PreparationOption] = None
        prep_name = "Standard Cleaned Cut"
        charge_type = "FLAT"
        charge_unit = Decimal("0.00")
        prep_charge = Decimal("0.00")

        if line.preparation_option_id is not None:
            prep_option = db.get(PreparationOption, line.preparation_option_id)
            if not prep_option or not prep_option.is_active:
                raise AppError("Selected preparation option is invalid.", status_code=400)
            mapping = db.scalars(
                select(ProductPreparationOption).where(
                    ProductPreparationOption.product_id == product.id,
                    ProductPreparationOption.preparation_option_id == prep_option.id,
                    ProductPreparationOption.is_active.is_(True),
                )
            ).first()
            if not mapping and product.prep_mappings:
                raise AppError(
                    f"Preparation '{prep_option.name}' is not available for {product.name}.",
                    status_code=400,
                    code="INVALID_PREPARATION",
                )
            prep_name = prep_option.name
            charge_type = (mapping.override_charge_type if mapping and mapping.override_charge_type else prep_option.charge_type)
            charge_unit = (
                Decimal(str(mapping.override_charge_amount))
                if mapping and mapping.override_charge_amount is not None
                else Decimal(str(prep_option.charge_amount))
            )
            prep_charge = _compute_prep_charge(
                charge_type,
                charge_unit,
                qty,
                Decimal(str(prep_option.tier_threshold_kg)),
            )

        unit_price = money(product.price_per_kg)
        meat_amt = money(unit_price * qty)
        extra_amt = money(product.extra_charge_per_order)
        tax_rate = Decimal(str(product.tax_rate_pct))

        meat_subtotal += meat_amt
        preparation_total += prep_charge
        item_extra_total += extra_amt
        total_weight += qty

        calculated_lines.append(
            CalculatedLine(
                product=product,
                category_name=product.category.name,
                quantity_kg=qty,
                unit_price_per_kg=unit_price,
                meat_amount=meat_amt,
                preparation_option=prep_option,
                preparation_name=prep_name,
                charge_type=charge_type,
                charge_unit_amount=money(charge_unit),
                preparation_charge=prep_charge,
                extra_charge=extra_amt,
                tax_rate_pct=tax_rate,
                tax_amount=Decimal("0.00"),
                line_total=Decimal("0.00"),
                custom_instructions=(line.custom_instructions or "").strip() or None,
            )
        )

    service_charge = money(Decimal(str(config.get("default_service_charge", 0))) + item_extra_total)

    delivery_charge = Decimal("0.00")
    estimated_delivery_text = None
    if fulfillment_type == "HOME_DELIVERY" and delivery_zone is not None:
        delivery_charge = _compute_delivery_fee(
            delivery_zone, meat_subtotal, total_weight, Decimal(str(distance_km))
        )
        estimated_delivery_text = delivery_zone.estimated_delivery_text
    elif pickup_location is not None:
        estimated_delivery_text = f"Ready for pickup at {pickup_location.name} ({pickup_location.opening_hours})"

    campaign: Optional[FestivalCampaign] = None
    discount_amount = Decimal("0.00")
    if promo_code:
        code = promo_code.strip().upper()
        campaign = db.scalars(
            select(FestivalCampaign).where(
                FestivalCampaign.promo_code == code,
                FestivalCampaign.is_active.is_(True),
            )
        ).first()
        if not campaign:
            raise AppError(f"Promo code '{code}' is invalid or expired.", status_code=400, code="INVALID_PROMO")
        now = datetime.now(timezone.utc)
        starts = campaign.starts_at if campaign.starts_at.tzinfo else campaign.starts_at.replace(tzinfo=timezone.utc)
        ends = campaign.ends_at if campaign.ends_at.tzinfo else campaign.ends_at.replace(tzinfo=timezone.utc)
        if not (starts <= now <= ends):
            raise AppError(f"Promo code '{code}' is outside its active campaign window.", status_code=400, code="PROMO_EXPIRED")
        if festival_id is not None and campaign.festival_id != festival_id:
            raise AppError(f"Promo code '{code}' applies to a different festival.", status_code=400, code="PROMO_MISMATCH")
        if campaign.usage_limit is not None and campaign.used_count >= campaign.usage_limit:
            raise AppError(f"Promo code '{code}' has reached its usage limit.", status_code=400, code="PROMO_EXHAUSTED")
        if meat_subtotal < Decimal(str(campaign.min_order_amount)):
            raise AppError(
                f"Minimum meat order for promo '{code}' is ₹{money(campaign.min_order_amount)}.",
                status_code=400,
                code="PROMO_MIN_NOT_MET",
            )
        if campaign.discount_type == "PERCENT":
            discount_amount = money(meat_subtotal * Decimal(str(campaign.discount_value)) / Decimal("100"))
        else:
            discount_amount = money(campaign.discount_value)
        if campaign.max_discount_amount is not None:
            discount_amount = min(discount_amount, money(campaign.max_discount_amount))
        discount_amount = min(discount_amount, meat_subtotal)

    total_tax = Decimal("0.00")
    remaining_discount = discount_amount
    for idx, cl in enumerate(calculated_lines):
        # Allocate discount proportionally across meat subtotals
        if discount_amount > 0 and meat_subtotal > 0:
            if idx == len(calculated_lines) - 1:
                line_discount = remaining_discount
            else:
                line_discount = money(discount_amount * (cl.meat_amount / meat_subtotal))
                remaining_discount -= line_discount
        else:
            line_discount = Decimal("0.00")

        taxable = max(Decimal("0.00"), cl.meat_amount - line_discount) + cl.preparation_charge + cl.extra_charge
        if cl.tax_rate_pct > 0:
            if tax_inclusive:
                cl.tax_amount = money(taxable - (taxable / (Decimal("1") + cl.tax_rate_pct / Decimal("100"))))
                cl.line_total = money(taxable)
            else:
                cl.tax_amount = money(taxable * cl.tax_rate_pct / Decimal("100"))
                cl.line_total = money(taxable + cl.tax_amount)
        else:
            cl.tax_amount = Decimal("0.00")
            cl.line_total = money(taxable)
        total_tax += cl.tax_amount

    delivery_tax_pct = Decimal(str(config.get("delivery_tax_rate_pct", 0)))
    if delivery_tax_pct > 0 and delivery_charge > 0:
        if tax_inclusive:
            delivery_tax = money(
                delivery_charge - (delivery_charge / (Decimal("1") + delivery_tax_pct / Decimal("100")))
            )
            total_tax += delivery_tax
        else:
            delivery_tax = money(delivery_charge * delivery_tax_pct / Decimal("100"))
            total_tax += delivery_tax

    if tax_inclusive:
        grand_total = money(meat_subtotal - discount_amount + preparation_total + service_charge + delivery_charge)
    else:
        grand_total = money(
            meat_subtotal - discount_amount + preparation_total + service_charge + delivery_charge + total_tax
        )

    deposit_pct = Decimal(str(config.get("default_deposit_pct", 0)))
    if festival and festival.deposit_required_pct is not None:
        deposit_pct = Decimal(str(festival.deposit_required_pct))
    if deposit_pct > 0:
        deposit_required = money(grand_total * deposit_pct / Decimal("100"))
    else:
        deposit_required = grand_total

    return PriceBreakdown(
        currency_code=str(config.get("currency_code", "INR")),
        currency_symbol=str(config.get("currency_symbol", "₹")),
        lines=calculated_lines,
        total_weight_kg=qty3(total_weight),
        meat_subtotal=money(meat_subtotal),
        preparation_total=money(preparation_total),
        service_charge=money(service_charge),
        delivery_charge=money(delivery_charge),
        discount_amount=money(discount_amount),
        tax_amount=money(total_tax),
        grand_total=money(grand_total),
        deposit_required=money(deposit_required),
        delivery_zone=delivery_zone,
        pickup_location=pickup_location,
        campaign=campaign,
        festival=festival,
        estimated_delivery_text=estimated_delivery_text,
        tax_inclusive=tax_inclusive,
    )
