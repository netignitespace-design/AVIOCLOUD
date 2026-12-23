-- HISTORICAL PREFLIGHT: successfully run before the 2026-12-23 production rollout.
-- Resources CMS is now applied under ledger version 20261223074622.
-- Do not use this pre-apply collision/version check as a post-migration status check.
-- ============================================================================
-- AVIO CLOUD — Resources CMS Production Migration Preflight (100% READ-ONLY)
-- Target: Production Supabase PostgreSQL (pplamrgldcnslslmhdoo)
-- Migration under review: supabase/migrations/20261127010000_resources_cms.sql
--
-- SAFETY GUARANTEES:
--   * Contains ONLY read-only SELECT queries and read-only diagnostic DO blocks.
--   * Zero writes, zero DDL/DML, zero temp tables, zero session mutations.
--   * Never prints admin emails, secrets, tokens, or PII.
--
-- Usage:
--   Execute all sections in the Production Supabase SQL Editor (or a read-only
--   psql session) BEFORE applying 20261127010000_resources_cms.sql as a single
--   targeted migration. Do NOT run supabase db push, migration up, or repair.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- CHECK 1: Database Identity, Server Version & UTC Timestamp
-- ----------------------------------------------------------------------------
SELECT
    current_database()                                                 AS database_name,
    current_user                                                       AS connected_role,
    session_user                                                       AS session_user,
    current_schema()                                                   AS active_schema,
    version()                                                          AS postgres_version,
    current_setting('TimeZone')                                        AS session_timezone,
    to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS utc_timestamp_iso8601,
    'OPERATOR ACTION REQUIRED: Confirm Supabase Dashboard Project Reference ID matches pplamrgldcnslslmhdoo before running any targeted migration.'
                                                                       AS operator_identity_instruction;

-- ----------------------------------------------------------------------------
-- CHECK 2: Applied Migration Ledger Check (Read-Only)
--   Checks recent 202611* entries and verifies 20261127010000 is not already
--   recorded. Remember PM-02: never run db push / migration up / repair.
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
    v_total       INT := 0;
    v_has_target  BOOLEAN := false;
    v_latest_ver  TEXT := NULL;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'supabase_migrations'
          AND table_name = 'schema_migrations'
    ) INTO v_has_table;

    IF NOT v_has_table THEN
        RAISE WARNING 'CHECK 2: supabase_migrations.schema_migrations not found.';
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
        RAISE WARNING 'CHECK 2: supabase_migrations.schema_migrations lacks "version" column.';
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
        v_total := v_total + 1;
        v_latest_ver := v_rec.version;
        IF v_rec.version = '20261127010000' THEN
            v_has_target := true;
        END IF;
        IF v_rec.version >= '20261116000000' THEN
            RAISE NOTICE 'CHECK 2 [recent_migration]: version=% | name=%', v_rec.version, COALESCE(v_rec.name, '(no name)');
        END IF;
    END LOOP;

    RAISE NOTICE 'CHECK 2: total_recorded=% | latest_version=% | target_20261127010000_already_recorded=%',
        v_total, COALESCE(v_latest_ver, 'NONE'), v_has_target;
END $$;

-- ----------------------------------------------------------------------------
-- CHECK 3: Required Pre-Existing Extensions, Tables, Columns & Functions
--   Prerequisites referenced by supabase/migrations/20261127010000_resources_cms.sql:
--     * pgcrypto / uuid-ossp (gen_random_uuid)
--     * public.admin_users(id, user_id, role, is_active)
--     * auth.users(id)
--     * public.audit_logs(id, actor_id, actor_role, category, action, target_type, target_id, description, metadata, ip_address, created_at)
--     * public.handle_updated_at() trigger function with pinned search_path
-- ----------------------------------------------------------------------------
SELECT
    ext AS required_extension,
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = ext) AS installed
FROM unnest(ARRAY['pgcrypto', 'uuid-ossp']) AS ext;

SELECT
    (to_regprocedure('gen_random_uuid()') IS NOT NULL) AS has_gen_random_uuid;

WITH req_cols(sch, tbl, col, expected_type) AS (
    VALUES
        ('public', 'admin_users', 'id',          'uuid'),
        ('public', 'admin_users', 'user_id',     'uuid'),
        ('public', 'admin_users', 'role',        'text'),
        ('public', 'admin_users', 'is_active',   'boolean'),
        ('auth',   'users',       'id',          'uuid'),
        ('public', 'audit_logs',  'id',          'uuid'),
        ('public', 'audit_logs',  'actor_id',    'uuid'),
        ('public', 'audit_logs',  'actor_role',  'text'),
        ('public', 'audit_logs',  'category',    'text'),
        ('public', 'audit_logs',  'action',      'text'),
        ('public', 'audit_logs',  'target_type', 'text'),
        ('public', 'audit_logs',  'target_id',   'text'),
        ('public', 'audit_logs',  'description', 'text'),
        ('public', 'audit_logs',  'metadata',    'jsonb'),
        ('public', 'audit_logs',  'ip_address',  'text'),
        ('public', 'audit_logs',  'created_at',  'timestamp with time zone')
)
SELECT
    r.sch || '.' || r.tbl || '.' || r.col AS required_column,
    (a.attname IS NOT NULL) AS exists,
    format_type(a.atttypid, a.atttypmod) AS actual_type,
    r.expected_type,
    (NOT a.attnotnull) AS is_nullable,
    pg_get_expr(ad.adbin, ad.adrelid) AS column_default
