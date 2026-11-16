-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Production Database Preflight (100% READ-ONLY)
-- Target: Production Supabase PostgreSQL (prior to executing Migration 0013)
--
-- SAFETY GUARANTEES:
--   * Contains ONLY read-only SELECT queries and read-only diagnostic DO blocks.
--   * Zero writes, zero DDL/DML, zero temp tables, zero session mutations.
--   * Minimizes sensitive data: never prints VAT numbers, admin emails,
--     banking numbers, API keys, or secrets.
--
-- Usage:
--   Run each section in the Production Supabase SQL Editor or read-only psql
--   session BEFORE taking the pre-migration snapshot and executing 0013.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- CHECK 1: Database Identity, Server Version & UTC Timestamp
-- IMPORTANT: PostgreSQL SQL output alone CANNOT prove which Supabase project
-- you are connected to (all Supabase DBs report database_name = 'postgres').
-- Operator MUST verify Supabase Dashboard -> Project Settings -> Reference ID
-- matches the intended PRODUCTION project BEFORE running any migration.
-- ----------------------------------------------------------------------------
SELECT
    current_database()                                                 AS database_name,
    current_user                                                       AS connected_role,
    session_user                                                       AS session_user,
    current_schema()                                                   AS active_schema,
    inet_server_addr()::text                                           AS server_addr,
    inet_server_port()                                                 AS server_port,
    version()                                                          AS postgres_version,
    current_setting('TimeZone')                                        AS session_timezone,
    to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS utc_timestamp_iso8601,
    timezone('UTC', now())                                             AS utc_wall_timestamp,
    'OPERATOR ACTION REQUIRED: SQL output alone does NOT establish the Supabase project reference. Compare the Supabase Dashboard Project Reference ID (ref) against your intended PRODUCTION project before proceeding.'
                                                                       AS operator_identity_instruction;

-- ----------------------------------------------------------------------------
-- CHECK 2: Applied Migration Ledger (Conditional Dynamic Read-Only Check)
-- ----------------------------------------------------------------------------
SELECT
    EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'supabase_migrations'
          AND table_name = 'schema_migrations'
    ) AS has_supabase_migrations_ledger;

DO $$
DECLARE
    v_has_table   BOOLEAN;
    v_has_version BOOLEAN;
    v_has_name    BOOLEAN;
    v_sql         TEXT;
    v_rec         RECORD;
    v_count       INT := 0;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'supabase_migrations'
          AND table_name = 'schema_migrations'
    ) INTO v_has_table;

    IF NOT v_has_table THEN
        RAISE NOTICE 'CHECK 2: Table supabase_migrations.schema_migrations is NOT present in this database; continuing preflight.';
        RETURN;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'supabase_migrations'
          AND table_name = 'schema_migrations'
          AND column_name = 'version'
    ) INTO v_has_version;

    IF NOT v_has_version THEN
        RAISE WARNING 'CHECK 2 DIAGNOSTIC: supabase_migrations.schema_migrations exists but lacks expected "version" column.';
        RETURN;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'supabase_migrations'
          AND table_name = 'schema_migrations'
          AND column_name = 'name'
    ) INTO v_has_name;

    IF v_has_name THEN
        v_sql := 'SELECT version::text AS version, name::text AS name FROM supabase_migrations.schema_migrations ORDER BY version ASC';
    ELSE
        v_sql := 'SELECT version::text AS version, NULL::text AS name FROM supabase_migrations.schema_migrations ORDER BY version ASC';
    END IF;

    FOR v_rec IN EXECUTE v_sql
    LOOP
        v_count := v_count + 1;
        RAISE NOTICE 'CHECK 2 [migration]: version=% | name=%', v_rec.version, COALESCE(v_rec.name, '(no name)');
    END LOOP;

    RAISE NOTICE 'CHECK 2: Reported % applied migration record(s) from supabase_migrations.schema_migrations.', v_count;
