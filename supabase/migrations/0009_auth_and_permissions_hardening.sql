-- ====================================================================
-- AVIO CLOUD — Migration 0009: Permissions Hardening & Admin Linkage
-- Revokes default excessive table-level grants from anon and public,
-- establishes least-privilege table grants, and authoritatively links
-- the administrator account (kay@aviocloud.space) in public.admin_users.
-- ====================================================================

BEGIN;

-- 1. Revoke default excessive table privileges from public and anon roles
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, public;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, public;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon, public;

-- Revoke default table privileges from authenticated role (will re-grant selectively below)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated;

-- 2. Grant schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 3. Anonymous & Public permissions (Strictly public lead submission, packages, and direct checkout)
GRANT SELECT, INSERT ON public.management_leads TO anon, authenticated;
GRANT SELECT ON public.service_packages TO anon, authenticated;
GRANT SELECT, INSERT ON public.affiliate_applications TO anon, authenticated;
GRANT SELECT, INSERT ON public.affiliate_clicks TO anon, authenticated;
GRANT SELECT, INSERT ON public.direct_orders TO anon, authenticated;
GRANT SELECT ON public.checkout_sessions TO anon, authenticated;
GRANT SELECT ON public.client_invitations TO anon, authenticated;
GRANT SELECT ON public.affiliate_settings TO anon, authenticated;

-- 4. Authenticated client & affiliate selective permissions (Row-Level Security enforced)
GRANT SELECT, UPDATE ON public.client_profiles TO authenticated;
GRANT SELECT ON public.management_services TO authenticated;
GRANT SELECT ON public.projects TO authenticated;
GRANT SELECT, UPDATE ON public.project_deliverables TO authenticated;
GRANT SELECT ON public.invoices TO authenticated;
GRANT SELECT ON public.invoice_items TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.ticket_messages TO authenticated;
GRANT SELECT, UPDATE ON public.affiliates TO authenticated;
GRANT SELECT ON public.affiliate_referrals TO authenticated;
GRANT SELECT ON public.affiliate_commissions TO authenticated;
GRANT SELECT ON public.affiliate_payouts TO authenticated;
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT ON public.admin_users TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_followups TO authenticated;

-- 5. Service Role retains full administrative backend privileges
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

-- 6. Authoritatively Provision kay@aviocloud.space in public.admin_users
-- Links to verified Supabase Auth UUID: 9885c44e-b700-4564-8e5f-94d65f0a18ae
INSERT INTO public.admin_users (
    user_id,
    email,
    full_name,
    role,
    is_active,
    created_at,
    updated_at
) VALUES (
    '9885c44e-b700-4564-8e5f-94d65f0a18ae'::uuid,
    'kay@aviocloud.space',
    'AVIO Cloud Operations',
    'super_admin',
    true,
    timezone('utc'::text, now()),
    timezone('utc'::text, now())
)
ON CONFLICT (email) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    role = 'super_admin',
    is_active = true,
    updated_at = timezone('utc'::text, now());

COMMIT;
