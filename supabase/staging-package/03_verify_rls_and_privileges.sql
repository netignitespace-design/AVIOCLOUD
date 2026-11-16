-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Staging Verification: RLS Policies & Privileges
-- Verifies RLS status, policy expressions, view grants, and strict RPC EXECUTE
-- boundaries (PUBLIC/anon/authenticated blocked from mutating RPCs).
-- ============================================================================

-- 1. Confirm RLS is enabled on sensitive tables
SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('company_settings', 'affiliate_commission_reversals', 'invoices', 'payments', 'audit_logs')
ORDER BY c.relname;

-- 2. Inspect Phase 3.6 RLS policies
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('company_settings', 'affiliate_commission_reversals')
ORDER BY tablename, policyname;

-- 3. Inspect table/view grants for anon, authenticated, and service_role
SELECT
    grantee,
    table_name,
    privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name IN ('company_settings', 'public_tax_settings', 'affiliate_commission_reversals', 'affiliate_balance_summary')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

-- 4. Assert anon/authenticated CANNOT execute sensitive financial/trigger routines
DO $$
DECLARE
    v_exposed_count INT;
    v_fn_sig TEXT;
    v_restricted_fns TEXT[] := ARRAY[
        'public.settle_invoice_payment_atomic(uuid,bigint,text,text,text,text,jsonb,text,text,text,text)',
        'public.allocate_or_get_payment_vat_cents(uuid,uuid,bigint)',
        'public.backfill_legacy_payment_vat_allocations()',
        'public.reconcile_invoice_on_payment()',
        'public.enforce_payment_vat_immutability()',
        'public.enforce_commission_and_reversal_immutability()',
        'public.reverse_affiliate_commission_atomic(uuid,text,text,text,uuid)',
        'public.record_payment_refund_or_dispute_atomic(uuid,text,text,text,uuid)',
        'public.reissue_replacement_invoice_atomic(uuid,date,text,boolean,uuid)',
        'public.process_affiliate_payout_eft_atomic(uuid,text,text,uuid[],bigint,text,uuid)'
    ];
BEGIN
    v_exposed_count := 0;
    FOREACH v_fn_sig IN ARRAY v_restricted_fns LOOP
        IF has_function_privilege('anon', v_fn_sig, 'EXECUTE')
           OR has_function_privilege('authenticated', v_fn_sig, 'EXECUTE') THEN
            RAISE WARNING 'Over-privileged EXECUTE grant detected on %', v_fn_sig;
            v_exposed_count := v_exposed_count + 1;
        END IF;
        IF NOT has_function_privilege('service_role', v_fn_sig, 'EXECUTE') THEN
            RAISE EXCEPTION 'service_role is missing EXECUTE on %', v_fn_sig;
        END IF;
    END LOOP;

    IF v_exposed_count > 0 THEN
        RAISE EXCEPTION 'Privilege audit failed: % restricted routine(s) executable by anon/authenticated.', v_exposed_count;
    END IF;

    -- Confirm anon cannot read private company_settings directly, but CAN read safe public_tax_settings
    IF has_table_privilege('anon', 'public.company_settings', 'SELECT') THEN
        RAISE EXCEPTION 'Privilege audit failed: anon has SELECT on private public.company_settings';
    END IF;
    IF NOT has_table_privilege('anon', 'public.public_tax_settings', 'SELECT') THEN
        RAISE EXCEPTION 'Privilege audit failed: anon missing SELECT on public.public_tax_settings';
    END IF;
END $$;
