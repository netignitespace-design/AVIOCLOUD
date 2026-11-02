-- ====================================================================
-- AVIO CLOUD — Affiliate Programme Stage 2 RLS Policies & Hardening
-- Version: 20261102000001_affiliate_stage2_policies.sql
-- Description: Financial security policies, administrator-only write guards
--              for commissions and manual EFT payouts, and strict tenant
--              data isolation for affiliate dashboards.
-- ====================================================================

-- 1. Ensure RLS is active on all financial affiliate tables
ALTER TABLE IF EXISTS public.affiliate_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.affiliate_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.affiliate_settings ENABLE ROW LEVEL SECURITY;

-- 2. Administrator Full Control Policies
-- Admins can view, insert, update, and manage all commissions, payouts, and settings
CREATE POLICY "Admins have full access to affiliate commissions"
    ON public.affiliate_commissions FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

CREATE POLICY "Admins have full access to affiliate payouts"
    ON public.affiliate_payouts FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

CREATE POLICY "Admins have full access to affiliate settings"
    ON public.affiliate_settings FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

-- 3. Read-Only Affiliate Access for Authenticated Partners
-- Affiliates can SELECT their own commissions (read-only; no client-side modification)
CREATE POLICY "Affiliates can select their own commissions"
    ON public.affiliate_commissions FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.affiliates
            WHERE affiliates.id = affiliate_commissions.affiliate_id
              AND (
                  affiliates.user_id = auth.uid()
                  OR affiliates.normalized_email = lower(auth.jwt() ->> 'email')
              )
        )
    );

-- Affiliates can SELECT their own payouts (read-only; no client-side payout creation)
CREATE POLICY "Affiliates can select their own payouts"
    ON public.affiliate_payouts FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.affiliates
            WHERE affiliates.id = affiliate_payouts.affiliate_id
              AND (
                  affiliates.user_id = auth.uid()
                  OR affiliates.normalized_email = lower(auth.jwt() ->> 'email')
              )
        )
    );

-- Affiliates can view public affiliate settings (commission rate and attribution window)
CREATE POLICY "Affiliates can view active affiliate settings"
    ON public.affiliate_settings FOR SELECT
    USING (programme_enabled = true);
