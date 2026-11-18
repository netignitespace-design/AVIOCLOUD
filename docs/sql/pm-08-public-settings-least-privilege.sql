-- PM-08: restrict public settings projections to anonymous public reads.
-- Applied to production on 2026-11-18 as migration 20261118034932.
-- Use invoker security so base-table grants and RLS are enforced.
ALTER VIEW public.public_affiliate_settings SET (security_invoker = true);
ALTER VIEW public.public_tax_settings SET (security_invoker = true);

-- These views are public projections. Keep them available to anon only;
-- authenticated application workflows use server-side settings services.
REVOKE SELECT ON public.public_affiliate_settings, public.public_tax_settings FROM authenticated;
GRANT SELECT ON public.public_affiliate_settings, public.public_tax_settings TO anon;

GRANT SELECT (id, programme_enabled, commission_rate, cookie_duration_days)
  ON TABLE public.affiliate_settings TO anon;
GRANT SELECT (id, company_name, support_email, support_phone, default_currency,
              vat_enabled, default_vat_rate_bps, vat_effective_date, vat_registration_number)
  ON TABLE public.company_settings TO anon;

DROP POLICY IF EXISTS "Public read affiliate settings" ON public.affiliate_settings;
CREATE POLICY "Public read affiliate settings"
  ON public.affiliate_settings
  FOR SELECT TO anon
  USING (id = 1);

DROP POLICY IF EXISTS "Public read company tax settings" ON public.company_settings;
CREATE POLICY "Public read company tax settings"
  ON public.company_settings
  FOR SELECT TO anon
  USING (id = 1);

-- Remove inherited PUBLIC execution as well as explicit anon/authenticated grants.
REVOKE ALL ON FUNCTION public.get_effective_tax_policy(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_effective_tax_policy(date) TO service_role;
