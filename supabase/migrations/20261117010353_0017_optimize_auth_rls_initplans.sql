-- Reconciled source filename for existing production migration 20261117010353 (0017_optimize_auth_rls_initplans).
-- This file records an already-applied migration; do not replay it against production.
-- AVIO CLOUD — Migration 0017: cache auth.uid() per statement in RLS policies.
-- Supabase performance advisor identified ten policies that evaluate auth.uid()
-- once per candidate row. Wrapping it in a scalar SELECT allows PostgreSQL to
-- evaluate it as an initplan while preserving the original policy predicates.
-- No roles, grants, table data, or access conditions are changed.

BEGIN;

DROP POLICY IF EXISTS "Admins can view admin_users" ON public.admin_users;
CREATE POLICY "Admins can view admin_users"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (public.is_admin() OR user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Super admins can manage admin_users" ON public.admin_users;
CREATE POLICY "Super admins can manage admin_users"
  ON public.admin_users FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admin_users AS admin_users_1
      WHERE admin_users_1.user_id = (SELECT auth.uid())
        AND admin_users_1.role = 'super_admin'
        AND admin_users_1.is_active = true
    )
  );

DROP POLICY IF EXISTS "Affiliates view own record" ON public.affiliates;
CREATE POLICY "Affiliates view own record"
  ON public.affiliates FOR SELECT
  TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR public.is_admin());

DROP POLICY IF EXISTS "Affiliates update non-sensitive profile" ON public.affiliates;
CREATE POLICY "Affiliates update non-sensitive profile"
  ON public.affiliates FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Clients can view own profile" ON public.client_profiles;
CREATE POLICY "Clients can view own profile"
  ON public.client_profiles FOR SELECT
  TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR public.is_admin());

DROP POLICY IF EXISTS "Clients can update contact info" ON public.client_profiles;
CREATE POLICY "Clients can update contact info"
  ON public.client_profiles FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users view own notifications" ON public.notifications;
CREATE POLICY "Users view own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    (user_id = (SELECT auth.uid()))
    OR (client_id = public.get_current_client_id())
    OR (affiliate_id = public.get_current_affiliate_id())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Users mark notifications read" ON public.notifications;
CREATE POLICY "Users mark notifications read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (
    (user_id = (SELECT auth.uid()))
    OR (client_id = public.get_current_client_id())
    OR (affiliate_id = public.get_current_affiliate_id())
    OR public.is_admin()
  )
  WITH CHECK (
    (user_id = (SELECT auth.uid()))
    OR (client_id = public.get_current_client_id())
    OR (affiliate_id = public.get_current_affiliate_id())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Clients submit feedback on project_deliverables" ON public.project_deliverables;
CREATE POLICY "Clients submit feedback on project_deliverables"
  ON public.project_deliverables FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = project_deliverables.project_id
        AND p.client_id = public.get_current_client_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = project_deliverables.project_id
        AND p.client_id = public.get_current_client_id()
    )
    AND status IN ('approved', 'revisions_requested')
    AND (approved_by IS NULL OR approved_by = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Users insert ticket messages" ON public.ticket_messages;
CREATE POLICY "Users insert ticket messages"
  ON public.ticket_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = ticket_messages.ticket_id
        AND (
          public.is_admin()
          OR (
            t.client_id = public.get_current_client_id()
            AND ticket_messages.sender_role = 'client'
            AND (
              ticket_messages.sender_id IS NULL
              OR ticket_messages.sender_id = (SELECT auth.uid())
            )
          )
        )
    )
  );

COMMIT;

-- Post-deployment verification:
-- SELECT tablename, policyname, qual, with_check
-- FROM pg_policies
-- WHERE schemaname = 'public'
--   AND policyname IN (
--     'Admins can view admin_users',
--     'Super admins can manage admin_users',
--     'Affiliates view own record',
--     'Affiliates update non-sensitive profile',
--     'Clients can view own profile',
--     'Clients can update contact info',
--     'Users view own notifications',
--     'Users mark notifications read',
--     'Clients submit feedback on project_deliverables',
--     'Users insert ticket messages'
--   );
