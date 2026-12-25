from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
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
    DeliveryPricing,
    DeliveryZone,
    Inventory,
    PickupLocation,
)
from app.models.order import StoreSetting
from app.models.user import AdminUser, CustomerProfile, User

logger = logging.getLogger("primecut.seed")


def seed_database(db: Session) -> None:
    """Populate initial commercial catalog, festival campaigns, delivery zones,
    slots, settings, and admin/staff/customer accounts if the DB is empty.
    All values live in the database and are editable from the Admin Dashboard.
    """
    if db.scalars(select(MeatCategory.id).limit(1)).first() is not None:
        return

    logger.info("Seeding initial PrimeCut Reserve database...")

    # Store configuration (all editable via Admin Settings)
    settings_data = [
        ("currency_code", "INR", "Primary billing currency ISO code"),
        ("currency_symbol", "₹", "Currency display symbol"),
        ("store_name", "PrimeCut Reserve", "Brand name shown on receipts & apps"),
        ("default_service_charge", 25.0, "Cold-chain vacuum packaging & hygiene fee"),
        ("service_charge_label", "Cold-Chain Packaging & Hygiene", "Customer-facing label"),
        ("delivery_tax_rate_pct", 0.0, "Tax rate applied to delivery fees"),
        ("tax_inclusive", False, "Whether listed product prices include tax"),
        ("cod_enabled", True, "Allow Cash on Delivery"),
        ("cop_enabled", True, "Allow Cash on Pickup"),
        ("online_payment_enabled", True, "Allow online payments"),
        ("default_deposit_pct", 25.0, "Default advance booking deposit % when enabled"),
        ("email_login_enabled", True, "Allow email/password sign-in"),
        ("permitted_beef_regions", ["Karnataka", "Kerala", "West Bengal", "Goa", "Tamil Nadu"], "States permitted for beef orders"),
        ("support_phone", "+91 80 4000 1920", "Concierge helpline"),
        ("support_email", "concierge@primecutreserve.com", "Support email"),
    ]
    for key, val, desc in settings_data:
        db.add(StoreSetting(key=key, value_json={"value": val}, description=desc))

    # Default Accounts (Change passwords in production!)
    admin_user = User(
        full_name="Arjun Mehta",
        email="admin@primecutreserve.com",
        phone="+919800000001",
        password_hash=hash_password("Admin@12345"),
        role="SUPER_ADMIN",
        is_email_verified=True,
        is_phone_verified=True,
    )
    prep_staff = User(
        full_name="Imran Qureshi",
        email="butcher@primecutreserve.com",
        phone="+919800000002",
        password_hash=hash_password("Butcher@123"),
        role="STAFF_PREP",
        is_email_verified=True,
        is_phone_verified=True,
    )
    delivery_staff = User(
        full_name="Karthik Nair",
        email="rider@primecutreserve.com",
        phone="+919800000003",
        password_hash=hash_password("Rider@123"),
        role="STAFF_DELIVERY",
        is_email_verified=True,
        is_phone_verified=True,
    )
    demo_customer = User(
        full_name="Priya Sharma",
        email="customer@example.com",
        phone="+919845012345",
        password_hash=hash_password("Customer@123"),
        role="CUSTOMER",
        is_email_verified=True,
        is_phone_verified=True,
    )
    db.add_all([admin_user, prep_staff, delivery_staff, demo_customer])
    db.flush()

    db.add_all([
        AdminUser(user_id=admin_user.id, employee_code="PCR-ADM-01", department="EXECUTIVE", designation="Operations Director"),
        AdminUser(user_id=prep_staff.id, employee_code="PCR-PRP-01", department="BUTCHERY", designation="Master Butcher"),
        AdminUser(user_id=delivery_staff.id, employee_code="PCR-DLV-01", department="LOGISTICS", designation="Cold-Chain Rider"),
        CustomerProfile(user_id=demo_customer.id, preferred_language="en", marketing_opt_in=True),
    ])

    # Meat Categories
    cat_chicken = MeatCategory(
        name="Chicken",
        slug="chicken",
        description="Farm-raised, antibiotic-free free-range poultry dressed to order.",
        image_url="/static/images/cat-chicken.jpg",
        display_order=1,
    )
    cat_mutton = MeatCategory(
        name="Mutton",
        slug="mutton",
        description="Pasture-raised young goat & lamb cuts selected for festive curries and biryanis.",
        image_url="/static/images/cat-mutton.jpg",
        display_order=2,
    )
    cat_beef = MeatCategory(
        name="Beef",
        slug="beef",
        description="Dry-aged & prime marbled cuts — available strictly in legally permitted regions.",
        image_url="/static/images/cat-beef.jpg",
        requires_legal_permit=True,
        permitted_regions=["Karnataka", "Kerala", "West Bengal", "Goa", "Tamil Nadu"],
        display_order=3,
    )
    cat_fish = MeatCategory(
        name="Fish & Seafood",
        slug="fish",
        description="Fresh coastal catch delivered chilled on crushed ice within hours of landing.",
        image_url="/static/images/cat-fish.jpg",
        display_order=4,
    )
    db.add_all([cat_chicken, cat_mutton, cat_beef, cat_fish])
    db.flush()

    # Reusable Preparation Options
    preps = {
        "WHOLE": PreparationOption(name="Whole Cleaned", code="WHOLE", description="Fully cleaned, skin removed or retained on request.", charge_type="FLAT", charge_amount=Decimal("40.00"), prep_time_minutes=15, display_order=1),
        "CURRY": PreparationOption(name="Curry Cut", code="CURRY", description="Classic bone-in 12–16 pieces per kg for rich gravies.", charge_type="FLAT", charge_amount=Decimal("50.00"), prep_time_minutes=20, display_order=2),
        "BIRYANI": PreparationOption(name="Biryani Cut", code="BIRYANI", description="Larger succulent bone-in pieces built for slow dum cooking.", charge_type="FLAT", charge_amount=Decimal("60.00"), prep_time_minutes=25, display_order=3),
        "SMALL": PreparationOption(name="Small Pieces", code="SMALL", description="Bite-sized fry/roast cut (~25g pieces).", charge_type="PER_KG", charge_amount=Decimal("35.00"), prep_time_minutes=25, display_order=4),
        "MEDIUM": PreparationOption(name="Medium Pieces", code="MEDIUM", description="Evenly portioned everyday cooking pieces (~45g).", charge_type="FLAT", charge_amount=Decimal("40.00"), prep_time_minutes=20, display_order=5),
        "LARGE": PreparationOption(name="Large Pieces", code="LARGE", description="Generous feast cuts ideal for roasting & slow braising.", charge_type="FLAT", charge_amount=Decimal("45.00"), prep_time_minutes=20, display_order=6),
        "BONELESS": PreparationOption(name="Boneless Trim", code="BONELESS", description="Hand-trimmed lean boneless cubes or steaks.", charge_type="PER_KG", charge_amount=Decimal("90.00"), prep_time_minutes=35, display_order=7),
        "CUSTOM": PreparationOption(name="Custom Cutting", code="CUSTOM", description="Specify exact piece count, fat trim, or tie instructions.", charge_type="TIERED", charge_amount=Decimal("75.00"), tier_threshold_kg=Decimal("2.000"), allows_custom_instructions=True, prep_time_minutes=35, display_order=8),
    }
    db.add_all(preps.values())
    db.flush()

    # Products (all editable/manageable via Admin)
    catalog_items = [
        {
            "category": cat_mutton, "name": "Prime Goat Biryani Cut", "slug": "prime-goat-biryani-cut", "sku": "MTN-BIR-01",
            "short_description": "Young tender goat shoulder & leg cuts ideal for festive Hyderabadi or Lucknowi biryani.",
            "description": "Sourced from pasture-raised young goats (10–12 months), rested at 2°C and precision-cut by master butchers for maximum marrow richness and tender grain.",
            "origin_label": "Deccan Pasture • Halal Certified", "price": Decimal("860.00"), "min": Decimal("0.500"), "max": Decimal("25.000"),
            "tax": Decimal("5.00"), "special": True, "stock": Decimal("180.000"), "low": Decimal("25.000"),
            "img": "/static/images/cat-mutton.jpg", "preps": ["BIRYANI", "CURRY", "MEDIUM", "LARGE", "CUSTOM"], "default": "BIRYANI",
        },
        {
            "category": cat_mutton, "name": "Heritage Mutton Curry Cut", "slug": "heritage-mutton-curry-cut", "sku": "MTN-CUR-02",
            "short_description": "Balanced mix of ribs, shoulder, and shank for deep-flavoured Sunday & festival curries.",
            "description": "Hand-dressed bone-in pieces with ideal fat marbling so gravies turn naturally velvety without excess oil.",
            "origin_label": "Farm Verified • Fresh Chilled", "price": Decimal("820.00"), "min": Decimal("0.500"), "max": Decimal("20.000"),
            "tax": Decimal("5.00"), "special": True, "stock": Decimal("140.000"), "low": Decimal("20.000"),
            "img": "/static/images/cat-mutton.jpg", "preps": ["CURRY", "SMALL", "MEDIUM", "BONELESS", "CUSTOM"], "default": "CURRY",
        },
        {
            "category": cat_mutton, "name": "Festive Rack of Lamb Chops", "slug": "festive-rack-of-lamb-chops", "sku": "MTN-CHP-03",
            "short_description": "Frenched tender lamb rib rack tied with butcher twine for roasting or pan-searing.",
            "description": "Showstopping centrepiece cut trimmed clean along the bone, vacuum-sealed ready for herb-crusted Christmas & New Year roasts.",
            "origin_label": "Select Reserve • Dry-Chilled", "price": Decimal("1240.00"), "min": Decimal("0.500"), "max": Decimal("12.000"),
            "tax": Decimal("5.00"), "special": True, "stock": Decimal("42.000"), "low": Decimal("12.000"),
            "img": "/static/images/hero-feast.jpg", "preps": ["WHOLE", "LARGE", "CUSTOM"], "default": "WHOLE",
        },
        {
            "category": cat_chicken, "name": "Free-Range Country Chicken", "slug": "free-range-country-chicken", "sku": "CHK-FR-01",
            "short_description": "Slow-grown antibiotic-free poultry with firm texture and superior roasting flavour.",
            "description": "Ethical small-farm birds harvested early morning, air-chilled instead of water-tumbled to preserve flavour.",
            "origin_label": "Antibiotic Free • Air-Chilled", "price": Decimal("380.00"), "min": Decimal("0.500"), "max": Decimal("30.000"),
            "tax": Decimal("0.00"), "special": False, "stock": Decimal("260.000"), "low": Decimal("35.000"),
            "img": "/static/images/cat-chicken.jpg", "preps": ["CURRY", "WHOLE", "BIRYANI", "SMALL", "MEDIUM", "CUSTOM"], "default": "CURRY",
        },
        {
            "category": cat_chicken, "name": "Whole Roaster Chicken (Cleaned)", "slug": "whole-roaster-chicken", "sku": "CHK-RST-02",
            "short_description": "Plump skin-on or skinless whole bird prepped for festive oven roasting or tandoor.",
            "description": "Trussed upon request and neatly giblet-cleaned for Christmas dinners, family gatherings, and celebration feasts.",
            "origin_label": "Farm Fresh • Traceable Batch", "price": Decimal("340.00"), "min": Decimal("1.000"), "max": Decimal("20.000"),
            "tax": Decimal("0.00"), "special": True, "stock": Decimal("120.000"), "low": Decimal("18.000"),
            "img": "/static/images/cat-chicken.jpg", "preps": ["WHOLE", "LARGE", "CUSTOM"], "default": "WHOLE",
        },
        {
            "category": cat_chicken, "name": "Tender Boneless Chicken Breast & Thigh", "slug": "boneless-chicken-duo", "sku": "CHK-BNL-03",
            "short_description": "Hand-trimmed succulent boneless pieces ideal for kebabs, tikkas, and starters.",
            "description": "Zero-skin, tendon-cleaned cuts portioned fresh on order day so marinades absorb evenly.",
            "origin_label": "No Added Hormones • Chilled", "price": Decimal("440.00"), "min": Decimal("0.500"), "max": Decimal("25.000"),
            "tax": Decimal("5.00"), "special": False, "stock": Decimal("95.000"), "low": Decimal("20.000"),
            "img": "/static/images/cat-chicken.jpg", "preps": ["BONELESS", "SMALL", "MEDIUM", "CUSTOM"], "default": "BONELESS",
        },
        {
            "category": cat_beef, "name": "Marbled Prime Beef Rib Roast", "slug": "marbled-prime-beef-rib-roast", "sku": "BEF-RIB-01",
            "short_description": "Richly marbled bone-in roast cut — available only in legally permitted states.",
            "description": "Slow-chilled prime beef selected for holiday feasts, tied cleanly with butcher twine upon request.",
            "origin_label": "Licensed Supply • Regional Only", "price": Decimal("720.00"), "min": Decimal("1.000"), "max": Decimal("15.000"),
            "tax": Decimal("5.00"), "special": True, "stock": Decimal("65.000"), "low": Decimal("15.000"),
            "img": "/static/images/cat-beef.jpg", "preps": ["LARGE", "WHOLE", "MEDIUM", "CUSTOM"], "default": "LARGE",
        },
        {
            "category": cat_beef, "name": "Beef Tenderloin Medallions", "slug": "beef-tenderloin-medallions", "sku": "BEF-TND-02",
            "short_description": "Melt-in-mouth lean tenderloin cut to steak or fry thickness (regional compliance applies).",
            "description": "Trimmed silverskin-free by our senior butcher team for steaks, pepper roasts, and special celebrations.",
            "origin_label": "Licensed Supply • Aged 7 Days", "price": Decimal("880.00"), "min": Decimal("0.500"), "max": Decimal("10.000"),
            "tax": Decimal("5.00"), "special": False, "stock": Decimal("8.000"), "low": Decimal("12.000"),
            "img": "/static/images/cat-beef.jpg", "preps": ["BONELESS", "SMALL", "MEDIUM", "CUSTOM"], "default": "BONELESS",
        },
        {
            "category": cat_fish, "name": "Wild Coastal Seer Fish Steaks", "slug": "wild-seer-fish-steaks", "sku": "FSH-SER-01",
            "short_description": "Firm, thick center-cut kingfish (Vanjaram/Surmai) steaks packed on crushed ice.",
            "description": "Line-caught coastal seer fish cleaned, scaled, and precision-sliced into even steaks ready for tawa fry or coastal curry.",
            "origin_label": "Day-Boat Catch • Zero Preservatives", "price": Decimal("960.00"), "min": Decimal("0.500"), "max": Decimal("15.000"),
            "tax": Decimal("5.00"), "special": True, "stock": Decimal("55.000"), "low": Decimal("12.000"),
            "img": "/static/images/cat-fish.jpg", "preps": ["CURRY", "MEDIUM", "LARGE", "CUSTOM"], "default": "MEDIUM",
        },
    ]

    for item in catalog_items:
        prod = MeatProduct(
            category_id=item["category"].id,
            name=item["name"],
            slug=item["slug"],
            sku=item["sku"],
            short_description=item["short_description"],
            description=item["description"],
            origin_label=item["origin_label"],
            price_per_kg=item["price"],
            min_qty_kg=item["min"],
            max_qty_kg=item["max"],
            step_qty_kg=Decimal("0.250"),
            tax_rate_pct=item["tax"],
            extra_charge_per_order=Decimal("0.00"),
            is_festival_special=item["special"],
            is_available=True,
            is_active=True,
        )
        db.add(prod)
        db.flush()
        db.add(ProductImage(product_id=prod.id, image_url=item["img"], alt_text=prod.name, is_primary=True, display_order=0))
        db.add(Inventory(product_id=prod.id, available_qty_kg=item["stock"], low_stock_threshold_kg=item["low"]))
        for pcode in item["preps"]:
            db.add(
                ProductPreparationOption(
                    product_id=prod.id,
                    preparation_option_id=preps[pcode].id,
                    is_default=(pcode == item["default"]),
                )
            )

    # Festivals & Campaigns
    today = date.today()
    now = datetime.now(timezone.utc)
    f_eid = Festival(
        name="Eid-ul-Fitr Grand Feast",
        slug="eid-ul-fitr-feast",
        occasion_type="FESTIVAL",
        description="Reserve pasture-raised goat biryani cuts, whole roasters, and family banquet packs ahead of festival rush with guaranteed morning butcher slots.",
        banner_image_url="/static/images/festival-eid.jpg",
        event_date=today + timedelta(days=18),
        booking_start_date=today - timedelta(days=5),
        booking_end_date=today + timedelta(days=16),
        cutoff_datetime=now + timedelta(days=16, hours=18),
        max_orders=450,
        booked_orders=128,
        deposit_required_pct=Decimal("25.00"),
        is_featured=True,
        is_active=True,
    )
    f_xmas = Festival(
        name="Christmas & New Year Reserve",
        slug="christmas-new-year-reserve",
        occasion_type="FESTIVAL",
        description="Dry-chilled rib roasts, frenched racks of lamb, whole herb roasters, and coastal steaks pre-portioned for effortless holiday hosting.",
        banner_image_url="/static/images/festival-christmas.jpg",
        event_date=today + timedelta(days=7),
        booking_start_date=today - timedelta(days=10),
        booking_end_date=today + timedelta(days=5),
        cutoff_datetime=now + timedelta(days=5, hours=18),
        max_orders=350,
        booked_orders=194,
        deposit_required_pct=Decimal("30.00"),
        is_featured=True,
        is_active=True,
    )
    f_ugadi = Festival(
        name="Ugadi & Spring Family Feast",
        slug="ugadi-spring-feast",
        occasion_type="FESTIVAL",
        description="Celebrate the new season with custom-cut farm poultry, tender mutton curry cuts, and coastal specials delivered chilled right before lunch prep.",
        banner_image_url="/static/images/hero-feast.jpg",
        event_date=today + timedelta(days=45),
        booking_start_date=today,
        booking_end_date=today + timedelta(days=43),
        cutoff_datetime=now + timedelta(days=43, hours=18),
        max_orders=300,
        booked_orders=22,
        is_featured=False,
        is_active=True,
    )
    f_family = Festival(
        name="Custom Family Functions & Weddings",
        slug="family-functions-events",
        occasion_type="FAMILY_EVENT",
        description="Bulk celebration bookings (5 kg–100+ kg) with dedicated master butcher assignment, custom piece counts, and insulated van dispatch.",
        banner_image_url="/static/images/cat-mutton.jpg",
        event_date=today + timedelta(days=90),
        booking_start_date=today,
        booking_end_date=today + timedelta(days=88),
        cutoff_datetime=now + timedelta(days=88, hours=18),
        max_orders=200,
        booked_orders=11,
        deposit_required_pct=Decimal("25.00"),
        is_featured=False,
        is_active=True,
    )
    db.add_all([f_eid, f_xmas, f_ugadi, f_family])
    db.flush()

    db.add_all([
        FestivalCampaign(
            festival_id=f_eid.id,
            title="Early Bird Eid Booking — 10% Off",
            subtitle="Save up to ₹500 on advance biryani & curry packs above ₹2,000.",
            promo_code="EIDEARLY10",
            discount_type="PERCENT",
            discount_value=Decimal("10.00"),
            max_discount_amount=Decimal("500.00"),
            min_order_amount=Decimal("2000.00"),
            starts_at=now - timedelta(days=5),
            ends_at=now + timedelta(days=16),
            usage_limit=300,
        ),
        FestivalCampaign(
            festival_id=f_xmas.id,
            title="Holiday Table Privilege — ₹250 Off",
            subtitle="Flat ₹250 off roasts & festive platters above ₹2,500.",
            promo_code="FEAST250",
            discount_type="FIXED",
            discount_value=Decimal("250.00"),
            min_order_amount=Decimal("2500.00"),
            starts_at=now - timedelta(days=10),
            ends_at=now + timedelta(days=6),
            usage_limit=250,
        ),
    ])

    # Pickup Locations
    loc_indira = PickupLocation(
        name="Indiranagar Flagship Butchery",
        code="BLR-IND",
        address_line="100 Feet Road, Near CMH Metro, Indiranagar",
        city="Bengaluru",
        state="Karnataka",
        pincode="560038",
        phone="+91 80 4000 1921",
        opening_hours="06:00 AM – 09:00 PM",
        pickup_instructions="Head to the chilled Express Pre-Booking counter with your order number. Insulated bags provided.",
    )
    loc_kora = PickupLocation(
        name="Koramangala Cold-Chain Hub",
        code="BLR-KOR",
        address_line="80 Feet Road, 4th Block, Koramangala",
        city="Bengaluru",
        state="Karnataka",
        pincode="560034",
        phone="+91 80 4000 1922",
        opening_hours="06:30 AM – 08:30 PM",
        pickup_instructions="Complimentary 15-minute curbside pickup parking available at Gate B.",
    )
    db.add_all([loc_indira, loc_kora])
    db.flush()

    # Delivery Zones & Tiered Pricing
    zone_central = DeliveryZone(
        name="Central & East Bengaluru",
        code="BLR-CENTRAL",
        city="Bengaluru",
        state="Karnataka",
        pincodes=["560038", "560034", "560001", "560008", "560047", "560071", "560075", "560017"],
        base_fee=Decimal("60.00"),
        free_delivery_above=Decimal("4500.00"),
        min_order_amount=Decimal("400.00"),
        estimated_delivery_text="Chilled van delivery within your chosen slot",
        max_distance_km=Decimal("12.00"),
    )
    zone_south = DeliveryZone(
        name="South Bengaluru & HSR",
        code="BLR-SOUTH",
        city="Bengaluru",
        state="Karnataka",
        pincodes=["560102", "560076", "560068", "560041", "560011", "560078", "560029"],
        base_fee=Decimal("80.00"),
        free_delivery_above=Decimal("5000.00"),
        min_order_amount=Decimal("600.00"),
        estimated_delivery_text="Temperature-controlled delivery (2–4°C)",
        max_distance_km=Decimal("16.00"),
    )
    zone_north = DeliveryZone(
        name="North & Whitefield Corridor",
        code="BLR-OUTER",
        city="Bengaluru",
        state="Karnataka",
        pincodes=["560066", "560048", "560037", "560043", "560024", "560092", "560064"],
        base_fee=Decimal("110.00"),
        free_delivery_above=Decimal("6500.00"),
        min_order_amount=Decimal("800.00"),
        estimated_delivery_text="Scheduled insulated crate dispatch",
        max_distance_km=Decimal("22.00"),
    )
    db.add_all([zone_central, zone_south, zone_north])
    db.flush()

    db.add_all([
        DeliveryPricing(zone_id=zone_central.id, label="0–5 km", min_distance_km=Decimal("0"), max_distance_km=Decimal("5"), fee=Decimal("50.00"), per_extra_kg_fee=Decimal("10.00"), weight_threshold_kg=Decimal("5.000")),
        DeliveryPricing(zone_id=zone_central.id, label="5–12 km", min_distance_km=Decimal("5.01"), max_distance_km=Decimal("12"), fee=Decimal("80.00"), per_extra_kg_fee=Decimal("15.00"), weight_threshold_kg=Decimal("5.000")),
        DeliveryPricing(zone_id=zone_south.id, label="0–8 km", min_distance_km=Decimal("0"), max_distance_km=Decimal("8"), fee=Decimal("70.00"), per_extra_kg_fee=Decimal("12.00"), weight_threshold_kg=Decimal("5.000")),
        DeliveryPricing(zone_id=zone_south.id, label="8–16 km", min_distance_km=Decimal("8.01"), max_distance_km=Decimal("16"), fee=Decimal("100.00"), per_extra_kg_fee=Decimal("15.00"), weight_threshold_kg=Decimal("5.000")),
    ])

    # Booking Slots for the next 7 days + festival preview days
    slot_templates = [
        ("06:30 AM – 08:30 AM", time(6, 30), time(8, 30), 30, Decimal("150.000")),
        ("08:30 AM – 11:00 AM", time(8, 30), time(11, 0), 40, Decimal("200.000")),
        ("11:30 AM – 02:00 PM", time(11, 30), time(14, 0), 35, Decimal("180.000")),
        ("04:30 PM – 07:30 PM", time(16, 30), time(19, 30), 35, Decimal("160.000")),
    ]
    for day_offset in range(1, 8):
        s_date = today + timedelta(days=day_offset)
        for label, t_start, t_end, max_o, max_kg in slot_templates:
            db.add(
                BookingSlot(
                    festival_id=None,
                    pickup_location_id=None,
                    slot_date=s_date,
                    start_time=t_start,
                    end_time=t_end,
                    label=label,
                    fulfillment_mode="BOTH",
                    max_orders=max_o,
                    booked_orders=min(max_o - 5, day_offset * 2),
                    max_prep_capacity_kg=max_kg,
                    booked_prep_capacity_kg=Decimal(str(day_offset * 6.5)),
                    is_active=True,
                )
            )

    db.commit()
    logger.info("Initial seed completed successfully.")
