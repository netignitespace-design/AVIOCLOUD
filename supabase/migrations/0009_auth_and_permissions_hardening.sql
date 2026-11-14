-- ====================================================================
-- AVIO CLOUD — Migration 0009: Permissions Hardening & Admin Linkage
-- Finalised after Phase 1.1 schema (0001–0008), RLS, routine, and app review.
--
-- IMPORTANT: DO NOT EXECUTE AUTOMATICALLY. Review before applying manually.
-- ====================================================================

BEGIN;

-- ====================================================================
-- 1. Revoke All Baseline Privileges Across Public Schema
-- ====================================================================
-- Revoke existing table, sequence, and routine privileges from PUBLIC, anon, AND authenticated
-- before restoring a minimal, audited least-privilege allowlist below.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- ====================================================================
-- 2. Lock Down Default Privileges for Future Objects (Role-Specific)
-- ====================================================================
-- NOTE: In PostgreSQL, `ALTER DEFAULT PRIVILEGES` applies ONLY to future objects
-- created by the specified role (or the executing role if `FOR ROLE` is omitted).
-- In Supabase, schema migrations typically run as `postgres` (SQL Editor / CLI)
-- or `supabase_admin` (platform tooling). Apply role-specific defaults for both
-- when present, as well as the current executing role.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;

DO $$
DECLARE
    v_creator_role TEXT;
BEGIN
    FOREACH v_creator_role IN ARRAY ARRAY['postgres', 'supabase_admin']
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_creator_role) THEN
            IF pg_has_role(current_user, v_creator_role, 'MEMBER') THEN
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated', v_creator_role);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated', v_creator_role);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated', v_creator_role);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT ALL ON TABLES TO service_role', v_creator_role);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role', v_creator_role);
                EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role', v_creator_role);
            ELSE
                RAISE NOTICE 'Skipping role-scoped ALTER DEFAULT PRIVILEGES for %: executing role % is not a member.', v_creator_role, current_user;
            END IF;
        END IF;
    END LOOP;
END;
$$;

-- ====================================================================
-- 3. Harden Function Search Paths & Minimal Authenticated Allowlist
-- ====================================================================
-- Pin explicit search_path on all public functions defined in migrations 0001–0008.
ALTER FUNCTION public.is_admin() SET search_path = public, pg_temp;
ALTER FUNCTION public.get_current_client_id() SET search_path = public, pg_temp;
ALTER FUNCTION public.get_current_affiliate_id() SET search_path = public, pg_temp;
ALTER FUNCTION public.handle_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.record_crm_stage_history() SET search_path = public, pg_temp;
ALTER FUNCTION public.reconcile_invoice_on_payment() SET search_path = public, pg_temp;

-- Safely pin search_path on optional auxiliary admin RPCs if present in live DB
DO $$
DECLARE
    v_sig TEXT;
BEGIN
    FOR v_sig IN
        SELECT p.oid::regprocedure::text
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'delete_affiliate_safely'
    LOOP
        EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', v_sig);
    END LOOP;
END;
$$;

-- RLS helper allowlist ONLY for `authenticated`:
--   - is_admin(), get_current_client_id(), get_current_affiliate_id() are evaluated
--     inside authenticated RLS policies across portal tables.
--   - Trigger functions (handle_updated_at, record_crm_stage_history,
--     reconcile_invoice_on_payment) do NOT require EXECUTE grants for DML callers
--     in PostgreSQL and remain restricted to service_role / owner.
--   - Admin RPCs (e.g. delete_affiliate_safely) are called exclusively via backend
--     service_role and remain revoked from PUBLIC, anon, and authenticated.
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_client_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_affiliate_id() TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.handle_updated_at() TO service_role;
GRANT EXECUTE ON FUNCTION public.record_crm_stage_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_invoice_on_payment() TO service_role;

-- ====================================================================
-- 4. Tighten Overly Permissive 0006 RLS Policies on Sensitive Tables
-- ====================================================================

