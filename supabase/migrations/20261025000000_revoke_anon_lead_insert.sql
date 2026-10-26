-- ====================================================================
-- AVIO CLOUD — Revoke Anonymous Direct Lead Insertion Migration
-- Version: 20261025000000_revoke_anon_lead_insert.sql
-- Description: Revokes public anonymous INSERT privileges on public.management_leads
--              and drops the unrestricted RLS policy to prevent direct database
--              pollution via the public Supabase REST API.
--              All legitimate public submissions are routed through the trusted
--              Express backend API (/api/contact, /api/design-leads, /api/management-leads)
--              which validates payloads, enforces honeypots, applies rate limits,
--              and writes using the privileged service_role key.
-- ====================================================================

-- 1. Revoke direct INSERT privileges from anon role on public.management_leads
REVOKE INSERT ON public.management_leads FROM anon;

-- 2. Drop the overly permissive public insert policy
DROP POLICY IF EXISTS "Public can submit management leads" ON public.management_leads;

-- 3. Ensure administrators retain explicit insert and management access
DO $$ BEGIN
    DROP POLICY IF EXISTS "Admins can insert management leads" ON public.management_leads;
EXCEPTION WHEN undefined_object THEN null;
END $$;

CREATE POLICY "Admins can insert management leads"
    ON public.management_leads
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

-- 4. Verify RLS is enabled on management_leads
ALTER TABLE public.management_leads ENABLE ROW LEVEL SECURITY;

-- ====================================================================
-- ROLLBACK INSTRUCTIONS (Emergency revert if required):
--
-- GRANT INSERT ON public.management_leads TO anon;
-- CREATE POLICY "Public can submit management leads"
--     ON public.management_leads
--     FOR INSERT
--     TO anon, authenticated
--     WITH CHECK (true);
-- ====================================================================
