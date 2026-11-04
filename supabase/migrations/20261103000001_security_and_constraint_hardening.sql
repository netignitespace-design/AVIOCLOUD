-- ====================================================================
-- AVIO CLOUD — Final Database Security & Integrity Hardening
-- Version: 20261103000001_security_and_constraint_hardening.sql
-- Description: Idempotent migration hardening foreign keys to ON DELETE RESTRICT,
--              requiring authenticated admin_users UUIDs, mandatory audit logging,
--              FOR UPDATE row locking, and tight function execution permissions.
-- ====================================================================

-- 1. Ensure required extensions and validate authoritative public.audit_logs schema
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'audit_logs'
    ) THEN
        CREATE TABLE public.audit_logs (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            actor_id UUID,
            actor_name TEXT NOT NULL,
            actor_role TEXT NOT NULL DEFAULT 'admin',
            target_type TEXT NOT NULL,
            target_id TEXT NOT NULL,
            action TEXT NOT NULL,
            description TEXT NOT NULL,
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
        );
    ELSE
        -- Validate required column presence for deletion RPC compatibility
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'actor_id') OR
           NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'action') OR
           NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'target_id') THEN
            RAISE EXCEPTION 'Migration Aborted: Existing public.audit_logs table is missing required columns (actor_id, action, target_id).';
        END IF;
    END IF;
END $$;

-- ====================================================================
-- 2. Idempotent Foreign Key Migration (Targeting ONLY public.affiliates)
-- ====================================================================
DO $$
DECLARE
    r RECORD;
    v_orphan_comm_count INT;
    v_orphan_payout_count INT;
BEGIN
    -- 2.1 Verify existing data integrity before applying RESTRICT constraint
    SELECT COUNT(*) INTO v_orphan_comm_count
    FROM public.affiliate_commissions ac
    LEFT JOIN public.affiliates a ON ac.affiliate_id = a.id
    WHERE a.id IS NULL;

    IF v_orphan_comm_count > 0 THEN
        RAISE EXCEPTION 'Migration Aborted: Found % orphan records in affiliate_commissions.', v_orphan_comm_count;
    END IF;

    SELECT COUNT(*) INTO v_orphan_payout_count
    FROM public.affiliate_payouts ap
    LEFT JOIN public.affiliates a ON ap.affiliate_id = a.id
    WHERE a.id IS NULL;

    IF v_orphan_payout_count > 0 THEN
        RAISE EXCEPTION 'Migration Aborted: Found % orphan records in affiliate_payouts.', v_orphan_payout_count;
    END IF;

    -- 2.2 Drop ONLY foreign keys referencing public.affiliates(id) in affiliate_commissions
    FOR r IN (
        SELECT kcu.constraint_name
        FROM information_schema.referential_constraints rc
        JOIN information_schema.key_column_usage kcu
          ON rc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu
          ON rc.unique_constraint_name = ccu.constraint_name
        WHERE kcu.table_schema = 'public'
          AND kcu.table_name = 'affiliate_commissions'
          AND kcu.column_name = 'affiliate_id'
          AND ccu.table_name = 'affiliates'
    ) LOOP
        EXECUTE format('ALTER TABLE public.affiliate_commissions DROP CONSTRAINT IF EXISTS %I', r.constraint_name);
    END LOOP;

    -- 2.3 Drop ONLY foreign keys referencing public.affiliates(id) in affiliate_payouts
    FOR r IN (
        SELECT kcu.constraint_name
        FROM information_schema.referential_constraints rc
        JOIN information_schema.key_column_usage kcu
          ON rc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage ccu
          ON rc.unique_constraint_name = ccu.constraint_name
        WHERE kcu.table_schema = 'public'
          AND kcu.table_name = 'affiliate_payouts'
          AND kcu.column_name = 'affiliate_id'
          AND ccu.table_name = 'affiliates'
    ) LOOP
        EXECUTE format('ALTER TABLE public.affiliate_payouts DROP CONSTRAINT IF EXISTS %I', r.constraint_name);
    END LOOP;

    -- 2.4 Idempotently add the RESTRICT constraints
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'affiliate_commissions'
          AND constraint_name = 'fk_affiliate_commissions_affiliate'
    ) THEN
        ALTER TABLE public.affiliate_commissions
            ADD CONSTRAINT fk_affiliate_commissions_affiliate
            FOREIGN KEY (affiliate_id) REFERENCES public.affiliates(id) ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'affiliate_payouts'
          AND constraint_name = 'fk_affiliate_payouts_affiliate'
    ) THEN
        ALTER TABLE public.affiliate_payouts
            ADD CONSTRAINT fk_affiliate_payouts_affiliate
            FOREIGN KEY (affiliate_id) REFERENCES public.affiliates(id) ON DELETE RESTRICT;
    END IF;
END $$;

-- ====================================================================
-- 3. Strict Administrator Authorization (Requires Non-Null Authenticated UUID)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN false;
    END IF;

    RETURN (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR lower(admin_users.email) = lower(auth.jwt() ->> 'email')
        )
        OR coalesce(current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'role', '') = 'admin'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;