-- A. checkout_sessions: Remove USING (true) public SELECT policy from 0006
DROP POLICY IF EXISTS "Public view checkout session by reference" ON public.checkout_sessions;
DROP POLICY IF EXISTS "Clients view own checkout sessions" ON public.checkout_sessions;

CREATE POLICY "Clients view own checkout sessions"
    ON public.checkout_sessions FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

-- B. client_invitations: Remove public invitation token enumeration policy from 0006
--    Token verification is handled strictly via backend service_role (/api/portal/auth/invitation/:token)
DROP POLICY IF EXISTS "Public can view valid invitation by token" ON public.client_invitations;

-- C. management_leads: Remove unrestricted anon INSERT policy from 0006
--    Public enquiry submission runs through Express (/api/management-leads, /api/design-leads, /api/contact)
--    using rate limiting, validation, and service_role.
DROP POLICY IF EXISTS "Public can submit enquiries into management_leads" ON public.management_leads;

-- D. direct_orders: Remove unrestricted anon INSERT policy from 0006
--    Public direct checkout runs through Express (/api/services/checkout-direct) using service_role.
DROP POLICY IF EXISTS "Public submit direct orders" ON public.direct_orders;

-- E. affiliate_applications & affiliate_clicks: Remove unrestricted anon INSERT policies from 0006
--    Both workflows are handled by validated Express endpoints (/api/affiliates/apply, /api/affiliates/track-click).
DROP POLICY IF EXISTS "Public submit affiliate applications" ON public.affiliate_applications;
DROP POLICY IF EXISTS "Public record affiliate clicks" ON public.affiliate_clicks;

-- F. affiliate_settings: Replace unrestricted anon SELECT with admin-only base table access
--    plus a narrow public view exposing ONLY non-sensitive programme terms.
DROP POLICY IF EXISTS "Anyone view active affiliate settings" ON public.affiliate_settings;
DROP POLICY IF EXISTS "Admins view affiliate settings" ON public.affiliate_settings;

CREATE POLICY "Admins view affiliate settings"
    ON public.affiliate_settings FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- Intentional security-definer-style (default security_invoker = false) view:
--   - Base table `public.affiliate_settings` blocks all anon access and restricts authenticated SELECT to is_admin().
--   - Executing under the view owner's privileges allows `anon` and `authenticated` read-only access
--     strictly to the 3 public non-sensitive programme columns for `id = 1`, while hiding `min_payout_cents`,
--     `updated_at`, and preventing any mutations or banking/internal configuration exposure.
CREATE OR REPLACE VIEW public.public_affiliate_settings AS
SELECT
    programme_enabled,
    commission_rate,
    cookie_duration_days
FROM public.affiliate_settings
WHERE id = 1;

REVOKE ALL ON public.public_affiliate_settings FROM PUBLIC, anon, authenticated;

-- G. project_deliverables: Prevent clients from spoofing another user's identity in `approved_by`
--    or setting arbitrary statuses during direct deliverable approval/feedback updates.
DROP POLICY IF EXISTS "Clients submit feedback on project_deliverables" ON public.project_deliverables;

CREATE POLICY "Clients submit feedback on project_deliverables"
    ON public.project_deliverables FOR UPDATE
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_deliverables.project_id
        AND p.client_id = public.get_current_client_id()
    ))
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.projects p
            WHERE p.id = project_deliverables.project_id
            AND p.client_id = public.get_current_client_id()
        )
        AND status IN ('approved', 'revisions_requested')
        AND (approved_by IS NULL OR approved_by = auth.uid())
    );

-- H. ticket_messages: Prevent clients from spoofing sender_role='admin' or another sender_id on INSERT
DROP POLICY IF EXISTS "Users insert ticket messages" ON public.ticket_messages;

