-- ====================================================================
-- AVIO CLOUD — CRM Pipeline Hardening: Stage History & Followups
-- Version: 20261105000001_crm_stage_history_and_followups.sql
-- Description: Creates persistent table for CRM lead stage history
--              audit trails, persistent follow-up tasks, and indexes.
-- ====================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. CRM Lead Stage History Table
CREATE TABLE IF NOT EXISTS public.crm_stage_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES public.management_leads(id) ON DELETE CASCADE,
    previous_stage TEXT,
    new_stage TEXT NOT NULL,
    actor_id TEXT,
    actor_name TEXT NOT NULL DEFAULT 'Administrator',
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_crm_stage_history_lead_id ON public.crm_stage_history(lead_id);
CREATE INDEX IF NOT EXISTS idx_crm_stage_history_created_at ON public.crm_stage_history(created_at DESC);

-- 2. CRM Follow-ups Table
CREATE TABLE IF NOT EXISTS public.crm_followups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID REFERENCES public.management_leads(id) ON DELETE CASCADE,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    lead_name TEXT,
    title TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    notes TEXT,
    completed BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    assigned_admin_name TEXT DEFAULT 'AVIO Operations',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_crm_followups_lead_id ON public.crm_followups(lead_id);
CREATE INDEX IF NOT EXISTS idx_crm_followups_client_id ON public.crm_followups(client_id);
CREATE INDEX IF NOT EXISTS idx_crm_followups_completed_scheduled ON public.crm_followups(completed, scheduled_at);

-- 3. Enable Row Level Security
ALTER TABLE public.crm_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;

-- Service Role Full Access
DROP POLICY IF EXISTS "Service role has full access to crm_stage_history" ON public.crm_stage_history;
CREATE POLICY "Service role has full access to crm_stage_history"
    ON public.crm_stage_history FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

DROP POLICY IF EXISTS "Service role has full access to crm_followups" ON public.crm_followups;
CREATE POLICY "Service role has full access to crm_followups"
    ON public.crm_followups FOR ALL
    USING (auth.jwt() ->> 'role' = 'service_role')
    WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- Admins full access
DROP POLICY IF EXISTS "Admins have full access to crm_stage_history" ON public.crm_stage_history;
CREATE POLICY "Admins have full access to crm_stage_history"
    ON public.crm_stage_history FOR ALL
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

DROP POLICY IF EXISTS "Admins have full access to crm_followups" ON public.crm_followups;
CREATE POLICY "Admins have full access to crm_followups"
    ON public.crm_followups FOR ALL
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

COMMIT;

-- Reload schema cache
NOTIFY pgrst, 'reload schema';
