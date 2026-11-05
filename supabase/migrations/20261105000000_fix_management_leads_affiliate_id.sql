-- ====================================================================
-- AVIO CLOUD — Production Schema Fix: management_leads affiliate_id
-- Version: 20261105000000_fix_management_leads_affiliate_id.sql
-- Description: Ensures management_leads table has affiliate_id, referral_code,
--              attribution_locked_at, source, and lead_type columns.
--              Refreshes PostgREST schema cache to ensure API routes operate.
-- ====================================================================

BEGIN;

-- 1. Ensure required extensions exist
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Ensure public.affiliates table exists with UUID primary key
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Safely add missing columns to public.management_leads
ALTER TABLE public.management_leads
    ADD COLUMN IF NOT EXISTS affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS referral_code TEXT,
    ADD COLUMN IF NOT EXISTS attribution_locked_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'direct',
    ADD COLUMN IF NOT EXISTS lead_type TEXT DEFAULT 'management';

-- 4. Create indexes for high-performance attribution queries
CREATE INDEX IF NOT EXISTS idx_management_leads_affiliate_id ON public.management_leads(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_management_leads_referral_code ON public.management_leads(referral_code);
CREATE INDEX IF NOT EXISTS idx_management_leads_source ON public.management_leads(source);

COMMIT;

-- 5. Notify PostgREST schema cache to reload
NOTIFY pgrst, 'reload schema';
