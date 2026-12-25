# PrimeCut Reserve — Deployment Guide & Production-Readiness Checklist

## 1. Production Deployment (Docker Compose + PostgreSQL 16)

1. Copy `backend/.env.example` to `.env` at the project root and set strong secrets:
   - `POSTGRES_PASSWORD`: strong random database password
   - `SECRET_KEY`: output of `openssl rand -hex 32`
   - `PAYMENT_WEBHOOK_SECRET`: separate strong secret
   - `ENVIRONMENT=production`
   - `AUTO_SEED_ON_EMPTY_DB=false`
2. Launch stack:
   ```bash
   docker compose up --build -d
   ```
3. Run database migrations:
   ```bash
   docker compose exec backend alembic upgrade head
   ```
4. Place a TLS-terminating reverse proxy (Nginx / Caddy / Cloudflare / AWS ALB) in front of ports `8000`, `5173`, and `5174` so all web & mobile traffic uses **HTTPS**.

---

## 2. External Provider Configuration

### SMS OTP Provider
Set `OTP_PROVIDER` in `backend/.env`:
- `console` (default dev mode — logs OTP to stdout; `OTP_RETURN_DEBUG_CODE` automatically suppressed when `ENVIRONMENT=production`)
- `twilio`: provide `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- `msg91`: provide `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`

### Payment Gateway (Razorpay)
Set `PAYMENT_PROVIDER=razorpay` and configure:
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
Configure your Razorpay dashboard webhook URL to `https://api.yourdomain.com/api/v1/payments/webhook/razorpay`.

### Push Notifications (Expo / FCM)
Set `PUSH_PROVIDER=expo` and `EXPO_ACCESS_TOKEN` for mobile push delivery when order statuses change.

---

## 3. Production-Readiness Security Checklist

- [ ] `ENVIRONMENT=production` set (disables `/payments/sandbox/simulate-signature` and `debug_otp` responses).
- [ ] `SECRET_KEY` and `PAYMENT_WEBHOOK_SECRET` rotated to cryptographically random 256-bit strings.
- [ ] Default seeded account passwords (`admin@primecutreserve.com`, `butcher@`, `rider@`) changed or removed.
- [ ] PostgreSQL 16 configured with automated daily snapshots & WAL archiving.
- [ ] Rate limiter (`app/core/rate_limit.py`) backed by Redis when scaling beyond 1 FastAPI replica.
- [ ] CORS origins restricted strictly to production HTTPS domains.
- [ ] Regional legal compliance lists (`permitted_beef_regions` & category flags) reviewed by local counsel & FSSAI licensing team.
- [ ] Uploaded product images stored in durable object storage (S3/GCS/R2) for multi-instance deployments.
- [ ] Automated backups & refund reconciliation tested end-to-end before festival launch.
- [ ] Monitoring configured on `/health`, HTTP 5xx rate, payment webhook failures, and low-stock alerts.
