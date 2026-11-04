-- ====================================================================
-- AVIO CLOUD — Live Affiliate Statistics, Safe Permanent Deletion & Realtime Publication
-- Version: 20261103000000_affiliate_live_stats_and_deletion.sql
-- Description: Indexes, aggregation functions, safe deletion routines,
--              RLS deletion policies, and Realtime publications.
-- ====================================================================

-- 1. Ensure archive columns exist on public.affiliates
ALTER TABLE IF EXISTS public.affiliates 
ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- 2. Performance Indexes for Real-Time and Aggregate Dashboard Queries
CREATE INDEX IF NOT EXISTS idx_affiliates_status_archived 
    ON public.affiliates(status, is_archived);

CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_affiliate_status 
    ON public.affiliate_referrals(affiliate_id, status);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_affiliate_status 
    ON public.affiliate_commissions(affiliate_id, status);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_qualifying 
    ON public.affiliate_commissions(status, qualifying_amount_cents);

CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_converted 
    ON public.affiliate_referrals(status, converted_at);

-- ====================================================================
-- 3. Live Dashboard Statistics Function
-- ====================================================================
CREATE OR REPLACE FUNCTION public.get_affiliate_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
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
    -- Only admin accounts may call this function
    IF NOT EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE admin_users.user_id = auth.uid()
           OR admin_users.email = (auth.jwt() ->> 'email')
    ) THEN
        RAISE EXCEPTION 'Access denied: Administrator privileges required';
    END IF;

    -- Affiliates breakdown
    SELECT COUNT(*) INTO v_total_affiliates FROM public.affiliates;
    SELECT COUNT(*) INTO v_active_affiliates FROM public.affiliates WHERE status = 'Approved' AND is_archived = false;
    SELECT COUNT(*) INTO v_pending_applications FROM public.affiliates WHERE status = 'Pending';
    SELECT COUNT(*) INTO v_suspended_affiliates FROM public.affiliates WHERE status = 'Suspended';
    SELECT COUNT(*) INTO v_archived_affiliates FROM public.affiliates WHERE status = 'Archived' OR is_archived = true;

    -- Referrals breakdown
    SELECT COUNT(*) INTO v_total_referrals FROM public.affiliate_referrals;
    SELECT COUNT(*) INTO v_converted_referrals FROM public.affiliate_referrals 
        WHERE status = 'Active Client' OR converted_at IS NOT NULL;

    -- Financial ledger breakdown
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
        FROM public.affiliate_payouts;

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

-- ====================================================================
-- 4. Pre-Flight Deletion Safety Check Function
-- ====================================================================
CREATE OR REPLACE FUNCTION public.can_delete_affiliate(target_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_affiliate_name TEXT;
    v_comm_count INT;
    v_payout_count INT;
    v_active_contracts INT;
    v_total_refs INT;
BEGIN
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

-- ====================================================================
-- 5. Safe Permanent Deletion Function with Test Leads/Clicks Cleanup
-- ====================================================================
CREATE OR REPLACE FUNCTION public.delete_affiliate_safely(
    target_id UUID,
    actor_id UUID DEFAULT NULL,
    actor_name TEXT DEFAULT 'Administrator'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_check jsonb;
    v_email TEXT;
    v_code TEXT;
    v_name TEXT;
    v_clicks_deleted INT;
    v_leads_deleted INT;
BEGIN
    -- Check admin privileges
    IF NOT EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE admin_users.user_id = auth.uid()
           OR admin_users.email = (auth.jwt() ->> 'email')
    ) THEN
        RAISE EXCEPTION 'Access denied: Administrator privileges required';
    END IF;

    v_check := public.can_delete_affiliate(target_id);
    IF NOT (v_check->>'canDelete')::boolean THEN
        RETURN jsonb_build_object('success', false, 'error', v_check->>'reason');
    END IF;

    SELECT full_name, email, referral_code INTO v_name, v_email, v_code 
    FROM public.affiliates WHERE id = target_id;

    -- Cascade unconverted test leads and clicks
    WITH del_clicks AS (
        DELETE FROM public.affiliate_clicks WHERE affiliate_id = target_id RETURNING id
    ) SELECT COUNT(*) INTO v_clicks_deleted FROM del_clicks;

    WITH del_refs AS (
        DELETE FROM public.affiliate_referrals WHERE affiliate_id = target_id RETURNING id
    ) SELECT COUNT(*) INTO v_leads_deleted FROM del_refs;

    -- Permanently delete affiliate record
    DELETE FROM public.affiliates WHERE id = target_id;

    -- Record in audit logs
    INSERT INTO public.audit_logs (
        actor_id, actor_name, actor_role, target_type, target_id, action, description, metadata
    ) VALUES (
        actor_id,
        actor_name,
        'admin',
        'portal',
        target_id::text,
        'AFFILIATE_PERMANENTLY_DELETED',
        format('Permanently deleted affiliate partner %s (%s) - verified zero financial history', v_name, v_email),
        jsonb_build_object('email', v_email, 'referralCode', v_code, 'clicksDeleted', v_clicks_deleted, 'leadsDeleted', v_leads_deleted)
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', format('Affiliate partner %s (%s) deleted permanently.', v_name, v_email)
    );
END;
$$;

-- ====================================================================
-- 6. Row-Level Security: Administrator Permanent Deletion Policies
-- ====================================================================
DROP POLICY IF EXISTS "Admins can delete unlinked affiliates" ON public.affiliates;
CREATE POLICY "Admins can delete unlinked affiliates"
    ON public.affiliates FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

DROP POLICY IF EXISTS "Admins can delete test affiliate clicks" ON public.affiliate_clicks;
CREATE POLICY "Admins can delete test affiliate clicks"
    ON public.affiliate_clicks FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

DROP POLICY IF EXISTS "Admins can delete unlinked affiliate referrals" ON public.affiliate_referrals;
CREATE POLICY "Admins can delete unlinked affiliate referrals"
    ON public.affiliate_referrals FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

-- ====================================================================
-- 7. Realtime Publication Setup
-- ====================================================================
-- Ensure public.affiliates, affiliate_referrals, affiliate_commissions are in publication
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliates;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_referrals;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_commissions;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_payouts;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;