END $$;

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
    (c.oid IS NOT NULL) AS exists_in_public,
    c.relkind::text AS table_relkind,
    CASE WHEN c.oid IS NULL THEN NULL ELSE c.relrowsecurity END AS rls_enabled
FROM expected_tables e
LEFT JOIN pg_class c
    ON c.relname = e.tbl
    AND c.relnamespace = 'public'::regnamespace
    AND c.relkind IN ('r', 'p')
ORDER BY e.tbl;

-- Check required PostgreSQL extensions (0001)
SELECT
    e_req AS extension_name,
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = e_req) AS installed
FROM unnest(ARRAY['uuid-ossp', 'pgcrypto']) AS e_req;

-- Check service_packages seeded catalog including 0012 enterprise package (safe if missing)
DO $$
DECLARE
    v_col         TEXT;
    v_missing     TEXT[] := ARRAY[]::TEXT[];
    v_rec         RECORD;
    v_count       INT := 0;
BEGIN
    IF to_regclass('public.service_packages') IS NULL THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 3 - service_packages): Missing baseline table public.service_packages. Refusing to assume empty package catalogue.';
    END IF;

    FOREACH v_col IN ARRAY ARRAY[
        'id', 'name', 'category', 'subtotal_cents', 'vat_rate',
        'total_cents', 'billing_interval', 'is_active', 'display_order'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_attribute a
            JOIN pg_class c ON c.oid = a.attrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = 'service_packages'
              AND a.attname = v_col
              AND a.attnum > 0
              AND NOT a.attisdropped
        ) THEN
            v_missing := array_append(v_missing, 'public.service_packages.' || v_col);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 3 - service_packages): Missing required baseline column(s): %', array_to_string(v_missing, ', ');
    END IF;

    FOR v_rec IN EXECUTE
        'SELECT id, name, category, subtotal_cents, vat_rate, total_cents, billing_interval, is_active, display_order
         FROM public.service_packages
         ORDER BY display_order ASC NULLS LAST, id ASC'
    LOOP
        v_count := v_count + 1;
        RAISE NOTICE 'CHECK 3 [service_package]: id=% | name=% | category=% | subtotal_cents=% | vat_rate=% | total_cents=% | interval=% | active=% | display_order=%',
            v_rec.id, v_rec.name, v_rec.category, v_rec.subtotal_cents, v_rec.vat_rate,
            v_rec.total_cents, v_rec.billing_interval, v_rec.is_active, v_rec.display_order;
    END LOOP;

    RAISE NOTICE 'CHECK 3: Found % row(s) in public.service_packages.', v_count;
END $$;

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
-- CHECK 5: Current company_settings State (Data-Minimized, Boolean Presence Only)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_cnt INT;
    v_rec RECORD;
    v_j   JSONB;
