-- ====================================================================
-- AVIO CLOUD — Affiliate Programme Architecture & Persistence Schema
-- Version: 20261101000000_affiliate_programme.sql
-- Description: Database tables, constraints, foreign keys, and RLS policies
--              for affiliates, applications, clicks, attribution,
--              commissions, and manual EFT payouts.
-- ====================================================================

-- 1. Ensure required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 2. Affiliates Table (Approved Partners & Active Referral Accounts)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    normalized_email TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'South Africa',
    promotional_platform TEXT NOT NULL,
    promotional_url TEXT,
    audience_size TEXT,
    audience_description TEXT,
    promotion_strategy TEXT,
    referral_code TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Suspended')),
    review_notes TEXT,
    payout_bank_name TEXT,
    payout_account_holder TEXT,
    payout_account_number TEXT,
    payout_branch_code TEXT,
    payout_account_type TEXT DEFAULT 'Cheque / Current',
    approved_at TIMESTAMPTZ,
    approved_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_affiliates_normalized_email UNIQUE (normalized_email)
);

CREATE INDEX IF NOT EXISTS idx_affiliates_referral_code ON public.affiliates(referral_code);
CREATE INDEX IF NOT EXISTS idx_affiliates_status ON public.affiliates(status);
CREATE INDEX IF NOT EXISTS idx_affiliates_user_id ON public.affiliates(user_id);

-- ====================================================================
-- 3. Affiliate Clicks Table (Attribution & Click Analytics)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_clicks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
    referral_code TEXT NOT NULL,
    landing_page TEXT NOT NULL DEFAULT '/',
    session_ref TEXT,
    ip_hash TEXT,
    attribution_expiry TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_affiliate_id ON public.affiliate_clicks(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_created_at ON public.affiliate_clicks(created_at);

-- ====================================================================
-- 4. Affiliate Referrals Table (Locked Attribution & Pipeline)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
    referral_code TEXT NOT NULL,
    lead_id TEXT,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    lead_name TEXT,
    lead_email TEXT,
    service_requested TEXT,
    status TEXT NOT NULL DEFAULT 'Lead' CHECK (status IN ('Lead', 'In Discussion', 'Active Client', 'Completed', 'Cancelled')),
    referred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    converted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_affiliate_referrals_lead UNIQUE (affiliate_id, lead_id)
);

CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_affiliate_id ON public.affiliate_referrals(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_client_id ON public.affiliate_referrals(client_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_lead_id ON public.affiliate_referrals(lead_id);

-- ====================================================================
-- 5. Affiliate Payouts Table (Manual EFT Records)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE RESTRICT,
    payout_reference TEXT NOT NULL UNIQUE,
    amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    payout_method TEXT NOT NULL DEFAULT 'EFT',
    payout_status TEXT NOT NULL DEFAULT 'Completed' CHECK (payout_status IN ('Pending', 'Completed', 'Failed')),
    bank_reference TEXT NOT NULL,
    bank_name TEXT NOT NULL,
    account_number_masked TEXT NOT NULL,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    processed_by TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_payouts_affiliate_id ON public.affiliate_payouts(affiliate_id);

-- ====================================================================
-- 6. Affiliate Commissions Table (Financial Calculations & Status)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_commissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
    referral_id UUID REFERENCES public.affiliate_referrals(id) ON DELETE SET NULL,
    payment_id TEXT NOT NULL,
    invoice_id TEXT NOT NULL,
    invoice_number TEXT,
    qualifying_amount_cents BIGINT NOT NULL,
    commission_rate NUMERIC(4,2) NOT NULL DEFAULT 0.20,
    commission_amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Paid', 'Reversed', 'Disputed')),
    dispute_reason TEXT,
    approved_at TIMESTAMPTZ,
    approved_by TEXT,
    payout_id UUID REFERENCES public.affiliate_payouts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_affiliate_commissions_payment UNIQUE (affiliate_id, payment_id)
);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_affiliate_id ON public.affiliate_commissions(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_status ON public.affiliate_commissions(status);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_payout_id ON public.affiliate_commissions(payout_id);

-- ====================================================================
-- 7. Affiliate Settings Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.affiliate_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    commission_rate NUMERIC(4,2) NOT NULL DEFAULT 0.20,
    attribution_window_days INT NOT NULL DEFAULT 30,
    programme_enabled BOOLEAN NOT NULL DEFAULT true,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Seed default settings if empty
INSERT INTO public.affiliate_settings (commission_rate, attribution_window_days, programme_enabled)
SELECT 0.20, 30, true
WHERE NOT EXISTS (SELECT 1 FROM public.affiliate_settings);

-- ====================================================================
-- 8. Row-Level Security (RLS) Configuration
-- ====================================================================
ALTER TABLE public.affiliates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_settings ENABLE ROW LEVEL SECURITY;

-- Service role bypasses all RLS automatically.
-- For authenticated affiliates viewing their own data:
CREATE POLICY "Affiliates can view own profile"
    ON public.affiliates FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Affiliates can update own payout details"
    ON public.affiliates FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Affiliates can view own referrals"
    ON public.affiliate_referrals FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.affiliates 
        WHERE affiliates.id = affiliate_referrals.affiliate_id 
          AND affiliates.user_id = auth.uid()
    ));

CREATE POLICY "Affiliates can view own commissions"
    ON public.affiliate_commissions FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.affiliates 
        WHERE affiliates.id = affiliate_commissions.affiliate_id 
          AND affiliates.user_id = auth.uid()
    ));

CREATE POLICY "Affiliates can view own payouts"
    ON public.affiliate_payouts FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.affiliates 
        WHERE affiliates.id = affiliate_payouts.affiliate_id 
          AND affiliates.user_id = auth.uid()
    ));
