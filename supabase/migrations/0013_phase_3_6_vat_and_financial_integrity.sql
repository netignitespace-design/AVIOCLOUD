-- ============================================================================
-- AVIO CLOUD — Schema Migration 0013: Phase 3.6 Central Tax Policy, VAT Engine,
-- Replacement Invoicing, Append-Only Affiliate Reversals & Financial Integrity
--
-- Depends strictly on Migrations 0001–0012.
-- IMPORTANT: Review carefully before manual execution against Supabase.
-- ============================================================================

SET statement_timeout = 0;
SET lock_timeout = 0;
SET client_min_messages = warning;

BEGIN;

-- ============================================================================
-- SECTION 1: EXHAUSTIVE MIGRATION PREFLIGHT (0001–0012 BASELINE + 0013 SAFETY)
-- ============================================================================
-- Strictly separates:
--   A. Objects REQUIRED to exist BEFORE Migration 0013 runs (0001–0012).
--   B. Compatibility & data-conflict checks for objects CREATED/ALTERED by 0013.
-- Zero references to non-existent tables (e.g. profiles, services) or pre-0013
-- assumptions about tables created later in this file.
-- ============================================================================
DO $$
DECLARE
    v_ext              TEXT;
    v_tbl              TEXT;
    v_missing_tbls     TEXT[] := ARRAY[]::TEXT[];
    v_rls_disabled     TEXT[] := ARRAY[]::TEXT[];
    v_col_check        RECORD;
    v_actual_type      TEXT;
    v_actual_notnull   BOOLEAN;
    v_fn_sig           TEXT;
    v_missing_fns      TEXT[] := ARRAY[]::TEXT[];
    v_trig             RECORD;
    v_idx              TEXT;
    v_con_check        RECORD;
    v_count            BIGINT;
    v_bad_overloads    INT;
    v_col_type         TEXT;
BEGIN
    -- ------------------------------------------------------------------------
    -- A1. Required Extensions (0001)
    -- ------------------------------------------------------------------------
    FOREACH v_ext IN ARRAY ARRAY['uuid-ossp', 'pgcrypto']
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = v_ext) THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A1): Required extension "%" is not installed.', v_ext;
        END IF;
    END LOOP;

    -- ------------------------------------------------------------------------
    -- A2. All 27 Canonical Pre-0013 Tables (0001–0005) & RLS Enabled (0006/0008/0009)
    -- ------------------------------------------------------------------------
    FOREACH v_tbl IN ARRAY ARRAY[
        'admin_users',
        'client_profiles',
        'client_invitations',
        'management_leads',
        'crm_stage_history',
        'crm_followups',
        'service_packages',
        'management_services',
        'projects',
        'project_deliverables',
        'direct_orders',
        'invoices',
        'invoice_items',
        'payments',
        'checkout_sessions',
        'webhook_events',
        'support_tickets',
        'ticket_messages',
        'affiliates',
        'affiliate_applications',
        'affiliate_clicks',
        'affiliate_referrals',
        'affiliate_payouts',
        'affiliate_commissions',
        'affiliate_settings',
        'notifications',
        'audit_logs'
    ]
    LOOP
        IF to_regclass(format('public.%I', v_tbl)) IS NULL THEN
            v_missing_tbls := array_append(v_missing_tbls, v_tbl);
        ELSE
            IF NOT EXISTS (
                SELECT 1
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public'
                  AND c.relname = v_tbl
                  AND c.relkind = 'r'
                  AND c.relrowsecurity = true
            ) THEN
                v_rls_disabled := array_append(v_rls_disabled, v_tbl);
            END IF;
        END IF;
    END LOOP;

    IF array_length(v_missing_tbls, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A2): Missing canonical pre-0013 table(s): %', v_missing_tbls;
    END IF;

    IF array_length(v_rls_disabled, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A2): RLS must be enabled on all 27 baseline tables; disabled on: %', v_rls_disabled;
    END IF;

    -- ------------------------------------------------------------------------
    -- A3. Exact Column Contracts on Core Pre-0013 Tables (Types & Nullability)
    -- ------------------------------------------------------------------------
    FOR v_col_check IN
        SELECT * FROM (VALUES
            ('admin_users',           'id',                      'uuid',                        true),
            ('admin_users',           'user_id',                 'uuid',                        false),
            ('admin_users',           'email',                   'text',                        true),
            ('admin_users',           'role',                    'text',                        true),
            ('admin_users',           'is_active',               'boolean',                     true),
            ('client_profiles',       'id',                      'uuid',                        true),
            ('client_profiles',       'email',                   'text',                        true),
            ('client_profiles',       'status',                  'text',                        true),
            ('service_packages',      'id',                      'text',                        true),
            ('service_packages',      'subtotal_cents',          'bigint',                      true),
            ('service_packages',      'vat_rate',                'numeric(5,2)',                true),
            ('service_packages',      'total_cents',             'bigint',                      true),
            ('management_services',   'id',                      'uuid',                        true),
            ('management_services',   'client_id',               'uuid',                        true),
            ('management_services',   'agreed_price_cents',      'bigint',                      true),
            ('direct_orders',         'id',                      'uuid',                        true),
            ('direct_orders',         'invoice_id',              'uuid',                        false),
            ('direct_orders',         'status',                  'text',                        true),
            ('invoices',              'id',                      'uuid',                        true),
            ('invoices',              'client_id',               'uuid',                        true),
            ('invoices',              'order_id',                'uuid',                        false),
            ('invoices',              'invoice_number',          'text',                        true),
            ('invoices',              'subtotal_cents',          'bigint',                      true),
            ('invoices',              'vat_rate',                'numeric(5,2)',                true),
            ('invoices',              'vat_cents',               'bigint',                      true),
            ('invoices',              'total_cents',             'bigint',                      true),
            ('invoices',              'remaining_balance_cents', 'bigint',                      true),
            ('invoices',              'currency',                'text',                        true),
            ('invoices',              'status',                  'text',                        true),
            ('invoices',              'issue_date',              'date',                        true),
            ('invoices',              'due_date',                'date',                        true),
            ('invoices',              'paid_at',                 'timestamp with time zone',    false),
            ('invoices',              'payment_method',          'text',                        false),
            ('invoices',              'banking_details',         'jsonb',                       true),
            ('invoices',              'metadata',                'jsonb',                       true),
            ('invoice_items',         'id',                      'uuid',                        true),
            ('invoice_items',         'invoice_id',              'uuid',                        true),
            ('invoice_items',         'description',             'text',                        true),
            ('invoice_items',         'quantity',                'integer',                     true),
            ('invoice_items',         'unit_price_cents',        'bigint',                      true),
            ('invoice_items',         'amount_cents',            'bigint',                      true),
            ('payments',              'id',                      'uuid',                        true),
            ('payments',              'invoice_id',              'uuid',                        true),
            ('payments',              'client_id',               'uuid',                        true),
            ('payments',              'amount_cents',            'bigint',                      true),
            ('payments',              'currency',                'text',                        true),
            ('payments',              'gateway',                 'text',                        true),
            ('payments',              'gateway_reference',       'text',                        true),
            ('payments',              'gateway_channel',         'text',                        false),
            ('payments',              'payment_status',          'text',                        true),
            ('payments',              'paid_at',                 'timestamp with time zone',    true),
            ('payments',              'raw_payload',             'jsonb',                       true),
            ('checkout_sessions',     'id',                      'uuid',                        true),
            ('checkout_sessions',     'session_reference',       'text',                        true),
            ('checkout_sessions',     'invoice_id',              'uuid',                        false),
            ('checkout_sessions',     'amount_cents',            'bigint',                      true),
            ('checkout_sessions',     'currency',                'text',                        true),
            ('checkout_sessions',     'status',                  'text',                        true),
            ('checkout_sessions',     'expires_at',              'timestamp with time zone',    true),
            ('webhook_events',        'id',                      'uuid',                        true),
            ('webhook_events',        'idempotency_key',         'text',                        true),
            ('webhook_events',        'status',                  'text',                        true),
            ('affiliates',            'id',                      'uuid',                        true),
            ('affiliates',            'status',                  'text',                        true),
            ('affiliates',            'banking_details',         'jsonb',                       true),
            ('affiliates',            'commission_rate',         'numeric(5,4)',                true),
            ('affiliate_commissions', 'id',                      'uuid',                        true),
            ('affiliate_commissions', 'affiliate_id',            'uuid',                        true),
            ('affiliate_commissions', 'payment_id',              'uuid',                        true),
            ('affiliate_commissions', 'invoice_id',              'uuid',                        false),
            ('affiliate_commissions', 'qualifying_amount_cents', 'bigint',                      true),
            ('affiliate_commissions', 'vat_rate',                'numeric(5,2)',                true),
            ('affiliate_commissions', 'net_amount_cents',        'bigint',                      true),
            ('affiliate_commissions', 'commission_rate',         'numeric(5,4)',                true),
            ('affiliate_commissions', 'commission_amount_cents', 'bigint',                      true),
            ('affiliate_commissions', 'status',                  'text',                        true),
            ('affiliate_commissions', 'payout_id',               'uuid',                        false),
            ('affiliate_payouts',     'id',                      'uuid',                        true),
            ('affiliate_payouts',     'affiliate_id',            'uuid',                        true),
            ('affiliate_payouts',     'payout_reference',        'text',                        true),
            ('affiliate_payouts',     'total_amount_cents',      'bigint',                      true),
            ('affiliate_payouts',     'currency',                'text',                        true),
            ('affiliate_payouts',     'status',                  'text',                        true),
            ('affiliate_payouts',     'banking_snapshot',        'jsonb',                       true),
            ('affiliate_payouts',     'processed_by',            'uuid',                        false),
            ('affiliate_settings',    'id',                      'integer',                     true),
            ('affiliate_settings',    'programme_enabled',       'boolean',                     true),
            ('affiliate_settings',    'commission_rate',         'numeric(5,4)',                true),
            ('affiliate_settings',    'min_payout_cents',        'bigint',                      true),
            ('notifications',         'id',                      'uuid',                        true),
            ('notifications',         'role',                    'text',                        true),
            ('notifications',         'is_read',                 'boolean',                     true),
            ('audit_logs',            'id',                      'uuid',                        true),
            ('audit_logs',            'actor_id',                'uuid',                        false),
            ('audit_logs',            'actor_name',              'text',                        true),
            ('audit_logs',            'actor_role',              'text',                        true),
            ('audit_logs',            'category',                'text',                        true),
            ('audit_logs',            'target_type',             'text',                        true),
            ('audit_logs',            'target_id',               'text',                        false),
            ('audit_logs',            'action',                  'text',                        true),
            ('audit_logs',            'description',             'text',                        true),
            ('audit_logs',            'metadata',                'jsonb',                       true)
        ) AS t(tbl, col, expected_type, expected_notnull)
    LOOP
        SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
        INTO v_actual_type, v_actual_notnull
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = v_col_check.tbl
          AND a.attname = v_col_check.col
          AND a.attnum > 0
          AND NOT a.attisdropped;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A3): Expected pre-0013 column "%.%" is missing.', v_col_check.tbl, v_col_check.col;
        END IF;

        IF v_actual_type <> v_col_check.expected_type THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A3): Column "%.%" has type "%" (expected "%").',
                v_col_check.tbl, v_col_check.col, v_actual_type, v_col_check.expected_type;
        END IF;

        IF v_actual_notnull <> v_col_check.expected_notnull THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A3): Column "%.%" NOT NULL is % (expected %).',
                v_col_check.tbl, v_col_check.col, v_actual_notnull, v_col_check.expected_notnull;
        END IF;
    END LOOP;

    -- ------------------------------------------------------------------------
    -- A4. Required Pre-0013 Functions & Exact Signatures (0001–0011)
    -- ------------------------------------------------------------------------
    FOREACH v_fn_sig IN ARRAY ARRAY[
        'public.handle_updated_at()',
        'public.record_crm_stage_history()',
        'public.reconcile_invoice_on_payment()',
        'public.is_admin()',
        'public.get_current_client_id()',
        'public.get_current_affiliate_id()',
        'public.settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)',
        'public.convert_lead_to_client_atomic(uuid,uuid,text)',
        'public.update_management_lead_stage_atomic(uuid,text,jsonb,uuid,text)'
    ]
    LOOP
        IF to_regprocedure(v_fn_sig) IS NULL THEN
            v_missing_fns := array_append(v_missing_fns, v_fn_sig);
        END IF;
    END LOOP;

    IF array_length(v_missing_fns, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A4): Missing expected pre-0013 function signature(s): %', v_missing_fns;
    END IF;

    -- Ensure no stray overloaded settle_invoice_payment_atomic signatures conflict
    SELECT COUNT(*)
    INTO v_bad_overloads
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'settle_invoice_payment_atomic'
      AND p.oid <> to_regprocedure('public.settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)');

    IF v_bad_overloads > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A4): Detected % conflicting overload(s) of public.settle_invoice_payment_atomic.', v_bad_overloads;
    END IF;

    -- ------------------------------------------------------------------------
    -- A5. Expected Triggers, Views, Unique Indexes & Foreign Keys (0001–0011)
    -- ------------------------------------------------------------------------
    FOR v_trig IN
        SELECT * FROM (VALUES
            ('invoices',              'set_invoices_updated_at'),
            ('payments',              'trg_reconcile_invoice_payment'),
            ('management_leads',      'trg_record_crm_stage_history'),
            ('affiliate_commissions', 'set_affiliate_commissions_updated_at'),
            ('affiliates',            'set_affiliates_updated_at'),
            ('checkout_sessions',     'set_checkout_sessions_updated_at')
        ) AS t(tbl, tgname)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_trigger tg
            JOIN pg_class c ON c.oid = tg.tgrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = v_trig.tbl
              AND tg.tgname = v_trig.tgname
              AND NOT tg.tgisinternal
        ) THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A5): Expected trigger "%" on "public.%" is missing.', v_trig.tgname, v_trig.tbl;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1 FROM pg_views WHERE schemaname = 'public' AND viewname = 'public_affiliate_settings'
    ) THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A5): Expected Migration 0009 view "public.public_affiliate_settings" is missing.';
    END IF;

    FOREACH v_idx IN ARRAY ARRAY[
        'uq_payments_gateway_reference_nonnull',
        'uq_checkout_sessions_reference_nonnull',
        'uq_webhook_events_idempotency_key_nonnull',
        'uq_client_profiles_email_lower'
    ]
    LOOP
        IF to_regclass(format('public.%I', v_idx)) IS NULL THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A5): Expected Migration 0010/0011 unique index "public.%" is missing.', v_idx;
        END IF;
    END LOOP;

    FOR v_con_check IN
        SELECT * FROM (VALUES
            ('payments',              'f'),
            ('affiliate_commissions', 'u'),
            ('affiliate_payouts',     'f')
        ) AS c(tbl, contype)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_constraint con
            JOIN pg_class cl ON cl.oid = con.conrelid
            JOIN pg_namespace n ON n.oid = cl.relnamespace
            WHERE n.nspname = 'public'
              AND cl.relname = v_con_check.tbl
              AND con.contype = v_con_check.contype
        ) THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (A5): Expected constraint type "%" missing on "public.%".', v_con_check.contype, v_con_check.tbl;
        END IF;
    END LOOP;

    -- Verify expected Migration 0009 baseline permissions on sensitive tables
    IF has_table_privilege('anon', 'public.invoices', 'SELECT')
       OR has_table_privilege('anon', 'public.payments', 'SELECT')
       OR has_table_privilege('anon', 'public.audit_logs', 'SELECT')
       OR has_table_privilege('anon', 'public.affiliate_payouts', 'SELECT') THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A6): Baseline 0009 least-privilege violation: anon holds unexpected SELECT grant on financial/audit tables.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'admin_users'
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'invoices'
    ) THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (A6): Expected RLS policies missing on baseline governance/billing tables.';
    END IF;

    -- ------------------------------------------------------------------------
    -- B1. Object Collision & Compatibility Checks for Objects Added by 0013
    -- ------------------------------------------------------------------------
    -- If company_settings already exists from a rerun, verify singleton PK is INTEGER and new columns are compatible
    IF to_regclass('public.company_settings') IS NOT NULL THEN
        SELECT format_type(a.atttypid, a.atttypmod) INTO v_col_type
        FROM pg_attribute a
        WHERE a.attrelid = 'public.company_settings'::regclass
          AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped;
        IF v_col_type IS DISTINCT FROM 'integer' THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B1): Pre-existing public.company_settings.id has incompatible type "%" (expected integer singleton).', v_col_type;
        END IF;

        FOR v_col_check IN
            SELECT * FROM (VALUES
                ('company_settings', 'invoice_prefix',        'text'),
                ('company_settings', 'default_payment_terms', 'text'),
                ('company_settings', 'default_invoice_notes', 'text')
            ) AS cs(tbl, col, expected_type)
        LOOP
            SELECT format_type(a.atttypid, a.atttypmod) INTO v_col_type
            FROM pg_attribute a
            WHERE a.attrelid = 'public.company_settings'::regclass
              AND a.attname = v_col_check.col AND a.attnum > 0 AND NOT a.attisdropped;
            IF FOUND AND v_col_type <> v_col_check.expected_type THEN
                RAISE EXCEPTION 'PREFLIGHT FAILURE (B1): Existing column "%.%" has incompatible type "%" (expected "%").',
                    v_col_check.tbl, v_col_check.col, v_col_type, v_col_check.expected_type;
            END IF;
        END LOOP;
    END IF;

    -- If affiliate_commission_reversals already exists on rerun, verify core schema compatibility
    IF to_regclass('public.affiliate_commission_reversals') IS NOT NULL THEN
        SELECT format_type(a.atttypid, a.atttypmod) INTO v_col_type
        FROM pg_attribute a
        WHERE a.attrelid = 'public.affiliate_commission_reversals'::regclass
          AND a.attname = 'reversed_amount_cents' AND a.attnum > 0 AND NOT a.attisdropped;
        IF v_col_type IS DISTINCT FROM 'bigint' THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B1): Incompatible pre-existing public.affiliate_commission_reversals schema.';
        END IF;
    END IF;

    -- Check for incompatible pre-existing new columns on altered tables
    FOR v_col_check IN
        SELECT * FROM (VALUES
            ('payments',          'allocated_vat_cents',      'bigint'),
            ('invoices',          'vat_rate_bps',             'integer'),
            ('invoices',          'vat_enabled',              'boolean'),
            ('invoices',          'tax_snapshot',             'jsonb'),
            ('invoices',          'supersedes_invoice_id',    'uuid'),
            ('invoices',          'superseded_by_invoice_id', 'uuid'),
            ('invoices',          'service_id',               'uuid'),
            ('invoices',          'billing_period',           'text'),
            ('notifications',     'idempotency_key',          'text'),
            ('affiliate_payouts', 'idempotency_key',          'text')
        ) AS nc(tbl, col, expected_type)
    LOOP
        SELECT format_type(a.atttypid, a.atttypmod) INTO v_col_type
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = v_col_check.tbl
          AND a.attname = v_col_check.col
          AND a.attnum > 0 AND NOT a.attisdropped;

        IF FOUND AND v_col_type <> v_col_check.expected_type THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B1): Existing column "%.%" has incompatible type "%" (expected "%").',
                v_col_check.tbl, v_col_check.col, v_col_type, v_col_check.expected_type;
        END IF;
    END LOOP;

    -- Check conflicting existing views with non-view relations
    IF EXISTS (
        SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname IN ('public_tax_settings', 'affiliate_balance_summary') AND c.relkind <> 'v'
    ) THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (B1): Non-view relation conflicts with 0013 view names.';
    END IF;

    -- ------------------------------------------------------------------------
    -- B2. Existing Data Integrity Checks Before Adding Constraints & Indexes
    -- ------------------------------------------------------------------------
    SELECT COUNT(*) INTO v_count
    FROM public.invoices
    WHERE subtotal_cents < 0
       OR vat_cents < 0
       OR total_cents < 0
       OR remaining_balance_cents < 0
       OR vat_cents > total_cents
       OR vat_rate < 0
       OR vat_rate > 100;
    IF v_count > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % invoice row(s) with invalid negative/exceeding monetary or VAT values.', v_count;
    END IF;

    SELECT COUNT(*) INTO v_count
    FROM public.payments
    WHERE amount_cents <= 0;
    IF v_count > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % payment row(s) with non-positive amount_cents.', v_count;
    END IF;

    SELECT COUNT(*) INTO v_count
    FROM (
        SELECT i.id
        FROM public.invoices i
        JOIN public.payments p ON p.invoice_id = i.id
        WHERE p.payment_status = 'success'
        GROUP BY i.id, i.total_cents
        HAVING SUM(p.amount_cents) > i.total_cents
    ) overpaid;
    IF v_count > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % overpaid invoice(s) where successful payments exceed total_cents.', v_count;
    END IF;

    -- If service_id and billing_period already exist, pre-verify format and renewal uniqueness
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'billing_period'
    ) THEN
        SELECT COUNT(*) INTO v_count
        FROM public.invoices
        WHERE billing_period IS NOT NULL AND billing_period !~ '^[0-9]{4}-[0-9]{2}$';
        IF v_count > 0 THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % invoice row(s) with malformed billing_period (expected YYYY-MM).', v_count;
        END IF;

        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'service_id'
        ) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'superseded_by_invoice_id'
            ) THEN
                EXECUTE $chk$
                    SELECT COUNT(*) FROM (
                        SELECT service_id, billing_period
                        FROM public.invoices
                        WHERE service_id IS NOT NULL
                          AND billing_period IS NOT NULL
                          AND status NOT IN ('cancelled', 'refunded')
                          AND superseded_by_invoice_id IS NULL
                        GROUP BY service_id, billing_period
                        HAVING COUNT(*) > 1
                    ) dup_renewals
                $chk$ INTO v_count;
            ELSE
                SELECT COUNT(*) INTO v_count FROM (
                    SELECT service_id, billing_period
                    FROM public.invoices
                    WHERE service_id IS NOT NULL
                      AND billing_period IS NOT NULL
                      AND status NOT IN ('cancelled', 'refunded')
                    GROUP BY service_id, billing_period
                    HAVING COUNT(*) > 1
                ) dup_renewals;
            END IF;
            IF v_count > 0 THEN
                RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % duplicate active renewal invoice group(s) on (service_id, billing_period).', v_count;
            END IF;
        END IF;
    END IF;

    -- If notifications.idempotency_key already exists, verify zero duplicates
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'idempotency_key'
    ) THEN
        SELECT COUNT(*) INTO v_count FROM (
            SELECT idempotency_key FROM public.notifications
            WHERE idempotency_key IS NOT NULL
            GROUP BY idempotency_key HAVING COUNT(*) > 1
        ) d;
        IF v_count > 0 THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % duplicate notifications.idempotency_key group(s).', v_count;
        END IF;
    END IF;

    -- If affiliate_payouts.idempotency_key already exists, verify zero duplicates
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'affiliate_payouts' AND column_name = 'idempotency_key'
    ) THEN
        SELECT COUNT(*) INTO v_count FROM (
            SELECT idempotency_key FROM public.affiliate_payouts
            WHERE idempotency_key IS NOT NULL
            GROUP BY idempotency_key HAVING COUNT(*) > 1
        ) d;
        IF v_count > 0 THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE (B2): Detected % duplicate affiliate_payouts.idempotency_key group(s).', v_count;
        END IF;
    END IF;

    RAISE NOTICE 'SUCCESS: Migration 0013 exhaustive preflight checks (0001–0012 baseline + compatibility + data sanity) passed.';
