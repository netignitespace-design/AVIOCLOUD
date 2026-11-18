-- PM-08: least-privilege public settings projections.
-- Apply only after the production backup and isolated restore gate is passed.
-- PostgreSQL 15+ supports security_invoker views; production is PostgreSQL 17.

ALTER VIEW public.public_affiliate_settings SET (security_invoker = true);
ALTER VIEW public.public_tax_settings SET (security_invoker = true);

-- The views are intentionally public, but only their projected columns are exposed.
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

-- This RPC is not used by the application source. Public tax data is served
-- through the server-side public tax settings endpoint instead.
REVOKE EXECUTE ON FUNCTION public.get_effective_tax_policy(date) FROM anon, authenticated;
