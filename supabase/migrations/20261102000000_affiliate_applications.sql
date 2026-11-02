-- ====================================================================
-- AVIO CLOUD — Affiliate Applications Schema & RLS Policies
-- Version: 20261102000000_affiliate_applications.sql
-- Description: Dedicated affiliate_applications table capturing public
--              proposals, auditing status transitions, and isolating
--              pre-review applicant submissions from approved affiliate accounts.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.affiliate_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_name TEXT NOT NULL,
    email TEXT NOT NULL,
    normalized_email TEXT NOT NULL,
    phone TEXT NOT NULL,
    business_name TEXT,
    promotional_platform TEXT NOT NULL,
    promotional_url TEXT,
    audience_size TEXT,
    audience_description TEXT,
    promotion_strategy TEXT,
    preferred_contact_method TEXT NOT NULL DEFAULT 'Email' CHECK (preferred_contact_method IN ('Email', 'WhatsApp', 'Phone')),
    terms_accepted BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    review_notes TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_apps_normalized_email ON public.affiliate_applications(normalized_email);
CREATE INDEX IF NOT EXISTS idx_affiliate_apps_status ON public.affiliate_applications(status);
CREATE INDEX IF NOT EXISTS idx_affiliate_apps_affiliate_id ON public.affiliate_applications(affiliate_id);

-- Enable RLS
ALTER TABLE public.affiliate_applications ENABLE ROW LEVEL SECURITY;

-- 1. Anyone (public anon or authenticated) can submit an affiliate application
CREATE POLICY "Allow public affiliate application submissions"
    ON public.affiliate_applications FOR INSERT
    WITH CHECK (true);

-- 2. Only authenticated administrators can read affiliate applications
CREATE POLICY "Only administrators can view affiliate applications"
    ON public.affiliate_applications FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );

-- 3. Only authenticated administrators can update affiliate applications (review, approve, reject, notes)
CREATE POLICY "Only administrators can update affiliate applications"
    ON public.affiliate_applications FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
               OR admin_users.email = (auth.jwt() ->> 'email')
        )
    );
