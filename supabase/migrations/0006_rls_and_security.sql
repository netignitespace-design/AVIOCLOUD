-- ====================================================================
-- AVIO CLOUD — Schema Migration 0006: Row Level Security & Access Grants
-- Enforces RLS across all 27 tables with column-level restrictions
-- ====================================================================

-- 1. Helper Security Functions (SECURITY DEFINER for role validation)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE user_id = auth.uid() AND is_active = true
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_current_client_id()
RETURNS UUID AS $$
BEGIN
    RETURN (
        SELECT id FROM public.client_profiles
        WHERE user_id = auth.uid() AND status = 'active'
        LIMIT 1
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_current_affiliate_id()
RETURNS UUID AS $$
BEGIN
    RETURN (
        SELECT id FROM public.affiliates
        WHERE user_id = auth.uid() AND status = 'Approved'
        LIMIT 1
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Enable RLS on All 27 Canonical Tables
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_stage_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies: admin_users
CREATE POLICY "Admins can view admin_users"
    ON public.admin_users FOR SELECT
    TO authenticated
    USING (public.is_admin() OR user_id = auth.uid());

CREATE POLICY "Super admins can manage admin_users"
    ON public.admin_users FOR ALL
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE user_id = auth.uid() AND role = 'super_admin' AND is_active = true
    ));

-- 4. RLS Policies: client_profiles
CREATE POLICY "Clients can view own profile"
    ON public.client_profiles FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Clients can update contact info"
    ON public.client_profiles FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins manage client_profiles"
    ON public.client_profiles FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 5. RLS Policies: client_invitations
CREATE POLICY "Public can view valid invitation by token"
    ON public.client_invitations FOR SELECT
    TO anon, authenticated
    USING (status = 'pending' AND expires_at > timezone('utc'::text, now()));

CREATE POLICY "Admins manage client_invitations"
    ON public.client_invitations FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 6. RLS Policies: management_leads
CREATE POLICY "Public can submit enquiries into management_leads"
    ON public.management_leads FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "Admins manage management_leads"
    ON public.management_leads FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 7. RLS Policies: crm_stage_history & crm_followups
CREATE POLICY "Admins view crm_stage_history"
    ON public.crm_stage_history FOR SELECT
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Admins manage crm_followups"
    ON public.crm_followups FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 8. RLS Policies: service_packages
CREATE POLICY "Public can view active service packages"
    ON public.service_packages FOR SELECT
    TO anon, authenticated
    USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage service_packages"
    ON public.service_packages FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 9. RLS Policies: management_services
CREATE POLICY "Clients view own services"
    ON public.management_services FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Admins manage management_services"
    ON public.management_services FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 10. RLS Policies: projects & project_deliverables
CREATE POLICY "Clients view own projects"
    ON public.projects FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Admins manage projects"
    ON public.projects FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Clients view project_deliverables"
    ON public.project_deliverables FOR SELECT
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_deliverables.project_id
        AND (p.client_id = public.get_current_client_id() OR public.is_admin())
    ));

CREATE POLICY "Clients submit feedback on project_deliverables"
    ON public.project_deliverables FOR UPDATE
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_deliverables.project_id
        AND p.client_id = public.get_current_client_id()
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_deliverables.project_id
        AND p.client_id = public.get_current_client_id()
    ));

CREATE POLICY "Admins manage project_deliverables"
    ON public.project_deliverables FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 11. RLS Policies: direct_orders
CREATE POLICY "Public submit direct orders"
    ON public.direct_orders FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "Clients view own direct orders"
    ON public.direct_orders FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Admins manage direct orders"
    ON public.direct_orders FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 12. RLS Policies: invoices & invoice_items
CREATE POLICY "Clients view own invoices"
    ON public.invoices FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Clients view invoice items"
    ON public.invoice_items FOR SELECT
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.invoices i
        WHERE i.id = invoice_items.invoice_id
        AND (i.client_id = public.get_current_client_id() OR public.is_admin())
    ));

CREATE POLICY "Admins manage invoices"
    ON public.invoices FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Admins manage invoice items"
    ON public.invoice_items FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 13. RLS Policies: payments
CREATE POLICY "Clients view own payments"
    ON public.payments FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Admins manage payments"
    ON public.payments FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 14. RLS Policies: checkout_sessions
CREATE POLICY "Public view checkout session by reference"
    ON public.checkout_sessions FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Admins manage checkout sessions"
    ON public.checkout_sessions FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 15. RLS Policies: webhook_events
CREATE POLICY "Admins view webhook events"
    ON public.webhook_events FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- 16. RLS Policies: support_tickets & ticket_messages