FROM req_cols r
LEFT JOIN pg_namespace n ON n.nspname = r.sch
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = r.tbl AND c.relkind IN ('r', 'p')
LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = r.col AND a.attnum > 0 AND NOT a.attisdropped
LEFT JOIN pg_attrdef ad ON ad.adrelid = c.oid AND ad.adnum = a.attnum
ORDER BY r.sch, r.tbl, r.col;

SELECT
    p.oid::regprocedure::text AS fn_signature,
    format_type(p.prorettype, NULL) AS return_type,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config,
    pg_get_userbyid(p.proowner) AS owner_role
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'handle_updated_at';

-- ----------------------------------------------------------------------------
-- CHECK 4: Target Object Collision Check (All MUST be false pre-migration)
-- ----------------------------------------------------------------------------
SELECT
    obj_type,
    obj_name,
    already_exists
FROM (
    SELECT 'table' AS obj_type, 'public.resource_articles' AS obj_name,
           (to_regclass('public.resource_articles') IS NOT NULL) AS already_exists
    UNION ALL SELECT 'table', 'public.resource_article_revisions',
           (to_regclass('public.resource_article_revisions') IS NOT NULL)
    UNION ALL SELECT 'table', 'public.resource_publication_logs',
           (to_regclass('public.resource_publication_logs') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_status_published',
           (to_regclass('public.idx_resource_articles_status_published') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_scheduled_due',
           (to_regclass('public.idx_resource_articles_scheduled_due') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_category_status',
           (to_regclass('public.idx_resource_articles_category_status') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_tags_gin',
           (to_regclass('public.idx_resource_articles_tags_gin') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_author_id',
           (to_regclass('public.idx_resource_articles_author_id') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_created_by',
           (to_regclass('public.idx_resource_articles_created_by') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_articles_updated_by',
           (to_regclass('public.idx_resource_articles_updated_by') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_article_revisions_article',
           (to_regclass('public.idx_resource_article_revisions_article') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_article_revisions_created_by',
           (to_regclass('public.idx_resource_article_revisions_created_by') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_publication_logs_article',
           (to_regclass('public.idx_resource_publication_logs_article') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_publication_logs_executed',
           (to_regclass('public.idx_resource_publication_logs_executed') IS NOT NULL)
    UNION ALL SELECT 'index', 'public.idx_resource_publication_logs_actor',
           (to_regclass('public.idx_resource_publication_logs_actor') IS NOT NULL)
    UNION ALL SELECT 'trigger', 'set_resource_articles_updated_at on public.resource_articles',
           EXISTS (
               SELECT 1
               FROM pg_trigger tg
               JOIN pg_class cl ON cl.oid = tg.tgrelid
               JOIN pg_namespace n ON n.oid = cl.relnamespace
               WHERE n.nspname = 'public'
                 AND cl.relname = 'resource_articles'
                 AND tg.tgname = 'set_resource_articles_updated_at'
                 AND NOT tg.tgisinternal
           )
    UNION ALL SELECT 'policy', 'Public can read published resource articles on public.resource_articles',
           EXISTS (
               SELECT 1
               FROM pg_policies
               WHERE schemaname = 'public'
                 AND tablename = 'resource_articles'
                 AND policyname = 'Public can read published resource articles'
           )
) checks
ORDER BY obj_type, obj_name;

-- Check for any unexpected existing resource_* objects in public
SELECT
    c.relkind::text AS relkind,
    c.relname AS object_name
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname LIKE 'resource\_%' ESCAPE '\'
ORDER BY c.relkind, c.relname;

-- ----------------------------------------------------------------------------
-- CHECK 5: Role Privileges, Schema Access & Default ACL Compatibility
-- ----------------------------------------------------------------------------
SELECT
    rolname,
    rolbypassrls,
    rolsuper
FROM pg_roles
WHERE rolname IN ('anon', 'authenticated', 'service_role', 'postgres')
ORDER BY rolname;

SELECT
    r AS role_name,
    has_schema_privilege(r, 'public', 'USAGE') AS can_use_public_schema,
    CASE WHEN to_regprocedure('public.handle_updated_at()') IS NULL THEN NULL
         ELSE has_function_privilege(r, 'public.handle_updated_at()', 'EXECUTE')
    END AS can_execute_handle_updated_at
FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r;

SELECT
    pg_get_userbyid(d.defaclrole) AS creator_role,
    d.defaclobjtype AS obj_type,
    d.defaclacl::text AS default_acl
FROM pg_default_acl d
JOIN pg_namespace n ON n.oid = d.defaclnamespace
WHERE n.nspname = 'public'
ORDER BY creator_role, obj_type;

-- ----------------------------------------------------------------------------
-- CHECK 6: admin_users Integrity Summary (Aggregate Counts Only — Zero PII)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_agg RECORD;
BEGIN
    IF to_regclass('public.admin_users') IS NULL OR to_regclass('auth.users') IS NULL THEN
        RAISE EXCEPTION 'PREFLIGHT DIAGNOSTIC FAILURE (Check 6): Missing public.admin_users or auth.users.';
    END IF;

    EXECUTE '
        SELECT
            COUNT(*) AS total_admins,
            COUNT(*) FILTER (WHERE a.is_active = true) AS active_admins,
            COUNT(*) FILTER (WHERE a.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id)) AS valid_auth_fk_count,
            COUNT(*) FILTER (WHERE a.is_active = true AND (a.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = a.user_id))) AS active_broken_auth_fk_count
        FROM public.admin_users a
    ' INTO v_agg;

    RAISE NOTICE 'CHECK 6 [admin_users]: total=% | active=% | valid_auth_fk=% | active_broken_auth_fk=%',
        v_agg.total_admins, v_agg.active_admins, v_agg.valid_auth_fk_count, v_agg.active_broken_auth_fk_count;
END $$;

-- ----------------------------------------------------------------------------
-- CHECK 7: Automated Preflight Verdict (Read-Only Diagnostic)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing_deps TEXT[] := ARRAY[]::TEXT[];
    v_collisions   TEXT[] := ARRAY[]::TEXT[];
    v_tbl          TEXT;
    v_idx          TEXT;
BEGIN
    IF to_regprocedure('gen_random_uuid()') IS NULL THEN
        v_missing_deps := array_append(v_missing_deps, 'fn:gen_random_uuid()');
    END IF;
    IF to_regprocedure('public.handle_updated_at()') IS NULL THEN
        v_missing_deps := array_append(v_missing_deps, 'fn:public.handle_updated_at()');
    END IF;
    IF to_regclass('public.admin_users') IS NULL THEN
        v_missing_deps := array_append(v_missing_deps, 'table:public.admin_users');
    END IF;
    IF to_regclass('public.audit_logs') IS NULL THEN
        v_missing_deps := array_append(v_missing_deps, 'table:public.audit_logs');
    END IF;
    IF to_regclass('auth.users') IS NULL THEN
        v_missing_deps := array_append(v_missing_deps, 'table:auth.users');
    END IF;

    FOREACH v_tbl IN ARRAY ARRAY[
        'resource_articles',
        'resource_article_revisions',
        'resource_publication_logs'
    ]
    LOOP
        IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
            v_collisions := array_append(v_collisions, 'table:public.' || v_tbl);
        END IF;
    END LOOP;

    FOREACH v_idx IN ARRAY ARRAY[
        'idx_resource_articles_status_published',
        'idx_resource_articles_scheduled_due',
        'idx_resource_articles_category_status',
        'idx_resource_articles_tags_gin',
        'idx_resource_articles_author_id',
        'idx_resource_articles_created_by',
        'idx_resource_articles_updated_by',
        'idx_resource_article_revisions_article',
        'idx_resource_article_revisions_created_by',
        'idx_resource_publication_logs_article',
        'idx_resource_publication_logs_executed',
        'idx_resource_publication_logs_actor'
    ]
    LOOP
        IF to_regclass('public.' || v_idx) IS NOT NULL THEN
            v_collisions := array_append(v_collisions, 'index:public.' || v_idx);
        END IF;
    END LOOP;

    IF array_length(v_missing_deps, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT BLOCKED: Missing baseline dependencies [%].', array_to_string(v_missing_deps, ', ');
    END IF;

    IF array_length(v_collisions, 1) > 0 THEN
        RAISE WARNING 'PREFLIGHT COLLISION NOTICE: Target Resources CMS objects already exist [%]. Verify whether 20261127010000_resources_cms was partially or previously applied before running.', array_to_string(v_collisions, ', ');
    ELSE
        RAISE NOTICE 'PREFLIGHT PASS: All baseline dependencies present and zero Resources CMS table/index collisions detected. Safe for owner-authorized targeted execution of 20261127010000_resources_cms.sql.';
    END IF;
END $$;
