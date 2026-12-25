# PrimeCut Reserve — System Architecture & Technical Specification

## 1. Overview

**PrimeCut Reserve** is a commercial Festival Meat Pre-Booking, Preparation & Delivery Management System built around high-demand festival order workflows (Eid, Christmas, New Year, Ugadi, regional feasts, and family functions).

All three client experiences share a single **FastAPI REST backend** and **PostgreSQL database** (with SQLite compatibility for zero-dependency local development and automated test suites). No business logic, pricing, tax calculation, stock reservation, or payment verification is duplicated on web or mobile clients.

### Monorepo Structure

```text
d:\MEAT\
├── backend/                  # FastAPI + SQLAlchemy 2.0 + Alembic + Pytest
│   ├── app/
│   │   ├── api/v1/           # Versioned REST routers (auth, customer, catalog, bookings, payments, admin, reports)
│   │   ├── core/             # Config, security (JWT/OTP/RBAC), rate limiting, exceptions, logging
│   │   ├── db/               # Engine, session management, base, seed script
│   │   ├── models/           # SQLAlchemy ORM models (24+ normalized tables)
│   │   ├── schemas/          # Pydantic v2 request/response schemas
│   │   ├── services/         # Domain logic (pricing engine, inventory lock, order lifecycle, payments, notifications)
│   │   └── main.py           # FastAPI app, middleware, static media serving, OpenAPI docs
│   ├── alembic/              # Database schema migrations
│   ├── static/images/        # Media uploads & product/festival photography
│   ├── tests/                # Automated pytest suite (pricing, concurrency/overbooking, RBAC, webhooks, lifecycle)
│   └── requirements.txt
├── web-customer/             # Customer Web App (React + TypeScript + Vite + Tailwind CSS)
├── web-admin/                # Admin Web Dashboard (React + TypeScript + Vite + Tailwind CSS + Recharts)
├── mobile/                   # Customer Mobile App (React Native + TypeScript + Expo)
├── docs/                     # Architecture, API reference, deployment guide, production checklist
└── docker-compose.yml        # PostgreSQL 16 + Backend + Customer Web + Admin Web
```

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    subgraph Clients["Client Applications"]
        CW["Customer Web (React + TS)"]
        AD["Admin Dashboard (React + TS)"]
        MB["Customer Mobile (React Native / Expo)"]
    end

    subgraph API["FastAPI Backend (/api/v1)"]
        AUTH["Auth & RBAC (JWT + OTP)"]
        PR["Pricing & Tax Engine"]
        INV["Inventory & Slot Reservation"]
        ORD["Order Lifecycle Engine"]
        PAY["Payment & Webhook Verifier"]
        NOT["Notification Dispatcher"]
        RPT["Analytics & Reports"]
    end

    subgraph External["Configurable Providers"]
        SMS["SMS OTP Provider (Twilio/MSG91/Dev)"]
        PG["Payment Gateway (Razorpay/Stripe/Test)"]
        PUSH["Push Gateway (Expo Push / FCM)"]
    end

    subgraph Data["Data & Media Layer"]
        DB[("PostgreSQL 16")]
        MEDIA["Static / Object Storage"]
    end

    CW -->|HTTPS JSON| API
    AD -->|HTTPS JSON| API
    MB -->|HTTPS JSON| API
    AUTH --> DB
    PR --> DB
    INV -->|Atomic Transactions + Row Locks| DB
    ORD --> DB
    PAY -->|HMAC Verification & Idempotency| PG
    AUTH --> SMS
    NOT --> PUSH
    NOT --> DB
    RPT --> DB
    API --> MEDIA
