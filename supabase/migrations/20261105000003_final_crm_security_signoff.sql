-- ====================================================================
-- AVIO CLOUD — Final CRM Security, Integrity & Concurrency Sign-Off
-- Version: 20261105000003_final_crm_security_signoff.sql
-- Description: Creates BEFORE DELETE trigger to preserve lead/client names 
--              in history, unique index on client_profiles(email), 
--              and exclusive follow-up target constraints.
-- ====================================================================

BEGIN;

-- 1. Unique index on client_profiles(lower(trim(email))) for concurrency protection
CREATE UNIQUE INDEX IF NOT EXISTS idx_client_profiles_email_lower 
    ON public.client_profiles(lower(trim(email)));

-- 2. BEFORE DELETE Trigger on management_leads to preserve lead_name in crm_stage_history & crm_followups
CREATE OR REPLACE FUNCTION public.trg_fn_preserve_lead_context_before_delete()
RETURNS TRIGGER AS $$
BEGIN
    -- Populate lead_name in crm_stage_history prior to FK set null
    UPDATE public.crm_stage_history 
    SET lead_name = COALESCE(OLD.business_name, OLD.full_name)
    WHERE lead_id = OLD.id AND (lead_name IS NULL OR lead_name = '');

    -- Populate lead_name in crm_followups prior to FK set null
    UPDATE public.crm_followups 
    SET lead_name = COALESCE(OLD.business_name, OLD.full_name)
    WHERE lead_id = OLD.id AND (lead_name IS NULL OR lead_name = '');

    RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_preserve_lead_context_before_delete ON public.management_leads;
CREATE TRIGGER trg_preserve_lead_context_before_delete
    BEFORE DELETE ON public.management_leads
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_fn_preserve_lead_context_before_delete();

-- 3. Exclusive Follow-up Relationship Constraint
-- A follow-up cannot belong to BOTH lead AND client.
-- A follow-up must have a lead_id, client_id, or preserved lead_name.
ALTER TABLE public.crm_followups DROP CONSTRAINT IF EXISTS chk_crm_followups_exclusive_target;
ALTER TABLE public.crm_followups ADD CONSTRAINT chk_crm_followups_exclusive_target CHECK (
    NOT (lead_id IS NOT NULL AND client_id IS NOT NULL) AND
    (lead_id IS NOT NULL OR client_id IS NOT NULL OR lead_name IS NOT NULL)
);

-- 4. Prevent Non-Admin Modifications to Stage History Audit Trail
DROP POLICY IF EXISTS "Stage history is append-only for admins" ON public.crm_stage_history;
CREATE POLICY "Stage history is append-only for admins"
    ON public.crm_stage_history
    FOR INSERT
    TO authenticated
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