BEGIN
    IF to_regclass('public.company_settings') IS NULL THEN
        RAISE NOTICE 'CHECK 5: public.company_settings does NOT exist yet (expected pre-0013). Will be created by Migration 0013.';
    ELSE
        EXECUTE 'SELECT COUNT(*) FROM public.company_settings' INTO v_cnt;
        RAISE NOTICE 'CHECK 5: public.company_settings already exists with % row(s).', v_cnt;
        FOR v_rec IN EXECUTE
            'SELECT to_jsonb(cs) AS j FROM public.company_settings cs ORDER BY 1'
        LOOP
            v_j := v_rec.j;
            RAISE NOTICE '  row id=% | vat_enabled=% | default_vat_rate_bps=% | currency=% | has_vat_reg=% | has_vat_effective_date=% | has_company_name=% | has_legal_entity_name=% | has_company_reg=% | canonical_support_email=% | canonical_support_phone=% | has_bank_name=% | has_bank_account=%',
                v_j->>'id',
                v_j->>'vat_enabled',
                v_j->>'default_vat_rate_bps',
                v_j->>'default_currency',
                (NULLIF(btrim(COALESCE(v_j->>'vat_registration_number', '')), '') IS NOT NULL),
                (NULLIF(btrim(COALESCE(v_j->>'vat_effective_date', '')), '') IS NOT NULL),
                (NULLIF(btrim(COALESCE(v_j->>'company_name', '')), '') IS NOT NULL),
                (NULLIF(btrim(COALESCE(v_j->>'legal_entity_name', '')), '') IS NOT NULL),
                (NULLIF(btrim(COALESCE(v_j->>'company_registration_number', '')), '') IS NOT NULL),
                (lower(btrim(COALESCE(v_j->>'support_email', ''))) = 'hello@aviocloud.space'),
                (btrim(COALESCE(v_j->>'support_phone', '')) = '0692410916'),
                (NULLIF(btrim(COALESCE(v_j->>'bank_name', '')), '') IS NOT NULL),
                (NULLIF(btrim(COALESCE(v_j->>'bank_account_number', '')), '') IS NOT NULL);
        END LOOP;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- CHECK 6: Current Financial Ledger Volumes (Missing-Object Safe Dynamic Check)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_req_tbl TEXT;
    v_col_req RECORD;
    v_missing TEXT[] := ARRAY[]::TEXT[];
    v_cnt     BIGINT;
    v_rec     RECORD;
BEGIN
    FOREACH v_req_tbl IN ARRAY ARRAY[
        'invoices', 'payments', 'checkout_sessions', 'webhook_events',
        'affiliates', 'affiliate_commissions', 'affiliate_payouts',
        'direct_orders', 'management_services'
    ]
    LOOP
        IF to_regclass(format('public.%I', v_req_tbl)) IS NULL THEN
            v_missing := array_append(v_missing, 'table:public.' || v_req_tbl);
        END IF;
    END LOOP;

    FOR v_col_req IN
        SELECT * FROM (VALUES
            ('invoices', 'status'),
            ('payments', 'gateway'),
            ('payments', 'payment_status')
        ) AS c(tbl, col)
    LOOP
        IF to_regclass(format('public.%I', v_col_req.tbl)) IS NOT NULL
           AND NOT EXISTS (
               SELECT 1
               FROM pg_attribute a
               JOIN pg_class cl ON cl.oid = a.attrelid
               JOIN pg_namespace n ON n.oid = cl.relnamespace
               WHERE n.nspname = 'public'
                 AND cl.relname = v_col_req.tbl
                 AND a.attname = v_col_req.col
                 AND a.attnum > 0
                 AND NOT a.attisdropped
           ) THEN
            v_missing := array_append(v_missing, 'column:public.' || v_col_req.tbl || '.' || v_col_req.col);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 6 - ledger volumes): Missing required baseline object(s): [%]. Refusing to treat missing objects as zero records.', array_to_string(v_missing, ', ');
    END IF;

    EXECUTE 'SELECT COUNT(*) FROM public.invoices' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: invoices_total=%', v_cnt;

    FOR v_rec IN EXECUTE
        'SELECT COALESCE(status, ''NULL'') AS status, COUNT(*) AS cnt FROM public.invoices GROUP BY status ORDER BY status'
    LOOP
        RAISE NOTICE 'CHECK 6 [metric]: invoices_by_status:%=%', v_rec.status, v_rec.cnt;
    END LOOP;

    EXECUTE 'SELECT COUNT(*) FROM public.payments' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: payments_total=%', v_cnt;

    FOR v_rec IN EXECUTE
        'SELECT COALESCE(gateway, ''NULL'') AS gateway, COALESCE(payment_status, ''NULL'') AS payment_status, COUNT(*) AS cnt FROM public.payments GROUP BY gateway, payment_status ORDER BY gateway, payment_status'
    LOOP
        RAISE NOTICE 'CHECK 6 [metric]: payments_by_gateway_status:%:%=%', v_rec.gateway, v_rec.payment_status, v_rec.cnt;
    END LOOP;

    EXECUTE 'SELECT COUNT(*) FROM public.checkout_sessions' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: checkout_sessions_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.webhook_events' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: webhook_events_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.affiliates' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: affiliates_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.affiliate_commissions' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: affiliate_commissions_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.affiliate_payouts' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: affiliate_payouts_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.direct_orders' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: direct_orders_total=%', v_cnt;

    EXECUTE 'SELECT COUNT(*) FROM public.management_services' INTO v_cnt;
    RAISE NOTICE 'CHECK 6 [metric]: management_services_total=%', v_cnt;