END;
$$;

-- ============================================================================
-- SECTION 2: SINGLETON COMPANY SETTINGS & CENTRAL VAT CONFIGURATION
-- ============================================================================
-- Follows the canonical singleton pattern established by affiliate_settings
-- (id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1)).
-- Seed rules:
--   - Verified fields ONLY: company_name='AVIO CLOUD', support_phone='0692410916',
--     support_email='hello@aviocloud.space', default_currency='ZAR'.
--   - Unverified legal entity, CIPC reg, VAT reg, billing email, physical/postal
--     addresses, and banking fields MUST remain NULL until verified by admin.
--   - vat_enabled defaults to FALSE; activating VAT requires both a non-blank
--     vat_registration_number and vat_effective_date.
--   - ON CONFLICT (id) DO NOTHING preserves existing admin edits on reruns.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.company_settings (
    id                          INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    company_name                TEXT NOT NULL DEFAULT 'AVIO CLOUD',
    legal_entity_name           TEXT DEFAULT NULL,
    company_registration_number TEXT DEFAULT NULL,
    vat_enabled                 BOOLEAN NOT NULL DEFAULT false,
    vat_registration_number     TEXT DEFAULT NULL,
    vat_effective_date          DATE DEFAULT NULL,
    default_vat_rate_bps        INTEGER NOT NULL DEFAULT 1500 CHECK (default_vat_rate_bps BETWEEN 0 AND 10000),
    default_currency            TEXT NOT NULL DEFAULT 'ZAR' CHECK (default_currency = 'ZAR'),
    support_phone               TEXT NOT NULL DEFAULT '0692410916',
    support_email               TEXT NOT NULL DEFAULT 'hello@aviocloud.space',
    billing_email               TEXT DEFAULT NULL,
    website_url                 TEXT DEFAULT NULL,
    physical_address            TEXT DEFAULT NULL,
    postal_address              TEXT DEFAULT NULL,
    bank_name                   TEXT DEFAULT NULL,
    bank_account_holder         TEXT DEFAULT NULL,
    bank_account_number         TEXT DEFAULT NULL,
    bank_branch_code            TEXT DEFAULT NULL,
    bank_account_type           TEXT DEFAULT NULL,
    invoice_prefix              TEXT NOT NULL DEFAULT 'INV',
    default_payment_terms       TEXT NOT NULL DEFAULT 'Due on Receipt',
    default_invoice_notes       TEXT DEFAULT NULL,
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_by                  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT chk_company_settings_vat_activation CHECK (
        vat_enabled = false
        OR (
            NULLIF(btrim(vat_registration_number), '') IS NOT NULL
            AND vat_effective_date IS NOT NULL
        )
    )
);

-- Idempotent column upgrades if company_settings pre-existed from an earlier draft
ALTER TABLE public.company_settings
    ADD COLUMN IF NOT EXISTS invoice_prefix        TEXT NOT NULL DEFAULT 'INV',
    ADD COLUMN IF NOT EXISTS default_payment_terms TEXT NOT NULL DEFAULT 'Due on Receipt',
    ADD COLUMN IF NOT EXISTS default_invoice_notes TEXT DEFAULT NULL;

DROP TRIGGER IF EXISTS set_company_settings_updated_at ON public.company_settings;
CREATE TRIGGER set_company_settings_updated_at
    BEFORE UPDATE ON public.company_settings
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

