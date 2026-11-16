-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Production Database Preflight (100% READ-ONLY)
-- Target: Production Supabase PostgreSQL (prior to executing Migration 0013)
--
-- SAFETY GUARANTEES:
--   * Contains ONLY read-only SELECT / diagnostic queries.
--   * Executes ZERO writes, ZERO DDL, ZERO DML, and ZERO schema mutations.
--   * Never selects or prints API keys, secrets, or sensitive credentials.
--
-- Usage:
--   Run each section in the Production Supabase SQL Editor or read-only psql
--   session BEFORE taking the pre-migration snapshot and executing 0013.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- CHECK 1: Database Identity, Server Version & Timestamp (Confirm Production!)
-- ----------------------------------------------------------------------------
SELECT
    current_database()                          AS database_name,
    current_user                                AS connected_role,
    session_user                                AS session_user,
    current_schema()                            AS active_schema,
    inet_server_addr()::text                    AS server_addr,
    inet_server_port()                          AS server_port,
    version()                                   AS postgres_version,
    (now() AT TIME ZONE 'utc')::timestamptz     AS utc_timestamp;

-- ----------------------------------------------------------------------------
-- CHECK 2: Applied Migration Ledger (if Supabase CLI / tracking table exists)
-- ----------------------------------------------------------------------------
SELECT
    EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'supabase_migrations' AND table_name = 'schema_migrations'
    ) AS has_supabase_migrations_ledger;

-- If has_supabase_migrations_ledger = true, inspect applied versions:
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version ASC;

-- ----------------------------------------------------------------------------
-- CHECK 3: Verify Baseline Migrations 0001–0012 Tables, Columns & Objects
-- ----------------------------------------------------------------------------
WITH expected_tables(tbl) AS (
    VALUES
        ('admin_users'),
        ('client_profiles'),
        ('client_invitations'),
        ('management_leads'),
        ('crm_stage_history'),
        ('crm_followups'),
        ('service_packages'),
        ('management_services'),
        ('projects'),
        ('project_deliverables'),
        ('direct_orders'),
        ('invoices'),
        ('invoice_items'),
        ('payments'),
        ('checkout_sessions'),
        ('webhook_events'),
        ('support_tickets'),
        ('ticket_messages'),
        ('affiliates'),
        ('affiliate_applications'),
        ('affiliate_clicks'),
        ('affiliate_referrals'),
        ('affiliate_payouts'),
        ('affiliate_commissions'),
        ('affiliate_settings'),
        ('notifications'),
        ('audit_logs')
)
SELECT
    e.tbl AS table_name,
    (to_regclass(format('public.%I', e.tbl)) IS NOT NULL) AS exists_in_public,
    COALESCE(c.relrowsecurity, false) AS rls_enabled
FROM expected_tables e
LEFT JOIN pg_class c
    ON c.relname = e.tbl
    AND c.relnamespace = 'public'::regnamespace
    AND c.relkind = 'r'
ORDER BY e.tbl;

-- Check required PostgreSQL extensions (0001)
SELECT
    e_req AS extension_name,
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = e_req) AS installed
FROM unnest(ARRAY['uuid-ossp', 'pgcrypto']) AS e_req;

-- Check service_packages seeded catalog including 0012 enterprise package
SELECT
    id,
    name,
    category,
    subtotal_cents,
    vat_rate,
    total_cents,
    billing_interval,
    is_active
FROM public.service_packages
ORDER BY sort_order ASC NULLS LAST, id ASC;

-- ----------------------------------------------------------------------------
-- CHECK 4: Detect Whether Any Migration 0013 Objects Already Exist
-- ----------------------------------------------------------------------------
SELECT
    'table:company_settings' AS object_name,
    (to_regclass('public.company_settings') IS NOT NULL) AS already_exists
UNION ALL SELECT
    'table:affiliate_commission_reversals',
    (to_regclass('public.affiliate_commission_reversals') IS NOT NULL)
