-- ====================================================================
-- AVIO CLOUD — Schema Migration 0005: Affiliate Engine & System Governance
-- Canonical Tables: affiliates, affiliate_applications, affiliate_clicks,
--                   affiliate_referrals, affiliate_commissions,
--                   affiliate_payouts, affiliate_settings,
--                   notifications, audit_logs
-- ====================================================================

-- 1. Table: affiliates
CREATE TABLE public.affiliates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    referral_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'Approved' CHECK (status IN ('Pending', 'Approved', 'Suspended', 'Rejected')),
    banking_details JSONB NOT NULL DEFAULT '{}'::jsonb, -- POPIA protected; direct client RLS write blocked
    commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.2000, -- 20% Net
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_affiliates_user_id ON public.affiliates(user_id);
CREATE INDEX idx_affiliates_email ON public.affiliates(email);
CREATE INDEX idx_affiliates_referral_code ON public.affiliates(referral_code);
CREATE INDEX idx_affiliates_status ON public.affiliates(status);

CREATE TRIGGER set_affiliates_updated_at
    BEFORE UPDATE ON public.affiliates
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Table: affiliate_applications
CREATE TABLE public.affiliate_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    promotional_strategy TEXT,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    reviewed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_affiliate_applications_email ON public.affiliate_applications(email);
CREATE INDEX idx_affiliate_applications_status ON public.affiliate_applications(status);

-- 3. Table: affiliate_clicks
CREATE TABLE public.affiliate_clicks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
    referral_code TEXT NOT NULL,
    ip_hash TEXT,
    user_agent TEXT,
    landing_page TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_affiliate_clicks_affiliate_id ON public.affiliate_clicks(affiliate_id);
CREATE INDEX idx_affiliate_clicks_referral_code ON public.affiliate_clicks(referral_code);
CREATE INDEX idx_affiliate_clicks_created_at ON public.affiliate_clicks(created_at DESC);

-- 4. Table: affiliate_referrals
-- Enforces the EXACT 30-day attribution window and conversion locking
CREATE TABLE public.affiliate_referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES public.management_leads(id) ON DELETE SET NULL,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    referred_email TEXT,
    status TEXT NOT NULL DEFAULT 'Referred' CHECK (status IN ('Referred', 'Lead', 'Active Client', 'Inactive')),
    is_locked BOOLEAN NOT NULL DEFAULT false, -- True once qualified enquiry or converted client
    attribution_expires_at TIMESTAMPTZ NOT NULL DEFAULT (timezone('utc'::text, now()) + interval '30 days'),
    converted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_affiliate_referrals_affiliate_id ON public.affiliate_referrals(affiliate_id);
CREATE INDEX idx_affiliate_referrals_lead_id ON public.affiliate_referrals(lead_id);
CREATE INDEX idx_affiliate_referrals_client_id ON public.affiliate_referrals(client_id);
CREATE INDEX idx_affiliate_referrals_email ON public.affiliate_referrals(referred_email);
CREATE INDEX idx_affiliate_referrals_attribution_expires ON public.affiliate_referrals(attribution_expires_at);

CREATE TRIGGER set_affiliate_referrals_updated_at
    BEFORE UPDATE ON public.affiliate_referrals
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 5. Table: affiliate_payouts
CREATE TABLE public.affiliate_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE RESTRICT,
    payout_reference TEXT NOT NULL UNIQUE,
    total_amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
    banking_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_affiliate_payouts_affiliate_id ON public.affiliate_payouts(affiliate_id);
CREATE INDEX idx_affiliate_payouts_reference ON public.affiliate_payouts(payout_reference);
CREATE INDEX idx_affiliate_payouts_status ON public.affiliate_payouts(status);

-- 6. Table: affiliate_commissions
-- Calculates 20% Net Commission: ROUND((gross_collected_cents / 1.15) * 0.20)
CREATE TABLE public.affiliate_commissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID NOT NULL REFERENCES public.affiliates(id) ON DELETE RESTRICT,
    referral_id UUID REFERENCES public.affiliate_referrals(id) ON DELETE SET NULL,
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
    invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    invoice_number TEXT,
    qualifying_amount_cents BIGINT NOT NULL, -- Gross collected payment incl VAT
    vat_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    net_amount_cents BIGINT NOT NULL,        -- Gross / 1.15
    commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.2000, -- 20.00% Net
    commission_amount_cents BIGINT NOT NULL, -- Net * 0.20
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Paid', 'Reversed')),
    payout_id UUID REFERENCES public.affiliate_payouts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_affiliate_payment UNIQUE (affiliate_id, payment_id)
);

CREATE INDEX idx_affiliate_commissions_affiliate_id ON public.affiliate_commissions(affiliate_id);
CREATE INDEX idx_affiliate_commissions_payment_id ON public.affiliate_commissions(payment_id);
CREATE INDEX idx_affiliate_commissions_status ON public.affiliate_commissions(status);
CREATE INDEX idx_affiliate_commissions_payout_id ON public.affiliate_commissions(payout_id);

CREATE TRIGGER set_affiliate_commissions_updated_at
    BEFORE UPDATE ON public.affiliate_commissions
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 7. Table: affiliate_settings
CREATE TABLE public.affiliate_settings (
    id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    programme_enabled BOOLEAN NOT NULL DEFAULT true,
    commission_rate NUMERIC(5,4) NOT NULL DEFAULT 0.2000, -- 20%
    cookie_duration_days INT NOT NULL DEFAULT 30,          -- Exactly 30 days
    min_payout_cents BIGINT NOT NULL DEFAULT 100000,       -- R1,000.00
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.affiliate_settings (
    id, programme_enabled, commission_rate, cookie_duration_days, min_payout_cents
) VALUES (
    1, true, 0.2000, 30, 100000
)
ON CONFLICT (id) DO UPDATE SET
    commission_rate = 0.2000,
    cookie_duration_days = 30,
    min_payout_cents = 100000;

-- 8. Table: notifications
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('admin', 'client', 'affiliate')),
    type TEXT NOT NULL DEFAULT 'system',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_client_id ON public.notifications(client_id);
CREATE INDEX idx_notifications_affiliate_id ON public.notifications(affiliate_id);
CREATE INDEX idx_notifications_role_read ON public.notifications(role, is_read);
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);

-- 9. Table: audit_logs (Strictly Append-Only)
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL DEFAULT 'system',
    category TEXT NOT NULL DEFAULT 'system' CHECK (category IN ('security', 'financial', 'crm', 'system', 'affiliate')),
    target_type TEXT NOT NULL,
    target_id TEXT,
    action TEXT NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX idx_audit_logs_category ON public.audit_logs(category);
CREATE INDEX idx_audit_logs_target ON public.audit_logs(target_type, target_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