-- ====================================================================
-- 4. Hardened RPC: get_affiliate_dashboard_stats()
-- ====================================================================
CREATE OR REPLACE FUNCTION public.get_affiliate_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_total_affiliates BIGINT;
    v_active_affiliates BIGINT;
    v_pending_applications BIGINT;
    v_suspended_affiliates BIGINT;
    v_archived_affiliates BIGINT;
    v_total_referrals BIGINT;
    v_converted_referrals BIGINT;
    v_revenue_attributed_cents BIGINT;
    v_pending_commissions_cents BIGINT;
    v_approved_commissions_cents BIGINT;
    v_paid_commissions_cents BIGINT;
    v_reversed_commissions_cents BIGINT;
    v_total_paid_out_cents BIGINT;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
        RAISE EXCEPTION 'Unauthorized: Administrator privileges required.' USING ERRCODE = '42501';
    END IF;

    SELECT COUNT(*) INTO v_total_affiliates FROM public.affiliates;
    SELECT COUNT(*) INTO v_active_affiliates FROM public.affiliates WHERE status = 'Approved' AND is_archived = false;
    SELECT COUNT(*) INTO v_pending_applications FROM public.affiliate_applications WHERE status = 'Pending';
    SELECT COUNT(*) INTO v_suspended_affiliates FROM public.affiliates WHERE status = 'Suspended';
    SELECT COUNT(*) INTO v_archived_affiliates FROM public.affiliates WHERE status = 'Archived' OR is_archived = true;

    SELECT COUNT(*) INTO v_total_referrals FROM public.affiliate_referrals;
    SELECT COUNT(*) INTO v_converted_referrals FROM public.affiliate_referrals 
        WHERE status = 'Active Client' OR converted_at IS NOT NULL;

    SELECT COALESCE(SUM(qualifying_amount_cents), 0) INTO v_revenue_attributed_cents 
        FROM public.affiliate_commissions WHERE status != 'Reversed';

    SELECT COALESCE(SUM(commission_amount_cents), 0) INTO v_pending_commissions_cents 
        FROM public.affiliate_commissions WHERE status = 'Pending';

    SELECT COALESCE(SUM(commission_amount_cents), 0) INTO v_approved_commissions_cents 
        FROM public.affiliate_commissions WHERE status = 'Approved';

    SELECT COALESCE(SUM(commission_amount_cents), 0) INTO v_paid_commissions_cents 
        FROM public.affiliate_commissions WHERE status = 'Paid';

    SELECT COALESCE(SUM(commission_amount_cents), 0) INTO v_reversed_commissions_cents 
        FROM public.affiliate_commissions WHERE status = 'Reversed';

    SELECT COALESCE(SUM(amount_cents), 0) INTO v_total_paid_out_cents 
        FROM public.affiliate_payouts WHERE payout_status = 'Completed';

    RETURN jsonb_build_object(
        'totalAffiliates', v_total_affiliates,
        'activeAffiliates', v_active_affiliates,
        'pendingApplications', v_pending_applications,
        'suspendedAffiliates', v_suspended_affiliates,
        'archivedAffiliates', v_archived_affiliates,
        'totalReferrals', v_total_referrals,
        'convertedReferrals', v_converted_referrals,
        'totalRevenueAttributedCents', v_revenue_attributed_cents,
        'pendingCommissionCents', v_pending_commissions_cents,
        'approvedCommissionCents', v_approved_commissions_cents,
        'paidCommissionCents', v_paid_commissions_cents,
        'reversedCommissionCents', v_reversed_commissions_cents,
        'totalPaidOutCents', v_total_paid_out_cents
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_affiliate_dashboard_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_affiliate_dashboard_stats() TO authenticated;

-- ====================================================================
-- 5. Hardened RPC: can_delete_affiliate(target_id)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.can_delete_affiliate(target_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_affiliate_name TEXT;
    v_comm_count INT;
    v_payout_count INT;
    v_active_contracts INT;
    v_total_refs INT;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin_user() THEN
        RETURN jsonb_build_object('canDelete', false, 'reason', 'Access Denied: Admin authorization required');
    END IF;

    SELECT full_name INTO v_affiliate_name FROM public.affiliates WHERE id = target_id;
    IF v_affiliate_name IS NULL THEN
        RETURN jsonb_build_object('canDelete', false, 'reason', 'Affiliate partner not found');
    END IF;

    SELECT COUNT(*) INTO v_comm_count FROM public.affiliate_commissions WHERE affiliate_id = target_id;
    SELECT COUNT(*) INTO v_payout_count FROM public.affiliate_payouts WHERE affiliate_id = target_id;
    SELECT COUNT(*) INTO v_total_refs FROM public.affiliate_referrals WHERE affiliate_id = target_id;
    SELECT COUNT(*) INTO v_active_contracts FROM public.affiliate_referrals 
        WHERE affiliate_id = target_id AND (client_id IS NOT NULL OR status IN ('Active Client', 'Completed'));

    IF v_comm_count > 0 OR v_payout_count > 0 OR v_active_contracts > 0 THEN
        RETURN jsonb_build_object(
            'canDelete', false,
            'reason', format('Cannot delete partner %s: linked to financial or active client records (%s commissions, %s payouts, %s active client contracts). Archiving recommended.', 
                             v_affiliate_name, v_comm_count, v_payout_count, v_active_contracts),
            'linkedCommissionsCount', v_comm_count,
            'linkedPayoutsCount', v_payout_count,
            'linkedReferralsCount', v_total_refs,
            'hasActiveClientReferrals', (v_active_contracts > 0)
        );
    END IF;

    RETURN jsonb_build_object(
        'canDelete', true,
        'linkedCommissionsCount', 0,
        'linkedPayoutsCount', 0,
        'linkedReferralsCount', v_total_refs,
        'hasActiveClientReferrals', false
    );
END;
$$;

REVOKE ALL ON FUNCTION public.can_delete_affiliate(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_delete_affiliate(UUID) TO authenticated;

-- ====================================================================
-- 6. Hardened RPC: delete_affiliate_safely(target_id)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.delete_affiliate_safely(target_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_aff_rec RECORD;
    v_comm_count INT;
    v_payout_count INT;
    v_active_contracts INT;
    v_clicks_deleted INT := 0;
    v_leads_deleted INT := 0;
    v_verified_actor_id UUID;
    v_verified_actor_name TEXT;
    v_audit_id UUID;
BEGIN
    -- 1. Strictly enforce non-null authenticated administrator UUID
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Access Denied: Unauthenticated session.' USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_admin_user() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can execute permanent affiliate deletion.'
            USING ERRCODE = '42501';
    END IF;

    v_verified_actor_id := auth.uid();
    SELECT email INTO v_verified_actor_name FROM public.admin_users WHERE user_id = auth.uid();
    IF v_verified_actor_name IS NULL THEN
        v_verified_actor_name := coalesce(auth.jwt() ->> 'email', auth.uid()::text);
    END IF;

    -- 2. Lock the affiliate row exclusively to prevent concurrent updates
    SELECT id, full_name, email, referral_code
    INTO v_aff_rec
    FROM public.affiliates
    WHERE id = target_id
    FOR UPDATE;

    IF v_aff_rec.id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Affiliate partner record not found.');
    END IF;

    -- 3. Re-verify financial and contractual constraints inside transaction lock
    SELECT COUNT(*) INTO v_comm_count FROM public.affiliate_commissions WHERE affiliate_id = target_id;
    SELECT COUNT(*) INTO v_payout_count FROM public.affiliate_payouts WHERE affiliate_id = target_id;
    SELECT COUNT(*) INTO v_active_contracts FROM public.affiliate_referrals 
        WHERE affiliate_id = target_id AND (client_id IS NOT NULL OR status IN ('Active Client', 'Completed'));

    IF v_comm_count > 0 OR v_payout_count > 0 OR v_active_contracts > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', format('Cannot delete partner %s: protected financial or client records exist (%s commissions, %s payouts, %s active client contracts). Transaction aborted.', 
                            v_aff_rec.full_name, v_comm_count, v_payout_count, v_active_contracts)
        );
    END IF;

    -- 4. Delete permitted transient click records
    WITH del_clicks AS (
        DELETE FROM public.affiliate_clicks WHERE affiliate_id = target_id RETURNING id
    ) SELECT COUNT(*) INTO v_clicks_deleted FROM del_clicks;

    -- 5. Delete permitted unconverted leads
    WITH del_refs AS (
        DELETE FROM public.affiliate_referrals WHERE affiliate_id = target_id RETURNING id
    ) SELECT COUNT(*) INTO v_leads_deleted FROM del_refs;

    -- 6. Mandatory audit log entry BEFORE affiliate deletion
    INSERT INTO public.audit_logs (
        actor_id,
        actor_name,
        actor_role,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        v_verified_actor_id,
        v_verified_actor_name,
        'admin',
        'portal',
        target_id::text,
        'AFFILIATE_PERMANENTLY_DELETED',
        format('Permanently deleted test affiliate partner %s (%s) - verified zero financial records', v_aff_rec.full_name, v_aff_rec.email),
        jsonb_build_object(
            'affiliateId', target_id,
            'email', v_aff_rec.email,
            'referralCode', v_aff_rec.referral_code,
            'clicksDeleted', v_clicks_deleted,
            'leadsDeleted', v_leads_deleted
        )
    ) RETURNING id INTO v_audit_id;

    IF v_audit_id IS NULL THEN
        RAISE EXCEPTION 'Audit logging failed. Permanent deletion aborted.'
            USING ERRCODE = '23502';
    END IF;

    -- 7. Delete the affiliate row
    DELETE FROM public.affiliates WHERE id = target_id;

    RETURN jsonb_build_object(
        'success', true,
        'message', format('Affiliate partner %s (%s) deleted permanently.', v_aff_rec.full_name, v_aff_rec.email)
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM
    );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_affiliate_safely(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_affiliate_safely(UUID) TO authenticated;

-- ====================================================================
-- 7. PostgREST Schema Cache Reload Notification
-- ====================================================================
NOTIFY pgrst, 'reload schema';