UNION ALL SELECT
    'view:public_tax_settings',
    EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'public_tax_settings')
UNION ALL SELECT
    'view:affiliate_balance_summary',
    EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'affiliate_balance_summary')
UNION ALL SELECT
    'col:invoices.vat_rate_bps',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='vat_rate_bps')
UNION ALL SELECT
    'col:invoices.vat_enabled',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='vat_enabled')
UNION ALL SELECT
    'col:invoices.tax_snapshot',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='tax_snapshot')
UNION ALL SELECT
    'col:invoices.supersedes_invoice_id',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='supersedes_invoice_id')
UNION ALL SELECT
    'col:invoices.superseded_by_invoice_id',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='superseded_by_invoice_id')
UNION ALL SELECT
    'col:invoices.service_id',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='service_id')
UNION ALL SELECT
    'col:invoices.billing_period',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='invoices' AND column_name='billing_period')
UNION ALL SELECT
    'col:payments.allocated_vat_cents',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='payments' AND column_name='allocated_vat_cents')
UNION ALL SELECT
    'col:notifications.idempotency_key',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='notifications' AND column_name='idempotency_key')
UNION ALL SELECT
    'col:affiliate_payouts.idempotency_key',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='affiliate_payouts' AND column_name='idempotency_key')
UNION ALL SELECT
    'fn:get_effective_tax_policy(date)',
    (to_regprocedure('public.get_effective_tax_policy(date)') IS NOT NULL)
UNION ALL SELECT
    'fn:allocate_or_get_payment_vat_cents(uuid,uuid,bigint)',
    (to_regprocedure('public.allocate_or_get_payment_vat_cents(uuid,uuid,bigint)') IS NOT NULL)
UNION ALL SELECT
    'fn:reverse_affiliate_commission_atomic(uuid,text,text,text,uuid)',
    (to_regprocedure('public.reverse_affiliate_commission_atomic(uuid,text,text,text,uuid)') IS NOT NULL)
UNION ALL SELECT
    'fn:record_payment_refund_or_dispute_atomic(uuid,text,text,text,uuid)',
    (to_regprocedure('public.record_payment_refund_or_dispute_atomic(uuid,text,text,text,uuid)') IS NOT NULL)
UNION ALL SELECT
    'fn:reissue_replacement_invoice_atomic(uuid,date,text,boolean,uuid)',
    (to_regprocedure('public.reissue_replacement_invoice_atomic(uuid,date,text,boolean,uuid)') IS NOT NULL)
UNION ALL SELECT
    'fn:process_affiliate_payout_eft_atomic(uuid,text,text,uuid[],bigint,text,uuid)',
    (to_regprocedure('public.process_affiliate_payout_eft_atomic(uuid,text,text,uuid[],bigint,text,uuid)') IS NOT NULL)
ORDER BY object_name;

-- ----------------------------------------------------------------------------
-- CHECK 5: Current company_settings State (only run query if table exists)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_cnt INT;
    v_rec RECORD;
BEGIN
    IF to_regclass('public.company_settings') IS NULL THEN
        RAISE NOTICE 'CHECK 5: public.company_settings does NOT exist yet (expected pre-0013). Will be created by Migration 0013.';
    ELSE
        SELECT COUNT(*) INTO v_cnt FROM public.company_settings;
        RAISE NOTICE 'CHECK 5: public.company_settings already exists with % row(s).', v_cnt;
        FOR v_rec IN
            SELECT id, company_name, vat_enabled, vat_registration_number, vat_effective_date,
                   support_email, support_phone, bank_name IS NOT NULL AS has_bank_name
            FROM public.company_settings
        LOOP
            RAISE NOTICE '  row id=% name=% vat_enabled=% vat_reg=% vat_eff=% email=% phone=% has_bank=%',
                v_rec.id, v_rec.company_name, v_rec.vat_enabled, v_rec.vat_registration_number,
                v_rec.vat_effective_date, v_rec.support_email, v_rec.support_phone, v_rec.has_bank_name;
        END LOOP;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- CHECK 6: Current Financial Ledger Volumes (Invoices, Payments, Affiliates)