CREATE POLICY "Users insert ticket messages"
    ON public.ticket_messages FOR INSERT
    TO authenticated
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.support_tickets t
        WHERE t.id = ticket_messages.ticket_id
        AND (
            public.is_admin()
            OR (
                t.client_id = public.get_current_client_id()
                AND sender_role = 'client'
                AND (sender_id IS NULL OR sender_id = auth.uid())
            )
        )
    ));

-- I. Preserve 0008 lockdown on internal crm_followups
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage crm_followups" ON public.crm_followups;
CREATE POLICY "Admins manage crm_followups"
    ON public.crm_followups FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- J. Account for preserved auxiliary tables (portal_invitations, service_agreements)
--    without dropping them: keep RLS enabled if present and zero anon/authenticated grants.
DO $$
BEGIN
    IF to_regclass('public.portal_invitations') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.portal_invitations ENABLE ROW LEVEL SECURITY';
    END IF;
    IF to_regclass('public.service_agreements') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.service_agreements ENABLE ROW LEVEL SECURITY';
    END IF;
END;
$$;

-- ====================================================================
-- 5. Least-Privilege Grants: Anonymous / Public Role
-- ====================================================================
-- Only genuinely public catalogue & non-sensitive affiliate programme terms are readable by anon.
-- Sensitive tables (checkout_sessions, client_invitations, management_leads, direct_orders,
-- affiliate_applications, affiliate_clicks, affiliate_settings) have ZERO anon privileges.
GRANT SELECT ON public.service_packages TO anon, authenticated;
GRANT SELECT ON public.public_affiliate_settings TO anon, authenticated;

-- ====================================================================
-- 6. Least-Privilege Grants: Authenticated Role (RLS + Column-Scoped)
-- ====================================================================
-- Identity & Admin Tables
GRANT SELECT ON public.admin_users TO authenticated;
GRANT SELECT ON public.client_profiles TO authenticated;
GRANT UPDATE (business_name, contact_name, phone, vat_number, billing_address)
    ON public.client_profiles TO authenticated;

-- Client Portal Tables (RLS scoped to get_current_client_id() or is_admin())
GRANT SELECT ON public.management_services TO authenticated;
GRANT SELECT ON public.projects TO authenticated;
GRANT SELECT ON public.project_deliverables TO authenticated;
GRANT UPDATE (status, feedback, approved_at, approved_by)
    ON public.project_deliverables TO authenticated;
GRANT SELECT ON public.invoices TO authenticated;
GRANT SELECT ON public.invoice_items TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT ON public.direct_orders TO authenticated;
GRANT SELECT ON public.checkout_sessions TO authenticated;
GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.ticket_messages TO authenticated;

-- Affiliate Portal Tables (RLS scoped to user_id = auth.uid() / get_current_affiliate_id() or is_admin())
-- Note: banking_details, status, commission_rate, referral_code, user_id are excluded from client UPDATE
GRANT SELECT ON public.affiliates TO authenticated;
GRANT UPDATE (full_name, phone) ON public.affiliates TO authenticated;
GRANT SELECT ON public.affiliate_referrals TO authenticated;
GRANT SELECT ON public.affiliate_commissions TO authenticated;
GRANT SELECT ON public.affiliate_payouts TO authenticated;

-- Notifications (RLS scoped to user_id / client_id / affiliate_id / is_admin(); column-scoped UPDATE)
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

-- Admin-Only Governance Tables (strictly gated by public.is_admin() RLS policies)
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT SELECT ON public.crm_stage_history TO authenticated;
GRANT SELECT ON public.management_leads TO authenticated;
GRANT SELECT ON public.client_invitations TO authenticated;
GRANT SELECT ON public.affiliate_applications TO authenticated;
GRANT SELECT ON public.affiliate_clicks TO authenticated;
GRANT SELECT ON public.affiliate_settings TO authenticated;

-- Explicitly kept backend-only (service_role only, ZERO anon/authenticated privileges per 0008/0006):
--   public.crm_followups
--   public.webhook_events
--   public.portal_invitations (preserved auxiliary table, never dropped)
--   public.service_agreements (preserved auxiliary table, never dropped)

