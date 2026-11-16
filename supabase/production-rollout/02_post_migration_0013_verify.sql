-- ============================================================================
-- AVIO CLOUD — Post-Migration 0013 Read-Only Verification Script (Production)
-- Run immediately AFTER Migration 0013 commits to confirm all schema, data,
-- VAT safety, RPC signatures, triggers, and least-privilege RLS/grants.
-- ============================================================================

-- 1. Confirm Central Company & Tax Settings singleton (VAT MUST remain OFF until verified)
SELECT
    id,
    company_name,
    vat_enabled,
    vat_registration_number,
    vat_effective_date,
    default_vat_rate_bps,
    default_currency,
    support_email,
    support_phone,
    invoice_prefix,
    default_payment_terms,
    (legal_entity_name IS NULL)            AS legal_entity_unverified_null,
    (company_registration_number IS NULL)  AS cipc_reg_unverified_null,
    (bank_account_number IS NULL)          AS bank_account_unverified_null
FROM public.company_settings;

-- 2. Confirm effective tax policy & public_tax_settings view report VAT disabled (0 bps)
SELECT * FROM public.get_effective_tax_policy(CURRENT_DATE);
SELECT * FROM public.public_tax_settings;

-- 3. Confirm zero unbackfilled NULL allocated_vat_cents on historical payments
SELECT
    payment_status,
    COUNT(*)                                             AS total_rows,
    COUNT(*) FILTER (WHERE allocated_vat_cents IS NULL)  AS null_allocated_vat_rows,
    COALESCE(SUM(allocated_vat_cents), 0)                AS sum_allocated_vat_cents
FROM public.payments
GROUP BY payment_status
ORDER BY payment_status;

-- 4. Confirm invoice VAT sum == paid VAT allocations for fully paid invoices
SELECT
    COUNT(*) AS mismatched_fully_paid_invoices
FROM public.invoices i
JOIN (
    SELECT invoice_id, SUM(amount_cents) AS paid_cents, SUM(allocated_vat_cents) AS paid_vat_cents
    FROM public.payments
    WHERE payment_status = 'success'
    GROUP BY invoice_id
) p ON p.invoice_id = i.id
WHERE i.status = 'paid'
  AND p.paid_cents = i.total_cents
  AND p.paid_vat_cents <> i.vat_cents;

-- 5. Confirm all Phase 3.6 functions exist with exact expected signatures & zero stray overloads
SELECT
    p.oid::regprocedure::text AS signature,
    p.prosecdef AS is_security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'get_effective_tax_policy',
      'get_effective_vat_rate_bps',
      'round_mul_div_half_up_bigint',
      'commission_payment_is_settled',
      'allocate_or_get_payment_vat_cents',
      'backfill_legacy_payment_vat_allocations',
      'settle_invoice_payment_atomic',
      'reverse_affiliate_commission_atomic',
      'record_payment_refund_or_dispute_atomic',
      'reissue_replacement_invoice_atomic',
      'process_affiliate_payout_eft_atomic',
      'enforce_payment_vat_immutability',
      'enforce_commission_and_reversal_immutability',
      'reconcile_invoice_on_payment'
  )
ORDER BY signature;

-- 6. Confirm unique indexes & immutability triggers created by 0013
SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
      'uq_invoices_active_service_billing_period',
      'uq_invoices_supersedes_invoice_id',
      'idx_invoices_superseded_by_invoice_id',
      'uq_notifications_idempotency_key',
      'uq_affiliate_payouts_idempotency_key',
      'uq_affiliate_commission_reversal_commission'
  )
ORDER BY indexname;

SELECT c.relname AS table_name, tg.tgname AS trigger_name
FROM pg_trigger tg
JOIN pg_class c ON c.oid = tg.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND NOT tg.tgisinternal
  AND tg.tgname IN (
      'set_company_settings_updated_at',
      'trg_enforce_payment_vat_immutability',
      'trg_enforce_affiliate_commissions_immutability',
      'trg_enforce_affiliate_reversals_immutability',
      'trg_reconcile_invoice_payment'
  )
ORDER BY c.relname, tg.tgname;

-- 7. Confirm least-privilege grants (anon cannot access company_settings or reversals)
SELECT
    has_table_privilege('anon', 'public.company_settings', 'SELECT')              AS anon_company_settings_select,
    has_table_privilege('anon', 'public.affiliate_commission_reversals', 'SELECT') AS anon_reversals_select,
    has_table_privilege('anon', 'public.public_tax_settings', 'SELECT')           AS anon_public_tax_select,
    has_table_privilege('authenticated', 'public.company_settings', 'SELECT')     AS auth_company_settings_select,
    has_table_privilege('authenticated', 'public.affiliate_balance_summary', 'SELECT') AS auth_aff_balance_select;