-- ----------------------------------------------------------------------------
SELECT
    'invoices_total' AS metric,
    COUNT(*)::text AS value
FROM public.invoices
UNION ALL SELECT 'invoices_by_status:' || COALESCE(status, 'NULL'), COUNT(*)::text FROM public.invoices GROUP BY status
UNION ALL SELECT 'payments_total', COUNT(*)::text FROM public.payments
UNION ALL SELECT 'payments_by_gateway_status:' || COALESCE(gateway, 'NULL') || ':' || COALESCE(payment_status, 'NULL'), COUNT(*)::text
    FROM public.payments GROUP BY gateway, payment_status
UNION ALL SELECT 'checkout_sessions_total', COUNT(*)::text FROM public.checkout_sessions
UNION ALL SELECT 'webhook_events_total', COUNT(*)::text FROM public.webhook_events
UNION ALL SELECT 'affiliates_total', COUNT(*)::text FROM public.affiliates
UNION ALL SELECT 'affiliate_commissions_total', COUNT(*)::text FROM public.affiliate_commissions
UNION ALL SELECT 'affiliate_payouts_total', COUNT(*)::text FROM public.affiliate_payouts
UNION ALL SELECT 'direct_orders_total', COUNT(*)::text FROM public.direct_orders
UNION ALL SELECT 'management_services_total', COUNT(*)::text FROM public.management_services
ORDER BY metric;

-- ----------------------------------------------------------------------------
-- CHECK 7: Verify Exact 11-Param Signature of settle_invoice_payment_atomic
-- ----------------------------------------------------------------------------
SELECT
    p.oid::regprocedure::text AS signature,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    p.prosecdef AS is_security_definer,
    pg_get_userbyid(p.proowner) AS owner_role
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'settle_invoice_payment_atomic',
      'convert_lead_to_client_atomic',
      'update_management_lead_stage_atomic',
      'reconcile_invoice_on_payment',
      'is_admin',
      'get_current_client_id',
      'get_current_affiliate_id'
  )
ORDER BY p.proname, signature;

-- Confirm zero duplicate/stray overloads of settle_invoice_payment_atomic:
SELECT
    COUNT(*) AS settle_fn_overload_count,
    COUNT(*) FILTER (
        WHERE oid = to_regprocedure('public.settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)')
    ) AS expected_11_param_match_count
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'settle_invoice_payment_atomic';

-- ----------------------------------------------------------------------------
-- CHECK 8: RLS Policies, Anon Least-Privilege & Admin User Integrity
-- ----------------------------------------------------------------------------
SELECT
    has_table_privilege('anon', 'public.invoices', 'SELECT')         AS anon_can_select_invoices,
    has_table_privilege('anon', 'public.payments', 'SELECT')         AS anon_can_select_payments,
    has_table_privilege('anon', 'public.audit_logs', 'SELECT')       AS anon_can_select_audit_logs,
    has_table_privilege('anon', 'public.affiliate_payouts', 'SELECT') AS anon_can_select_payouts,
    has_table_privilege('anon', 'public.admin_users', 'SELECT')      AS anon_can_select_admin_users;

-- Confirm all admin_users records link to auth.users cleanly (prevents audit_logs FK errors):
SELECT
    id AS admin_row_id,
    user_id AS auth_user_id,
    email,
    role,
    is_active,
    (user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = admin_users.user_id)) AS valid_auth_fk
FROM public.admin_users
ORDER BY created_at ASC;

-- Check RLS policy coverage on baseline financial/governance tables:
SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
      'admin_users', 'invoices', 'invoice_items', 'payments',
      'checkout_sessions', 'webhook_events', 'affiliate_commissions',
      'affiliate_payouts', 'affiliate_settings', 'audit_logs', 'notifications'
  )
ORDER BY tablename, policyname;