-- ====================================================================
-- 7. Backend Service Role Full Administrative Privileges
-- ====================================================================
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
GRANT ALL ON public.public_affiliate_settings TO service_role;

-- ====================================================================
-- 8. Safe, Idempotent Admin Provisioning for kay@aviocloud.space
--    Resolves existing auth.users account by normalized email (no hardcoded UUID)
--    and fails clearly if the account is missing, ambiguous, or conflicted.
-- ====================================================================
DO $$
DECLARE
    v_target_email      CONSTANT TEXT := 'kay@aviocloud.space';
    v_auth_match_count  INT := 0;
    v_target_user_id    UUID;
    v_admin_email_count INT := 0;
    v_existing_by_email RECORD;
    v_existing_by_uid   RECORD;
BEGIN
    -- Resolve auth.users account dynamically by email
    SELECT COUNT(*)
    INTO v_auth_match_count
    FROM auth.users
    WHERE lower(btrim(email)) = v_target_email;

    IF v_auth_match_count = 0 THEN
        RAISE EXCEPTION 'Admin provisioning aborted: no auth.users record exists for email %.', v_target_email;
    END IF;

    IF v_auth_match_count > 1 THEN
        RAISE EXCEPTION 'Admin provisioning aborted: % auth.users records match email % (ambiguous account).',
            v_auth_match_count, v_target_email;
    END IF;

    SELECT id
    INTO STRICT v_target_user_id
    FROM auth.users
    WHERE lower(btrim(email)) = v_target_email;

    -- Inspect existing admin_users matches on normalized email and user_id
    SELECT COUNT(*)
    INTO v_admin_email_count
    FROM public.admin_users
    WHERE lower(btrim(email)) = v_target_email;

    IF v_admin_email_count > 1 THEN
        RAISE EXCEPTION 'Admin provisioning aborted: % admin_users records match email % (ambiguous admin record).',
            v_admin_email_count, v_target_email;
    END IF;

    SELECT id, user_id, email INTO v_existing_by_email
    FROM public.admin_users
    WHERE lower(btrim(email)) = v_target_email
    LIMIT 1;

    SELECT id, user_id, email INTO v_existing_by_uid
    FROM public.admin_users
    WHERE user_id = v_target_user_id
    LIMIT 1;

    -- Prevent silent reassignment or unique key collision across different accounts
    IF v_existing_by_uid.id IS NOT NULL AND lower(btrim(v_existing_by_uid.email)) <> v_target_email THEN
        RAISE EXCEPTION 'Conflict: admin_users already binds user_id % to a different email (%).',
            v_target_user_id, v_existing_by_uid.email;
    END IF;

    IF v_existing_by_email.id IS NOT NULL
       AND v_existing_by_email.user_id IS NOT NULL
       AND v_existing_by_email.user_id <> v_target_user_id THEN
        RAISE EXCEPTION 'Conflict: admin_users email % is already linked to a different user_id (% vs resolved %). Refusing silent reassignment.',
            v_target_email, v_existing_by_email.user_id, v_target_user_id;
    END IF;

    IF v_existing_by_email.id IS NOT NULL THEN
        UPDATE public.admin_users
        SET
            user_id    = COALESCE(user_id, v_target_user_id),
            email      = v_target_email,
            role       = 'super_admin',
            is_active  = true,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_existing_by_email.id
          AND (user_id IS NULL OR user_id = v_target_user_id);
    ELSE
        INSERT INTO public.admin_users (
            user_id,
            email,
            full_name,
            role,
            is_active,
            created_at,
            updated_at
        ) VALUES (
            v_target_user_id,
            v_target_email,
            'AVIO Cloud Operations',
            'super_admin',
            true,
            timezone('utc'::text, now()),
            timezone('utc'::text, now())
        );
    END IF;

    RAISE NOTICE 'Verified super_admin provisioning for % linked to auth.users id %.', v_target_email, v_target_user_id;
END;
$$;

COMMIT;