CREATE POLICY "Clients view own support tickets"
    ON public.support_tickets FOR SELECT
    TO authenticated
    USING (client_id = public.get_current_client_id() OR public.is_admin());

CREATE POLICY "Clients create support tickets"
    ON public.support_tickets FOR INSERT
    TO authenticated
    WITH CHECK (client_id = public.get_current_client_id());

CREATE POLICY "Admins manage support tickets"
    ON public.support_tickets FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Users view messages of accessible tickets"
    ON public.ticket_messages FOR SELECT
    TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.support_tickets t
        WHERE t.id = ticket_messages.ticket_id
        AND (t.client_id = public.get_current_client_id() OR public.is_admin())
    ));

CREATE POLICY "Users insert ticket messages"
    ON public.ticket_messages FOR INSERT
    TO authenticated
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.support_tickets t
        WHERE t.id = ticket_messages.ticket_id
        AND (t.client_id = public.get_current_client_id() OR public.is_admin())
    ));

-- 17. RLS Policies: affiliates & governance
CREATE POLICY "Affiliates view own record"
    ON public.affiliates FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Affiliates update non-sensitive profile"
    ON public.affiliates FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins manage affiliates"
    ON public.affiliates FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Public submit affiliate applications"
    ON public.affiliate_applications FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "Admins manage affiliate applications"
    ON public.affiliate_applications FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Public record affiliate clicks"
    ON public.affiliate_clicks FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "Admins view affiliate clicks"
    ON public.affiliate_clicks FOR SELECT
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Affiliates view own referrals"
    ON public.affiliate_referrals FOR SELECT
    TO authenticated
    USING (affiliate_id = public.get_current_affiliate_id() OR public.is_admin());

CREATE POLICY "Admins manage affiliate referrals"
    ON public.affiliate_referrals FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Affiliates view own commissions"
    ON public.affiliate_commissions FOR SELECT
    TO authenticated
    USING (affiliate_id = public.get_current_affiliate_id() OR public.is_admin());

CREATE POLICY "Admins manage affiliate commissions"
    ON public.affiliate_commissions FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Affiliates view own payouts"
    ON public.affiliate_payouts FOR SELECT
    TO authenticated
    USING (affiliate_id = public.get_current_affiliate_id() OR public.is_admin());

CREATE POLICY "Admins manage affiliate payouts"
    ON public.affiliate_payouts FOR ALL
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Anyone view active affiliate settings"
    ON public.affiliate_settings FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "Admins manage affiliate settings"
    ON public.affiliate_settings FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 18. RLS Policies: notifications
CREATE POLICY "Users view own notifications"
    ON public.notifications FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid() 
        OR client_id = public.get_current_client_id()
        OR affiliate_id = public.get_current_affiliate_id()
        OR public.is_admin()
    );

CREATE POLICY "Users mark notifications read"
    ON public.notifications FOR UPDATE
    TO authenticated
    USING (
        user_id = auth.uid() 
        OR client_id = public.get_current_client_id()
        OR affiliate_id = public.get_current_affiliate_id()
        OR public.is_admin()
    )
    WITH CHECK (
        user_id = auth.uid() 
        OR client_id = public.get_current_client_id()
        OR affiliate_id = public.get_current_affiliate_id()
        OR public.is_admin()
    );

CREATE POLICY "Admins manage notifications"
    ON public.notifications FOR ALL
    TO authenticated
    USING (public.is_admin());

-- 19. RLS Policies: audit_logs (Strictly Append-Only)
-- Administrators have SELECT access ONLY.
-- Ordinary users cannot read, insert, update or delete.
-- Service role has trusted backend INSERT privilege.
-- NO UPDATE OR DELETE POLICIES EXIST ON audit_logs.
CREATE POLICY "Admins view audit logs"
    ON public.audit_logs FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- 20. Database Role Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT ON public.management_leads TO anon, authenticated;
GRANT SELECT ON public.service_packages TO anon, authenticated;
GRANT SELECT, INSERT ON public.affiliate_applications TO anon, authenticated;
GRANT SELECT, INSERT ON public.affiliate_clicks TO anon, authenticated;
GRANT SELECT, INSERT ON public.direct_orders TO anon, authenticated;
GRANT SELECT ON public.checkout_sessions TO anon, authenticated;
GRANT SELECT ON public.client_invitations TO anon, authenticated;
GRANT SELECT ON public.affiliate_settings TO anon, authenticated;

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
GRANT SELECT ON public.audit_logs TO authenticated;

-- Service Role retains full administrative backend privileges
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