END $$;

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
        WHERE p.oid = to_regprocedure('public.settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)')
    ) AS expected_11_param_match_count
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'settle_invoice_payment_atomic';

-- ----------------------------------------------------------------------------
-- CHECK 8: RLS Policies, Anon Least-Privilege & Admin User Integrity
-- ----------------------------------------------------------------------------
SELECT
    (to_regclass('public.invoices') IS NOT NULL)          AS invoices_exists,
    CASE WHEN to_regclass('public.invoices') IS NULL THEN NULL ELSE has_table_privilege('anon', 'public.invoices', 'SELECT') END                  AS anon_can_select_invoices,
    (to_regclass('public.payments') IS NOT NULL)          AS payments_exists,
    CASE WHEN to_regclass('public.payments') IS NULL THEN NULL ELSE has_table_privilege('anon', 'public.payments', 'SELECT') END                  AS anon_can_select_payments,
    (to_regclass('public.audit_logs') IS NOT NULL)        AS audit_logs_exists,
    CASE WHEN to_regclass('public.audit_logs') IS NULL THEN NULL ELSE has_table_privilege('anon', 'public.audit_logs', 'SELECT') END              AS anon_can_select_audit_logs,
    (to_regclass('public.affiliate_payouts') IS NOT NULL) AS affiliate_payouts_exists,
    CASE WHEN to_regclass('public.affiliate_payouts') IS NULL THEN NULL ELSE has_table_privilege('anon', 'public.affiliate_payouts', 'SELECT') END AS anon_can_select_payouts,
    (to_regclass('public.admin_users') IS NOT NULL)       AS admin_users_exists,
    CASE WHEN to_regclass('public.admin_users') IS NULL THEN NULL ELSE has_table_privilege('anon', 'public.admin_users', 'SELECT') END            AS anon_can_select_admin_users;

-- Aggregate admin_users integrity counts ONLY (zero administrator email addresses printed):
DO $$
DECLARE
    v_col_req RECORD;
    v_missing TEXT[] := ARRAY[]::TEXT[];
    v_agg     RECORD;
    v_role    RECORD;
