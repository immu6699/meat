from datetime import date, datetime, time
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class FestivalCampaignOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    festival_id: int
    title: str
    subtitle: Optional[str] = None
    promo_code: Optional[str] = None
    discount_type: str
    discount_value: Decimal
    max_discount_amount: Optional[Decimal] = None
    min_order_amount: Decimal
    starts_at: datetime
    ends_at: datetime
    usage_limit: Optional[int] = None
    used_count: int
    is_active: bool


class FestivalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    occasion_type: str
    description: Optional[str] = None
    banner_image_url: Optional[str] = None
    event_date: date
    booking_start_date: date
    booking_end_date: date
    cutoff_datetime: datetime
    max_orders: int
    booked_orders: int
    deposit_required_pct: Optional[Decimal] = None
    is_featured: bool
    is_active: bool
    campaigns: list[FestivalCampaignOut] = []
    remaining_orders: int = 0
    is_booking_open: bool = True


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: Optional[str] = None
    image_url: Optional[str] = None
    requires_legal_permit: bool
    permitted_regions: list[str]
    display_order: int
    is_active: bool


class PrepOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    description: Optional[str] = None
    charge_type: str
    charge_amount: Decimal
    tier_threshold_kg: Decimal
    allows_custom_instructions: bool
    prep_time_minutes: int
    is_default: bool = False


class ProductImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    image_url: str
    alt_text: Optional[str] = None
    is_primary: bool
    display_order: int


class InventoryBrief(BaseModel):
    available_qty_kg: Decimal
    reserved_qty_kg: Decimal
    confirmed_qty_kg: Decimal
    low_stock_threshold_kg: Decimal
    is_low_stock: bool


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category_name: str
    category_slug: str
    name: str
    slug: str
    sku: str
    short_description: Optional[str] = None
    description: Optional[str] = None
    origin_label: Optional[str] = None
    price_per_kg: Decimal
    min_qty_kg: Decimal
    max_qty_kg: Decimal
    step_qty_kg: Decimal
    tax_rate_pct: Decimal
    extra_charge_per_order: Decimal
    is_festival_special: bool
    is_available: bool
    is_active: bool
    requires_legal_permit: bool = False
    permitted_regions: list[str] = []
    available_qty_kg: Decimal = Decimal("0.000")
    is_low_stock: bool = False
    primary_image_url: Optional[str] = None
    images: list[ProductImageOut] = []
    preparation_options: list[PrepOptionOut] = []


class PickupLocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    address_line: str
    city: str
    state: str
    pincode: str
    phone: str
    opening_hours: str
    pickup_instructions: Optional[str] = None
    is_active: bool


class DeliveryPricingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    min_distance_km: Decimal
    max_distance_km: Decimal
    fee: Decimal
    per_extra_kg_fee: Decimal
    weight_threshold_kg: Decimal


class DeliveryZoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    city: str
    state: str
    pincodes: list[str]
    base_fee: Decimal
    free_delivery_above: Optional[Decimal] = None
    min_order_amount: Decimal
    estimated_delivery_text: str
    max_distance_km: Decimal
    is_active: bool
    pricing_tiers: list[DeliveryPricingOut] = []


class BookingSlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    festival_id: Optional[int] = None
    pickup_location_id: Optional[int] = None
    slot_date: date
    start_time: time
    end_time: time
    label: str
    fulfillment_mode: str
    max_orders: int
    booked_orders: int
    max_prep_capacity_kg: Decimal
    booked_prep_capacity_kg: Decimal
    remaining_orders: int = 0
    remaining_capacity_kg: Decimal = Decimal("0.000")
    is_available: bool = True
    is_active: bool


# Admin write schemas
class FestivalCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=2, max_length=140)
    occasion_type: str = Field(default="FESTIVAL", pattern="^(FESTIVAL|CELEBRATION|FAMILY_EVENT)$")
    description: Optional[str] = None
    banner_image_url: Optional[str] = None
    event_date: date
    booking_start_date: date
    booking_end_date: date
    cutoff_datetime: datetime
    max_orders: int = Field(default=500, ge=1)
    deposit_required_pct: Optional[Decimal] = Field(default=None, ge=0, le=100)
    is_featured: bool = False
    is_active: bool = True


class FestivalCampaignCreate(BaseModel):
    festival_id: int
    title: str = Field(..., min_length=2, max_length=160)
    subtitle: Optional[str] = None
    promo_code: Optional[str] = None
    discount_type: str = Field(default="PERCENT", pattern="^(PERCENT|FIXED)$")
    discount_value: Decimal = Field(default=Decimal("0.00"), ge=0)
    max_discount_amount: Optional[Decimal] = Field(default=None, ge=0)
    min_order_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    starts_at: datetime
    ends_at: datetime
    usage_limit: Optional[int] = Field(default=None, ge=1)
    is_active: bool = True


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    slug: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = None
    image_url: Optional[str] = None
    requires_legal_permit: bool = False
    permitted_regions: list[str] = []
    display_order: int = 0
    is_active: bool = True


class PrepOptionCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    code: str = Field(..., min_length=2, max_length=40)
    description: Optional[str] = None
    charge_type: str = Field(default="FLAT", pattern="^(FLAT|PER_KG|TIERED)$")
    charge_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    tier_threshold_kg: Decimal = Field(default=Decimal("2.000"), gt=0)
    allows_custom_instructions: bool = False
    prep_time_minutes: int = Field(default=20, ge=1)
    display_order: int = 0
    is_active: bool = True


class ProductPrepBinding(BaseModel):
    preparation_option_id: int
    override_charge_type: Optional[str] = None
    override_charge_amount: Optional[Decimal] = None
    is_default: bool = False


class ProductCreate(BaseModel):
    category_id: int
    name: str = Field(..., min_length=2, max_length=140)
    slug: str = Field(..., min_length=2, max_length=160)
    sku: str = Field(..., min_length=2, max_length=60)
    short_description: Optional[str] = None
    description: Optional[str] = None
    origin_label: Optional[str] = None
    price_per_kg: Decimal = Field(..., gt=0)
    min_qty_kg: Decimal = Field(default=Decimal("0.500"), gt=0)
    max_qty_kg: Decimal = Field(default=Decimal("25.000"), gt=0)
    step_qty_kg: Decimal = Field(default=Decimal("0.250"), gt=0)
    tax_rate_pct: Decimal = Field(default=Decimal("0.00"), ge=0, le=50)
    extra_charge_per_order: Decimal = Field(default=Decimal("0.00"), ge=0)
    is_festival_special: bool = False
    is_available: bool = True
    is_active: bool = True
    initial_stock_kg: Decimal = Field(default=Decimal("50.000"), ge=0)
    low_stock_threshold_kg: Decimal = Field(default=Decimal("10.000"), ge=0)
    image_url: Optional[str] = None
    preparation_options: list[ProductPrepBinding] = []


class ProductUpdate(BaseModel):
    category_id: Optional[int] = None
    name: Optional[str] = None
    short_description: Optional[str] = None
    description: Optional[str] = None
    origin_label: Optional[str] = None
    price_per_kg: Optional[Decimal] = Field(default=None, gt=0)
    min_qty_kg: Optional[Decimal] = Field(default=None, gt=0)
    max_qty_kg: Optional[Decimal] = Field(default=None, gt=0)
    step_qty_kg: Optional[Decimal] = Field(default=None, gt=0)
    tax_rate_pct: Optional[Decimal] = Field(default=None, ge=0, le=50)
    extra_charge_per_order: Optional[Decimal] = Field(default=None, ge=0)
    is_festival_special: Optional[bool] = None
    is_available: Optional[bool] = None
    is_active: Optional[bool] = None
    image_url: Optional[str] = None
    preparation_options: Optional[list[ProductPrepBinding]] = None


class InventoryAdjustRequest(BaseModel):
    available_qty_kg: Optional[Decimal] = Field(default=None, ge=0)
    delta_qty_kg: Optional[Decimal] = None
    low_stock_threshold_kg: Optional[Decimal] = Field(default=None, ge=0)
    reason: str = Field(default="Stock adjustment", max_length=240)


class DeliveryZoneCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: str = Field(..., min_length=2, max_length=40)
    city: str
    state: str
    pincodes: list[str]
    base_fee: Decimal = Field(default=Decimal("0.00"), ge=0)
    free_delivery_above: Optional[Decimal] = Field(default=None, ge=0)
    min_order_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    estimated_delivery_text: str = "Delivered within your selected slot"
    max_distance_km: Decimal = Field(default=Decimal("15.00"), gt=0)
    is_active: bool = True


class PickupLocationCreate(BaseModel):
    name: str
    code: str
    address_line: str
    city: str
    state: str
    pincode: str
    phone: str
    opening_hours: str = "06:00 - 21:00"
    pickup_instructions: Optional[str] = None
    is_active: bool = True


class BookingSlotCreate(BaseModel):
    festival_id: Optional[int] = None
    pickup_location_id: Optional[int] = None
    slot_date: date
    start_time: time
    end_time: time
    label: str
    fulfillment_mode: str = Field(default="BOTH", pattern="^(PICKUP|DELIVERY|BOTH)$")
    max_orders: int = Field(default=40, ge=1)
    max_prep_capacity_kg: Decimal = Field(default=Decimal("200.000"), gt=0)
    is_active: bool = True
