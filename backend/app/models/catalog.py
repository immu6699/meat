from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class Festival(Base, TimestampMixin):
    __tablename__ = "festivals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    occasion_type: Mapped[str] = mapped_column(
        String(40), default="FESTIVAL", nullable=False
    )  # FESTIVAL | CELEBRATION | FAMILY_EVENT
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    banner_image_url: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    event_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    booking_start_date: Mapped[date] = mapped_column(Date, nullable=False)
    booking_end_date: Mapped[date] = mapped_column(Date, nullable=False)
    cutoff_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    max_orders: Mapped[int] = mapped_column(Integer, default=500, nullable=False)
    booked_orders: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deposit_required_pct: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    campaigns: Mapped[list["FestivalCampaign"]] = relationship(
        back_populates="festival", cascade="all, delete-orphan"
    )


class FestivalCampaign(Base, TimestampMixin):
    __tablename__ = "festival_campaigns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    festival_id: Mapped[int] = mapped_column(
        ForeignKey("festivals.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    subtitle: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    promo_code: Mapped[Optional[str]] = mapped_column(String(40), unique=True, nullable=True, index=True)
    discount_type: Mapped[str] = mapped_column(
        String(20), default="PERCENT", nullable=False
    )  # PERCENT | FIXED
    discount_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    max_discount_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    min_order_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    usage_limit: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    used_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    festival: Mapped["Festival"] = relationship(back_populates="campaigns")


class MeatCategory(Base, TimestampMixin):
    __tablename__ = "meat_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    requires_legal_permit: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    permitted_regions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    products: Mapped[list["MeatProduct"]] = relationship(back_populates="category")


class MeatProduct(Base, TimestampMixin):
    __tablename__ = "meat_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("meat_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    slug: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    sku: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    short_description: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    origin_label: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    price_per_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    min_qty_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), default=Decimal("0.500"), nullable=False)
    max_qty_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), default=Decimal("25.000"), nullable=False)
    step_qty_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), default=Decimal("0.250"), nullable=False)
    tax_rate_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0.00"), nullable=False)
    extra_charge_per_order: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    is_festival_special: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    category: Mapped["MeatCategory"] = relationship(back_populates="products")
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="ProductImage.display_order",
    )
    prep_mappings: Mapped[list["ProductPreparationOption"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )
    inventory: Mapped[Optional["Inventory"]] = relationship(
        back_populates="product", uselist=False, cascade="all, delete-orphan"
    )


class ProductImage(Base, TimestampMixin):
    __tablename__ = "product_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("meat_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    image_url: Mapped[str] = mapped_column(String(400), nullable=False)
    alt_text: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    product: Mapped["MeatProduct"] = relationship(back_populates="images")


class PreparationOption(Base, TimestampMixin):
    __tablename__ = "preparation_options"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    # FLAT | PER_KG | TIERED
    charge_type: Mapped[str] = mapped_column(String(20), default="FLAT", nullable=False)
    charge_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    tier_threshold_kg: Mapped[Decimal] = mapped_column(Numeric(8, 3), default=Decimal("2.000"), nullable=False)
    allows_custom_instructions: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    prep_time_minutes: Mapped[int] = mapped_column(Integer, default=20, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class ProductPreparationOption(Base, TimestampMixin):
    __tablename__ = "product_preparation_options"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("meat_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    preparation_option_id: Mapped[int] = mapped_column(
        ForeignKey("preparation_options.id", ondelete="CASCADE"), nullable=False, index=True
    )
    override_charge_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    override_charge_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    product: Mapped["MeatProduct"] = relationship(back_populates="prep_mappings")
    preparation_option: Mapped["PreparationOption"] = relationship()

    __table_args__ = (
        UniqueConstraint("product_id", "preparation_option_id", name="uq_product_prep_option"),
    )
