# AVIO CLOUD — Phase 3.6 Staging Migration & Verification Package

**Target Migration:** `0013_phase_3_6_vat_and_financial_integrity.sql`  
**Prerequisite Chain:** `0001` through `0012` in `../migrations/`  
**Verified Defaults:** `company_name = 'AVIO CLOUD'`, `support_email = 'hello@aviocloud.space'`, `support_phone = '0692410916'`, `default_currency = 'ZAR'`, `vat_enabled = false`.

---

## 1. Prerequisite Checklist

Verify all of the following BEFORE executing Migration `0013` in staging or production:

- [ ] Target database is **isolated staging / disposable PostgreSQL** (NEVER run validation tests against production).
- [ ] Supabase core schemas exist (`auth`, `storage`, `extensions`, `public`) along with roles `anon`, `authenticated`, `service_role`, and `postgres` / `supabase_admin`.
- [ ] PostgreSQL extensions `uuid-ossp` and `pgcrypto` are enabled.
- [ ] Migrations `0001` through `0012` have been applied in strict numerical order (`0001` -> `0012`).
- [ ] A fresh **pre-migration database snapshot / backup** exists before touching a staging clone or production instance.
- [ ] No unverified banking details, CIPC numbers, or VAT registration numbers are seeded; `company_settings` defaults to `vat_enabled = false`.
- [ ] Application servers running old code can continue settling Paystack/EFT payments while `0013` is applied (verified: `settle_invoice_payment_atomic` keeps its exact 11-parameter signature and JSONB output shape), **and new Phase 3.6 application code is deployed strictly AFTER `0013` succeeds**.

---

## 2. Exact Migration Execution Order (`0001` – `0013`)

1. `../migrations/0001_identity_and_crm.sql`
2. `../migrations/0002_services_and_deliverables.sql`
3. `../migrations/0003_commerce_and_payments.sql`
4. `../migrations/0004_support_and_tickets.sql`
5. `../migrations/0005_affiliate_engine_and_governance.sql`
6. `../migrations/0006_rls_and_security.sql`
7. `../migrations/0007_storage_and_admin_provisioning.sql`
8. `../migrations/0008_followups_and_reminders.sql`
9. `../migrations/0009_auth_and_permissions_hardening.sql`
10. `../migrations/0010_atomic_payment_settlement.sql`
11. `../migrations/0011_atomic_crm_stage_and_conversion.sql`
12. `../migrations/0012_seed_hosting_enterprise_package.sql`
13. `../migrations/0013_phase_3_6_vat_and_financial_integrity.sql`

> Note: `0013` starts with an exhaustive preflight `DO $$ ... $$` block validating prerequisite tables, columns, RPCs (`settle_invoice_payment_atomic`, `update_management_lead_stage_atomic`, `convert_management_lead_to_client_atomic`), triggers, indexes, and constraints from `0001–0012`. Any mismatch aborts cleanly before any DDL executes.

---

## 3. Staging Validation Environments (Run Both Before Production)

### Environment A: Fresh Disposable PostgreSQL / Supabase Instance
1. Create an isolated local or branch Supabase/PostgreSQL instance.
2. Replay `0001` through `0013` in exact numerical order (`./replay-staging.sh --fresh` with `STAGING_DATABASE_URL` set).
3. Re-run `0013` a second time to verify full migration idempotency (`ON CONFLICT DO NOTHING`, `CREATE OR REPLACE`, safe DDL).
4. Execute `01_verify_readonly_schema_and_data.sql`, `02_verify_function_signatures.sql`, `03_verify_rls_and_privileges.sql`, and `04_verify_financial_integration_rollback_test.sql`.

### Environment B: Staging Clone of Existing Production Schema & Representative Data
1. Restore an anonymized/cloned snapshot of the existing database (`0001`–`0012` + historical invoices, payments, affiliates, and packages) into an isolated staging DB.
2. Apply `0013_phase_3_6_vat_and_financial_integrity.sql` (`./replay-staging.sh --upgrade`).
3. Verify legacy payment backfill (`payment_vat_allocations` / `payments.allocated_vat_cents`) leaves historical invoice totals intact and `company_settings` does not overwrite any existing admin-entered values.
4. Execute `01` through `04` verification scripts, then deploy the Phase 3.6 application build to staging and run end-to-end UI + Paystack test-mode smoke tests.