BEGIN
    IF to_regclass('public.admin_users') IS NULL THEN
        v_missing := array_append(v_missing, 'table:public.admin_users');
    END IF;
    IF to_regclass('auth.users') IS NULL THEN
        v_missing := array_append(v_missing, 'table:auth.users');
    END IF;

    FOR v_col_req IN
        SELECT * FROM (VALUES
            ('public', 'admin_users', 'id'),
            ('public', 'admin_users', 'user_id'),
            ('public', 'admin_users', 'role'),
            ('public', 'admin_users', 'is_active'),
            ('auth',   'users',       'id')
        ) AS c(sch, tbl, col)
    LOOP
        IF to_regclass(format('%I.%I', v_col_req.sch, v_col_req.tbl)) IS NOT NULL
           AND NOT EXISTS (
               SELECT 1
               FROM pg_attribute a
               JOIN pg_class cl ON cl.oid = a.attrelid
               JOIN pg_namespace n ON n.oid = cl.relnamespace
               WHERE n.nspname = v_col_req.sch
                 AND cl.relname = v_col_req.tbl
                 AND a.attname = v_col_req.col
                 AND a.attnum > 0
                 AND NOT a.attisdropped
           ) THEN
            v_missing := array_append(v_missing, 'column:' || v_col_req.sch || '.' || v_col_req.tbl || '.' || v_col_req.col);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 8 - admin_users integrity): Missing required baseline object(s): [%]. Refusing to report empty counts.', array_to_string(v_missing, ', ');
    END IF;

    EXECUTE '
        SELECT
            COUNT(*) AS total_admins,
            COUNT(*) FILTER (WHERE a.is_active = true) AS active_admins,
            COUNT(*) FILTER (WHERE a.is_active = false) AS inactive_admins,
            COUNT(*) FILTER (WHERE a.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id)) AS valid_auth_fk_count,
            COUNT(*) FILTER (WHERE a.user_id IS NULL) AS missing_user_id_count,
            COUNT(*) FILTER (WHERE a.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id)) AS orphaned_user_id_count,
            COUNT(*) FILTER (WHERE a.is_active = true AND (a.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id))) AS active_broken_auth_fk_count
        FROM public.admin_users a
    ' INTO v_agg;

    RAISE NOTICE 'CHECK 8 [admin_users_summary]: total_admins=% | active_admins=% | inactive_admins=% | valid_auth_fk_count=% | missing_user_id_count=% | orphaned_user_id_count=% | active_broken_auth_fk_count=%',
        v_agg.total_admins, v_agg.active_admins, v_agg.inactive_admins,
        v_agg.valid_auth_fk_count, v_agg.missing_user_id_count,
        v_agg.orphaned_user_id_count, v_agg.active_broken_auth_fk_count;

    FOR v_role IN EXECUTE '
        SELECT
            COALESCE(a.role, ''NULL'') AS role,
            a.is_active,
            COUNT(*) AS row_count,
            COUNT(*) FILTER (WHERE a.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id)) AS valid_auth_fk_count
        FROM public.admin_users a
        GROUP BY a.role, a.is_active
        ORDER BY a.role, a.is_active DESC
    '
    LOOP
        RAISE NOTICE 'CHECK 8 [admin_users_by_role]: role=% | is_active=% | count=% | valid_auth_fk=%',
            v_role.role, v_role.is_active, v_role.row_count, v_role.valid_auth_fk_count;
    END LOOP;
END $$;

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
-- CHECK 10: Pre-0013 Data Conflict & Backfill Dry-Run Checks (FAIL-CLOSED)
--   Verifies all required baseline tables & columns exist first so missing
--   objects produce a clear diagnostic failure rather than raw SQL errors or
--   misleading zero counts.
--   Fails closed with RAISE EXCEPTION 'PREFLIGHT BLOCKED: ...' if ANY of the
--   nine blocking conflict checks detects offending rows.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl_req          RECORD;
    v_col_req          RECORD;
    v_missing          TEXT[] := ARRAY[]::TEXT[];
    v_chk              RECORD;
    v_cnt              BIGINT;
    v_blocking_checks  INT := 0;
    v_total_offending  BIGINT := 0;
    v_failed_checks    TEXT[] := ARRAY[]::TEXT[];
    v_pay_stat         RECORD;
    v_total_pay_rows   BIGINT := 0;
    v_non_success_rows BIGINT := 0;
    v_inv_drift_cnt    BIGINT := 0;