```

---

## 3. Database Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| customer_profiles : has
    users ||--o| admin_users : has
    users ||--o{ addresses : owns
    users ||--o{ orders : places
    users ||--o{ notifications : receives
    users ||--o{ device_tokens : registers
    users ||--o{ audit_logs : performs

    festivals ||--o{ festival_campaigns : configures
    festivals ||--o{ booking_slots : schedules
    festivals ||--o{ orders : groups

    meat_categories ||--o{ meat_products : contains
    meat_products ||--o{ product_images : displays
    meat_products ||--o{ product_preparation_options : allows
    preparation_options ||--o{ product_preparation_options : maps
    meat_products ||--|| inventory : tracks
    inventory ||--o{ inventory_reservations : locks

    pickup_locations ||--o{ booking_slots : serves
    delivery_zones ||--o{ delivery_pricing : tiers
    delivery_zones ||--o{ orders : prices

    booking_slots ||--o{ orders : assigns
    addresses ||--o{ orders : delivers_to
    orders ||--o{ order_items : contains
    order_items ||--o| order_preparation_details : specifies
    orders ||--o{ order_status_history : audits
    orders ||--o{ payments : collects
    payments ||--o{ refunds : reverses
    orders ||--o| delivery_assignments : dispatches
    orders ||--o{ inventory_reservations : holds

    meat_products {
        int id PK
        int category_id FK
        string name
        string slug UK
        text description
        numeric price_per_kg
        numeric min_qty_kg
        numeric max_qty_kg
        numeric step_qty_kg
        numeric tax_rate_pct
        numeric extra_charge_per_order
        boolean is_available
        boolean requires_legal_permit
        string origin_label
    }

    inventory {
        int id PK
        int product_id FK,UK
        numeric available_qty_kg
        numeric reserved_qty_kg
        numeric confirmed_qty_kg
        numeric low_stock_threshold_kg
        int version
    }

    orders {
        int id PK
        string order_number UK
        int user_id FK
        int festival_id FK
        int slot_id FK
        string fulfillment_type
        int pickup_location_id FK
        int delivery_zone_id FK
        int address_id FK
        string status
        numeric meat_subtotal
        numeric preparation_total
        numeric service_charge
        numeric delivery_charge
        numeric discount_amount
        numeric tax_amount
        numeric grand_total
        numeric deposit_required
        numeric amount_paid
        string payment_method
        string payment_status
        datetime created_at
    }
```

### Core Tables (26 Normalized Entities)
1. `users` — Unified identity table (customer, admin, staff_prep, staff_delivery).
2. `otp_challenges` — Hashed OTP tokens with expiry, attempt limits, and rate control.
3. `refresh_tokens` — Revocable refresh token records for secure mobile/web sessions.
4. `customer_profiles` — Customer preferences, notes, and email/phone verification flags.
5. `admin_users` — Staff role metadata, department, active flag, employee code.
6. `addresses` — Customer saved delivery addresses with pincode, geo coords, and default flag.
7. `device_tokens` — Expo / FCM push notification tokens per user & platform.
8. `festivals` — Festival master records (name, slug, date, cutoff date, capacity, active status, banner).
9. `festival_campaigns` — Promotional campaign rules (booking window, featured flag, discount %, max discount, min order value, banner copy).
10. `meat_categories` — Configurable categories (Chicken, Mutton, Beef with regional legal flag, Fish, Specialty).
11. `meat_products` — Products with price/kg, min/max/step kg, tax rate, legal compliance flag, availability.
12. `product_images` — Ordered images per product with primary flag and alt text.
13. `preparation_options` — Reusable preparation styles (Whole Cleaned, Curry Cut, Biryani Cut, Small/Medium/Large, Boneless, Custom) with configurable pricing mode (`flat`, `per_kg`, `per_order_tiered`).
14. `product_preparation_options` — Many-to-many mapping with optional product-level charge overrides.
15. `pickup_locations` — Store pickup branches with address, hours, instructions.
16. `delivery_zones` — Configurable zones by pincode list/prefix, base distance fee, SLA estimate, active status.
17. `delivery_pricing` — Distance/weight tier rules per delivery zone.
18. `booking_slots` — Date + time-window slots linked to optional festival and pickup location, tracking `max_orders`, `booked_orders`, `max_prep_capacity_kg`, `booked_prep_capacity_kg`.
19. `inventory` — Per-product `available_qty_kg`, `reserved_qty_kg`, `confirmed_qty_kg`, `low_stock_threshold_kg`, optimistic lock `version`.
20. `inventory_reservations` — Time-bound holds tied to orders/items (`HELD`, `CONFIRMED`, `RELEASED`).
21. `orders` — Complete order record with server-calculated financial breakdown & lifecycle status.
22. `order_items` — Line items locking product name, unit price/kg, quantity, subtotal, tax at order time.
23. `order_preparation_details` — Selected preparation style, custom cutting notes, assigned prep staff, prep status, started/completed timestamps.
24. `order_status_history` — Immutable status timeline with timestamp, actor user ID, role, note.
25. `payments` — Payment intents/transactions with gateway ref, idempotency key, HMAC verification flag, raw event hash.
26. `refunds` — Refund records linked to payments & orders with reason, status, processor reference.
27. `delivery_assignments` — Delivery staff assignment, dispatch/delivery timestamps, proof of delivery URL/OTP/note.
28. `notifications` — In-app & dispatched notification log (SMS, Email, Push, In-App).
29. `store_settings` — DB-driven global configuration (currency, tax mode, default service charge, COD/COP enabled, deposit %, legal beef permit regions, OTP/payment providers).
30. `audit_logs` — Security & admin audit trail (actor, action, entity type/id, diff JSON, IP).

---

## 4. Order Lifecycle & State Machine

Strict server-side transitions prevent invalid jumps:

```text
BOOKING_CREATED -> BOOKING_CONFIRMED | CANCELLED | REJECTED
BOOKING_CONFIRMED -> PAYMENT_PENDING | PAYMENT_CONFIRMED | PREPARATION_PENDING | CANCELLED
PAYMENT_PENDING -> PAYMENT_CONFIRMED | PAYMENT_FAILED | CANCELLED
PAYMENT_FAILED -> PAYMENT_PENDING | CANCELLED
PAYMENT_CONFIRMED -> PREPARATION_PENDING | CANCELLED | REFUNDED
PREPARATION_PENDING -> PREPARING | CANCELLED | REJECTED
PREPARING -> READY_FOR_PICKUP | READY_FOR_DISPATCH | PARTIALLY_FULFILLED | CANCELLED
READY_FOR_PICKUP -> PICKED_UP | COMPLETED
READY_FOR_DISPATCH -> OUT_FOR_DELIVERY
OUT_FOR_DELIVERY -> DELIVERED | CANCELLED
DELIVERED -> COMPLETED | REFUNDED
PICKED_UP -> COMPLETED | REFUNDED
PARTIALLY_FULFILLED -> READY_FOR_PICKUP | READY_FOR_DISPATCH | COMPLETED
CANCELLED -> REFUNDED
REJECTED -> REFUNDED
```

Every transition records an entry in `order_status_history` and triggers customer notification events.

---

## 5. Server-Side Pricing Engine (Single Source of Truth)

Both `/api/v1/pricing/calculate` (preview) and `POST /api/v1/orders` (authoritative commit) run the exact same `PricingService` using Python `Decimal` arithmetic (`ROUND_HALF_UP` to 2 decimals):

1. **Meat subtotal** = $\sum (\text{product.price\_per\_kg} \times \text{quantity\_kg})$
2. **Preparation charge** per item based on `charge_type`:
   - `flat`: fixed amount per item
   - `per_kg`: `charge_amount × quantity_kg`
   - `per_order_tiered`: `charge_amount` up to threshold, scaled by extra kg
   - Product-level override in `product_preparation_options.override_charge` wins over global option default
3. **Service charge**: per-product extra charge + store-configured fixed/percentage service charge (from `store_settings`)
4. **Delivery charge**: `0.00` for `STORE_PICKUP`; for `HOME_DELIVERY`, derived from matched `delivery_zone` + distance/weight tier in `delivery_pricing` (free above zone's `free_delivery_above` threshold)
5. **Discount**: validated festival campaign promo rule (active window, min order value, percentage capped at `max_discount_amount`)
6. **Taxable base**: `(meat_subtotal - discount) + preparation_total + service_charge + delivery_charge` (configurable GST inclusive/exclusive rules from `store_settings`; per-product tax rate applies to meat + prep)
7. **Grand total**: `taxable_base + tax_amount`
8. **Deposit required**: if deposit mode enabled on festival or store settings, `round(grand_total * deposit_pct / 100, 2)`, else `grand_total`

---

## 6. Concurrency, Security & Compliance

- **Overbooking prevention**: Order creation runs in a single atomic DB transaction, locking `inventory` rows (`FOR UPDATE` on PostgreSQL; atomic conditional `UPDATE ... WHERE available_qty_kg >= :qty` on SQLite) and `booking_slots` rows (`WHERE booked_orders < max_orders AND booked_prep_capacity_kg + :kg <= max_prep_capacity_kg`).
- **Payment security**: Frontend never marks an order paid. Payments create a server-side intent with an `idempotency_key`. Webhook/verify endpoints check HMAC-SHA256 signature (`razorpay_signature` or provider-configured secret), verify captured amount against DB order amount, and reject duplicate captures idempotently.
- **Role-based access control (RBAC)**:
  - `CUSTOMER`: own profile, addresses, orders, payments, notifications only (strict ownership checks return 403/404 on cross-user access).
  - `STAFF_PREP`: view assigned preparation queue & update preparation details.
  - `STAFF_DELIVERY`: view assigned deliveries & submit delivery proof.
  - `ADMIN` / `SUPER_ADMIN`: full dashboard, catalog, festival, inventory, pricing, staff assignment, refunds, reports, audit logs, settings.
- **Authentication**: Password hashing via Argon2/PBKDF2-SHA256 (`bcrypt`/standard `hashlib` with `passlib` or direct `bcrypt`), HS256 JWT access tokens + hashed refresh tokens, configurable OTP provider (dev mode clearly logs OTP and optionally returns `debug_otp` ONLY when `ENVIRONMENT=development` and `OTP_PROVIDER=console`).
- **Regional legal compliance**: Meat categories like Beef carry `requires_legal_permit` + `permitted_regions` checked against the delivery zone's state/region or pickup store's state/region.
- **Rate limiting**: Sliding-window per-IP/per-identifier limiter on OTP request, login, and order creation endpoints.