INSERT INTO public.company_settings (
    id,
    company_name,
    legal_entity_name,
    company_registration_number,
    vat_enabled,
    vat_registration_number,
    vat_effective_date,
    default_vat_rate_bps,
    default_currency,
    support_phone,
    support_email,
    billing_email,
    website_url,
    physical_address,
    postal_address,
    bank_name,
    bank_account_holder,
    bank_account_number,
    bank_branch_code,
    bank_account_type,
    invoice_prefix,
    default_payment_terms,
    default_invoice_notes
) VALUES (
    1,
    'AVIO CLOUD',
    NULL,
    NULL,
    false,
    NULL,
    NULL,
    1500,
    'ZAR',
    '0692410916',
    'hello@aviocloud.space',
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    'INV',
    'Due on Receipt',
    NULL
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- SECTION 3: CENTRAL VAT POLICY HELPERS & SAFE PUBLIC TAX SETTINGS VIEW
-- ============================================================================
-- VAT remains strictly INACTIVE (0 bps / 0.00%) until:
--   1) company_settings.vat_enabled = true
--   2) company_settings.vat_registration_number is non-blank
--   3) company_settings.vat_effective_date IS NOT NULL
--   4) Effective evaluation date >= vat_effective_date
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_effective_tax_policy(
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    is_vat_active           BOOLEAN,
    effective_vat_rate_bps  INTEGER,
    effective_vat_rate      NUMERIC(5,2),
    configured_vat_rate_bps INTEGER,
    vat_registration_number TEXT,
    vat_effective_date      DATE,
    currency                TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_cs            public.company_settings%ROWTYPE;
    v_eval_date     DATE := COALESCE(p_as_of_date, CURRENT_DATE);
    v_reg_num       TEXT;
    v_active        BOOLEAN;
BEGIN
    SELECT * INTO v_cs
    FROM public.company_settings
    WHERE id = 1;

    IF NOT FOUND THEN
        RETURN QUERY SELECT
            false,
            0::INTEGER,
            0.00::NUMERIC(5,2),
            1500::INTEGER,
            NULL::TEXT,
            NULL::DATE,
            'ZAR'::TEXT;
        RETURN;
    END IF;

    v_reg_num := NULLIF(btrim(v_cs.vat_registration_number), '');
    v_active := (
        v_cs.vat_enabled = true
        AND v_reg_num IS NOT NULL
        AND v_cs.vat_effective_date IS NOT NULL
        AND v_eval_date >= v_cs.vat_effective_date
    );

    RETURN QUERY SELECT
        v_active,
        CASE WHEN v_active THEN v_cs.default_vat_rate_bps ELSE 0 END,
        CASE WHEN v_active THEN ROUND((v_cs.default_vat_rate_bps::NUMERIC / 100.0), 2)::NUMERIC(5,2) ELSE 0.00::NUMERIC(5,2) END,
        v_cs.default_vat_rate_bps,
        CASE WHEN v_active THEN v_reg_num ELSE NULL::TEXT END,
        v_cs.vat_effective_date,
        v_cs.default_currency;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_effective_vat_rate_bps(
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
    SELECT effective_vat_rate_bps
    FROM public.get_effective_tax_policy(p_as_of_date)
    LIMIT 1;
$$;

-- Safe non-sensitive public view (mirrors Migration 0009's public_affiliate_settings):
-- Executes as owner (default security_invoker = false) while base table
-- company_settings remains blocked to anon and restricted to is_admin() for authenticated.
-- Exposes ZERO banking details, ZERO CIPC registration, ZERO private addresses.
CREATE OR REPLACE VIEW public.public_tax_settings AS
SELECT
    cs.company_name,
    cs.support_email,
    cs.support_phone,
    cs.default_currency,
    (
        cs.vat_enabled = true
        AND NULLIF(btrim(cs.vat_registration_number), '') IS NOT NULL
        AND cs.vat_effective_date IS NOT NULL
        AND CURRENT_DATE >= cs.vat_effective_date
    ) AS vat_active,
    CASE
        WHEN cs.vat_enabled = true
         AND NULLIF(btrim(cs.vat_registration_number), '') IS NOT NULL
         AND cs.vat_effective_date IS NOT NULL
         AND CURRENT_DATE >= cs.vat_effective_date
        THEN cs.default_vat_rate_bps
        ELSE 0
    END AS effective_vat_rate_bps,
    CASE
        WHEN cs.vat_enabled = true
         AND NULLIF(btrim(cs.vat_registration_number), '') IS NOT NULL
         AND cs.vat_effective_date IS NOT NULL
         AND CURRENT_DATE >= cs.vat_effective_date
        THEN ROUND((cs.default_vat_rate_bps::NUMERIC / 100.0), 2)::NUMERIC(5,2)
        ELSE 0.00::NUMERIC(5,2)
    END AS effective_vat_rate_percent,
    cs.vat_effective_date,
    CASE
        WHEN cs.vat_enabled = true
         AND NULLIF(btrim(cs.vat_registration_number), '') IS NOT NULL
         AND cs.vat_effective_date IS NOT NULL
         AND CURRENT_DATE >= cs.vat_effective_date
        THEN NULLIF(btrim(cs.vat_registration_number), '')
        ELSE NULL::TEXT
    END AS vat_registration_number
FROM public.company_settings cs
WHERE cs.id = 1;

-- ============================================================================
-- SECTION 4: NUMERIC-SAFE DETERMINISTIC HALF-UP ROUNDING HELPER
-- ============================================================================
-- Converts operands to NUMERIC prior to multiplication, prevents intermediate
-- BIGINT overflow, enforces explicit NaN/Infinity/domain validation, and
-- performs exact deterministic half-up rounding via remainder comparison.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.round_mul_div_half_up_bigint(
    p_numerator_a NUMERIC,
    p_numerator_b NUMERIC,
    p_divisor     NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_product NUMERIC;
    v_quot    NUMERIC;
    v_rem     NUMERIC;
    v_result  NUMERIC;
BEGIN
    IF p_numerator_a IS NULL OR p_numerator_b IS NULL OR p_divisor IS NULL THEN
        RAISE EXCEPTION 'NULL operand is not permitted in round_mul_div_half_up_bigint'
            USING ERRCODE = '22004';
    END IF;

    IF p_numerator_a::TEXT IN ('NaN', 'Infinity', '-Infinity')
       OR p_numerator_b::TEXT IN ('NaN', 'Infinity', '-Infinity')
       OR p_divisor::TEXT IN ('NaN', 'Infinity', '-Infinity') THEN
        RAISE EXCEPTION 'Non-finite numeric operand is not permitted in round_mul_div_half_up_bigint'
            USING ERRCODE = '22023';
    END IF;

    IF p_divisor <= 0 THEN
        RAISE EXCEPTION 'Divisor must be strictly positive in round_mul_div_half_up_bigint (got %)', p_divisor
            USING ERRCODE = '22012';
    END IF;

    IF p_numerator_a < 0 OR p_numerator_b < 0 THEN
        RAISE EXCEPTION 'Negative financial operand is not permitted in round_mul_div_half_up_bigint (got %, %)',
            p_numerator_a, p_numerator_b
            USING ERRCODE = '22023';
    END IF;

    v_product := p_numerator_a * p_numerator_b;
    IF v_product = 0 THEN
        RETURN 0;
    END IF;

    v_quot := TRUNC(v_product / p_divisor);
    v_rem  := v_product - (v_quot * p_divisor);

    -- Guard against any scale rounding on v_product / p_divisor
    IF v_rem < 0 THEN
        v_quot := v_quot - 1;
        v_rem  := v_product - (v_quot * p_divisor);
    ELSIF v_rem >= p_divisor THEN
        v_quot := v_quot + 1;
        v_rem  := v_product - (v_quot * p_divisor);
    END IF;

    -- Exact half-up check: 2 * remainder >= divisor rounds up
    IF (2::NUMERIC * v_rem) >= p_divisor THEN
        v_result := v_quot + 1;
    ELSE
        v_result := v_quot;
    END IF;

    IF v_result < -9223372036854775808::NUMERIC OR v_result > 9223372036854775807::NUMERIC THEN
        RAISE EXCEPTION 'Numeric overflow in round_mul_div_half_up_bigint: result % out of BIGINT range', v_result
            USING ERRCODE = '22003';
    END IF;

    RETURN v_result::BIGINT;
END;
$$;

-- ============================================================================
-- SECTION 5: SCHEMA ADDITIONS ON INVOICES, PAYMENTS, NOTIFICATIONS & PAYOUTS
-- ============================================================================

-- 5A. Invoices: tax snapshot, supersession lineage, and renewal uniqueness keys
ALTER TABLE public.invoices
    ADD COLUMN IF NOT EXISTS vat_rate_bps             INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS vat_enabled              BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS tax_snapshot             JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS supersedes_invoice_id    UUID REFERENCES public.invoices(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS superseded_by_invoice_id UUID REFERENCES public.invoices(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS service_id               UUID REFERENCES public.management_services(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS billing_period           TEXT;

-- Backfill new invoice tax metadata deterministically from persisted 0003 columns
UPDATE public.invoices
SET
    vat_rate_bps = ROUND(COALESCE(vat_rate, 0) * 100)::INTEGER,
    vat_enabled  = (COALESCE(vat_cents, 0) > 0 OR COALESCE(vat_rate, 0) > 0),
    tax_snapshot = CASE
        WHEN tax_snapshot = '{}'::jsonb THEN jsonb_build_object(
            'vat_enabled', (COALESCE(vat_cents, 0) > 0 OR COALESCE(vat_rate, 0) > 0),
            'vat_rate', vat_rate,
            'vat_rate_bps', ROUND(COALESCE(vat_rate, 0) * 100)::INTEGER,
            'vat_cents', vat_cents,
            'subtotal_cents', subtotal_cents,
            'total_cents', total_cents,
            'backfilled_by_migration', '0013'
        )
        ELSE tax_snapshot
    END
WHERE tax_snapshot = '{}'::jsonb
   OR vat_rate_bps <> ROUND(COALESCE(vat_rate, 0) * 100)::INTEGER;

ALTER TABLE public.invoices
    DROP CONSTRAINT IF EXISTS chk_invoices_vat_rate_bps_range,
    DROP CONSTRAINT IF EXISTS chk_invoices_billing_period_format,
    DROP CONSTRAINT IF EXISTS chk_invoices_no_self_supersession;

ALTER TABLE public.invoices
    ADD CONSTRAINT chk_invoices_vat_rate_bps_range
        CHECK (vat_rate_bps BETWEEN 0 AND 10000),
    ADD CONSTRAINT chk_invoices_billing_period_format
        CHECK (billing_period IS NULL OR billing_period ~ '^[0-9]{4}-[0-9]{2}$'),
    ADD CONSTRAINT chk_invoices_no_self_supersession
        CHECK (
            (supersedes_invoice_id IS NULL OR supersedes_invoice_id <> id)
            AND (superseded_by_invoice_id IS NULL OR superseded_by_invoice_id <> id)
        );

-- Enforce 1:1 replacement invoice lineage (no duplicate replacements of the same original invoice)
CREATE UNIQUE INDEX IF NOT EXISTS uq_invoices_supersedes_invoice_id
    ON public.invoices (supersedes_invoice_id)
    WHERE supersedes_invoice_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_invoices_superseded_by_invoice_id
    ON public.invoices (superseded_by_invoice_id)
    WHERE superseded_by_invoice_id IS NOT NULL;

-- Canonical Renewal Uniqueness Index (matches server service_id + billing_period,
-- and excludes cancelled, refunded, and superseded invoices).
DROP INDEX IF EXISTS public.uq_invoices_active_service_billing_period;
CREATE UNIQUE INDEX uq_invoices_active_service_billing_period
    ON public.invoices (service_id, billing_period)
    WHERE service_id IS NOT NULL
      AND billing_period IS NOT NULL
      AND status NOT IN ('cancelled', 'refunded')
      AND superseded_by_invoice_id IS NULL;

-- 5B. Payments: explicit allocated_vat_cents + domain bounds + immutability trigger
ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS allocated_vat_cents BIGINT NULL;

ALTER TABLE public.payments
    DROP CONSTRAINT IF EXISTS chk_payments_allocated_vat_bounds;

ALTER TABLE public.payments
    ADD CONSTRAINT chk_payments_allocated_vat_bounds
        CHECK (
            allocated_vat_cents IS NULL
            OR (allocated_vat_cents >= 0 AND allocated_vat_cents <= amount_cents)
        );

CREATE OR REPLACE FUNCTION public.enforce_payment_vat_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.allocated_vat_cents IS NOT NULL
           AND NEW.allocated_vat_cents IS DISTINCT FROM OLD.allocated_vat_cents THEN
            RAISE EXCEPTION 'Immutability violation: payments.allocated_vat_cents cannot be altered once persisted (old %, new %)',
                OLD.allocated_vat_cents, NEW.allocated_vat_cents
                USING ERRCODE = 'P0001';
        END IF;

        IF NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
           OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.currency IS DISTINCT FROM OLD.currency THEN
            RAISE EXCEPTION 'Immutability violation: core financial ledger fields on public.payments cannot be modified after insert.'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_payment_vat_immutability ON public.payments;
CREATE TRIGGER trg_enforce_payment_vat_immutability
    BEFORE UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.enforce_payment_vat_immutability();

-- 5C. Notifications & Affiliate Payouts idempotency keys (altering canonical 0005 tables cleanly)
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_idempotency_key
    ON public.notifications (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.affiliate_payouts
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_affiliate_payouts_idempotency_key
    ON public.affiliate_payouts (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- ============================================================================
-- SECTION 6: FAIL-CLOSED CUMULATIVE VAT ALLOCATION & RECONCILIATION TRIGGER
-- ============================================================================
-- Key guarantees:
--   1. Preserves existing non-NULL allocated_vat_cents on persisted payments
--      (rejecting only if persisted value violates invariant bounds).
--   2. Requires all prior payment_status = 'success' payments on the invoice
--      to already have non-NULL allocated_vat_cents (fail closed if unbackfilled).
--   3. Rejects overpayment (prior_success + gross > invoice.total_cents) and
--      inconsistent prior sums (prior_vat > invoice.vat_cents, etc.).
--   4. Non-final payments use cumulative half-up VAT allocation:
--      round_mul_div_half_up_bigint(prior_gross + gross, inv_vat, inv_total) - prior_vat.
--   5. Final payment performs a NON-TAUTOLOGICAL residual validation BEFORE
--      assigning remaining VAT: compares exact remaining VAT vs standalone
--      proportional calculation; allows at most 1-cent deterministic rounding
--      adjustment before allocating exact v_remaining_invoice_vat.
--   6. Never silently clamps out-of-range VAT allocations.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.allocate_or_get_payment_vat_cents(
    p_invoice_id          UUID,
    p_payment_id          UUID,
    p_payment_gross_cents BIGINT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_inv                    public.invoices%ROWTYPE;
    v_existing_payment       public.payments%ROWTYPE;
    v_prior_count            BIGINT := 0;
    v_prior_unallocated      BIGINT := 0;
    v_prior_success_sum      BIGINT := 0;
    v_prior_vat_sum          BIGINT := 0;
    v_total_success_gross    BIGINT;
    v_remaining_invoice_vat  BIGINT;
    v_is_final_payment       BOOLEAN;
    v_cum_vat                BIGINT;
    v_proportional_vat       BIGINT;
    v_single_prop_vat        BIGINT;
    v_residual_diff          BIGINT;
    v_alloc                  BIGINT;
BEGIN
    IF p_invoice_id IS NULL THEN
        RAISE EXCEPTION 'Invoice ID is required for VAT allocation' USING ERRCODE = '22004';
    END IF;

    IF p_payment_gross_cents IS NULL OR p_payment_gross_cents <= 0 THEN
        RAISE EXCEPTION 'Payment gross amount must be strictly positive (got %)', p_payment_gross_cents
            USING ERRCODE = '22023';
    END IF;

    -- Lock parent invoice to serialize all VAT calculations on this invoice
    SELECT *
    INTO v_inv
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice % not found for VAT allocation', p_invoice_id
            USING ERRCODE = 'P0002';
    END IF;

    IF v_inv.total_cents < 0 OR v_inv.vat_cents < 0 OR v_inv.vat_cents > v_inv.total_cents THEN
        RAISE EXCEPTION 'Invoice % has inconsistent tax totals (vat %, total %)',
            p_invoice_id, v_inv.vat_cents, v_inv.total_cents
            USING ERRCODE = 'P0003';
    END IF;

    -- Preserve existing non-NULL persisted allocation when present (and fail closed if inconsistent)
    IF p_payment_id IS NOT NULL THEN
        SELECT *
        INTO v_existing_payment
        FROM public.payments
        WHERE id = p_payment_id
        FOR UPDATE;

        IF FOUND THEN
            IF v_existing_payment.invoice_id <> p_invoice_id
               OR v_existing_payment.amount_cents <> p_payment_gross_cents THEN
                RAISE EXCEPTION 'Payment % metadata does not match allocation request (invoice %, gross %)',
                    p_payment_id, p_invoice_id, p_payment_gross_cents
                    USING ERRCODE = 'P0003';
            END IF;

            IF v_existing_payment.allocated_vat_cents IS NOT NULL THEN
                IF v_existing_payment.allocated_vat_cents < 0
                   OR v_existing_payment.allocated_vat_cents > v_existing_payment.amount_cents
                   OR v_existing_payment.allocated_vat_cents > v_inv.vat_cents THEN
                    RAISE EXCEPTION 'Persisted allocated_vat_cents % on payment % violates invariant bounds',
                        v_existing_payment.allocated_vat_cents, p_payment_id
                        USING ERRCODE = 'P0003';
                END IF;
                RETURN v_existing_payment.allocated_vat_cents;
            END IF;
        END IF;
    END IF;

    -- Inspect prior successful payments on this invoice (excluding p_payment_id)
    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE p.allocated_vat_cents IS NULL),
        COALESCE(SUM(p.amount_cents), 0),
        COALESCE(SUM(p.allocated_vat_cents), 0)
    INTO
        v_prior_count,
        v_prior_unallocated,
        v_prior_success_sum,
        v_prior_vat_sum
    FROM public.payments p
    WHERE p.invoice_id = p_invoice_id
      AND p.payment_status = 'success'
      AND (p_payment_id IS NULL OR p.id <> p_payment_id);

    IF v_prior_unallocated > 0 THEN
        RAISE EXCEPTION 'Cannot allocate VAT for invoice %: % prior successful payment(s) have NULL allocated_vat_cents',
            p_invoice_id, v_prior_unallocated
            USING ERRCODE = 'P0003';
    END IF;

    IF v_prior_success_sum < 0 OR v_prior_success_sum > v_inv.total_cents THEN
        RAISE EXCEPTION 'Inconsistent prior payment sum % exceeds invoice total % on invoice %',
            v_prior_success_sum, v_inv.total_cents, p_invoice_id
            USING ERRCODE = 'P0003';
    END IF;

    IF v_prior_vat_sum < 0 OR v_prior_vat_sum > v_inv.vat_cents OR v_prior_vat_sum > v_prior_success_sum THEN
        RAISE EXCEPTION 'Inconsistent prior VAT allocation sum % (prior gross %, invoice VAT %) on invoice %',
            v_prior_vat_sum, v_prior_success_sum, v_inv.vat_cents, p_invoice_id
            USING ERRCODE = 'P0003';
    END IF;

    v_total_success_gross := v_prior_success_sum + p_payment_gross_cents;
    IF v_total_success_gross > v_inv.total_cents THEN
        RAISE EXCEPTION 'Overpayment rejected in VAT allocator: cumulative payments % exceed invoice total %',
            v_total_success_gross, v_inv.total_cents
            USING ERRCODE = '22023';
    END IF;

    IF v_inv.vat_cents = 0 OR v_inv.total_cents = 0 THEN
        IF v_prior_vat_sum <> 0 THEN
            RAISE EXCEPTION 'Zero-VAT invoice % has non-zero prior allocated VAT sum %',
                p_invoice_id, v_prior_vat_sum
                USING ERRCODE = 'P0003';
        END IF;
        RETURN 0;
    END IF;

    v_remaining_invoice_vat := v_inv.vat_cents - v_prior_vat_sum;
    v_is_final_payment      := (v_total_success_gross = v_inv.total_cents);

    -- Compute independent proportional benchmarks BEFORE any final residual absorption
    v_single_prop_vat := public.round_mul_div_half_up_bigint(
        p_payment_gross_cents::NUMERIC,
        v_inv.vat_cents::NUMERIC,
        v_inv.total_cents::NUMERIC
    );

    v_cum_vat := public.round_mul_div_half_up_bigint(
        v_total_success_gross::NUMERIC,
        v_inv.vat_cents::NUMERIC,
        v_inv.total_cents::NUMERIC
    );
    v_proportional_vat := v_cum_vat - v_prior_vat_sum;

    IF v_is_final_payment THEN
        -- Non-tautological residual validation: compare remaining invoice VAT
        -- against independent single-payment proportional rounding BEFORE assigning.
        -- Triangle inequality guarantees |remaining_vat - single_prop_vat| <= 1
        -- whenever prior cumulative allocations followed deterministic rounding.
        v_residual_diff := ABS(v_remaining_invoice_vat - v_single_prop_vat);

        IF v_residual_diff > 1 THEN
            RAISE EXCEPTION 'Final payment VAT residual exceeds 1-cent rounding tolerance: remaining_vat %, single_proportional %, diff % (invoice %)',
                v_remaining_invoice_vat, v_single_prop_vat, v_residual_diff, p_invoice_id
                USING ERRCODE = 'P0003';
        END IF;

        IF v_remaining_invoice_vat < 0 OR v_remaining_invoice_vat > p_payment_gross_cents THEN
            RAISE EXCEPTION 'Final payment remaining VAT balance % is invalid for gross amount %',
                v_remaining_invoice_vat, p_payment_gross_cents
                USING ERRCODE = 'P0003';
        END IF;

        v_alloc := v_remaining_invoice_vat;
    ELSE
        v_alloc := v_proportional_vat;

        IF v_alloc < 0 THEN
            RAISE EXCEPTION 'Negative cumulative VAT delta % calculated for invoice % (prior_vat %, cum_vat %)',
                v_alloc, p_invoice_id, v_prior_vat_sum, v_cum_vat
                USING ERRCODE = 'P0003';
        END IF;

        IF v_alloc > p_payment_gross_cents THEN
            RAISE EXCEPTION 'Calculated VAT allocation % exceeds payment gross %',
                v_alloc, p_payment_gross_cents
                USING ERRCODE = '22023';
        END IF;

        IF v_alloc > v_remaining_invoice_vat THEN
            RAISE EXCEPTION 'Calculated VAT allocation % exceeds remaining invoice VAT balance %',
                v_alloc, v_remaining_invoice_vat
                USING ERRCODE = 'P0003';
        END IF;
    END IF;

    RETURN v_alloc;
END;
$$;

-- Deterministic Backfill Function for Legacy NULL Payments (run once during 0013)
CREATE OR REPLACE FUNCTION public.backfill_legacy_payment_vat_allocations()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_inv_rec        RECORD;
    v_pay_rec        RECORD;
    v_alloc          BIGINT;
    v_updated_count  BIGINT := 0;
BEGIN
    FOR v_inv_rec IN
        SELECT DISTINCT p.invoice_id
        FROM public.payments p
        WHERE p.allocated_vat_cents IS NULL
          AND p.payment_status = 'success'
        ORDER BY p.invoice_id ASC
    LOOP
        PERFORM 1 FROM public.invoices WHERE id = v_inv_rec.invoice_id FOR UPDATE;

        FOR v_pay_rec IN
            SELECT p.id, p.amount_cents
            FROM public.payments p
            WHERE p.invoice_id = v_inv_rec.invoice_id
              AND p.payment_status = 'success'
              AND p.allocated_vat_cents IS NULL
            ORDER BY p.paid_at ASC, p.created_at ASC, p.id ASC
            FOR UPDATE
        LOOP
            v_alloc := public.allocate_or_get_payment_vat_cents(
                v_inv_rec.invoice_id,
                v_pay_rec.id,
                v_pay_rec.amount_cents
            );

            UPDATE public.payments
            SET allocated_vat_cents = v_alloc
            WHERE id = v_pay_rec.id
              AND allocated_vat_cents IS NULL;

            v_updated_count := v_updated_count + 1;
        END LOOP;
    END LOOP;

    -- Refunded/disputed historical payments without prior VAT receive proportional VAT;
    -- failed payments never settled VAT and receive 0.
    -- (Preserves any existing non-NULL allocated_vat_cents untouched!)
    UPDATE public.payments p
    SET allocated_vat_cents = CASE
        WHEN p.payment_status = 'failed' THEN 0::BIGINT
        WHEN i.total_cents > 0 AND i.vat_cents > 0 THEN public.round_mul_div_half_up_bigint(
            p.amount_cents::NUMERIC,
            i.vat_cents::NUMERIC,
            i.total_cents::NUMERIC
        )
        ELSE 0::BIGINT
    END
    FROM public.invoices i
    WHERE p.invoice_id = i.id
      AND p.allocated_vat_cents IS NULL
      AND p.payment_status IN ('refunded', 'disputed', 'failed');

    RETURN v_updated_count;
END;
$$;

-- Execute deterministic legacy VAT backfill before enabling new settlements
SELECT public.backfill_legacy_payment_vat_allocations();

-- Update reconcile_invoice_on_payment() trigger so both 'success' settlements
-- and 'refunded'/'disputed' transitions maintain accurate remaining_balance_cents
-- and canonical Migration 0003 statuses without contradictions.
CREATE OR REPLACE FUNCTION public.reconcile_invoice_on_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_total_paid     BIGINT := 0;
    v_refunded_cnt   BIGINT := 0;
    v_disputed_cnt   BIGINT := 0;
    v_inv            public.invoices%ROWTYPE;
    v_new_balance    BIGINT;
    v_new_status     TEXT;
BEGIN
    SELECT *
    INTO v_inv
    FROM public.invoices
    WHERE id = NEW.invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    SELECT
        COALESCE(SUM(amount_cents) FILTER (WHERE payment_status = 'success'), 0),
        COUNT(*) FILTER (WHERE payment_status = 'refunded'),
        COUNT(*) FILTER (WHERE payment_status = 'disputed')
    INTO v_total_paid, v_refunded_cnt, v_disputed_cnt
    FROM public.payments
    WHERE invoice_id = NEW.invoice_id;

    v_new_balance := GREATEST(0, v_inv.total_cents - v_total_paid);

    IF NEW.payment_status = 'success' THEN
        -- Never reopen cancelled/refunded/superseded invoices
        IF v_inv.superseded_by_invoice_id IS NOT NULL
           OR v_inv.status IN ('cancelled', 'refunded') THEN
            RETURN NEW;
        END IF;

        v_new_status := CASE
            WHEN v_new_balance <= 0 THEN 'paid'
            ELSE v_inv.status
        END;

        UPDATE public.invoices
        SET remaining_balance_cents = v_new_balance,
            status = v_new_status,
            paid_at = CASE
                WHEN v_new_balance <= 0 AND paid_at IS NULL THEN NEW.paid_at
                ELSE paid_at
            END,
            payment_method = NEW.gateway,
            updated_at = timezone('utc'::text, now())
        WHERE id = NEW.invoice_id;
    ELSIF TG_OP = 'UPDATE'
       AND OLD.payment_status = 'success'
       AND NEW.payment_status IN ('refunded', 'disputed') THEN
        -- Recompute outstanding balance using only eligible successful payments.
        -- Note: Migration 0003 permits ('draft', 'issued', 'paid', 'overdue', 'cancelled', 'refunded').
        -- If zero eligible successful payments remain and invoice has refund/dispute, transition
        -- original invoice to 'refunded' so replacement must go through reissue_replacement_invoice_atomic().
        v_new_status := CASE
            WHEN v_inv.status = 'cancelled' THEN 'cancelled'
            WHEN v_inv.superseded_by_invoice_id IS NOT NULL THEN 'refunded'
            WHEN v_new_balance <= 0 THEN 'paid'
            WHEN v_total_paid = 0 AND (v_refunded_cnt > 0 OR v_disputed_cnt > 0) THEN 'refunded'
            WHEN v_inv.due_date < CURRENT_DATE THEN 'overdue'
            ELSE 'issued'
        END;

        UPDATE public.invoices
        SET remaining_balance_cents = v_new_balance,
            status = v_new_status,
            paid_at = CASE WHEN v_new_balance <= 0 THEN paid_at ELSE NULL END,
            updated_at = timezone('utc'::text, now())
        WHERE id = NEW.invoice_id;
    END IF;

    RETURN NEW;
END;
$$;

-- ============================================================================
-- SECTION 7: BACKWARD-COMPATIBLE ATOMIC PAYMENT SETTLEMENT + REFUND/DISPUTE
-- ============================================================================
-- Preserves Migration 0010's exact 11-parameter RPC signature and JSONB output
-- structure so all Paystack verify, webhook, and onboarding callers continue
-- operating identically while gaining:
--   - Rejection of superseded invoices (superseded_by_invoice_id IS NOT NULL)
--   - Authoritative fail-closed allocated_vat_cents computation & persistence
--   - Atomic financial audit_logs emission in the same transaction
--   - Verified admin actor attribution (never trusting spoofed role claims)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.settle_invoice_payment_atomic(
    p_invoice_id        UUID,
    p_amount_cents      BIGINT,
    p_gateway           TEXT,
    p_gateway_reference TEXT,
    p_currency          TEXT DEFAULT 'ZAR',
    p_gateway_channel   TEXT DEFAULT NULL,
    p_raw_payload       JSONB DEFAULT '{}'::jsonb,
    p_session_reference TEXT DEFAULT NULL,
    p_idempotency_key   TEXT DEFAULT NULL,
    p_event_type        TEXT DEFAULT NULL,
    p_event_id          TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_clean_ref         TEXT := NULLIF(btrim(p_gateway_reference), '');
    v_session_ref       TEXT := COALESCE(NULLIF(btrim(p_session_reference), ''), NULLIF(btrim(p_gateway_reference), ''));
    v_norm_gateway      TEXT;
    v_norm_currency     TEXT := UPPER(COALESCE(NULLIF(btrim(p_currency), ''), 'ZAR'));
    v_invoice           public.invoices%ROWTYPE;
    v_session           public.checkout_sessions%ROWTYPE;
    v_has_session       BOOLEAN := false;
    v_existing_payment  public.payments%ROWTYPE;
    v_inserted_payment  public.payments%ROWTYPE;
    v_updated_invoice   public.invoices%ROWTYPE;
    v_payment_id        UUID;
    v_allocated_vat     BIGINT;
    v_auth_uid          UUID := auth.uid();
    v_actor_id          UUID := NULL;
    v_actor_name        TEXT := 'Payment Settlement Engine';
    v_actor_role        TEXT := 'system';
    v_admin_row         RECORD;
BEGIN
    IF p_invoice_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INVOICE', 'error', 'Invoice ID is required.');
    END IF;

    IF v_clean_ref IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_REFERENCE', 'error', 'Gateway transaction reference is required.');
    END IF;

    IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_AMOUNT', 'error', 'Payment amount must be greater than zero cents.');
    END IF;

    v_norm_gateway := CASE LOWER(COALESCE(btrim(p_gateway), 'paystack'))
        WHEN 'paystack' THEN 'paystack'
        WHEN 'manual_eft' THEN 'manual_eft'
        WHEN 'bank_transfer' THEN 'bank_transfer'
        ELSE NULL
    END;

    IF v_norm_gateway IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_GATEWAY', 'error', 'Unsupported payment gateway.');
    END IF;

    -- Derive verified actor strictly from auth.uid() + admin_users (if present)
    IF v_auth_uid IS NOT NULL THEN
        SELECT user_id, full_name, role, is_active
        INTO v_admin_row
        FROM public.admin_users
        WHERE user_id = v_auth_uid
        LIMIT 1;

        IF FOUND AND v_admin_row.is_active = true THEN
            v_actor_id   := v_admin_row.user_id;
            v_actor_name := v_admin_row.full_name;
            v_actor_role := v_admin_row.role;
        END IF;
    END IF;

    -- 1. Lock target invoice row first to serialize concurrent settlement attempts
    SELECT *
    INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_NOT_FOUND', 'error', 'Invoice not found.');
    END IF;

    -- 2. Check idempotency BEFORE balance/status checks so post-commit replays succeed cleanly
    SELECT *
    INTO v_existing_payment
    FROM public.payments
    WHERE gateway_reference = v_clean_ref
    LIMIT 1;

    IF FOUND THEN
        IF v_existing_payment.invoice_id <> p_invoice_id
           OR v_existing_payment.amount_cents <> p_amount_cents
           OR UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) <> v_norm_currency THEN
            RETURN jsonb_build_object(
                'success', false,
                'conflict', true,
                'code', 'REFERENCE_CONFLICT',
                'error', 'Idempotency conflict: gateway reference already recorded against a different invoice, amount, or currency.'
            );
        END IF;

        IF v_session_ref IS NOT NULL THEN
            UPDATE public.checkout_sessions
            SET status = 'verified',
                updated_at = timezone('utc'::text, now())
            WHERE session_reference = v_session_ref
              AND status = 'initialized';
        END IF;

        IF NULLIF(btrim(p_idempotency_key), '') IS NOT NULL THEN
            INSERT INTO public.webhook_events (
                gateway, event_type, event_id, idempotency_key, status, payload, processed_at
            ) VALUES (
                v_norm_gateway,
                COALESCE(NULLIF(btrim(p_event_type), ''), 'charge.success'),
                COALESCE(NULLIF(btrim(p_event_id), ''), v_clean_ref),
                btrim(p_idempotency_key),
                'processed',
                COALESCE(p_raw_payload, '{}'::jsonb),
                timezone('utc'::text, now())
            )
            ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET
                status = 'processed',
                processed_at = timezone('utc'::text, now());
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'duplicate', true,
            'payment_id', v_existing_payment.id,
            'invoice_id', v_existing_payment.invoice_id,
            'invoice_number', v_invoice.invoice_number,
            'client_id', v_existing_payment.client_id,
            'amount_cents', v_existing_payment.amount_cents,
            'allocated_vat_cents', v_existing_payment.allocated_vat_cents,
            'currency', v_existing_payment.currency,
            'gateway_reference', v_existing_payment.gateway_reference,
            'remaining_balance_cents', v_invoice.remaining_balance_cents,
            'invoice_status', v_invoice.status
        );
    END IF;

    -- 3. Reject superseded, cancelled, refunded, voided, or already-paid invoices
    IF v_invoice.superseded_by_invoice_id IS NOT NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVOICE_SUPERSEDED',
            'error', 'Cannot settle payment against a superseded invoice; use the replacement invoice.'
        );
    END IF;

    IF LOWER(COALESCE(v_invoice.status, '')) IN ('cancelled', 'refunded', 'void', 'superseded') THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVOICE_UNPAYABLE',
            'error', 'Cannot record payment against a cancelled, refunded, or voided invoice.'
        );
    END IF;

    IF LOWER(COALESCE(v_invoice.status, '')) = 'paid' OR v_invoice.remaining_balance_cents <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_ALREADY_PAID', 'error', 'Invoice is already settled in full.');
    END IF;

    IF UPPER(COALESCE(v_invoice.currency, 'ZAR')) <> v_norm_currency THEN
        RETURN jsonb_build_object('success', false, 'code', 'CURRENCY_MISMATCH', 'error', 'Payment currency does not match invoice currency.');
    END IF;

    IF p_amount_cents > v_invoice.remaining_balance_cents THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'OVERPAYMENT',
            'error', format('Payment amount (%s cents) exceeds remaining balance (%s cents).', p_amount_cents, v_invoice.remaining_balance_cents)
        );
    END IF;

    -- 4. Lock and validate checkout_sessions record when present
    IF v_session_ref IS NOT NULL THEN
        SELECT *
        INTO v_session
        FROM public.checkout_sessions
        WHERE session_reference = v_session_ref
        FOR UPDATE;

        IF FOUND THEN
            v_has_session := true;

            IF v_session.invoice_id IS NOT NULL AND v_session.invoice_id <> p_invoice_id THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_INVOICE_MISMATCH', 'error', 'Checkout session does not belong to target invoice.');
            END IF;

            IF v_session.status IN ('expired', 'abandoned', 'verified') THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_INACTIVE', 'error', format('Checkout session cannot be settled because its status is %s.', v_session.status));
            END IF;

            IF v_session.status = 'initialized' AND v_session.expires_at <= timezone('utc'::text, now()) THEN
                UPDATE public.checkout_sessions
                SET status = 'expired', updated_at = timezone('utc'::text, now())
                WHERE id = v_session.id;

                RETURN jsonb_build_object('success', false, 'code', 'SESSION_EXPIRED', 'error', 'Checkout session has expired.');
            END IF;

            IF v_session.amount_cents <> p_amount_cents OR UPPER(COALESCE(v_session.currency, 'ZAR')) <> v_norm_currency THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_AMOUNT_MISMATCH', 'error', 'Payment amount or currency does not match initialized checkout session.');
            END IF;
        END IF;
    END IF;

    -- 5. Compute fail-closed authoritative VAT allocation BEFORE ledger insert
    v_payment_id := gen_random_uuid();
    v_allocated_vat := public.allocate_or_get_payment_vat_cents(
        v_invoice.id,
        v_payment_id,
        p_amount_cents
    );

    -- 6. Atomic ledger insertion with UNIQUE(gateway_reference) race protection
    INSERT INTO public.payments (
        id,
        invoice_id,
        client_id,
        amount_cents,
        allocated_vat_cents,
        currency,
        gateway,
        gateway_reference,
        gateway_channel,
        payment_status,
        paid_at,
        raw_payload
    ) VALUES (
        v_payment_id,
        v_invoice.id,
        v_invoice.client_id,
        p_amount_cents,
        v_allocated_vat,
        v_norm_currency,
        v_norm_gateway,
        v_clean_ref,
        NULLIF(btrim(p_gateway_channel), ''),
        'success',
        timezone('utc'::text, now()),
        COALESCE(p_raw_payload, '{}'::jsonb)
    )
    ON CONFLICT (gateway_reference) WHERE gateway_reference IS NOT NULL DO NOTHING
    RETURNING * INTO v_inserted_payment;

    IF v_inserted_payment.id IS NULL THEN
        SELECT *
        INTO v_existing_payment
        FROM public.payments
        WHERE gateway_reference = v_clean_ref
        LIMIT 1;

        IF FOUND
           AND v_existing_payment.invoice_id = p_invoice_id
           AND v_existing_payment.amount_cents = p_amount_cents
           AND UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) = v_norm_currency THEN
            RETURN jsonb_build_object(
                'success', true,
                'duplicate', true,
                'payment_id', v_existing_payment.id,
                'invoice_id', v_existing_payment.invoice_id,
                'invoice_number', v_invoice.invoice_number,
                'client_id', v_existing_payment.client_id,
                'amount_cents', v_existing_payment.amount_cents,
                'allocated_vat_cents', v_existing_payment.allocated_vat_cents,
                'currency', v_existing_payment.currency,
                'gateway_reference', v_existing_payment.gateway_reference,
                'remaining_balance_cents', v_invoice.remaining_balance_cents,
                'invoice_status', v_invoice.status
            );
        END IF;

        RETURN jsonb_build_object(
            'success', false,
            'conflict', true,
            'code', 'REFERENCE_CONFLICT',
            'error', 'Idempotency conflict: gateway reference already recorded.'
        );
    END IF;

    -- 7. Sync checkout session & webhook idempotency inside the same transaction
    IF v_has_session AND v_session.status = 'initialized' THEN
        UPDATE public.checkout_sessions
        SET status = 'verified',
            updated_at = timezone('utc'::text, now())
        WHERE id = v_session.id;
    END IF;

    IF NULLIF(btrim(p_idempotency_key), '') IS NOT NULL THEN
        INSERT INTO public.webhook_events (
            gateway, event_type, event_id, idempotency_key, status, payload, processed_at
        ) VALUES (
            v_norm_gateway,
            COALESCE(NULLIF(btrim(p_event_type), ''), 'charge.success'),
            COALESCE(NULLIF(btrim(p_event_id), ''), v_clean_ref),
            btrim(p_idempotency_key),
            'processed',
            COALESCE(p_raw_payload, '{}'::jsonb),
            timezone('utc'::text, now())
        )
        ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET
            status = 'processed',
            processed_at = timezone('utc'::text, now());
    END IF;

    -- Trigger trg_reconcile_invoice_payment has already synced public.invoices
    SELECT *
    INTO v_updated_invoice
    FROM public.invoices
    WHERE id = v_invoice.id;

    -- 8. Append-only financial audit log (commits or rolls back atomically with settlement)
    INSERT INTO public.audit_logs (
        actor_id,
        actor_name,
        actor_role,
        category,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        v_actor_id,
        v_actor_name,
        v_actor_role,
        'financial',
        'invoice',
        v_invoice.id::text,
        'SETTLE_INVOICE_PAYMENT',
        format('Settled %s payment of %s cents (allocated VAT %s cents) on invoice %s',
            v_norm_gateway, p_amount_cents, v_allocated_vat, v_updated_invoice.invoice_number),
        jsonb_build_object(
            'payment_id', v_inserted_payment.id,
            'invoice_id', v_invoice.id,
            'invoice_number', v_updated_invoice.invoice_number,
            'amount_cents', p_amount_cents,
            'allocated_vat_cents', v_allocated_vat,
            'gateway', v_norm_gateway,
            'gateway_reference', v_clean_ref,
            'remaining_balance_cents', v_updated_invoice.remaining_balance_cents,
            'invoice_status', v_updated_invoice.status
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'payment_id', v_inserted_payment.id,
        'invoice_id', v_inserted_payment.invoice_id,
        'invoice_number', v_updated_invoice.invoice_number,
        'client_id', v_inserted_payment.client_id,
        'amount_cents', v_inserted_payment.amount_cents,
        'allocated_vat_cents', v_inserted_payment.allocated_vat_cents,
        'currency', v_inserted_payment.currency,
        'gateway', v_inserted_payment.gateway,
        'gateway_reference', v_inserted_payment.gateway_reference,
        'paid_at', v_inserted_payment.paid_at,
        'previous_balance_cents', v_invoice.remaining_balance_cents,
        'remaining_balance_cents', v_updated_invoice.remaining_balance_cents,
        'invoice_status', v_updated_invoice.status
    );
END;
$$;

-- ============================================================================
-- SECTION 8: APPEND-ONLY AFFILIATE COMMISSION REVERSAL LEDGER & ATOMIC RPC
-- ============================================================================
-- Protects historical affiliate_commissions financial amounts from silent mutation
-- and records every refund/dispute reversal as an append-only, idempotent row
-- linked to both commission_id and payment_id.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_commission_reversals (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commission_id         UUID NOT NULL REFERENCES public.affiliate_commissions(id) ON DELETE RESTRICT,
    affiliate_id          UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE RESTRICT,
    payment_id            UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
    invoice_id            UUID REFERENCES public.invoices(id) ON DELETE RESTRICT,
    reversal_type         TEXT NOT NULL CHECK (reversal_type IN ('refund', 'dispute', 'chargeback', 'manual_adjustment')),
    reversed_amount_cents BIGINT NOT NULL CHECK (reversed_amount_cents > 0),
    reason                TEXT NOT NULL CHECK (length(btrim(reason)) > 0),
    idempotency_key       TEXT NOT NULL UNIQUE,
    applied_to_payout_id  UUID REFERENCES public.affiliate_payouts(id) ON DELETE RESTRICT,
    created_by            UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_affiliate_commission_reversal_commission UNIQUE (commission_id)
);

CREATE INDEX IF NOT EXISTS idx_aff_comm_reversals_affiliate_id
    ON public.affiliate_commission_reversals (affiliate_id);
CREATE INDEX IF NOT EXISTS idx_aff_comm_reversals_payment_id
    ON public.affiliate_commission_reversals (payment_id);
CREATE INDEX IF NOT EXISTS idx_aff_comm_reversals_unapplied_payout
    ON public.affiliate_commission_reversals (affiliate_id)
    WHERE applied_to_payout_id IS NULL;

-- Immutability guards on affiliate_commissions historical amounts and reversal ledger
CREATE OR REPLACE FUNCTION public.enforce_commission_and_reversal_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
    IF TG_TABLE_NAME = 'affiliate_commissions' THEN
        IF TG_OP = 'UPDATE' THEN
            IF NEW.affiliate_id IS DISTINCT FROM OLD.affiliate_id
               OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
               OR NEW.qualifying_amount_cents IS DISTINCT FROM OLD.qualifying_amount_cents
               OR NEW.vat_rate IS DISTINCT FROM OLD.vat_rate
               OR NEW.net_amount_cents IS DISTINCT FROM OLD.net_amount_cents
               OR NEW.commission_rate IS DISTINCT FROM OLD.commission_rate
               OR NEW.commission_amount_cents IS DISTINCT FROM OLD.commission_amount_cents THEN
                RAISE EXCEPTION 'Immutability violation: historical financial amounts on public.affiliate_commissions cannot be overwritten.'
                    USING ERRCODE = 'P0001';
            END IF;
        ELSIF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Append-only violation: historical records in public.affiliate_commissions cannot be deleted.'
                USING ERRCODE = 'P0001';
        END IF;
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF TG_TABLE_NAME = 'affiliate_commission_reversals' THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Append-only violation: public.affiliate_commission_reversals rows cannot be deleted.'
                USING ERRCODE = 'P0001';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            -- Allow ONLY one-time binding of applied_to_payout_id (NULL -> payout UUID)
            -- when deducting a paid-commission clawback during EFT payout settlement.
            IF OLD.applied_to_payout_id IS NOT NULL
               OR NEW.applied_to_payout_id IS NULL
               OR NEW.commission_id IS DISTINCT FROM OLD.commission_id
               OR NEW.affiliate_id IS DISTINCT FROM OLD.affiliate_id
               OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
               OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
               OR NEW.reversal_type IS DISTINCT FROM OLD.reversal_type
               OR NEW.reversed_amount_cents IS DISTINCT FROM OLD.reversed_amount_cents
               OR NEW.reason IS DISTINCT FROM OLD.reason
               OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
               OR NEW.created_by IS DISTINCT FROM OLD.created_by
               OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
                RAISE EXCEPTION 'Append-only violation: affiliate_commission_reversals rows are immutable except one-time payout clawback binding.'
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_affiliate_commissions_immutability ON public.affiliate_commissions;
CREATE TRIGGER trg_enforce_affiliate_commissions_immutability
    BEFORE UPDATE OR DELETE ON public.affiliate_commissions
    FOR EACH ROW EXECUTE FUNCTION public.enforce_commission_and_reversal_immutability();

DROP TRIGGER IF EXISTS trg_enforce_affiliate_reversals_immutability ON public.affiliate_commission_reversals;
CREATE TRIGGER trg_enforce_affiliate_reversals_immutability
    BEFORE UPDATE OR DELETE ON public.affiliate_commission_reversals
    FOR EACH ROW EXECUTE FUNCTION public.enforce_commission_and_reversal_immutability();

-- Atomic, Idempotent Commission Reversal RPC
CREATE OR REPLACE FUNCTION public.reverse_affiliate_commission_atomic(
    p_payment_id          UUID,
    p_reversal_type       TEXT DEFAULT 'refund',
    p_reason              TEXT DEFAULT 'Payment refunded or disputed',
    p_idempotency_key     TEXT DEFAULT NULL,
    p_actor_auth_user_id  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_norm_type         TEXT := LOWER(COALESCE(NULLIF(btrim(p_reversal_type), ''), 'refund'));
    v_clean_reason      TEXT := COALESCE(NULLIF(btrim(p_reason), ''), 'Payment refunded or disputed');
    v_clean_idem        TEXT;
    v_auth_uid          UUID := auth.uid();
    v_jwt_role          TEXT := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '');
    v_admin_rec         public.admin_users%ROWTYPE;
    v_actor_admin_id    UUID := NULL;
    v_actor_auth_id     UUID := NULL;
    v_actor_name        TEXT := 'Commission Reversal Engine';
    v_actor_role        TEXT := 'system';
    v_payment           public.payments%ROWTYPE;
    v_comm              public.affiliate_commissions%ROWTYPE;
    v_existing_rev      public.affiliate_commission_reversals%ROWTYPE;
    v_inserted_rev      public.affiliate_commission_reversals%ROWTYPE;
    v_reversed_list     JSONB := '[]'::jsonb;
    v_reversed_total    BIGINT := 0;
    v_comm_count        INT := 0;
BEGIN
    IF p_payment_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_PAYMENT_ID', 'error', 'Payment ID is required.');
    END IF;

    IF v_norm_type NOT IN ('refund', 'dispute', 'chargeback', 'manual_adjustment') THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_REVERSAL_TYPE', 'error', 'Unsupported reversal type.');
    END IF;

    -- Verify caller authorization & derive immutable audit actor
    IF v_auth_uid IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = v_auth_uid AND is_active = true
        LIMIT 1;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Active administrator privileges required.');
        END IF;
        v_actor_admin_id := v_admin_rec.id;
        v_actor_auth_id  := v_admin_rec.user_id;
        v_actor_name     := v_admin_rec.full_name;
        v_actor_role     := v_admin_rec.role;
    ELSIF v_jwt_role <> 'service_role' AND session_user NOT IN ('postgres', 'supabase_admin') THEN
        RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Authenticated admin or service_role context required.');
    ELSIF p_actor_auth_user_id IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = p_actor_auth_user_id AND is_active = true
        LIMIT 1;
        IF FOUND THEN
            v_actor_admin_id := v_admin_rec.id;
            v_actor_auth_id  := v_admin_rec.user_id;
            v_actor_name     := v_admin_rec.full_name;
            v_actor_role     := v_admin_rec.role;
        END IF;
    END IF;

    -- Lock target payment in global DAG order (invoices -> payments -> commissions -> reversals)
    SELECT * INTO v_payment
    FROM public.payments
    WHERE id = p_payment_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'PAYMENT_NOT_FOUND', 'error', 'Payment not found.');
    END IF;

    FOR v_comm IN
        SELECT *
        FROM public.affiliate_commissions
        WHERE payment_id = p_payment_id
        ORDER BY id ASC
        FOR UPDATE
    LOOP
        v_comm_count := v_comm_count + 1;
        v_clean_idem := CASE
            WHEN NULLIF(btrim(p_idempotency_key), '') IS NOT NULL
                THEN format('%s:%s', btrim(p_idempotency_key), v_comm.id)
            ELSE format('comm_rev:%s:%s', v_comm.id, v_payment.id)
        END;

        -- Check existing reversal for this commission (idempotent replay)
        SELECT * INTO v_existing_rev
        FROM public.affiliate_commission_reversals
        WHERE commission_id = v_comm.id
           OR idempotency_key = v_clean_idem
        LIMIT 1;

        IF FOUND THEN
            v_reversed_total := v_reversed_total + v_existing_rev.reversed_amount_cents;
            v_reversed_list := v_reversed_list || jsonb_build_array(jsonb_build_object(
                'reversal_id', v_existing_rev.id,
                'commission_id', v_existing_rev.commission_id,
                'affiliate_id', v_existing_rev.affiliate_id,
                'reversed_amount_cents', v_existing_rev.reversed_amount_cents,
                'duplicate', true
            ));
            CONTINUE;
        END IF;

        -- Insert append-only reversal record preserving original commission amounts intact
        INSERT INTO public.affiliate_commission_reversals (
            commission_id,
            affiliate_id,
            payment_id,
            invoice_id,
            reversal_type,
            reversed_amount_cents,
            reason,
            idempotency_key,
            created_by
        ) VALUES (
            v_comm.id,
            v_comm.affiliate_id,
            v_comm.payment_id,
            v_comm.invoice_id,
            v_norm_type,
            v_comm.commission_amount_cents,
            v_clean_reason,
            v_clean_idem,
            v_actor_admin_id
        )
        RETURNING * INTO v_inserted_rev;

        -- For unpaid commissions ('Pending', 'Approved'), mark status = 'Reversed'
        -- without altering qualifying_amount_cents, net_amount_cents, or commission_amount_cents.
        -- Already 'Paid' commissions preserve status = 'Paid' for payout history while the
        -- unapplied reversal entry deducts from future payable affiliate balances as a clawback.
        IF v_comm.status IN ('Pending', 'Approved') THEN
            UPDATE public.affiliate_commissions
            SET status = 'Reversed',
                updated_at = timezone('utc'::text, now())
            WHERE id = v_comm.id;
        END IF;

        INSERT INTO public.audit_logs (
            actor_id,
            actor_name,
            actor_role,
            category,
            target_type,
            target_id,
            action,
            description,
            metadata
        ) VALUES (
            v_actor_auth_id,
            v_actor_name,
            v_actor_role,
            'affiliate',
            'affiliate_commission',
            v_comm.id::text,
            'REVERSE_AFFILIATE_COMMISSION',
            format('Recorded append-only %s reversal of %s cents for commission %s (payment %s)',
                v_norm_type, v_comm.commission_amount_cents, v_comm.id, p_payment_id),
            jsonb_build_object(
                'reversal_id', v_inserted_rev.id,
                'commission_id', v_comm.id,
                'affiliate_id', v_comm.affiliate_id,
                'payment_id', p_payment_id,
                'prior_commission_status', v_comm.status,
                'reversed_amount_cents', v_comm.commission_amount_cents,
                'reversal_type', v_norm_type,
                'clawback_pending', (v_comm.status = 'Paid'),
                'reason', v_clean_reason
            )
        );

        v_reversed_total := v_reversed_total + v_inserted_rev.reversed_amount_cents;
        v_reversed_list := v_reversed_list || jsonb_build_array(jsonb_build_object(
            'reversal_id', v_inserted_rev.id,
            'commission_id', v_inserted_rev.commission_id,
            'affiliate_id', v_inserted_rev.affiliate_id,
            'reversed_amount_cents', v_inserted_rev.reversed_amount_cents,
            'clawback_pending', (v_comm.status = 'Paid'),
            'duplicate', false
        ));
    END LOOP;

    IF v_comm_count = 0 THEN
        RETURN jsonb_build_object(
            'success', true,
            'count', 0,
            'reversed_amount_cents', 0,
            'reversals', '[]'::jsonb,
            'message', 'No affiliate commission recorded for payment.'
        );
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'count', v_comm_count,
        'reversed_amount_cents', v_reversed_total,
        'reversals', v_reversed_list
    );
END;
$$;

-- RLS-safe helper allowing affiliate_balance_summary (security_invoker = true)
-- to verify underlying payment status without opening public.payments SELECT RLS.
CREATE OR REPLACE FUNCTION public.commission_payment_is_settled(
    p_commission_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.affiliate_commissions c
        JOIN public.payments p ON p.id = c.payment_id
        WHERE c.id = p_commission_id
          AND p.payment_status = 'success'
          AND (
              public.is_admin()
              OR c.affiliate_id = public.get_current_affiliate_id()
              OR COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
              OR session_user IN ('postgres', 'supabase_admin')
          )
    );
$$;

-- Affiliate Balance Summary View & Helper (accounts for reversal ledger & paid clawbacks)
CREATE OR REPLACE VIEW public.affiliate_balance_summary
WITH (security_invoker = true) AS
SELECT
    a.id AS affiliate_id,
    COALESCE((
        SELECT SUM(c.commission_amount_cents)
        FROM public.affiliate_commissions c
        WHERE c.affiliate_id = a.id
          AND c.status = 'Pending'
          AND public.commission_payment_is_settled(c.id)
          AND NOT EXISTS (SELECT 1 FROM public.affiliate_commission_reversals r WHERE r.commission_id = c.id)
    ), 0)::BIGINT AS pending_cents,
    COALESCE((
        SELECT SUM(c.commission_amount_cents)
        FROM public.affiliate_commissions c
        WHERE c.affiliate_id = a.id
          AND c.status = 'Approved'
          AND c.payout_id IS NULL
          AND public.commission_payment_is_settled(c.id)
          AND NOT EXISTS (SELECT 1 FROM public.affiliate_commission_reversals r WHERE r.commission_id = c.id)
    ), 0)::BIGINT AS approved_gross_cents,
    COALESCE((
        SELECT SUM(r.reversed_amount_cents)
        FROM public.affiliate_commission_reversals r
        JOIN public.affiliate_commissions c ON c.id = r.commission_id
        WHERE r.affiliate_id = a.id
          AND r.applied_to_payout_id IS NULL
          AND c.status = 'Paid'
    ), 0)::BIGINT AS unapplied_clawback_cents,
    GREATEST(
        0,
        COALESCE((
            SELECT SUM(c.commission_amount_cents)
            FROM public.affiliate_commissions c
            WHERE c.affiliate_id = a.id
              AND c.status = 'Approved'
              AND c.payout_id IS NULL
              AND public.commission_payment_is_settled(c.id)
              AND NOT EXISTS (SELECT 1 FROM public.affiliate_commission_reversals r WHERE r.commission_id = c.id)
        ), 0)
        - COALESCE((
            SELECT SUM(r.reversed_amount_cents)
            FROM public.affiliate_commission_reversals r
            JOIN public.affiliate_commissions c ON c.id = r.commission_id
            WHERE r.affiliate_id = a.id
              AND r.applied_to_payout_id IS NULL
              AND c.status = 'Paid'
        ), 0)
    )::BIGINT AS net_payable_cents,
    COALESCE((
        SELECT SUM(c.commission_amount_cents)
        FROM public.affiliate_commissions c
        WHERE c.affiliate_id = a.id
          AND c.status = 'Paid'
    ), 0)::BIGINT AS paid_cents,
    COALESCE((
        SELECT SUM(r.reversed_amount_cents)
        FROM public.affiliate_commission_reversals r
        WHERE r.affiliate_id = a.id
    ), 0)::BIGINT AS reversed_cents
FROM public.affiliates a;

-- ============================================================================
-- SECTION 9: ATOMIC PAYMENT REFUND / DISPUTE & REPLACEMENT INVOICE REISSUE
-- ============================================================================

-- 9A. Atomic Payment Refund / Dispute Workflow
-- Preserves payment audit trail + allocated_vat_cents, excludes refunded/disputed
-- payment from active invoice settlement, and reverses affiliate commissions atomically.
CREATE OR REPLACE FUNCTION public.record_payment_refund_or_dispute_atomic(
    p_payment_id         UUID,
    p_target_status      TEXT,
    p_reason             TEXT DEFAULT 'Payment refunded or disputed',
    p_idempotency_key    TEXT DEFAULT NULL,
    p_actor_auth_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_norm_status     TEXT := LOWER(COALESCE(NULLIF(btrim(p_target_status), ''), ''));
    v_clean_reason    TEXT := COALESCE(NULLIF(btrim(p_reason), ''), 'Payment refunded or disputed');
    v_auth_uid        UUID := auth.uid();
    v_jwt_role        TEXT := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '');
    v_admin_rec       public.admin_users%ROWTYPE;
    v_actor_auth_id   UUID := NULL;
    v_actor_name      TEXT := 'Financial Operations';
    v_actor_role      TEXT := 'system';
    v_payment         public.payments%ROWTYPE;
    v_inv             public.invoices%ROWTYPE;
    v_updated_inv     public.invoices%ROWTYPE;
    v_rev_res         JSONB;
BEGIN
    IF p_payment_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_PAYMENT_ID', 'error', 'Payment ID is required.');
    END IF;

    IF v_norm_status NOT IN ('refunded', 'disputed') THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_STATUS', 'error', 'Target payment status must be refunded or disputed.');
    END IF;

    IF v_auth_uid IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = v_auth_uid AND is_active = true
        LIMIT 1;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Active administrator privileges required.');
        END IF;
        v_actor_auth_id := v_admin_rec.user_id;
        v_actor_name    := v_admin_rec.full_name;
        v_actor_role    := v_admin_rec.role;
    ELSIF v_jwt_role <> 'service_role' AND session_user NOT IN ('postgres', 'supabase_admin') THEN
        RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Authenticated admin or service_role context required.');
    ELSIF p_actor_auth_user_id IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = p_actor_auth_user_id AND is_active = true
        LIMIT 1;
        IF FOUND THEN
            v_actor_auth_id := v_admin_rec.user_id;
            v_actor_name    := v_admin_rec.full_name;
            v_actor_role    := v_admin_rec.role;
        END IF;
    END IF;

    -- Global lock order: invoices -> payments
    SELECT i.* INTO v_inv
    FROM public.invoices i
    JOIN public.payments p ON p.invoice_id = i.id
    WHERE p.id = p_payment_id
    FOR UPDATE OF i;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'PAYMENT_NOT_FOUND', 'error', 'Payment or parent invoice not found.');
    END IF;

    SELECT * INTO v_payment
    FROM public.payments
    WHERE id = p_payment_id
    FOR UPDATE;

    IF v_payment.payment_status = v_norm_status THEN
        -- Idempotent replay: ensure commission reversal is also guaranteed
        v_rev_res := public.reverse_affiliate_commission_atomic(
            p_payment_id,
            CASE WHEN v_norm_status = 'disputed' THEN 'dispute' ELSE 'refund' END,
            v_clean_reason,
            p_idempotency_key,
            v_actor_auth_id
        );
        RETURN jsonb_build_object(
            'success', true,
            'duplicate', true,
            'payment_id', v_payment.id,
            'payment_status', v_payment.payment_status,
            'allocated_vat_cents', v_payment.allocated_vat_cents,
            'invoice_id', v_inv.id,
            'invoice_status', v_inv.status,
            'remaining_balance_cents', v_inv.remaining_balance_cents,
            'commission_reversal', v_rev_res
        );
    END IF;

    IF v_payment.payment_status <> 'success' THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_TRANSITION',
            'error', format('Cannot mark %s payment as %s.', v_payment.payment_status, v_norm_status)
        );
    END IF;

    -- Update payment_status ONLY (trigger enforce_payment_vat_immutability protects allocated_vat_cents;
    -- trigger trg_reconcile_invoice_payment recomputes invoice remaining_balance_cents and status)
    UPDATE public.payments
    SET payment_status = v_norm_status
    WHERE id = v_payment.id;

    -- Reverse any associated affiliate commissions atomically inside this same transaction
    v_rev_res := public.reverse_affiliate_commission_atomic(
        p_payment_id,
        CASE WHEN v_norm_status = 'disputed' THEN 'dispute' ELSE 'refund' END,
        v_clean_reason,
        p_idempotency_key,
        v_actor_auth_id
    );

    IF COALESCE(v_rev_res->>'success', 'false') <> 'true' THEN
        RAISE EXCEPTION 'Affiliate commission reversal failed during payment %: %',
            v_norm_status, COALESCE(v_rev_res->>'error', 'Unknown error');
    END IF;

    SELECT * INTO v_updated_inv
    FROM public.invoices
    WHERE id = v_inv.id;

    INSERT INTO public.audit_logs (
        actor_id,
        actor_name,
        actor_role,
        category,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        v_actor_auth_id,
        v_actor_name,
        v_actor_role,
        'financial',
        'payment',
        v_payment.id::text,
        CASE WHEN v_norm_status = 'disputed' THEN 'RECORD_PAYMENT_DISPUTE' ELSE 'RECORD_PAYMENT_REFUND' END,
        format('Marked payment %s (%s cents, allocated VAT %s cents) as %s: %s',
            v_payment.gateway_reference, v_payment.amount_cents, COALESCE(v_payment.allocated_vat_cents, 0), v_norm_status, v_clean_reason),
        jsonb_build_object(
            'payment_id', v_payment.id,
            'invoice_id', v_inv.id,
            'amount_cents', v_payment.amount_cents,
            'allocated_vat_cents', v_payment.allocated_vat_cents,
            'new_payment_status', v_norm_status,
            'new_invoice_status', v_updated_inv.status,
            'remaining_balance_cents', v_updated_inv.remaining_balance_cents,
            'reason', v_clean_reason,
            'commission_reversal', v_rev_res
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'payment_id', v_payment.id,
        'payment_status', v_norm_status,
        'allocated_vat_cents', v_payment.allocated_vat_cents,
        'invoice_id', v_updated_inv.id,
        'invoice_status', v_updated_inv.status,
        'remaining_balance_cents', v_updated_inv.remaining_balance_cents,
        'commission_reversal', v_rev_res
    );
END;
$$;

-- 9B. Atomic Replacement Invoice Reissuance After Refund/Dispute
-- Preserves original invoice + historical items + payment/VAT audit history,
-- expires open checkout sessions on original invoice, relinks pending direct orders,
-- applies authoritative current VAT policy (with immutable tax_snapshot), copies
-- line items, and enforces 1:1 replacement via uq_invoices_supersedes_invoice_id.
CREATE OR REPLACE FUNCTION public.reissue_replacement_invoice_atomic(
    p_original_invoice_id        UUID,
    p_new_due_date               DATE DEFAULT NULL,
    p_reason                     TEXT DEFAULT NULL,
    p_apply_current_tax_policy   BOOLEAN DEFAULT true,
    p_actor_auth_user_id         UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_auth_uid          UUID := auth.uid();
    v_jwt_role          TEXT := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '');
    v_admin_rec         public.admin_users%ROWTYPE;
    v_actor_auth_id     UUID := NULL;
    v_actor_name        TEXT := 'Financial Operations';
    v_actor_role        TEXT := 'system';
    v_orig              public.invoices%ROWTYPE;
    v_has_refund_or_disp BOOLEAN := false;
    v_issue_date        DATE := CURRENT_DATE;
    v_due_date          DATE;
    v_subtotal_cents    BIGINT := 0;
    v_items_sum_cents   BIGINT := 0;
    v_items_count       INT := 0;
    v_tax               RECORD;
    v_vat_enabled       BOOLEAN;
    v_vat_rate_bps      INTEGER;
    v_vat_rate          NUMERIC(5,2);
    v_vat_cents         BIGINT;
    v_total_cents       BIGINT;
    v_tax_snapshot      JSONB;
    v_new_id            UUID;
    v_new_inv_num       TEXT;
    v_suffix_idx        INT := 1;
    v_item              RECORD;
    v_relinked_orders   INT := 0;
    v_voided_sessions   INT := 0;
    v_clean_reason      TEXT := COALESCE(NULLIF(btrim(p_reason), ''), 'Replacement invoice reissued after refund or dispute');
BEGIN
    IF p_original_invoice_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INVOICE_ID', 'error', 'Original invoice ID is required.');
    END IF;

    -- Verify authorization & derive actor strictly from verified database/session context
    IF v_auth_uid IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = v_auth_uid AND is_active = true
        LIMIT 1;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Active administrator privileges required.');
        END IF;
        v_actor_auth_id := v_admin_rec.user_id;
        v_actor_name    := v_admin_rec.full_name;
        v_actor_role    := v_admin_rec.role;
    ELSIF v_jwt_role <> 'service_role' AND session_user NOT IN ('postgres', 'supabase_admin') THEN
        RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Authenticated admin or service_role context required.');
    ELSIF p_actor_auth_user_id IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = p_actor_auth_user_id AND is_active = true
        LIMIT 1;
        IF FOUND THEN
            v_actor_auth_id := v_admin_rec.user_id;
            v_actor_name    := v_admin_rec.full_name;
            v_actor_role    := v_admin_rec.role;
        END IF;
    END IF;

    -- 1. Lock original invoice first in canonical lock order
    SELECT *
    INTO v_orig
    FROM public.invoices
    WHERE id = p_original_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_NOT_FOUND', 'error', 'Original invoice not found.');
    END IF;

    IF v_orig.superseded_by_invoice_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM public.invoices WHERE supersedes_invoice_id = p_original_invoice_id) THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'ALREADY_SUPERSEDED',
            'error', 'Original invoice has already been superseded by a replacement invoice.',
            'superseded_by_invoice_id', v_orig.superseded_by_invoice_id
        );
    END IF;

    -- Lock any open checkout sessions & pending direct orders tied to original invoice
    PERFORM 1 FROM public.checkout_sessions
    WHERE invoice_id = p_original_invoice_id AND status = 'initialized'
    ORDER BY id ASC
    FOR UPDATE;

    PERFORM 1 FROM public.direct_orders
    WHERE invoice_id = p_original_invoice_id
    ORDER BY id ASC
    FOR UPDATE;

    SELECT EXISTS (
        SELECT 1 FROM public.payments
        WHERE invoice_id = p_original_invoice_id
          AND payment_status IN ('refunded', 'disputed')
    ) INTO v_has_refund_or_disp;

    IF v_orig.status <> 'refunded' AND NOT v_has_refund_or_disp THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVOICE_NOT_ELIGIBLE',
            'error', format('Invoice status "%s" is not eligible for replacement reissuance without a refund or dispute.', v_orig.status)
        );
    END IF;

    -- Prevent double-billing if original invoice still holds active unrefunded successful payments
    IF EXISTS (
        SELECT 1 FROM public.payments
        WHERE invoice_id = p_original_invoice_id
          AND payment_status = 'success'
    ) THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'ACTIVE_PAYMENTS_REMAIN',
            'error', 'Original invoice still has active successful payments; either settle remaining balance directly or refund all payments before reissuing a full replacement invoice.'
        );
    END IF;

    -- 2. Validate and use p_new_due_date cleanly
    v_due_date := COALESCE(p_new_due_date, (v_issue_date + 14));
    IF v_due_date < v_issue_date THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_DUE_DATE',
            'error', format('Replacement due date %s cannot precede issue date %s.', v_due_date, v_issue_date)
        );
    END IF;

    -- 3. Compute authoritative subtotal from historical line items when present
    SELECT COUNT(*), COALESCE(SUM(amount_cents), 0)
    INTO v_items_count, v_items_sum_cents
    FROM public.invoice_items
    WHERE invoice_id = p_original_invoice_id;

    v_subtotal_cents := CASE WHEN v_items_count > 0 THEN v_items_sum_cents ELSE v_orig.subtotal_cents END;

    -- 4. Resolve authoritative central VAT policy & build immutable tax_snapshot
    SELECT * INTO v_tax FROM public.get_effective_tax_policy(v_issue_date);

    IF COALESCE(p_apply_current_tax_policy, true) THEN
        v_vat_enabled  := v_tax.is_vat_active;
        v_vat_rate_bps := v_tax.effective_vat_rate_bps;
        v_vat_rate     := v_tax.effective_vat_rate;
        v_vat_cents    := CASE
            WHEN v_vat_enabled AND v_vat_rate_bps > 0 THEN
                public.round_mul_div_half_up_bigint(v_subtotal_cents::NUMERIC, v_vat_rate_bps::NUMERIC, 10000::NUMERIC)
            ELSE 0
        END;
    ELSE
        v_vat_enabled  := v_orig.vat_enabled;
        v_vat_rate_bps := v_orig.vat_rate_bps;
        v_vat_rate     := v_orig.vat_rate;
        v_vat_cents    := v_orig.vat_cents;
    END IF;

    v_total_cents := v_subtotal_cents + v_vat_cents;

    v_tax_snapshot := jsonb_build_object(
        'vat_enabled', v_vat_enabled,
        'effective_vat_rate_bps', v_vat_rate_bps,
        'effective_vat_rate', v_vat_rate,
        'vat_registration_number', CASE WHEN v_vat_enabled THEN v_tax.vat_registration_number ELSE NULL END,
        'vat_effective_date', v_tax.vat_effective_date,
        'policy_applied_date', v_issue_date,
        'subtotal_cents', v_subtotal_cents,
        'vat_cents', v_vat_cents,
        'total_cents', v_total_cents,
        'reissued_from_invoice_id', p_original_invoice_id,
        'applied_current_policy', COALESCE(p_apply_current_tax_policy, true)
    );

    -- 5. Generate guaranteed-unique replacement invoice_number
    LOOP
        v_new_inv_num := format('%s-R%s', regexp_replace(v_orig.invoice_number, '-R[0-9]+$', ''), v_suffix_idx);
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.invoices WHERE invoice_number = v_new_inv_num);
        v_suffix_idx := v_suffix_idx + 1;
    END LOOP;

    v_new_id := gen_random_uuid();

    -- 5b. Pre-mark original invoice status as 'refunded' before inserting replacement
    --     so uq_invoices_active_service_billing_period never collides mid-transaction on renewals.
    UPDATE public.invoices
    SET status = CASE WHEN status = 'cancelled' THEN 'cancelled' ELSE 'refunded' END,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_original_invoice_id;

    -- 6. Insert replacement invoice using canonical Migration 0003 schema + 0013 fields
    INSERT INTO public.invoices (
        id,
        client_id,
        order_id,
        invoice_number,
        subtotal_cents,
        vat_rate,
        vat_rate_bps,
        vat_enabled,
        vat_cents,
        total_cents,
        remaining_balance_cents,
        currency,
        status,
        issue_date,
        due_date,
        banking_details,
        tax_snapshot,
        supersedes_invoice_id,
        service_id,
        billing_period,
        metadata
    ) VALUES (
        v_new_id,
        v_orig.client_id,
        v_orig.order_id,
        v_new_inv_num,
        v_subtotal_cents,
        v_vat_rate,
        v_vat_rate_bps,
        v_vat_enabled,
        v_vat_cents,
        v_total_cents,
        v_total_cents,
        v_orig.currency,
        'issued',
        v_issue_date,
        v_due_date,
        v_orig.banking_details,
        v_tax_snapshot,
        p_original_invoice_id,
        v_orig.service_id,
        v_orig.billing_period,
        COALESCE(v_orig.metadata, '{}'::jsonb) || jsonb_build_object(
            'reissued_from_invoice_id', p_original_invoice_id,
            'reissued_from_invoice_number', v_orig.invoice_number,
            'reissue_reason', v_clean_reason,
            'reissued_at', timezone('utc'::text, now())
        )
    );

    -- 7. Copy historical invoice_items preserving exact 0003 schema
    FOR v_item IN
        SELECT description, quantity, unit_price_cents, amount_cents
        FROM public.invoice_items
        WHERE invoice_id = p_original_invoice_id
        ORDER BY created_at ASC, id ASC
    LOOP
        INSERT INTO public.invoice_items (
            invoice_id,
            description,
            quantity,
            unit_price_cents,
            amount_cents
        ) VALUES (
            v_new_id,
            v_item.description,
            v_item.quantity,
            v_item.unit_price_cents,
            v_item.amount_cents
        );
    END LOOP;

    -- 8. Abandon stale initialized checkout sessions on original invoice & relink pending orders
    UPDATE public.checkout_sessions
    SET status = 'abandoned',
        metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('superseded_by_invoice_id', v_new_id),
        updated_at = timezone('utc'::text, now())
    WHERE invoice_id = p_original_invoice_id
      AND status = 'initialized';
    GET DIAGNOSTICS v_voided_sessions = ROW_COUNT;

    UPDATE public.direct_orders
    SET invoice_id = v_new_id,
        updated_at = timezone('utc'::text, now())
    WHERE invoice_id = p_original_invoice_id
      AND status = 'pending';
    GET DIAGNOSTICS v_relinked_orders = ROW_COUNT;

    -- 9. Link original invoice as superseded by the newly inserted replacement invoice
    UPDATE public.invoices
    SET superseded_by_invoice_id = v_new_id,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_original_invoice_id;

    -- 10. Atomic financial audit log
    INSERT INTO public.audit_logs (
        actor_id,
        actor_name,
        actor_role,
        category,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        v_actor_auth_id,
        v_actor_name,
        v_actor_role,
        'financial',
        'invoice',
        v_new_id::text,
        'REISSUE_REPLACEMENT_INVOICE',
        format('Reissued replacement invoice %s (%s cents) superseding %s: %s',
            v_new_inv_num, v_total_cents, v_orig.invoice_number, v_clean_reason),
        jsonb_build_object(
            'original_invoice_id', p_original_invoice_id,
            'original_invoice_number', v_orig.invoice_number,
            'replacement_invoice_id', v_new_id,
            'replacement_invoice_number', v_new_inv_num,
            'subtotal_cents', v_subtotal_cents,
            'vat_rate_bps', v_vat_rate_bps,
            'vat_cents', v_vat_cents,
            'total_cents', v_total_cents,
            'due_date', v_due_date,
            'voided_checkout_sessions', v_voided_sessions,
            'relinked_pending_orders', v_relinked_orders,
            'reason', v_clean_reason
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'replacement_invoice_id', v_new_id,
        'replacement_invoice_number', v_new_inv_num,
        'original_invoice_id', p_original_invoice_id,
        'original_invoice_number', v_orig.invoice_number,
        'subtotal_cents', v_subtotal_cents,
        'vat_rate_bps', v_vat_rate_bps,
        'vat_cents', v_vat_cents,
        'total_cents', v_total_cents,
        'due_date', v_due_date,
        'voided_checkout_sessions', v_voided_sessions,
        'relinked_pending_orders', v_relinked_orders
    );
END;
$$;

-- ============================================================================
-- SECTION 10: ATOMIC AFFILIATE PAYOUT EFT RPC (CONCURRENCY & CLAWBACK SAFE)
-- ============================================================================
-- Eliminates invalid `SUM(...) FOR UPDATE`:
--   1. Locks parent `affiliates` row (`FOR UPDATE`).
--   2. Checks idempotency on `affiliate_payouts.idempotency_key`.
--   3. Locks eligible `affiliate_commissions` rows individually (`ORDER BY id ASC FOR UPDATE`),
--      strictly excluding reversed commissions and non-success payments.
--   4. Locks unapplied clawback reversals (`applied_to_payout_id IS NULL`).
--   5. Validates requested commissions or exact cumulative subset allocation without
--      ever over-marking unpaid commissions as Paid.
--   6. Persists canonical `affiliate_payouts` record (0005 schema + idempotency_key),
--      links paid commissions (`payout_id`), binds clawbacks, and writes `audit_logs`.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.process_affiliate_payout_eft_atomic(
    p_affiliate_id           UUID,
    p_bank_reference         TEXT,
    p_idempotency_key        TEXT,
    p_commission_ids         UUID[] DEFAULT NULL,
    p_requested_amount_cents BIGINT DEFAULT NULL,
    p_notes                  TEXT DEFAULT NULL,
    p_actor_auth_user_id     UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    v_clean_bank_ref    TEXT := NULLIF(btrim(p_bank_reference), '');
    v_clean_idem        TEXT := NULLIF(btrim(p_idempotency_key), '');
    v_auth_uid          UUID := auth.uid();
    v_jwt_role          TEXT := COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), '');
    v_admin_rec         public.admin_users%ROWTYPE;
    v_actor_admin_id    UUID := NULL;
    v_actor_auth_id     UUID := NULL;
    v_actor_name        TEXT := 'Affiliate Payout Engine';
    v_actor_role        TEXT := 'system';
    v_aff               public.affiliates%ROWTYPE;
    v_existing_payout   public.affiliate_payouts%ROWTYPE;
    v_req_comm_ids      UUID[];
    v_selected_ids      UUID[] := ARRAY[]::UUID[];
    v_clawback_ids      UUID[] := ARRAY[]::UUID[];
    v_comm_rec          RECORD;
    v_rev_rec           RECORD;
    v_gross_selected    BIGINT := 0;
    v_clawback_total    BIGINT := 0;
    v_net_payout_cents  BIGINT := 0;
    v_min_payout_cents  BIGINT := 0;
    v_payout_id         UUID;
    v_payout_ref        TEXT;
    v_raw_acc           TEXT;
    v_masked_acc        TEXT;
    v_snapshot          JSONB;
    v_now               TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
    IF p_affiliate_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_AFFILIATE', 'error', 'Affiliate ID is required.');
    END IF;

    IF v_clean_bank_ref IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_REFERENCE', 'error', 'Bank payment reference is required.');
    END IF;

    IF v_clean_idem IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_IDEMPOTENCY_KEY', 'error', 'Idempotency key is required for EFT payouts.');
    END IF;

    IF p_requested_amount_cents IS NOT NULL AND p_requested_amount_cents <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_AMOUNT', 'error', 'Requested payout amount must be positive.');
    END IF;

    -- Verify caller authorization & derive immutable audit actor
    IF v_auth_uid IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = v_auth_uid AND is_active = true
        LIMIT 1;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Active administrator privileges required.');
        END IF;
        v_actor_admin_id := v_admin_rec.id;
        v_actor_auth_id  := v_admin_rec.user_id;
        v_actor_name     := v_admin_rec.full_name;
        v_actor_role     := v_admin_rec.role;
    ELSIF v_jwt_role <> 'service_role' AND session_user NOT IN ('postgres', 'supabase_admin') THEN
        RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED', 'error', 'Authenticated admin or service_role context required.');
    ELSIF p_actor_auth_user_id IS NOT NULL THEN
        SELECT * INTO v_admin_rec
        FROM public.admin_users
        WHERE user_id = p_actor_auth_user_id AND is_active = true
        LIMIT 1;
        IF FOUND THEN
            v_actor_admin_id := v_admin_rec.id;
            v_actor_auth_id  := v_admin_rec.user_id;
            v_actor_name     := v_admin_rec.full_name;
            v_actor_role     := v_admin_rec.role;
        END IF;
    END IF;

    -- 1. Lock affiliate row first in global DAG lock order (affiliates -> commissions -> reversals -> payouts)
    SELECT * INTO v_aff
    FROM public.affiliates
    WHERE id = p_affiliate_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'AFFILIATE_NOT_FOUND', 'error', 'Affiliate partner not found.');
    END IF;

    IF v_aff.status <> 'Approved' THEN
        RETURN jsonb_build_object('success', false, 'code', 'AFFILIATE_INACTIVE', 'error', 'Only Approved affiliates can receive payouts.');
    END IF;

    -- 2. Idempotency check BEFORE locking commissions
    SELECT * INTO v_existing_payout
    FROM public.affiliate_payouts
    WHERE idempotency_key = v_clean_idem
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing_payout.affiliate_id <> p_affiliate_id
           OR (p_requested_amount_cents IS NOT NULL AND v_existing_payout.total_amount_cents <> p_requested_amount_cents) THEN
            RETURN jsonb_build_object(
                'success', false,
                'conflict', true,
                'code', 'PAYOUT_IDEMPOTENCY_CONFLICT',
                'error', 'Idempotency key already used for a different affiliate or payout amount.'
            );
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'duplicate', true,
            'payout_id', v_existing_payout.id,
            'payout_reference', v_existing_payout.payout_reference,
            'affiliate_id', v_existing_payout.affiliate_id,
            'total_amount_cents', v_existing_payout.total_amount_cents,
            'status', v_existing_payout.status
        );
    END IF;

    -- Deduplicate explicit commission IDs if provided
    IF p_commission_ids IS NOT NULL THEN
        SELECT ARRAY(SELECT DISTINCT unnest(p_commission_ids)) INTO v_req_comm_ids;
        IF array_length(v_req_comm_ids, 1) IS NULL OR array_length(v_req_comm_ids, 1) = 0 THEN
            RETURN jsonb_build_object('success', false, 'code', 'EMPTY_COMMISSIONS', 'error', 'At least one commission ID is required when selection list is provided.');
        END IF;
    END IF;

    -- 3. Lock eligible approved unpaid commissions individually (NO aggregate FOR UPDATE!)
    FOR v_comm_rec IN
        SELECT c.id, c.commission_amount_cents, c.status, c.payout_id, p.payment_status
        FROM public.affiliate_commissions c
        JOIN public.payments p ON p.id = c.payment_id
        WHERE c.affiliate_id = p_affiliate_id
          AND (
              (v_req_comm_ids IS NOT NULL AND c.id = ANY(v_req_comm_ids))
              OR (v_req_comm_ids IS NULL AND c.status = 'Approved' AND c.payout_id IS NULL)
          )
        ORDER BY c.id ASC
        FOR UPDATE OF c
    LOOP
        IF v_comm_rec.status <> 'Approved' OR v_comm_rec.payout_id IS NOT NULL THEN
            RETURN jsonb_build_object(
                'success', false,
                'code', 'INELIGIBLE_COMMISSION',
                'error', format('Commission %s is not Approved and unpaid (status: %s).', v_comm_rec.id, v_comm_rec.status)
            );
        END IF;

        IF v_comm_rec.payment_status <> 'success' THEN
            RETURN jsonb_build_object(
                'success', false,
                'code', 'PAYMENT_NOT_SUCCESSFUL',
                'error', format('Commission %s is tied to %s payment and cannot be paid.', v_comm_rec.id, v_comm_rec.payment_status)
            );
        END IF;

        IF EXISTS (SELECT 1 FROM public.affiliate_commission_reversals r WHERE r.commission_id = v_comm_rec.id) THEN
            RETURN jsonb_build_object(
                'success', false,
                'code', 'REVERSED_COMMISSION',
                'error', format('Commission %s has an active reversal record and cannot be paid.', v_comm_rec.id)
            );
        END IF;

        v_selected_ids := array_append(v_selected_ids, v_comm_rec.id);
        v_gross_selected := v_gross_selected + v_comm_rec.commission_amount_cents;
    END LOOP;

    IF v_req_comm_ids IS NOT NULL AND COALESCE(array_length(v_selected_ids, 1), 0) <> array_length(v_req_comm_ids, 1) THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'COMMISSION_NOT_FOUND',
            'error', 'One or more requested commission IDs do not exist for this affiliate.'
        );
    END IF;

    IF COALESCE(array_length(v_selected_ids, 1), 0) = 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'NO_PAYABLE_COMMISSIONS',
            'error', 'No eligible Approved commissions available for payout.'
        );
    END IF;

    -- 4. Lock unapplied clawback reversals (for previously Paid commissions later refunded/disputed)
    FOR v_rev_rec IN
        SELECT r.id, r.reversed_amount_cents
        FROM public.affiliate_commission_reversals r
        JOIN public.affiliate_commissions c ON c.id = r.commission_id
        WHERE r.affiliate_id = p_affiliate_id
          AND r.applied_to_payout_id IS NULL
          AND c.status = 'Paid'
        ORDER BY r.id ASC
        FOR UPDATE OF r
    LOOP
        v_clawback_ids := array_append(v_clawback_ids, v_rev_rec.id);
        v_clawback_total := v_clawback_total + v_rev_rec.reversed_amount_cents;
    END LOOP;

    v_net_payout_cents := v_gross_selected - v_clawback_total;

    IF v_net_payout_cents <= 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INSUFFICIENT_NET_BALANCE',
            'error', format('Net payable balance (%s cents = gross %s - clawbacks %s) must exceed zero.',
                v_net_payout_cents, v_gross_selected, v_clawback_total)
        );
    END IF;

    SELECT COALESCE(min_payout_cents, 0)
    INTO v_min_payout_cents
    FROM public.affiliate_settings
    WHERE id = 1;

    IF COALESCE(v_min_payout_cents, 0) > 0 AND v_net_payout_cents < v_min_payout_cents THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'BELOW_MINIMUM_PAYOUT',
            'error', format('Net payout %s cents is below the configured minimum payout threshold of %s cents.',
                v_net_payout_cents, v_min_payout_cents),
            'min_payout_cents', v_min_payout_cents,
            'net_payout_cents', v_net_payout_cents
        );
    END IF;

    -- Strict reconciliation: if caller specified p_requested_amount_cents, require exact match
    -- with the allocated commissions minus clawbacks (never over-mark unrelated commissions Paid).
    IF p_requested_amount_cents IS NOT NULL AND v_net_payout_cents <> p_requested_amount_cents THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'PAYOUT_AMOUNT_MISMATCH',
            'error', format('Requested payout %s cents does not match net eligible commission total %s cents (gross %s - clawbacks %s).',
                p_requested_amount_cents, v_net_payout_cents, v_gross_selected, v_clawback_total)
        );
    END IF;

    -- 5. Build POPIA-masked banking snapshot matching canonical 0005 affiliate_payouts
    v_raw_acc := COALESCE(
        v_aff.banking_details->>'accountNumber',
        v_aff.banking_details->>'account_number',
        ''
    );
    v_masked_acc := CASE
        WHEN length(v_raw_acc) >= 4 THEN repeat('•', GREATEST(4, length(v_raw_acc) - 4)) || right(v_raw_acc, 4)
        ELSE '••••'
    END;

    v_payout_id := gen_random_uuid();
    v_payout_ref := format('PAY-EFT-%s-%s', to_char(v_now, 'YYYYMMDDHH24MISS'), upper(substr(replace(v_payout_id::text, '-', ''), 1, 6)));

    v_snapshot := jsonb_build_object(
        'bankName', COALESCE(v_aff.banking_details->>'bankName', v_aff.banking_details->>'bank_name', 'South African EFT'),
        'accountHolder', COALESCE(v_aff.banking_details->>'accountHolder', v_aff.banking_details->>'account_holder', v_aff.full_name),
        'accountNumberMasked', v_masked_acc,
        'branchCode', COALESCE(v_aff.banking_details->>'branchCode', v_aff.banking_details->>'branch_code', ''),
        'accountType', COALESCE(v_aff.banking_details->>'accountType', v_aff.banking_details->>'account_type', ''),
        'bankReference', v_clean_bank_ref,
        'payoutMethod', 'EFT',
        'processedByName', v_actor_name,
        'commissionIds', to_jsonb(v_selected_ids),
        'grossCommissionCents', v_gross_selected,
        'clawbackOffsetCents', v_clawback_total,
        'clawbackReversalIds', to_jsonb(v_clawback_ids),
        'notes', NULLIF(btrim(p_notes), '')
    );

    -- 6. Insert payout row, mark allocated commissions Paid, and bind clawbacks atomically
    INSERT INTO public.affiliate_payouts (
        id,
        affiliate_id,
        payout_reference,
        total_amount_cents,
        currency,
        status,
        banking_snapshot,
        processed_by,
        idempotency_key,
        completed_at,
        created_at
    ) VALUES (
        v_payout_id,
        p_affiliate_id,
        v_payout_ref,
        v_net_payout_cents,
        'ZAR',
        'completed',
        v_snapshot,
        v_actor_admin_id,
        v_clean_idem,
        v_now,
        v_now
    );

    UPDATE public.affiliate_commissions
    SET status = 'Paid',
        payout_id = v_payout_id,
        updated_at = v_now
    WHERE id = ANY(v_selected_ids);

    IF COALESCE(array_length(v_clawback_ids, 1), 0) > 0 THEN
        UPDATE public.affiliate_commission_reversals
        SET applied_to_payout_id = v_payout_id
        WHERE id = ANY(v_clawback_ids);
    END IF;

    -- 7. Append-only financial audit log
    INSERT INTO public.audit_logs (
        actor_id,
        actor_name,
        actor_role,
        category,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        v_actor_auth_id,
        v_actor_name,
        v_actor_role,
        'financial',
        'payout',
        v_payout_id::text,
        'PROCESS_AFFILIATE_PAYOUT',
        format('Processed EFT payout %s of %s cents (gross %s - clawbacks %s) for affiliate %s',
            v_payout_ref, v_net_payout_cents, v_gross_selected, v_clawback_total, v_aff.full_name),
        jsonb_build_object(
            'payout_id', v_payout_id,
            'payout_reference', v_payout_ref,
            'affiliate_id', p_affiliate_id,
            'bank_reference', v_clean_bank_ref,
            'commission_ids', v_selected_ids,
            'gross_commission_cents', v_gross_selected,
            'clawback_offset_cents', v_clawback_total,
            'net_payout_cents', v_net_payout_cents
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'payout_id', v_payout_id,
        'payout_reference', v_payout_ref,
        'affiliate_id', p_affiliate_id,
        'gross_commission_cents', v_gross_selected,
        'clawback_offset_cents', v_clawback_total,
        'total_amount_cents', v_net_payout_cents,
        'paid_commissions_count', array_length(v_selected_ids, 1),
        'commission_ids', v_selected_ids,
        'status', 'completed'
    );
END;
$$;

-- ============================================================================
-- SECTION 11: LEAST-PRIVILEGE RLS, POLICIES, VIEWS & FUNCTION GRANTS
-- ============================================================================
-- Preserves all 0006/0009 policies on existing tables (never overwrites
-- notifications or affiliate_payouts with broken rules).
-- ============================================================================

-- 11A. public.company_settings: STRICTLY admin-only (ZERO anon/client access)
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage company_settings" ON public.company_settings;
CREATE POLICY "Admins manage company_settings"
    ON public.company_settings FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.company_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.company_settings TO authenticated;
GRANT ALL ON TABLE public.company_settings TO service_role;

-- 11B. public.public_tax_settings: Safe non-sensitive view for anon & authenticated
REVOKE ALL ON public.public_tax_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_tax_settings TO anon, authenticated;
GRANT ALL ON public.public_tax_settings TO service_role;

-- 11C. public.affiliate_commission_reversals: Append-only read access (affiliates own, admins all); writes via service_role RPCs ONLY
ALTER TABLE public.affiliate_commission_reversals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage commission reversals" ON public.affiliate_commission_reversals;
DROP POLICY IF EXISTS "Affiliates view own commission reversals" ON public.affiliate_commission_reversals;
CREATE POLICY "Affiliates view own commission reversals"
    ON public.affiliate_commission_reversals FOR SELECT
    TO authenticated
    USING (affiliate_id = public.get_current_affiliate_id() OR public.is_admin());

REVOKE ALL ON TABLE public.affiliate_commission_reversals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.affiliate_commission_reversals TO authenticated;
GRANT ALL ON TABLE public.affiliate_commission_reversals TO service_role;

-- 11D. public.affiliate_balance_summary (security_invoker = true): authenticated + service_role only
REVOKE ALL ON public.affiliate_balance_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.affiliate_balance_summary TO authenticated, service_role;

-- 11E. Strict Function & Trigger EXECUTE Grants
REVOKE ALL ON FUNCTION public.get_effective_tax_policy(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_effective_tax_policy(DATE) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_effective_vat_rate_bps(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_effective_vat_rate_bps(DATE) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.round_mul_div_half_up_bigint(NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.round_mul_div_half_up_bigint(NUMERIC, NUMERIC, NUMERIC) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.commission_payment_is_settled(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commission_payment_is_settled(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.enforce_payment_vat_immutability() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_payment_vat_immutability() TO service_role;

REVOKE ALL ON FUNCTION public.enforce_commission_and_reversal_immutability() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_commission_and_reversal_immutability() TO service_role;

REVOKE ALL ON FUNCTION public.reconcile_invoice_on_payment() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_invoice_on_payment() TO service_role;

REVOKE ALL ON FUNCTION public.allocate_or_get_payment_vat_cents(UUID, UUID, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_or_get_payment_vat_cents(UUID, UUID, BIGINT) TO service_role;

REVOKE ALL ON FUNCTION public.backfill_legacy_payment_vat_allocations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backfill_legacy_payment_vat_allocations() TO service_role;

REVOKE ALL ON FUNCTION public.settle_invoice_payment_atomic(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_invoice_payment_atomic(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.reverse_affiliate_commission_atomic(UUID, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_affiliate_commission_atomic(UUID, TEXT, TEXT, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.record_payment_refund_or_dispute_atomic(UUID, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_payment_refund_or_dispute_atomic(UUID, TEXT, TEXT, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.reissue_replacement_invoice_atomic(UUID, DATE, TEXT, BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reissue_replacement_invoice_atomic(UUID, DATE, TEXT, BOOLEAN, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.process_affiliate_payout_eft_atomic(UUID, TEXT, TEXT, UUID[], BIGINT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_affiliate_payout_eft_atomic(UUID, TEXT, TEXT, UUID[], BIGINT, TEXT, UUID) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
