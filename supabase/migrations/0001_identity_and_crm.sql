-- ====================================================================
-- AVIO CLOUD — Schema Migration 0001: Core Extensions & Identity/CRM
-- Canonical Tables: admin_users, client_profiles, client_invitations,
--                   management_leads, crm_stage_history, crm_followups
-- ====================================================================

-- 1. Extensions & Helper Functions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Table: admin_users
CREATE TABLE public.admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'operator')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_admin_users_email ON public.admin_users(email);
CREATE INDEX idx_admin_users_user_id ON public.admin_users(user_id);
CREATE INDEX idx_admin_users_role_active ON public.admin_users(role, is_active);

CREATE TRIGGER set_admin_users_updated_at
    BEFORE UPDATE ON public.admin_users
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Table: client_profiles
CREATE TABLE public.client_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    business_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    vat_number TEXT,
    billing_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived', 'pending_onboarding')),
    currency TEXT NOT NULL DEFAULT 'ZAR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_client_profiles_user_id ON public.client_profiles(user_id);
CREATE INDEX idx_client_profiles_email ON public.client_profiles(email);
CREATE INDEX idx_client_profiles_status ON public.client_profiles(status);

CREATE TRIGGER set_client_profiles_updated_at
    BEFORE UPDATE ON public.client_profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Table: client_invitations
CREATE TABLE public.client_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    invitation_token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_client_invitations_token ON public.client_invitations(invitation_token);
CREATE INDEX idx_client_invitations_client_id ON public.client_invitations(client_id);
CREATE INDEX idx_client_invitations_status_expires ON public.client_invitations(status, expires_at);

-- 5. Table: management_leads
-- Enforces the EXACT 7 CRM stages: new, contacted, discovery, proposal, negotiation, won, lost
CREATE TABLE public.management_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_source TEXT NOT NULL DEFAULT 'website',
    business_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    service_interested TEXT NOT NULL,
    budget_range TEXT,
    pipeline_stage TEXT NOT NULL DEFAULT 'new' CHECK (pipeline_stage IN ('new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost')),
    deal_value_cents BIGINT DEFAULT 0,
    probability_percent INT DEFAULT 20 CHECK (probability_percent BETWEEN 0 AND 100),
    assigned_to UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    converted_client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    notes TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_management_leads_pipeline_stage ON public.management_leads(pipeline_stage);
CREATE INDEX idx_management_leads_email ON public.management_leads(email);
CREATE INDEX idx_management_leads_assigned_to ON public.management_leads(assigned_to);
CREATE INDEX idx_management_leads_converted_client ON public.management_leads(converted_client_id);

CREATE TRIGGER set_management_leads_updated_at
    BEFORE UPDATE ON public.management_leads
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Table: crm_stage_history
CREATE TABLE public.crm_stage_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES public.management_leads(id) ON DELETE CASCADE,
    from_stage TEXT,
    to_stage TEXT NOT NULL CHECK (to_stage IN ('new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost')),
    changed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_crm_stage_history_lead_id ON public.crm_stage_history(lead_id);
CREATE INDEX idx_crm_stage_history_created_at ON public.crm_stage_history(created_at DESC);

-- Automated trigger to record CRM stage progression
CREATE OR REPLACE FUNCTION public.record_crm_stage_history()
RETURNS TRIGGER AS $$
BEGIN
    IF (TG_OP = 'UPDATE' AND OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage) THEN
        INSERT INTO public.crm_stage_history (
            lead_id,
            from_stage,
            to_stage,
            changed_by,
            reason,
            created_at
        ) VALUES (
            NEW.id,
            OLD.pipeline_stage,
            NEW.pipeline_stage,
            NEW.assigned_to,
            'Stage progression update',
            timezone('utc'::text, now())
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_record_crm_stage_history
    AFTER UPDATE OF pipeline_stage ON public.management_leads
    FOR EACH ROW EXECUTE FUNCTION public.record_crm_stage_history();

-- 7. Table: crm_followups
CREATE TABLE public.crm_followups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES public.management_leads(id) ON DELETE CASCADE,
    assigned_to UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    followup_type TEXT NOT NULL DEFAULT 'call' CHECK (followup_type IN ('call', 'email', 'meeting', 'task')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
    notes TEXT,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_crm_followups_lead_id ON public.crm_followups(lead_id);
CREATE INDEX idx_crm_followups_assigned_status ON public.crm_followups(assigned_to, status);
CREATE INDEX idx_crm_followups_scheduled_at ON public.crm_followups(scheduled_at);
