# AVIO CLOUD — Phase 3.6 Direct Production Rollout Runbook

This runbook governs the direct production rollout of **Phase 3.6 (Central Tax Policy, VAT Engine, Replacement Invoicing, Append-Only Affiliate Reversals & Financial Integrity)** on the live **AVIO CLOUD** Supabase + Vercel deployment.

> **Deployment Strategy:** Staging is intentionally skipped for this rollout. Production database and Vercel changes MUST only be executed after completing all preflight, backup, and environment gates below.

---

## 1. Repository Synchronization (`netignitespace-design/AVIOCLOUD`)

Verify local changes against `origin/main` (known remote commit `dd45b04c995f073ac18134090766b4b451ada7e6`) from an authenticated workstation:

```bash
git status
git fetch origin main
git diff --stat origin/main

# Inspect changes and stage verified Phase 3.6 + production-hardening files
git add package.json \
  server/app.ts \
  server/companySettingsService.ts \
  server/db.ts \
  server/packagesService.ts \
  server/paystackConfigService.ts \
  server/paystackPaymentGateway.ts \
  server/paystackRoutes.ts \
  server/portalRoutes.ts \
  server/supabasePortalService.ts \
  scripts/test-phase3-6-financial-integrity.ts \
  scripts/test-admin-security.ts \
  scripts/test-phase2-1-1-crm-corrections.ts \
  supabase/production-rollout/ \
  docs/PRODUCTION_ROLLOUT_PHASE_3_6.md

npm run typecheck
npm run build
npm test

git commit -m "Phase 3.6: VAT engine, financial integrity & direct production rollout hardening"
git push origin main
```

**Vercel Production Auto-Deploy Discipline:** If Vercel auto-deploys from `main`, **pause/hold Production auto-deploy OR delay merging into `main` until Migration `0013` has been verified and committed in Production Supabase** (prevent serving Phase 3.6 application code against a pre-`0013` schema).

---

## 2. Production Backup & Recovery Checklist (BEFORE Running 0013)

1. **Supabase Point-in-Time Recovery (PITR) / Dashboard Backups:**
   - Open Supabase Dashboard → **Database → Backups** on the production project.
   - Confirm either PITR is active (record exact UTC timestamp before executing `0013`) or trigger/verify a fresh manual/scheduled database backup snapshot.
   - **Do NOT proceed with `0013` without a confirmed restore point.**
2. **Manual Logical Export (`pg_dump`) Safety Snapshot:**
   Run from a trusted operator terminal using your production direct Postgres connection string (never commit dumps or connection strings to git):
   ```bash
   # Timestamped schema-only snapshot (pre-0013)
   pg_dump "$PRODUCTION_DATABASE_URL" --schema=public --schema-only --no-owner --no-privileges \
     -f "aviocloud_prod_pre0013_schema_$(date -u +%Y%m%dT%H%M%SZ).sql"

   # Timestamped full data + schema snapshot (custom compressed format for pg_restore)
   pg_dump "$PRODUCTION_DATABASE_URL" --schema=public -Fc --no-owner --no-privileges \
     -f "aviocloud_prod_pre0013_full_$(date -u +%Y%m%dT%H%M%SZ).dump"
   ```
3. **Partial-Execution Detection:**
   - `supabase/migrations/0013_phase_3_6_vat_and_financial_integrity.sql` is wrapped in a single explicit `BEGIN; ... COMMIT;` transaction block.
   - If any preflight check or DDL statement throws an exception, PostgreSQL rolls back the **entire transaction** automatically (leaving 0 partial objects).
   - If you ever suspect an external runner split statements without `BEGIN`/`COMMIT`, run Check 4 of `supabase/production-rollout/01_readonly_production_preflight.sql` to verify zero half-applied `0013` objects exist.
