-- ====================================================================
-- AVIO CLOUD — Management Onboarding, CRM & Client Portal Migration
-- Version: 20261024000000_management_crm.sql
-- Description: Core schema for Management leads, client profiles,
--              service agreements, secure invitations, and audit events.
-- ====================================================================

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Enumerated Types for Data Integrity
DO $$ BEGIN
    CREATE TYPE management_service_type AS ENUM (
        'Managed Hosting',
        'Website Care',
        'Systems Management',
        'Not sure — help me choose'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE management_lead_status AS ENUM (
        'new',
        'contacted',
        'discussion',
        'awaiting_agreement',
        'approved',
        'invitation_sent',
        'active_client',
        'not_proceeding'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE agreement_status_type AS ENUM (
        'none',
        'drafted',
        'sent',
        'signed'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE payment_status_type AS ENUM (
        'none',
        'deposit_pending',
        'paid',
        'waived'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE service_status_type AS ENUM (
        'pending_activation',
        'active',
        'suspended',
        'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE invitation_status_type AS ENUM (
        'pending',
        'accepted',
        'expired',
        'revoked'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Management Leads Table
CREATE TABLE IF NOT EXISTS public.management_leads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    normalized_email TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
    phone TEXT NOT NULL,
    business_name TEXT,
    requested_service TEXT NOT NULL,
    website_url TEXT,
    requirements TEXT NOT NULL,
    preferred_contact_method TEXT DEFAULT 'Email',
    status management_lead_status NOT NULL DEFAULT 'new',
    source_page TEXT DEFAULT '/managed-hosting',
    assigned_admin_id UUID,
    internal_notes TEXT DEFAULT '',
    agreement_status agreement_status_type NOT NULL DEFAULT 'none',
    payment_status payment_status_type NOT NULL DEFAULT 'none',
    contacted_at TIMESTAMPTZ,
    approved_at TIMESTAMPTZ,
    approved_by TEXT,
    invitation_sent_at TIMESTAMPTZ,
    converted_client_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexing for search, status filtering and deduplication
CREATE INDEX IF NOT EXISTS idx_management_leads_status ON public.management_leads(status);
CREATE INDEX IF NOT EXISTS idx_management_leads_email ON public.management_leads(normalized_email);
CREATE INDEX IF NOT EXISTS idx_management_leads_created_at ON public.management_leads(created_at DESC);

-- 4. Client Profiles Table (Links to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.client_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    business_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    normalized_email TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
    phone TEXT,
    billing_email TEXT,
    address TEXT,
    vat_number TEXT,
    status TEXT NOT NULL DEFAULT 'Active',
    portal_status TEXT NOT NULL DEFAULT 'Active',
    internal_notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_client_profiles_user_id ON public.client_profiles(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_profiles_email ON public.client_profiles(normalized_email);

-- 5. Management Services Table (Supports Multiple Services Per Client)
CREATE TABLE IF NOT EXISTS public.management_services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES public.management_leads(id) ON DELETE SET NULL,
    service_type TEXT NOT NULL,
    service_status service_status_type NOT NULL DEFAULT 'pending_activation',
    agreed_price_cents INTEGER NOT NULL DEFAULT 0,
    billing_interval TEXT NOT NULL DEFAULT 'monthly', -- 'monthly' or 'annual'
    domain TEXT,
    scope_notes TEXT DEFAULT '',
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_management_services_client_id ON public.management_services(client_id);
CREATE INDEX IF NOT EXISTS idx_management_services_status ON public.management_services(service_status);

-- 6. Client Invitations Table (Single-Use, Expiring Tokens)
CREATE TABLE IF NOT EXISTS public.client_invitations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lead_id UUID REFERENCES public.management_leads(id) ON DELETE SET NULL,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    invite_token TEXT NOT NULL UNIQUE,
    status invitation_status_type NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_client_invitations_token ON public.client_invitations(invite_token);
CREATE INDEX IF NOT EXISTS idx_client_invitations_client_id ON public.client_invitations(client_id);

-- 7. Audit Events Table (Restricted Administrator & System Action Logging)
CREATE TABLE IF NOT EXISTS public.audit_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL DEFAULT 'admin',
    target_type TEXT NOT NULL, -- 'lead', 'client', 'service', 'invitation', 'payment'
    target_id TEXT NOT NULL,
    action TEXT NOT NULL, -- e.g. 'LEAD_APPROVED', 'INVITATION_SENT'
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_audit_events_target ON public.audit_events(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON public.audit_events(created_at DESC);

-- 8. Row Level Security (RLS) Configuration

-- Enable RLS on all tables
ALTER TABLE public.management_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- Helpers: Check if current auth user is an administrator
-- (Administrators have 'admin' in raw_user_meta_data->>'role' or app_metadata->>'role')
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        coalesce(current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'role', '') = 'admin'
        OR coalesce(current_setting('request.jwt.claims', true)::jsonb->'user_metadata'->>'role', '') = 'admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Policies for management_leads:
-- 1. Public can insert new leads via backend/anon
CREATE POLICY "Public can submit management leads"
    ON public.management_leads
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- 2. Only administrators can view, update or delete leads
CREATE POLICY "Admins have full access to management leads"
    ON public.management_leads
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies for client_profiles:
-- 1. Clients can read their own profile
CREATE POLICY "Clients can view their own profile"
    ON public.client_profiles
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

-- 2. Admins can manage all profiles
CREATE POLICY "Admins can manage all client profiles"
    ON public.client_profiles
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies for management_services:
-- 1. Clients can view their own services
CREATE POLICY "Clients can view their own services"
    ON public.management_services
    FOR SELECT
    TO authenticated
    USING (
        client_id IN (
            SELECT id FROM public.client_profiles WHERE user_id = auth.uid()
        )
        OR public.is_admin()
    );

-- 2. Admins can manage all services
CREATE POLICY "Admins can manage all services"
    ON public.management_services
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies for client_invitations:
-- Only admins can read or manage invitations (public verifies through secure backend endpoint)
CREATE POLICY "Admins can manage client invitations"
    ON public.client_invitations
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Policies for audit_events:
-- Only admins can view audit events
CREATE POLICY "Admins can view audit events"
    ON public.audit_events
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

CREATE POLICY "Admins can insert audit events"
    ON public.audit_events
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

-- 9. Automatic Updated-At Trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_management_leads_updated_at
    BEFORE UPDATE ON public.management_leads
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_client_profiles_updated_at
    BEFORE UPDATE ON public.client_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_management_services_updated_at
    BEFORE UPDATE ON public.management_services
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();