BEGIN
    FOR v_tbl_req IN
        SELECT * FROM (VALUES
            ('public', 'invoices'),
            ('public', 'payments'),
            ('public', 'checkout_sessions'),
            ('public', 'webhook_events'),
            ('public', 'admin_users'),
            ('public', 'audit_logs'),
            ('auth',   'users')
        ) AS t(sch, tbl)
    LOOP
        IF to_regclass(format('%I.%I', v_tbl_req.sch, v_tbl_req.tbl)) IS NULL THEN
            v_missing := array_append(v_missing, 'table:' || v_tbl_req.sch || '.' || v_tbl_req.tbl);
        END IF;
    END LOOP;

    FOR v_col_req IN
        SELECT * FROM (VALUES
            ('public', 'invoices',          'id'),
            ('public', 'invoices',          'status'),
            ('public', 'invoices',          'subtotal_cents'),
            ('public', 'invoices',          'vat_cents'),
            ('public', 'invoices',          'total_cents'),
            ('public', 'invoices',          'remaining_balance_cents'),
            ('public', 'invoices',          'vat_rate'),
            ('public', 'payments',          'id'),
            ('public', 'payments',          'invoice_id'),
            ('public', 'payments',          'amount_cents'),
            ('public', 'payments',          'payment_status'),
            ('public', 'payments',          'gateway_reference'),
            ('public', 'checkout_sessions', 'session_reference'),
            ('public', 'webhook_events',    'idempotency_key'),
            ('public', 'admin_users',       'user_id'),
            ('public', 'audit_logs',        'actor_id'),
            ('auth',   'users',             'id')
        ) AS c(sch, tbl, col)
    LOOP
        IF to_regclass(format('%I.%I', v_col_req.sch, v_col_req.tbl)) IS NOT NULL
           AND NOT EXISTS (
               SELECT 1
               FROM pg_attribute a
               JOIN pg_class cl ON cl.oid = a.attrelid
               JOIN pg_namespace n ON n.oid = cl.relnamespace
               WHERE n.nspname = v_col_req.sch
                 AND cl.relname = v_col_req.tbl
                 AND a.attname = v_col_req.col
                 AND a.attnum > 0
                 AND NOT a.attisdropped
           ) THEN
            v_missing := array_append(v_missing, 'column:' || v_col_req.sch || '.' || v_col_req.tbl || '.' || v_col_req.col);
        END IF;
    END LOOP;

    IF array_length(v_missing, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 10 - conflict dry-run): Missing required baseline object(s): [%]. Refusing to silently treat missing objects as zero conflicts.', array_to_string(v_missing, ', ');
    END IF;

    -- Non-excluding payment ledger breakdown for manual financial reconciliation:
    -- public.payments tracks whole-row payment_status ('success'|'failed'|'refunded'|'disputed')
    -- without a separate partial-refund or reversal amount ledger, so net collected cash
    -- cannot be definitively computed from SQL alone when refunds, disputes, or partial
    -- gateway adjustments exist.
    FOR v_pay_stat IN EXECUTE
        'SELECT COALESCE(payment_status, ''NULL'') AS payment_status, COUNT(*) AS row_count, COALESCE(SUM(amount_cents), 0) AS gross_cents
         FROM public.payments
         GROUP BY payment_status
         ORDER BY payment_status'
    LOOP
        v_total_pay_rows := v_total_pay_rows + v_pay_stat.row_count;
        IF v_pay_stat.payment_status <> 'success' THEN
            v_non_success_rows := v_non_success_rows + v_pay_stat.row_count;
        END IF;
        RAISE NOTICE 'CHECK 10 [payment_status_inventory]: status=% | rows=% | sum_amount_cents=%',
            v_pay_stat.payment_status, v_pay_stat.row_count, v_pay_stat.gross_cents;
    END LOOP;

    EXECUTE '
        SELECT COUNT(*)
        FROM (
            SELECT i.id
            FROM public.invoices i
            JOIN public.payments p ON p.invoice_id = i.id
            WHERE i.status IN (''cancelled'', ''refunded'')
            GROUP BY i.id
            HAVING COALESCE(SUM(p.amount_cents) FILTER (WHERE p.payment_status = ''success''), 0) > 0
        ) drift
    ' INTO v_inv_drift_cnt;

    RAISE NOTICE 'CHECK 10 [manual_reconciliation_notice]: total_payment_rows=% | non_success_payment_rows=% | cancelled_or_refunded_invoices_with_success_payments=% (Schema stores whole-row payment_status without a separate partial/net refund ledger; manual financial reconciliation against Paystack/bank statements is REQUIRED before treating gross success sums as net collected amounts.)',
        v_total_pay_rows, v_non_success_rows, v_inv_drift_cnt;

    FOR v_chk IN
        SELECT * FROM (VALUES
            (
                'bad_invoice_totals_or_vat',
                'SELECT COUNT(*) FROM public.invoices WHERE subtotal_cents < 0 OR vat_cents < 0 OR total_cents < 0 OR remaining_balance_cents < 0 OR vat_cents > total_cents OR remaining_balance_cents > total_cents OR vat_rate < 0 OR vat_rate > 100 OR (subtotal_cents::numeric + vat_cents::numeric <> total_cents::numeric)'
            ),
            (
                'non_positive_payments',
                'SELECT COUNT(*) FROM public.payments WHERE amount_cents <= 0'
            ),
            (
                'success_payments_exceed_invoice_total_manual_reconciliation_required',
                'SELECT COUNT(*) FROM (SELECT i.id FROM public.invoices i JOIN public.payments p ON p.invoice_id = i.id GROUP BY i.id, i.total_cents HAVING COALESCE(SUM(p.amount_cents) FILTER (WHERE p.payment_status = ''success''), 0) > i.total_cents) t'
            ),
            (
                'duplicate_payment_gateway_references',
                'SELECT COUNT(*) FROM (SELECT gateway_reference FROM public.payments WHERE gateway_reference IS NOT NULL GROUP BY gateway_reference HAVING COUNT(*) > 1) t'
            ),
            (
                'duplicate_checkout_session_references',
                'SELECT COUNT(*) FROM (SELECT session_reference FROM public.checkout_sessions WHERE session_reference IS NOT NULL GROUP BY session_reference HAVING COUNT(*) > 1) t'
            ),
            (
                'duplicate_webhook_idempotency_keys',
                'SELECT COUNT(*) FROM (SELECT idempotency_key FROM public.webhook_events WHERE idempotency_key IS NOT NULL GROUP BY idempotency_key HAVING COUNT(*) > 1) t'
            ),
            (
                'payments_missing_parent_invoice',
                'SELECT COUNT(*) FROM public.payments p LEFT JOIN public.invoices i ON i.id = p.invoice_id WHERE i.id IS NULL'
            ),
            (
                'admin_users_missing_auth_user_id',
                'SELECT COUNT(*) FROM public.admin_users WHERE user_id IS NULL'
            ),
            (
                'audit_logs_orphaned_actor_id',
                'SELECT COUNT(*) FROM public.audit_logs a WHERE a.actor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.actor_id)'
            )
        ) AS checks(conflict_check, query_sql)
    LOOP
        EXECUTE v_chk.query_sql INTO v_cnt;
        RAISE NOTICE 'CHECK 10 [%]: offending_rows=%', v_chk.conflict_check, v_cnt;
        IF v_cnt > 0 THEN
            v_blocking_checks := v_blocking_checks + 1;
            v_total_offending := v_total_offending + v_cnt;
            v_failed_checks := array_append(v_failed_checks, format('%s(%s)', v_chk.conflict_check, v_cnt));
        END IF;
    END LOOP;

    IF v_blocking_checks > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT BLOCKED: % of 9 conflict check(s) detected % total offending row(s) [%]. Resolve all blocking conflicts before executing Migration 0013.',
            v_blocking_checks, v_total_offending, array_to_string(v_failed_checks, ', ');
    END IF;

    RAISE NOTICE 'PREFLIGHT CHECK 10 PASS: All 9 pre-0013 blocking conflict checks returned 0 offending rows (complete manual financial reconciliation if refunded/disputed/failed payment rows or invoice status mismatches are reported above).';
END $$;
