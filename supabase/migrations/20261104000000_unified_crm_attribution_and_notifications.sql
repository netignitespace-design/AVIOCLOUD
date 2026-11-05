-- ====================================================================
-- AVIO CLOUD — Unified CRM Attribution, Persistence & Notifications
-- Version: 20261104000000_unified_crm_attribution_and_notifications.sql
-- Description: Unifies CRM lead attribution, preserves affiliate referral
--              linkage upon client conversion, establishes persistent
--              Supabase notifications table with strict RLS, and enables
--              realtime event publication for live portal synchronisation.
-- ====================================================================

BEGIN;

-- 1. Ensure required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 2. Enhance public.management_leads with Direct Affiliate Attribution
-- ====================================================================
ALTER TABLE public.management_leads
    ADD COLUMN IF NOT EXISTS affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS referral_code TEXT,
    ADD COLUMN IF NOT EXISTS attribution_locked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'direct';

CREATE INDEX IF NOT EXISTS idx_management_leads_affiliate_id ON public.management_leads(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_management_leads_referral_code ON public.management_leads(referral_code);
CREATE INDEX IF NOT EXISTS idx_management_leads_source ON public.management_leads(source);

-- ====================================================================
-- 3. Enhance public.client_profiles to Preserve Affiliate Identity
-- ====================================================================
ALTER TABLE public.client_profiles
    ADD COLUMN IF NOT EXISTS affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS referral_code TEXT,
    ADD COLUMN IF NOT EXISTS referred_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_client_profiles_affiliate_id ON public.client_profiles(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_client_profiles_referral_code ON public.client_profiles(referral_code);

-- ====================================================================
-- 4. Persistent Supabase Notifications Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('admin', 'client', 'affiliate')),
    type TEXT NOT NULL, -- 'lead', 'invoice', 'payment', 'ticket', 'project', 'commission', 'payout', 'system'
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_client_id ON public.notifications(client_id);
CREATE INDEX IF NOT EXISTS idx_notifications_affiliate_id ON public.notifications(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_notifications_role_read ON public.notifications(role, read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);

-- Enable RLS on notifications
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Service Role Full Access
DROP POLICY IF EXISTS "Service role has full access to notifications" ON public.notifications;
CREATE POLICY "Service role has full access to notifications"
    ON public.notifications FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- Admins can read and manage all notifications
DROP POLICY IF EXISTS "Admins can view and manage all notifications" ON public.notifications;
CREATE POLICY "Admins can view and manage all notifications"
    ON public.notifications FOR ALL
    USING (
        auth.jwt() ->> 'role' = 'service_role' OR
        auth.jwt() -> 'app_metadata' ->> 'role' = 'admin' OR
        EXISTS (
            SELECT 1 FROM public.admin_users 
            WHERE user_id = auth.uid() OR email = lower(trim(auth.jwt() ->> 'email'))
        )
    )
    WITH CHECK (
        auth.jwt() ->> 'role' = 'service_role' OR
        auth.jwt() -> 'app_metadata' ->> 'role' = 'admin' OR
        EXISTS (
            SELECT 1 FROM public.admin_users 
            WHERE user_id = auth.uid() OR email = lower(trim(auth.jwt() ->> 'email'))
        )
    );

-- Clients can view their own notifications
DROP POLICY IF EXISTS "Clients can view own notifications" ON public.notifications;
CREATE POLICY "Clients can view own notifications"
    ON public.notifications FOR SELECT
    USING (
        user_id = auth.uid() OR
        client_id IN (
            SELECT id FROM public.client_profiles WHERE user_id = auth.uid()
        )
    );

-- Clients can mark their own notifications as read
DROP POLICY IF EXISTS "Clients can update own notifications read status" ON public.notifications;
CREATE POLICY "Clients can update own notifications read status"
    ON public.notifications FOR UPDATE
    USING (
        user_id = auth.uid() OR
        client_id IN (
            SELECT id FROM public.client_profiles WHERE user_id = auth.uid()
        )
    )
    WITH CHECK (
        user_id = auth.uid() OR
        client_id IN (
            SELECT id FROM public.client_profiles WHERE user_id = auth.uid()
        )
    );

-- Affiliates can view their own notifications
DROP POLICY IF EXISTS "Affiliates can view own notifications" ON public.notifications;
CREATE POLICY "Affiliates can view own notifications"
    ON public.notifications FOR SELECT
    USING (
        user_id = auth.uid() OR
        affiliate_id IN (
            SELECT id FROM public.affiliates WHERE user_id = auth.uid()
        )
    );

-- Affiliates can mark their own notifications as read
DROP POLICY IF EXISTS "Affiliates can update own notifications read status" ON public.notifications;
CREATE POLICY "Affiliates can update own notifications read status"
    ON public.notifications FOR UPDATE
    USING (
        user_id = auth.uid() OR
        affiliate_id IN (
            SELECT id FROM public.affiliates WHERE user_id = auth.uid()
        )
    )
    WITH CHECK (
        user_id = auth.uid() OR
        affiliate_id IN (
            SELECT id FROM public.affiliates WHERE user_id = auth.uid()
        )
    );

-- ====================================================================
-- 5. Realtime Publication Setup
-- ====================================================================
DO $$
BEGIN
    -- Add tables to supabase_realtime publication if publication exists
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.management_leads;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.client_profiles;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.projects;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliates;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_referrals;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_commissions;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.affiliate_payouts;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN others THEN null;
END $$;

COMMIT;
