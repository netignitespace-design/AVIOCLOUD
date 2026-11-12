# AVIO CLOUD — Database Verification Checklist

**Pre-Flight & Post-Deployment Acceptance Test Matrix**  
**Environment:** Supabase PostgreSQL Database Implementation

This checklist defines the formal verification test cases to execute after applying the canonical migrations.

---

## 1. Authentication & Role-Based Access Control

- [ ] **TC-AUTH-01: Admin Identity Verification**
  - Verify that `admin_users` contains an active record for `netignite.space@gmail.com` with `role = 'super_admin'`.
  - Attempting to access admin routes with a non-admin JWT must return HTTP 403 Forbidden.
- [ ] **TC-AUTH-02: User Metadata Independence**
  - Verify that admin privileges are derived strictly from `admin_users` or secure JWT claims, never from user-editable `raw_user_meta_data`.
- [ ] **TC-AUTH-03: Client Data Isolation**
  - Authenticate as Client A. Query `client_profiles`, `invoices`, `management_services`, and `projects`.
  - Confirm that records belonging to Client B are not returned.
- [ ] **TC-AUTH-04: Affiliate Data Isolation**
  - Authenticate as Affiliate X. Query `affiliate_referrals`, `affiliate_commissions`, and `affiliate_payouts`.
  - Confirm that records belonging to Affiliate Y are not returned.

---

## 2. CRM Pipeline & Stage Tracking

- [ ] **TC-CRM-01: 7 Canonical Stages Validation**
  - Insert a lead with `pipeline_stage = 'new'`. Confirm success.
  - Attempt to update `pipeline_stage` to an unapproved value (e.g. `'qualified'` or `'closed'`). Database check constraint must reject the update.
- [ ] **TC-CRM-02: Automated Stage History Trigger**
  - Update `pipeline_stage` from `'new'` to `'contacted'`.
  - Verify that `crm_stage_history` automatically logs a new entry with `from_stage = 'new'`, `to_stage = 'contacted'`, and current timestamp.
- [ ] **TC-CRM-03: Lead Conversion to Client**
  - Set `converted_client_id` to a valid `client_profiles.id`. Confirm foreign key integrity.

---

## 3. Service Catalogue & Subscriptions

- [ ] **TC-CAT-01: Public Package Listing**
  - Query `service_packages` as an unauthenticated user (`anon`). Confirm active packages are returned with subtotal, VAT, and total amounts.
- [ ] **TC-CAT-02: Price Immutability on Subscriptions**
  - Provision a subscription in `management_services` referencing `hosting-essential` with `agreed_price_cents = 20000`.
  - Update the catalogue price of `hosting-essential` in `service_packages` to `25000`.
  - Verify that the customer's subscription in `management_services` remains locked at `20000`.

---

## 4. Projects & Deliverables

- [ ] **TC-PRJ-01: Relational Deliverable Insertion**
  - Insert a deliverable into `project_deliverables` for a valid project. Confirm default status is `'pending'`.
- [ ] **TC-PRJ-02: Client Approval Workflow**
  - Authenticate as the project owner. Call `POST /api/portal/projects/:id/deliverables/:delId/approve`.
  - Verify `project_deliverables.status` updates to `'approved'` and `approved_at` is set.
- [ ] **TC-PRJ-03: Client Feedback Workflow**
  - Authenticate as the project owner. Call `POST /api/portal/projects/:id/deliverables/:delId/feedback` with revision notes.
  - Verify `project_deliverables.status` updates to `'revisions_requested'` and `feedback` text is recorded.

---

## 5. Billing, Invoices & Paystack Reconciliation

- [ ] **TC-FIN-01: 15% VAT Math & Integer Cents**
  - Create an invoice with subtotal R 1,000.00 (`100000` cents).
  - Verify calculated `vat_cents` is `15000` (R 150.00) and `total_cents` is `115000` (R 1,150.00).
- [ ] **TC-FIN-02: Payment Reconciliation Trigger**
  - Insert a payment for `115000` cents with `payment_status = 'success'`.
  - Verify `trg_reconcile_invoice_payment` automatically updates `invoices.remaining_balance_cents` to `0` and `invoices.status` to `'paid'`.
- [ ] **TC-FIN-03: Partial Payment Handling**
  - Create an invoice for `115000` cents.
  - Insert a payment of `50000` cents.
  - Verify `invoices.remaining_balance_cents` is `65000` and `invoices.status` remains `'issued'`.
- [ ] **TC-FIN-04: Webhook Idempotency**
  - Deliver a Paystack webhook event with reference `test_ref_001`. Confirm event is recorded in `webhook_events`.
  - Deliver the exact same webhook payload again. Confirm the backend detects the duplicate `idempotency_key` and does not process duplicate payments or invoices.

---

## 6. Affiliate Attribution & Commissions

- [ ] **TC-AFF-01: 30-Day Attribution Window**
  - Record an affiliate referral. Confirm `attribution_expires_at` is exactly 30 days in the future.
- [ ] **TC-AFF-02: Conversion Locking**
  - When the lead converts to a client profile, confirm `is_locked` is set to `true`.
- [ ] **TC-AFF-03: 20% Net Commission Calculation**
  - Settle an invoice payment of `115000` cents (gross).
  - Verify commission formula:
    - $\text{Net} = \text{round}(115000 / 1.15) = 100000$ cents.
    - $\text{Commission} = \text{round}(100000 \times 0.20) = 20000$ cents (R 200.00).
  - Verify `affiliate_commissions` records `qualifying_amount_cents = 115000`, `net_amount_cents = 100000`, and `commission_amount_cents = 20000`.
- [ ] **TC-AFF-04: Duplicate Commission Prevention**
  - Attempt to insert a second commission for the same `(affiliate_id, payment_id)`.
  - Database constraint `uq_affiliate_payment` must reject the second insert.
- [ ] **TC-AFF-05: Sensitive Banking Protection**
  - Attempt to update `affiliates.banking_details` directly from a client browser session. RLS must reject the write.
  - Update via `PUT /api/portal/affiliates/payout-details`. Verify account numbers are masked (`****1234`) in the response and an entry is logged in `audit_logs`.

---

## 7. Storage & Append-Only Audit Logs

- [ ] **TC-LOG-01: Audit Log Immutability**
  - Authenticate as an administrator. Query `audit_logs`. Confirm read access.
  - Attempt to execute `UPDATE public.audit_logs SET description = 'modified'`. Query must be rejected.
  - Attempt to execute `DELETE FROM public.audit_logs`. Query must be rejected.
- [ ] **TC-STR-01: Private Storage Access**
  - Attempt to download a document from `contracts-and-documents` via a direct public URL. Request must return 403 Forbidden.
  - Generate a signed URL with 3600s expiration via backend service role. Confirm download succeeds.
