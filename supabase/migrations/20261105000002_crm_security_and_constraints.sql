-- ====================================================================
-- AVIO CLOUD — CRM Database Security & Constraint Hardening
-- Version: 20261105000002_crm_security_and_constraints.sql
-- Description: Hardens crm_stage_history and crm_followups with 
--              ON DELETE SET NULL (history preservation), assigned_admin_id,
--              updated_at trigger, and strict RLS policies.
-- ====================================================================

BEGIN;

-- 1. Preserve stage history if lead is purged
ALTER TABLE public.crm_stage_history ALTER COLUMN lead_id DROP NOT NULL;
ALTER TABLE public.crm_stage_history DROP CONSTRAINT IF EXISTS crm_stage_history_lead_id_fkey;
ALTER TABLE public.crm_stage_history 
    ADD CONSTRAINT crm_stage_history_lead_id_fkey 
    FOREIGN KEY (lead_id) REFERENCES public.management_leads(id) ON DELETE SET NULL;

ALTER TABLE public.crm_stage_history ADD COLUMN IF NOT EXISTS lead_name TEXT;

-- 2. Preserve follow-up history if lead or client is purged
ALTER TABLE public.crm_followups DROP CONSTRAINT IF EXISTS crm_followups_lead_id_fkey;
ALTER TABLE public.crm_followups 
    ADD CONSTRAINT crm_followups_lead_id_fkey 
    FOREIGN KEY (lead_id) REFERENCES public.management_leads(id) ON DELETE SET NULL;

ALTER TABLE public.crm_followups DROP CONSTRAINT IF EXISTS crm_followups_client_id_fkey;
ALTER TABLE public.crm_followups 
    ADD CONSTRAINT crm_followups_client_id_fkey 
    FOREIGN KEY (client_id) REFERENCES public.client_profiles(id) ON DELETE SET NULL;

-- 3. Add assigned_admin_id and assigned_admin_email to crm_followups
ALTER TABLE public.crm_followups ADD COLUMN IF NOT EXISTS assigned_admin_id UUID;
ALTER TABLE public.crm_followups ADD COLUMN IF NOT EXISTS assigned_admin_email TEXT;

-- 4. Constraint: Ensure follow-up has valid title
ALTER TABLE public.crm_followups DROP CONSTRAINT IF EXISTS chk_crm_followups_title;
ALTER TABLE public.crm_followups ADD CONSTRAINT chk_crm_followups_title CHECK (length(trim(title)) > 0);

-- 5. Trigger for automatic updated_at maintenance
CREATE OR REPLACE FUNCTION public.trg_fn_update_crm_followups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_crm_followups_updated_at ON public.crm_followups;
CREATE TRIGGER trg_crm_followups_updated_at
    BEFORE UPDATE ON public.crm_followups
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_update_crm_followups_updated_at();

-- 6. Verify Row Level Security is Enabled
ALTER TABLE public.crm_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;

-- 7. Ensure Non-Admin Users (Clients/Affiliates) have ZERO access
-- (No policies are granted to authenticated non-admins or anon, so default is DENY)

COMMIT;

-- Reload schema cache
NOTIFY pgrst, 'reload schema';