4. **Rollback Strategy & Honest Limitations:**
   - **Pre-commit failure:** Automatic atomic rollback by PostgreSQL (`ROLLBACK`).
   - **Post-commit rollback:** Migration `0013` performs irreversible additive schema + backfill (`company_settings`, `affiliate_commission_reversals`, backfilled `payments.allocated_vat_cents`, immutability triggers, replaced `settle_invoice_payment_atomic` & `reconcile_invoice_on_payment`). There is **NO clean destructive down-migration** once live payments/reversals occur post-`0013`.
   - **Recovery procedure if rollback is needed after commit:**
     1. Immediately disable incoming traffic or revert Vercel production deployment to the previous compatible build (`dd45b04c995f073ac18134090766b4b451ada7e6` or earlier pre-3.6 commit).
     2. Restore Production Supabase from PITR to the exact UTC pre-0013 checkpoint (or restore `pg_restore` snapshot to a clean recovery database).

---

## 3. Read-Only Production Preflight (Mandatory Before 0013)

Execute **`supabase/production-rollout/01_readonly_production_preflight.sql`** in the Production Supabase SQL Editor (read-only).

Stop immediately if **any** of the following occur:
- Check 1 does not match the intended production database/project.
- Check 3 shows any missing table among the 27 canonical tables or `rls_enabled = false`.
- Check 4 shows unexpected partial `0013` objects.
- Check 7 does not show `settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)` with `settle_fn_overload_count = 1`.
- Check 8 shows `anon` holding `SELECT` on financial/audit tables or `admin_users` rows with `valid_auth_fk = false`.
- Check 10 returns **any non-zero** `offending_rows` count.

---

## 4. Production Execution Package for Migration 0013

### Preconditions
- [ ] All 10 Read-Only Preflight checks passed.
- [ ] Production backup / PITR UTC checkpoint recorded.
- [ ] Vercel Production deploy paused/held on current compatible code until `0013` commits cleanly.
- [ ] Migrations `0001` through `0012` are NOT modified (`0001–0012` remain immutable).

### Execution Steps
1. Open **Supabase Dashboard → SQL Editor** (or `psql "$PRODUCTION_DATABASE_URL" -v ON_ERROR_STOP=1`) for the verified **Production** project.
2. Execute `supabase/migrations/0013_phase_3_6_vat_and_financial_integrity.sql` **as a single transaction**.
3. Expected notice output upon success:
   - `NOTICE: SUCCESS: Migration 0013 exhaustive preflight checks (0001–0012 baseline + compatibility + data sanity) passed.`
   - Transaction ends with `COMMIT;` followed by `NOTIFY pgrst, 'reload schema';`.
4. Immediately run **`supabase/production-rollout/02_post_migration_0013_verify.sql`** to confirm:
   - `company_settings.id = 1`: `vat_enabled = false`, `support_email = 'hello@aviocloud.space'`, `support_phone = '0692410916'`, unverified legal/CIPC/VAT/banking fields = `NULL`.
   - `public.get_effective_tax_policy(CURRENT_DATE)` returns `vat_active = false`, `effective_vat_rate_bps = 0`.
   - `payments`: `0` rows with `payment_status IN ('success','refunded','disputed','failed')` and `allocated_vat_cents IS NULL`.
   - Exact 11-parameter `settle_invoice_payment_atomic` preserved with `SECURITY DEFINER` and `service_role` execute grant only.
   - `NOTIFY pgrst, 'reload schema';` refreshed PostgREST schema cache cleanly.

---

## 5. Vercel Production Environment & Paystack Live Checklist

Configure all required environment variables in **Vercel → Project → Settings → Environment Variables (Production scope only)** before promoting the Phase 3.6 build:

| Variable | Required in Prod | Scope | Notes / Safety Rules |
|---|---|---|---|
| `NODE_ENV` | `production` | Server | Enforces fail-closed auth, no dev/test fallbacks, strict Paystack/Supabase checks |
| `SUPABASE_URL` | **Required** | Server | Live production Supabase HTTPS URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required** | Server (Secret) | Privileged service role key — NEVER expose to client or logs |
| `SUPABASE_ANON_KEY` | **Required** | Server | Production anon/publishable key |
| `VITE_SUPABASE_URL` | **Required** | Client (Public) | Same production Supabase HTTPS URL |
| `VITE_SUPABASE_ANON_KEY` | **Required** | Client (Public) | Safe public anon key only |
| `PAYSTACK_ENV` | `live` | Server | Live Paystack mode (do not use `test` in production unless deliberately maintenance-testing) |
| `PAYSTACK_PUBLIC_KEY` | **Required** | Server (`pk_live_...`) | Live Paystack public key — never `pk_test_aviocloud_placeholder` |
| `PAYSTACK_SECRET_KEY` | **Required** | Server Secret (`sk_live_...`) | Live Paystack secret key — never committed |
| `PAYSTACK_WEBHOOK_SECRET` | **Required** | Server Secret | Paystack Live Webhook signing secret (leave blank only if Paystack uses Secret Key HMAC; explicit secret recommended) |
| `CRON_SECRET` | **Required** | Server Secret | Random 32+ char token used by Vercel Cron (`Authorization: Bearer <CRON_SECRET>`) to authorize `/api/cron/process-renewals` and `/api/cron/process-followup-reminders` |
| `ENCRYPTION_SECRET` | **Required** | Server Secret | Dedicated 32+ char AES-256-GCM key for banking details encryption (keeps decryption independent of `SUPABASE_SERVICE_ROLE_KEY` rotation) |
| `PUBLIC_URL` | `https://aviocloud.space` | Server | Authoritative origin for Paystack callback & webhook URLs |
| `APP_URL` | `https://aviocloud.space` | Server | Canonical origin for client invitation emails |
| `TRUST_PROXY` | `1` | Server | Accurate client IP detection behind Vercel reverse proxy for rate limiters |
| `RESEND_API_KEY` | Recommended | Server Secret | Transactional email delivery (`onboarding` invites, contact alerts) |
| `CONTACT_EMAIL` | `hello@aviocloud.space` | Server | Admin lead/contact inbox |

### Paystack Live Dashboard Setup
1. Log into **Paystack Dashboard (LIVE mode)**.
2. Set Webhook URL to: `https://aviocloud.space/api/payments/webhook/paystack`.
3. Copy Live `pk_live_...`, `sk_live_...`, and webhook signing secret into Vercel Production Environment Variables.
4. **Never** rely on `server/data/paystack-config.json` in production (`vercel` serverless filesystem is read-only; env vars always take precedence).
5. Confirm `vercel.json` routes `/api/(.*)` -> `/api/index.ts`, SPA fallback `/(.*)` -> `/index.html`, and cron schedule `/api/cron/process-renewals` (`0 6 * * *`).

### Financial & Legal Configuration Rules
- Support email MUST remain `hello@aviocloud.space` and phone `0692410916`.
- `company_settings.vat_enabled` MUST remain `false` (0% VAT) until official SARS VAT registration number + effective date are verified and saved by an admin.
- Unverified company registration numbers, physical/postal addresses, and EFT banking details MUST remain blank/`NULL` until verified.

---

## 6. Production Smoke Test Plan (18 Checks)

