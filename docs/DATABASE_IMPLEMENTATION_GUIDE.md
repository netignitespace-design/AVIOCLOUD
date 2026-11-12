# AVIO CLOUD — Database Implementation Guide

**Authoritative Architecture & Execution Guide**  
**Environment:** Supabase PostgreSQL (Source of Truth) + Express/Node.js + React/TypeScript  
**Canonical Table Count:** Exactly 27 Tables  
**Currency:** South African Rand (ZAR) | **VAT:** 15.00% | **Affiliate Commission:** 20.00% Net

---

## 1. Subsystems & Canonical Table Inventory (27 Tables)

The database architecture is strictly partitioned into 6 operational subsystems:

### Subsystem 1: Identity, Access & CRM (6 Tables)
1. `admin_users`: Authoritative platform administrator registry and role management.
2. `client_profiles`: Customer organizations, primary contacts, and billing profiles.
3. `client_invitations`: Cryptographically secure onboarding tokens for customer admins.
4. `management_leads`: Prospective clients and sales opportunities enforcing the exact 7 CRM stages: `new`, `contacted`, `discovery`, `proposal`, `negotiation`, `won`, `lost`.
5. `crm_stage_history`: Immutable pipeline progression log recording previous stage, new stage, and administrator.
6. `crm_followups`: Sales tasks, calls, and reminder schedules.

### Subsystem 2: Service Catalogue & Operations (3 Tables)
7. `service_packages`: Public catalogue of available plans (`hosting-essential`, `hosting-plus`, `custom-build`) with pricing, VAT, and marketing inclusions.
8. `management_services`: Customer-owned provisioned subscriptions and active hosting services (preserves locked price at purchase).
9. `projects`: Custom engineering engagements, timelines, and milestones.

### Subsystem 3: Project Milestones & Deliverables (1 Table)
10. `project_deliverables`: Dedicated relational entity for design mockups, prototypes, staging links, milestone signoffs, client feedback, and approvals.

### Subsystem 4: Commerce, Billing & Payments (6 Tables)
11. `direct_orders`: Customer purchase intent created during checkout initiation.
12. `invoices`: Formal tax invoices with 15% VAT, subtotal, total, remaining balance, and due dates.
13. `invoice_items`: Itemized lines attached to invoices.
14. `payments`: Immutable ledger of verified gateway payments (Paystack, manual EFT).
15. `checkout_sessions`: Paystack checkout redirect sessions and reference states.
16. `webhook_events`: Idempotency registry for raw gateway webhook payloads.

### Subsystem 5: Customer Support & Transcripts (2 Tables)
17. `support_tickets`: Support requests, technical incidents, and SLA tracking.
18. `ticket_messages`: Conversation transcripts with nullable sender ID and attachment metadata.

### Subsystem 6: Affiliate Engine & System Governance (9 Tables)
19. `affiliates`: Approved partner affiliates with unique referral tracking codes and POPIA-protected banking data.
20. `affiliate_applications`: Intake applications from prospective partners.
21. `affiliate_clicks`: First-touch attribution clickstream.
22. `affiliate_referrals`: Lead and client attribution tracking with strict 30-day window and conversion locking (`is_locked`).
23. `affiliate_commissions`: Authoritative ledger recording 20% Net Commission ($\text{Gross} / 1.15 \times 0.20$).
24. `affiliate_payouts`: Settlement batches executed to pay affiliates via South African EFT.
25. `affiliate_settings`: Global programme configuration (default 30-day cookie window, R1,000 minimum payout).
26. `notifications`: In-app notification inbox for clients, affiliates, and admins.
27. `audit_logs`: Append-only, tamper-proof security and financial audit trail.

---

## 2. Core Business & Financial Rules

### 1. Integer Cents & Currency
All monetary values in the database are stored as `BIGINT` representing South African Rand Cents (`100 cents = R 1.00`). Floating-point types are strictly forbidden.

### 2. South African VAT Math
- **Rate:** 15.00%
- Invoices store:
  - `subtotal_cents`: Pre-tax billable amount.
  - `vat_cents`: Exact calculated VAT ($\text{round}(\text{subtotal\_cents} \times 0.15)$).
  - `total_cents`: Gross amount payable ($\text{subtotal\_cents} + \text{vat\_cents}$).

### 3. Affiliate Commission Math
Affiliate commissions are calculated strictly on **Net Collected Revenue** excluding VAT:
$$\text{net\_amount\_cents} = \text{round}\left(\frac{\text{gross\_collected\_cents}}{1.15}\right)$$
$$\text{commission\_amount\_cents} = \text{round}\left(\text{net\_amount\_cents} \times 0.20\right)$$
- If a client makes a partial payment, commission applies strictly to the actual collected amount.
- Duplicate payments cannot trigger duplicate commissions due to the `UNIQUE (affiliate_id, payment_id)` constraint on `affiliate_commissions`.

### 4. 30-Day Affiliate Attribution Window & Locking
- Every referral has `attribution_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days')`.
- Once a lead submits a qualified enquiry or converts to a client profile, `is_locked` is set to `true`.
- Locked attributions remain permanently credited for subsequent recurring invoice payments according to agreement rules.
- Unlocked referrals whose timestamp exceeds `attribution_expires_at` are ineligible for commission.

---

## 3. Row Level Security & Access Rules

Row Level Security is enabled on **all 27 tables**:
- **Anonymous Users (`anon`):**
  - Can `INSERT` into `management_leads`, `affiliate_applications`, `affiliate_clicks`, `direct_orders`.
  - Can `SELECT` from `service_packages` (where `is_active = true`), valid `client_invitations`, and `checkout_sessions`.
- **Authenticated Clients (`client`):**
  - Read access strictly restricted to rows where `client_id = public.get_current_client_id()`.
  - Can update contact details on `client_profiles`.
  - Can create support tickets and messages on own account.
  - Can update review status and feedback on `project_deliverables`.
- **Authenticated Affiliates (`affiliate`):**
  - Read access strictly restricted to rows where `affiliate_id = public.get_current_affiliate_id()`.
  - Direct database updates to `banking_details` are forbidden; changes must go through `PUT /api/portal/affiliates/payout-details` with POPIA masking.
- **Authenticated Administrators (`admin_users`):**
  - Granted full operational access via `public.is_admin()` validation.
  - Granted `SELECT`-only access on `audit_logs`.
- **Service Role (Backend Server):**
  - Bypasses RLS to execute webhook processing, payments recording, invoice reconciliation, and append-only audit logging.

---

## 4. Migration Execution Sequence

When authorized to apply the schema to Supabase, run the numbered migration files in exact order:

1. `supabase/migrations/0001_identity_and_crm.sql`
2. `supabase/migrations/0002_services_and_deliverables.sql`
3. `supabase/migrations/0003_commerce_and_payments.sql`
4. `supabase/migrations/0004_support_and_tickets.sql`
5. `supabase/migrations/0005_affiliate_engine_and_governance.sql`
6. `supabase/migrations/0006_rls_and_security.sql`
7. `supabase/migrations/0007_storage_and_admin_provisioning.sql`

---

## 5. Safe Reset Precautions

If clearing historical development data prior to migration execution:
- **Never** execute `DROP SCHEMA public CASCADE`.
- **Never** execute `SET session_replication_role = replica`.
- Run `supabase/reset/clean_application_schema.sql` via Supabase SQL Editor or CLI.
- This drops only application-owned tables in reverse dependency order while leaving `auth`, `storage`, and `extensions` completely intact.