---

## 4. Backward-Compatibility Analysis & Deployment Sequencing

### Why Application-First Deployment Fails
Deploying the Phase 3.6 application **before** Migration `0013` will fail at runtime because:
- `createInvoiceInSupabase` writes `vat_rate_bps`, `vat_enabled`, and `tax_snapshot` into `public.invoices`.
- `voidInvoiceInSupabase`, `getAllClientsDirectoryFromSupabase`, and `getClientDetailFromSupabase` query `invoices.superseded_by_invoice_id`.
- Admin refund/dispute, invoice reissue, commission reversal, and affiliate EFT payout handlers invoke `0013` RPCs (`record_payment_refund_or_dispute_atomic`, `reissue_replacement_invoice_atomic`, `reverse_affiliate_commission_atomic`, `process_affiliate_payout_eft_atomic`).

### Why Database-First Deployment Is Safe
Migration `0013` is backward-compatible with pre-3.6 application code during a brief rollout window:
- `settle_invoice_payment_atomic` preserves the **exact 11-parameter signature and JSONB response contract** from Migration `0010`.
- All new columns added to `invoices`, `payments`, `notifications`, `affiliate_commissions`, and `affiliate_payouts` are nullable or defaulted (`ADD COLUMN IF NOT EXISTS`).
- `company_settings`, `public_tax_settings`, and `affiliate_commission_reversals` are net-new objects.

### Required Safe Staging Sequence
1. Create isolated staging database (Environment A fresh + Environment B staging clone).
2. Replay migrations `0001–0013` (fresh) / `0013` (clone).
3. Run `01`–`04` SQL verification scripts (`schema`, `pg_proc` signatures, `RLS`/grants, transactional financial integration).
4. Deploy updated Phase 3.6 application build to staging.
5. Run end-to-end staging tests (`npm test` + Paystack test checkout + Admin Company/VAT Settings + Refund/Reissue/Payout checks).
6. Resolve any staging defects and repeat verification.

### Recommended Production Sequence (Database-First Coordinated Rollout)
1. **Snapshot:** Create a point-in-time recovery checkpoint / manual Supabase snapshot.
2. **Database First:** Run `supabase/migrations/0013_phase_3_6_vat_and_financial_integrity.sql` (includes `NOTIFY pgrst, 'reload schema';`).
3. **DB Smoke Check:** Run `01_verify_readonly_schema_and_data.sql`, `02_verify_function_signatures.sql`, and `03_verify_rls_and_privileges.sql` (read-only).
4. **Deploy Application:** Roll out the Phase 3.6 application build (`dist/` + `server/`) with `NODE_ENV=production`.
5. **Production Smoke Verify:** Verify `GET /api/public/tax-settings` returns `companyName: "AVIO CLOUD"`, `supportEmail: "hello@aviocloud.space"`, `supportPhone: "0692410916"`, `vatActive: false`, and zero banking fields.

---

## 5. Rollback & Recovery Considerations

- **Before any Phase 3.6 financial mutations (zero post-0013 refunds/reissues/reversals):**
  1. Roll back application deployment to the previous stable build (`dd45b04c995f073ac18134090766b4b451ada7e6`).
  2. Restore the pre-migration Supabase snapshot/PITR point (preferred), OR if reverting schema without snapshot restore, note that `0013` is an additive forward-only ledger migration — restoring the Migration `0010` definitions of `reconcile_invoice_on_payment()` and `settle_invoice_payment_atomic()` would be required alongside dropping `0013` triggers/views.
- **After live payments, refunds, or commission reversals have occurred under `0013`:**
  - **NEVER drop `payment_vat_allocations` / `affiliate_commission_reversals` or strip `allocated_vat_cents` in place**, as doing so breaks audit-log immutability and ledger reconciliation.
  - Roll back using **application rollback only** (if compatible) or **point-in-time recovery + compensating financial entries** reviewed by Finance Operations.
