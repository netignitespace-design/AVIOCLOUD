-- AVIO CLOUD — Migration 0016: pin the remaining mutable SECURITY DEFINER search_path.
-- This function uses schema-qualified auth.uid() and public.client_profiles references.
-- No function body, permissions, data, or application behaviour is changed.

ALTER FUNCTION public.is_active_client()
  SET search_path = pg_catalog, public, pg_temp;

-- Post-deployment verification:
-- SELECT p.proname, p.proconfig
-- FROM pg_proc p
-- JOIN pg_namespace n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'public' AND p.proname = 'is_active_client';
