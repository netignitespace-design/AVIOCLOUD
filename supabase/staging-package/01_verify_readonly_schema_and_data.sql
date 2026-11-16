-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Staging Read-Only Verification: Schema & Data
-- Safe for read-only inspection on staging (or post-deploy smoke verification).
-- ============================================================================

-- 1. Verify required Phase 3.6 tables & views exist
SELECT
    table_schema,
    table_name,
    table_type
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
      'company_settings',
      'public_tax_settings',
      'affiliate_commission_reversals',
      'affiliate_balance_summary',
      'invoices',
      'payments',
      'affiliate_commissions',
      'affiliate_payouts',
      'service_packages'
  )
ORDER BY table_name;

-- 2. Verify additive Phase 3.6 columns on existing commerce & affiliate tables
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
      (table_name = 'invoices' AND column_name IN (
          'vat_rate', 'vat_rate_bps', 'vat_enabled', 'tax_snapshot',
          'supersedes_invoice_id', 'superseded_by_invoice_id', 'service_id', 'billing_period'
      ))
      OR (table_name = 'payments' AND column_name IN ('allocated_vat_cents', 'payment_status'))
      OR (table_name = 'affiliate_commissions' AND column_name IN ('status', 'payout_id', 'net_amount_cents', 'commission_amount_cents'))
  )
ORDER BY table_name, column_name;

-- 3. Verify singleton company_settings defaults & absence of unverified placeholders
SELECT
    id,
    company_name,
    support_email,
    support_phone,
    default_currency,
    vat_enabled,
    default_vat_rate_bps,
    vat_registration_number IS NOT NULL AS has_vat_reg_number,
    vat_effective_date,
    legal_entity_name IS NOT NULL AS has_legal_entity_name,
    bank_account_number IS NOT NULL AS has_bank_account_number
FROM public.company_settings
WHERE id = 1;

-- 4. Verify public_tax_settings view exposes NO private banking or address columns
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'public_tax_settings'
ORDER BY ordinal_position;

SELECT * FROM public.public_tax_settings;
SELECT * FROM public.get_effective_tax_policy(CURRENT_DATE);

-- 5. Verify renewal & supersession unique indexes and constraints
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
      'uq_invoices_supersedes_invoice_id',
      'idx_invoices_superseded_by_invoice_id',
      'uq_invoices_active_service_billing_period',
      'idx_aff_comm_reversals_affiliate_id'
  )
ORDER BY indexname;

-- 6. Verify zero negative/overflow allocated_vat_cents or cumulative VAT drift on existing payments
SELECT
    i.id AS invoice_id,
    i.invoice_number,
    i.vat_cents AS invoice_vat_cents,
    COALESCE(SUM(p.allocated_vat_cents), 0) AS total_allocated_vat_cents,
    (i.total_cents - i.remaining_balance_cents) AS collected_cents,
    i.total_cents
FROM public.invoices i
JOIN public.payments p ON p.invoice_id = i.id AND p.payment_status = 'success'
GROUP BY i.id, i.invoice_number, i.vat_cents, i.remaining_balance_cents, i.total_cents
HAVING COALESCE(SUM(p.allocated_vat_cents), 0) > i.vat_cents
    OR MIN(p.allocated_vat_cents) < 0;
