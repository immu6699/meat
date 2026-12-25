from datetime import date, datetime, time
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class PickupLocation(Base, TimestampMixin):
    __tablename__ = "pickup_locations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    address_line: Mapped[str] = mapped_column(String(280), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    pincode: Mapped[str] = mapped_column(String(16), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    opening_hours: Mapped[str] = mapped_column(String(120), default="06:00 - 21:00", nullable=False)
    pickup_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class DeliveryZone(Base, TimestampMixin):
    __tablename__ = "delivery_zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    pincodes: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    base_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    free_delivery_above: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    min_order_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    estimated_delivery_text: Mapped[str] = mapped_column(
        String(120), default="Delivered within your selected slot", nullable=False
    )
    max_distance_km: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("15.00"), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    pricing_tiers: Mapped[list["DeliveryPricing"]] = relationship(
        back_populates="zone", cascade="all, delete-orphan", order_by="DeliveryPricing.min_distance_km"
    )


class DeliveryPricing(Base, TimestampMixin):
    __tablename__ = "delivery_pricing"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    zone_id: Mapped[int] = mapped_column(
        ForeignKey("delivery_zones.id", ondelete="CASCADE"), nullable=False, index=True
    )
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    min_distance_km: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("0.00"), nullable=False)
    max_distance_km: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    per_extra_kg_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    weight_threshold_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), default=Decimal("5.000"), nullable=False)

    zone: Mapped["DeliveryZone"] = relationship(back_populates="pricing_tiers")


class BookingSlot(Base, TimestampMixin):
    __tablename__ = "booking_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    festival_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("festivals.id", ondelete="SET NULL"), nullable=True, index=True
    )
    pickup_location_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("pickup_locations.id", ondelete="SET NULL"), nullable=True, index=True
    )
    slot_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    fulfillment_mode: Mapped[str] = mapped_column(
        String(20), default="BOTH", nullable=False
    )  # PICKUP | DELIVERY | BOTH
    max_orders: Mapped[int] = mapped_column(Integer, default=40, nullable=False)
    booked_orders: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_prep_capacity_kg: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), default=Decimal("200.000"), nullable=False
    )
    booked_prep_capacity_kg: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), default=Decimal("0.000"), nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    __table_args__ = (
        CheckConstraint("booked_orders <= max_orders", name="ck_slot_orders_capacity"),
        CheckConstraint("booked_prep_capacity_kg <= max_prep_capacity_kg", name="ck_slot_prep_capacity"),
    )


class Inventory(Base, TimestampMixin):
    __tablename__ = "inventory"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("meat_products.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    available_qty_kg: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("0.000"), nullable=False)
    reserved_qty_kg: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("0.000"), nullable=False)
    confirmed_qty_kg: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal("0.000"), nullable=False)
    low_stock_threshold_kg: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), default=Decimal("10.000"), nullable=False
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    product: Mapped["MeatProduct"] = relationship(back_populates="inventory")
    reservations: Mapped[list["InventoryReservation"]] = relationship(
        back_populates="inventory", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint("available_qty_kg >= 0", name="ck_inventory_available_nonneg"),
        CheckConstraint("reserved_qty_kg >= 0", name="ck_inventory_reserved_nonneg"),
        CheckConstraint("confirmed_qty_kg >= 0", name="ck_inventory_confirmed_nonneg"),
    )


class InventoryReservation(Base, TimestampMixin):
    __tablename__ = "inventory_reservations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    inventory_id: Mapped[int] = mapped_column(
        ForeignKey("inventory.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    qty_kg: Mapped[Decimal] = mapped_column(Numeric(10, 3), nullable=False)
    # HELD | CONFIRMED | RELEASED
    status: Mapped[str] = mapped_column(String(20), default="HELD", nullable=False, index=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    inventory: Mapped["Inventory"] = relationship(back_populates="reservations")
