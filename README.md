# PrimeCut Reserve — Festival Meat Pre-Booking, Preparation & Delivery System

A complete commercial platform for advance festival meat bookings (Eid, Christmas, New Year, Ugadi, regional feasts, and family celebrations) with custom cutting styles, time-slot capacity protection, atomic inventory reservation, server-verified pricing, HMAC payment verification, preparation queue management, delivery tracking, and financial reporting.

## Applications

| App | Path | Tech Stack | Port |
| --- | --- | --- | --- |
| **Backend API** | `backend/` | FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL 16 (SQLite dev fallback) | `8000` |
| **Customer Web** | `web-customer/` | React 18, TypeScript, Vite, Tailwind CSS | `5173` |
| **Admin Console** | `web-admin/` | React 18, TypeScript, Vite, Tailwind CSS, Recharts | `5174` |
| **Customer Mobile** | `mobile/` | React Native, TypeScript, Expo SDK 52 (Android & iOS) | Metro |

All three client experiences share the exact same `/api/v1` REST API and database.

---

## Documentation

- [System Architecture, ER Diagram & Pricing Engine](docs/ARCHITECTURE.md)
- [Production Deployment & Security Checklist](docs/DEPLOYMENT_AND_CHECKLIST.md)
- Interactive OpenAPI Docs: `http://localhost:8000/docs`

---

## Local Quickstart

### 1. Start the Backend API
```powershell
cd d:\MEAT\backend
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
On first startup in development mode, the backend seeds realistic festivals, meat categories, products, preparation options, pickup locations, delivery zones, booking slots, and store settings into the database (all editable from the Admin Console).

### 2. Run Automated Backend Tests
```powershell
cd d:\MEAT\backend
pytest -v
```

### 3. Start Customer Web App
```powershell
cd d:\MEAT\web-customer
npm install
npm run dev
```
Open `http://localhost:5173`.

### 4. Start Admin Operations Console
```powershell
cd d:\MEAT\web-admin
npm install
npm run dev
```
Open `http://localhost:5174`.

### 5. Start React Native Mobile App (Android / iOS)
```powershell
cd d:\MEAT\mobile
npm install
npx expo start
```

---

## Development Seed Credentials (Change Before Production)

| Role | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@primecutreserve.com` | `Admin@12345` |
| Master Butcher (`STAFF_PREP`) | `butcher@primecutreserve.com` | `Butcher@123` |
| Delivery Rider (`STAFF_DELIVERY`) | `rider@primecutreserve.com` | `Rider@123` |
| Customer | `customer@example.com` | `Customer@123` |

Customers can also sign in using **Mobile Number + OTP** (in dev console mode, the OTP is returned in the API response and logged to the backend console).

---

## Live API Smoke Verification

Verified automated tests cover:
- Transparent itemized pricing (meat subtotal, flat/per-kg/tiered prep charges, cold-chain service fee, zone-based delivery charge, promo discounts, taxes).
- Store pickup (`₹0` delivery) vs Home delivery pincode zone validation.
- Atomic inventory & slot reservation preventing overbooking, plus automatic stock/capacity release on cancellation.
- Mobile OTP & email JWT auth, strict RBAC (`403` for customers hitting admin endpoints), and cross-user order isolation.
- HMAC-SHA256 payment verification rejecting forged signatures, idempotent duplicate captures, complete lifecycle transitions, and refund processing.