-- ----------------------------------------------------------------------------
-- CHECK 9: Triggers, Constraints & Required Indexes on Core Tables
-- ----------------------------------------------------------------------------
SELECT
    c.relname AS table_name,
    tg.tgname AS trigger_name,
    p.proname AS trigger_function
FROM pg_trigger tg
JOIN pg_class c ON c.oid = tg.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = tg.tgfoid
WHERE n.nspname = 'public'
  AND NOT tg.tgisinternal
  AND c.relname IN ('invoices', 'payments', 'management_leads', 'checkout_sessions', 'affiliates', 'affiliate_commissions', 'service_packages')
ORDER BY c.relname, tg.tgname;

SELECT
    indexname,
    tablename,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
      'uq_payments_gateway_reference_nonnull',
      'uq_checkout_sessions_reference_nonnull',
      'uq_webhook_events_idempotency_key_nonnull',
      'uq_client_profiles_email_lower',
      'uq_invoices_active_service_billing_period'
  )
ORDER BY indexname;

SELECT
    con.conname AS constraint_name,
    cl.relname AS table_name,
    con.contype AS constraint_type,
    pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class cl ON cl.oid = con.conrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public'
  AND cl.relname IN ('invoices', 'payments', 'checkout_sessions', 'affiliate_commissions', 'affiliate_payouts', 'audit_logs')
ORDER BY cl.relname, con.contype, con.conname;

-- ----------------------------------------------------------------------------
-- CHECK 10: Pre-0013 Data Conflict & Backfill Dry-Run Checks (CRITICAL)
--   Every count below MUST be 0 before executing Migration 0013!
-- ----------------------------------------------------------------------------
SELECT
    'bad_invoice_totals_or_vat' AS conflict_check,
    COUNT(*) AS offending_rows
FROM public.invoices
WHERE subtotal_cents < 0
   OR vat_cents < 0
   OR total_cents < 0
   OR remaining_balance_cents < 0
   OR vat_cents > total_cents
   OR vat_rate < 0
   OR vat_rate > 100
UNION ALL
SELECT
    'non_positive_payments',
    COUNT(*)
FROM public.payments
WHERE amount_cents <= 0
UNION ALL
SELECT
    'overpaid_invoices_sum_gt_total',
    COUNT(*)
FROM (
    SELECT i.id
    FROM public.invoices i
    JOIN public.payments p ON p.invoice_id = i.id
    WHERE p.payment_status = 'success'
    GROUP BY i.id, i.total_cents
    HAVING SUM(p.amount_cents) > i.total_cents
) t
UNION ALL
SELECT
    'duplicate_payment_gateway_references',
    COUNT(*)
FROM (
    SELECT gateway_reference FROM public.payments
    WHERE gateway_reference IS NOT NULL
    GROUP BY gateway_reference HAVING COUNT(*) > 1
) t
UNION ALL
SELECT
    'duplicate_checkout_session_references',
    COUNT(*)
FROM (
    SELECT session_reference FROM public.checkout_sessions
    WHERE session_reference IS NOT NULL
    GROUP BY session_reference HAVING COUNT(*) > 1
) t
UNION ALL
SELECT
    'duplicate_webhook_idempotency_keys',
    COUNT(*)
FROM (
    SELECT idempotency_key FROM public.webhook_events
    WHERE idempotency_key IS NOT NULL
    GROUP BY idempotency_key HAVING COUNT(*) > 1
) t
UNION ALL
SELECT
    'payments_missing_parent_invoice',
    COUNT(*)
FROM public.payments p
LEFT JOIN public.invoices i ON i.id = p.invoice_id
WHERE i.id IS NULL
UNION ALL
SELECT
    'admin_users_missing_auth_user_id',
    COUNT(*)
FROM public.admin_users
WHERE user_id IS NULL
UNION ALL
SELECT
    'audit_logs_orphaned_actor_id',
    COUNT(*)
FROM public.audit_logs a
WHERE a.actor_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.actor_id);