### Group A — Read-Only & Non-Mutating Production Verification Checks (Safe Immediately After Deploy)
1. **System Health (`/api/system/status`)**: `GET https://aviocloud.space/api/system/status` returns HTTP `200` with `supabaseConnected: true` and exposes zero secrets.
2. **Paystack Public Key (`/api/payments/paystack/public-key` & `/api/payments/public-key`)**: Returns HTTP `200` with live `pk_live_...` key, `environment: "live"`, `enabled: true`, and ZERO placeholder keys.
3. **Public Tax Settings (`/api/public/tax-settings`)**: Returns HTTP `200` with `vatEnabled: false`, `vatActive: false`, `effectiveVatRateBps: 0`, `supportEmail: "hello@aviocloud.space"`, `supportPhone: "0692410916"`.
4. **Public Packages (`/api/public/service-packages` / `/api/services/packages`)**: Returns live `public.service_packages` including Enterprise at R 0 VAT (`totalCents === subtotalCents` while VAT disabled).
5. **Unauthenticated Portal Protection**: `GET /api/portal/admin/overview`, `/api/portal/admin/invoices`, `/api/portal/admin/company-settings` without Bearer token return HTTP `401`.
6. **Cron Unauthenticated Rejection**: `POST /api/cron/process-renewals` and `/api/cron/process-followup-reminders` with no header, spoofed `User-Agent: vercel-cron/1.0`, or legacy dev secret return HTTP `401`.
7. **Paystack Webhook Invalid Signature Rejection**: `POST /api/payments/webhook/paystack` with invalid `x-paystack-signature` returns HTTP `401` (verifies raw-body HMAC guard is active on Vercel serverless).
8. **SPA Routing & Meta**: Public routes (`/`, `/managed-hosting`, `/website-design`, `/affiliates`, `/login`) render without console errors, show canonical domain/contact info, and display `0%` VAT on package cards.
9. **Admin Login & Supabase JWT Session**: Authenticated admin logs into `/admin` using real Supabase Auth session (no test-header fallback).
10. **Admin Company & Tax Settings Read**: `/admin/settings` displays `AVIO CLOUD`, `hello@aviocloud.space`, `0692410916`, VAT disabled, and blank unverified banking/legal fields.
11. **Admin Invoices / Clients / CRM Read**: Existing production leads, clients, invoices, services, and `audit_logs` load cleanly with no `42703` or `500` errors.
12. **Affiliate Portal Auth & Balance Summary Read**: Authenticated approved affiliate loads `/affiliates` overview and sees balance breakdown from `affiliate_balance_summary` without exposing admin/client PII.

### Group B — Controlled Production Financial & Write Verification Checks (Operator-Authorized Only)
> **WARNING:** Never execute live money movements, real refunds, real EFT payouts, or fake client records in production without explicit operator sign-off and cleanup/audit accountability.

13. **Admin Package Update Write & Audit Log FK Check**: Edit a non-critical package description/sort order temporarily and revert; confirm HTTP `200` and `audit_logs.actor_id` records the admin's `auth.users.id` (zero FK `23503` errors).
14. **Admin Company Settings Non-Financial Save**: Confirm saving support hours/notes (keeping `vat_enabled = false`) persists cleanly and writes `audit_logs`.
15. **Draft Invoice Tax Snapshot & `vat_enabled = false` Check**: Create a test **draft** invoice (do NOT issue to a real client; void/cancel afterward if created for a QA client); verify `vat_rate_bps = 0`, `vat_cents = 0`, `tax_snapshot` persisted cleanly.
16. **Controlled Onboarding Checkout Initialization (`POST /api/services/paystack/initialize` — No Charge)**: Using a dedicated internal QA onboarding order/email (or stopping before card submission), verify Paystack returns a live `https://checkout.paystack.com/...` URL and records an `initialized` row in `checkout_sessions` without settling payment.
17. **Controlled Minimum-Amount Live Checkout + Webhook Idempotency + Atomic Settlement (ONLY if Authorized)**: Complete a minimal-amount authorized QA transaction in Paystack, confirm single webhook settlement, confirm `checkout_sessions.status = 'verified'`, confirm `payments.allocated_vat_cents` populated, confirm replay webhook returns `{ duplicate: true }` with zero double-credit, and confirm `audit_logs` recorded `SETTLE_INVOICE_PAYMENT`.
18. **Refund / Reversal / Replacement Invoice Verification (ONLY on Authorized QA Payment/Invoice)**: Test `record_payment_refund_or_dispute_atomic`, `reverse_affiliate_commission_atomic` (append-only `affiliate_commission_reversals` row), and `reissue_replacement_invoice_atomic` ONLY on the controlled QA invoice, verifying `superseded_by_invoice_id` blocks payment against the old invoice and clean audit entries exist.
