# Zë Fashion — Launch Readiness & Deployment Runbook

## 1. Required Production Environment Variables

Configure these environment variables on your backend host (e.g., Render) and in `backend/.env` for local testing:

- `DATABASE_URL` — PostgreSQL connection string (SSL enabled for managed Postgres).
- `PORT` — API server port (default `4000`).
- `JWT_SECRET` — Strong random secret for JWT and session signing.
- `FRONTEND_URL` — Live storefront origin (e.g. `https://www.zefashion.ng`) for CORS & redirects.
- `PAYSTACK_SECRET_KEY` — Live Paystack secret key (used for transaction initialize, verify, HMAC webhook verification, and refund API).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Media upload storage for Art Pieces, Palettes, Curations, Campaigns, packing evidence, and complaint evidence.
- **Transactional Email**:
  - `BREVO_API_KEY` & `BREVO_TEMPLATE_ID` (and verified Zë sender domain) and/or Nodemailer SMTP credentials configured in `backend/utils/email.js`.
- **Google OAuth** *(optional client sign-in)*:
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Zë Style Assistant Optional LLM Enhancement** *(optional)*:
  - `GEMINI_API_KEY` or `OPENAI_API_KEY` — if omitted, the Zë Style Assistant automatically runs its deterministic grounded styling engine using approved Art Pieces, Piece Notes & Care, measurements, and consultation notes.

*(Note: Verify `ze-fashion-brand/checkout.html` Paystack public key matches your live `pk_live_...` merchant key before opening public orders.)*

---

## 2. Deployment, Migration & Verification Sequence

1. **Run Idempotent Database Migration & Seeding**:
   ```bash
   node backend/migrate.js
   ```
   This initializes all PostgreSQL tables (`palettes`, `curations`, `cms_blocks`, `quotations`, `store_settings`, `consultations`, `curated_selections`, `discount_codes`, `shipping_rates`, `riders`, `order_fulfilment_records`, `order_complaints`, `spa_entitlements`, `expenditures`, `analytics_events`, `campaigns`, `ze_credit_ledger`, `style_assistant_messages`, `audit_logs`) and seeds starter Palettes, Curations, Quotations, Nigerian shipping zones, and store defaults.

2. **Configure Paystack Webhook URL**:
   In your Paystack Dashboard → Settings → API Keys & Webhooks, set the webhook URL to:
   ```
   https://<your-api-host>/api/payment/webhook
   ```
   Webhooks are verified with HMAC-SHA512 using `PAYSTACK_SECRET_KEY` and reconcile pending orders (`charge.success`) and completed original-payment refunds (`refund.processed`).

3. **Run Live QA Smoke Verification**:
   ```bash
   node backend/qa-smoke.js --live --url=https://<your-api-host>
   ```
   Confirm all public routes return `200`, `/api/wishlist` returns `410`, invalid webhook signatures return `401`, and protected `/api/admin/*` routes reject unauthenticated requests with `401`.

---

## 3. Founder Day-0 Admin Settings Checklist

Before public launch on **13 December 2026**, sign into `admin.html` with a `super_admin` account and confirm:

1. **Pre-Order Schedule (`CMS, Quotes & Settings` → Pre-order Defaults)**:
   - Confirm `13 December 2026` open date, `13 January 2027` close date, and exact February 2027 expected fulfilment wording shown on Art Pieces and saved onto orders at checkout.
   - Verify Art Pieces launch with selling mode `Pre-order` (with quantity caps or `Custom wear` overrides set where needed).
2. **Consultations & Free Launch-Week Promotion**:
   - Confirm consultation fee (`₦25,000`) and set the exact promotional start/end dates for the complimentary first week of launch.
3. **Delivery Rates & Configurable Free Delivery (`₦100,000`)**:
   - Review Abuja (FCT) and inter-state zone base + per-kg shipping rates.
   - Toggle the `₦100,000` free delivery offer on/off once confirmed by the founder.
4. **Gwarinpa Spa Entitlement Settings**:
   - Confirm the 7-day redemption expiry and verify the SMS/WhatsApp booking number included in automated spa entitlement emails.
5. **Delivery Riders Directory (`Riders & Complaints`)**:
   - Add initial couriers/riders (name, phone number, area/vehicle note) for dispatch assignment.
6. **Editorial Copy (`Our Story` & `Quotations`)**:
   - Review founder-approved `Our Story` copy (and confirm whether to include the founder’s butterfly story) and publish attributed brand Quotations.

---

## 4. Later Phase Status (Implemented)

- **Zë Style Assistant (`style-assistant.html`, `/api/style-assistant/*`)**: Conversational styling guidance grounded in approved Art Pieces, Piece Notes & Care (Nigerian climate & washing), saved body measurements (`suggested_size`), and consultation undertone/colour palette notes — with optional `GEMINI_API_KEY` / `OPENAI_API_KEY` enhancement and deterministic grounded fallback.
- **Advanced Analytics & CSV Exports (`admin.html` → Base Analytics & Finance)**: Repeat buyer rate, first-order vs. returning-customer revenue, funnel step conversion percentages, discount-code campaign attribution, monthly revenue cohorts, and downloadable CSV exports for analytics and expenditures.
- **Optional Future 3PL Automation**: Direct 3PL courier waybill API integration (if transitioning beyond Zë's Location × Weight table + internal Delivery Riders directory).
