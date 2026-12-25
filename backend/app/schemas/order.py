from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CartItemInput(BaseModel):
    product_id: int
    quantity_kg: Decimal = Field(..., gt=0, le=500)
    preparation_option_id: Optional[int] = None
    custom_instructions: Optional[str] = Field(default=None, max_length=400)


class PriceCalcRequest(BaseModel):
    items: list[CartItemInput] = Field(..., min_length=1)
    fulfillment_type: str = Field(..., pattern="^(STORE_PICKUP|HOME_DELIVERY)$")
    festival_id: Optional[int] = None
    pickup_location_id: Optional[int] = None
    delivery_zone_id: Optional[int] = None
    pincode: Optional[str] = None
    distance_km: Decimal = Field(default=Decimal("3.0"), ge=0, le=100)
    promo_code: Optional[str] = None


class PriceLineOut(BaseModel):
    product_id: int
    product_name: str
    category_name: str
    quantity_kg: Decimal
    unit_price_per_kg: Decimal
    meat_amount: Decimal
    preparation_option_id: Optional[int] = None
    preparation_name: str
    charge_type: str
    charge_unit_amount: Decimal
    preparation_charge: Decimal
    extra_charge: Decimal
    tax_rate_pct: Decimal
    tax_amount: Decimal
    line_total: Decimal
    custom_instructions: Optional[str] = None


class PriceCalcResponse(BaseModel):
    currency_code: str
    currency_symbol: str
    lines: list[PriceLineOut]
    total_weight_kg: Decimal
    meat_subtotal: Decimal
    preparation_total: Decimal
    service_charge: Decimal
    delivery_charge: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    grand_total: Decimal
    deposit_required: Decimal
    tax_inclusive: bool
    delivery_zone_id: Optional[int] = None
    delivery_zone_name: Optional[str] = None
    pickup_location_id: Optional[int] = None
    pickup_location_name: Optional[str] = None
    estimated_delivery_text: Optional[str] = None
    applied_promo_code: Optional[str] = None


class OrderCreateRequest(PriceCalcRequest):
    slot_id: int
    address_id: Optional[int] = None
    payment_method: str = Field(
        default="ONLINE", pattern="^(ONLINE|CASH_ON_PICKUP|CASH_ON_DELIVERY)$"
    )
    customer_notes: Optional[str] = Field(default=None, max_length=500)
    idempotency_key: Optional[str] = Field(default=None, max_length=80)


class OrderCancelRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=300)


class OrderStatusUpdateRequest(BaseModel):
    status: str
    note: Optional[str] = Field(default=None, max_length=400)


class PrepDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_item_id: int
    preparation_option_id: Optional[int] = None
    preparation_name: str
    custom_instructions: Optional[str] = None
    charge_type: str
    charge_amount: Decimal
    assigned_staff_id: Optional[int] = None
    prep_status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    staff_notes: Optional[str] = None


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    product_name: str
    category_name: str
    unit_price_per_kg: Decimal
    quantity_kg: Decimal
    fulfilled_qty_kg: Optional[Decimal] = None
    meat_amount: Decimal
    preparation_charge: Decimal
    extra_charge: Decimal
    tax_rate_pct: Decimal
    tax_amount: Decimal
    line_total: Decimal
    preparation_detail: Optional[PrepDetailOut] = None


class OrderStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_status: Optional[str] = None
    to_status: str
    changed_by_user_id: Optional[int] = None
    changed_by_role: Optional[str] = None
    note: Optional[str] = None
    created_at: datetime


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    provider: str
    provider_order_id: Optional[str] = None
    provider_payment_id: Optional[str] = None
    amount: Decimal
    currency: str
    payment_kind: str
    status: str
    signature_verified: bool
    failure_reason: Optional[str] = None
    meta_json: dict = {}
    created_at: datetime


class DeliveryAssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    delivery_staff_id: Optional[int] = None
    status: str
    assigned_at: Optional[datetime] = None
    dispatched_at: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    proof_of_delivery_url: Optional[str] = None
    proof_note: Optional[str] = None
    recipient_signature_name: Optional[str] = None


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    user_id: int
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    festival_id: Optional[int] = None
    festival_name: Optional[str] = None
    slot_id: Optional[int] = None
    slot_label: Optional[str] = None
    slot_date: Optional[str] = None
    fulfillment_type: str
    pickup_location_id: Optional[int] = None
    pickup_location_name: Optional[str] = None
    delivery_zone_id: Optional[int] = None
    delivery_zone_name: Optional[str] = None
    address_snapshot: Optional[dict] = None
    promo_code: Optional[str] = None
    status: str
    payment_method: str
    payment_status: str
    total_weight_kg: Decimal
    meat_subtotal: Decimal
    preparation_total: Decimal
    service_charge: Decimal
    delivery_charge: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    grand_total: Decimal
    deposit_required: Decimal
    amount_paid: Decimal
    customer_notes: Optional[str] = None
    cancellation_reason: Optional[str] = None
    confirmed_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    items: list[OrderItemOut] = []
    status_history: list[OrderStatusHistoryOut] = []
    payments: list[PaymentOut] = []
    delivery_assignment: Optional[DeliveryAssignmentOut] = None


class PaymentIntentRequest(BaseModel):
    order_id: int
    payment_kind: str = Field(default="FULL", pattern="^(FULL|DEPOSIT|BALANCE)$")
    idempotency_key: Optional[str] = None


class PaymentVerifyRequest(BaseModel):
    provider_order_id: str
    provider_payment_id: str
    signature: str


class RefundCreateRequest(BaseModel):
    amount: Decimal = Field(..., gt=0)
    reason: str = Field(..., min_length=3, max_length=300)


class PrepAssignRequest(BaseModel):
    assigned_staff_id: Optional[int] = None
    prep_status: str = Field(..., pattern="^(PENDING|ASSIGNED|IN_PROGRESS|COMPLETED)$")
    staff_notes: Optional[str] = None


class DeliveryAssignRequest(BaseModel):
    delivery_staff_id: Optional[int] = None
    status: str = Field(
        default="ASSIGNED",
        pattern="^(UNASSIGNED|ASSIGNED|PICKED_UP|OUT_FOR_DELIVERY|DELIVERED|FAILED)$",
    )
    proof_of_delivery_url: Optional[str] = None
    proof_note: Optional[str] = None
    recipient_signature_name: Optional[str] = None


class StoreSettingUpdate(BaseModel):
    value: dict | list | str | int | float | bool
    description: Optional[str] = None
