-- ====================================================================
-- AVIO CLOUD — Schema Migration 0002: Service Catalogue, Operations & Deliverables
-- Canonical Tables: service_packages, management_services, projects,
--                   project_deliverables
-- ====================================================================

-- 1. Table: service_packages (Public Service Catalogue)
CREATE TABLE public.service_packages (
    id TEXT PRIMARY KEY, -- e.g. 'hosting-essential', 'hosting-plus', 'custom-build'
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('hosting', 'care', 'design', 'custom')),
    description TEXT NOT NULL,
    subtotal_cents BIGINT NOT NULL, -- ex VAT amount in ZAR Cents
    vat_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    total_cents BIGINT NOT NULL,    -- incl VAT amount in ZAR Cents
    billing_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('monthly', 'annual', 'once_off')),
    features JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_service_packages_category ON public.service_packages(category);
CREATE INDEX idx_service_packages_is_active ON public.service_packages(is_active);

CREATE TRIGGER set_service_packages_updated_at
    BEFORE UPDATE ON public.service_packages
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Seed initial authoritative catalogue packages
INSERT INTO public.service_packages (
    id, name, category, description, subtotal_cents, vat_rate, total_cents, billing_interval, features, is_active, display_order
) VALUES 
(
    'hosting-essential',
    'Managed Hosting Essential',
    'hosting',
    'High-speed cloud hosting environment, automated SSL, offsite backups, and server maintenance.',
    20000, -- R200.00 ex VAT
    15.00,
    23000, -- R230.00 incl 15% VAT
    'monthly',
    '["Fast NVMe cloud hosting environment", "Automated SSL certificate provisioning", "Daily offsite backups (7-day retention)", "Server uptime and health monitoring"]'::jsonb,
    true,
    1
),
(
    'hosting-plus',
    'Managed Hosting Plus (Website Care)',
    'care',
    'Managed hosting plus routine updates, content edits, security patching, and technical support.',
    100000, -- R1,000.00 ex VAT
    15.00,
    115000, -- R1,150.00 incl 15% VAT
    'monthly',
    '["Everything in Managed Hosting Essential", "Routine CMS and plugin core updates", "Security vulnerability scanning and firewall", "Up to 2 hours monthly content and layout updates", "Priority email and ticket support"]'::jsonb,
    true,
    2
),
(
    'custom-build',
    'Custom Cloud Application & Engineering',
    'custom',
    'Tailored cloud architecture, enterprise UI design, API integrations, and dedicated infrastructure.',
    500000, -- R5,000.00 base ex VAT
    15.00,
    575000, -- R5,750.00 incl 15% VAT
    'once_off',
    '["Bespoke architecture and database design", "Modern responsive web applications", "Enterprise payment gateway integration", "Dedicated project manager and milestone signoffs"]'::jsonb,
    true,
    3
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    subtotal_cents = EXCLUDED.subtotal_cents,
    total_cents = EXCLUDED.total_cents,
    description = EXCLUDED.description,
    features = EXCLUDED.features,
    updated_at = timezone('utc'::text, now());

-- 2. Table: management_services (Customer Subscriptions)
CREATE TABLE public.management_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    package_id TEXT REFERENCES public.service_packages(id) ON DELETE RESTRICT,
    service_type TEXT NOT NULL,
    service_status TEXT NOT NULL DEFAULT 'active' CHECK (service_status IN ('active', 'suspended', 'cancelled', 'pending')),
    agreed_price_cents BIGINT NOT NULL,
    package_price_cents BIGINT NOT NULL,
    billing_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('monthly', 'annual', 'quarterly')),
    billing_frequency TEXT NOT NULL DEFAULT 'monthly',
    domain TEXT,
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    next_renewal_date DATE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_management_services_client_id ON public.management_services(client_id);
CREATE INDEX idx_management_services_status ON public.management_services(service_status);
CREATE INDEX idx_management_services_package_id ON public.management_services(package_id);
CREATE INDEX idx_management_services_renewal_date ON public.management_services(next_renewal_date);

CREATE TRIGGER set_management_services_updated_at
    BEFORE UPDATE ON public.management_services
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 3. Table: projects (Custom Engagements)
CREATE TABLE public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    stage TEXT NOT NULL DEFAULT 'Planning' CHECK (stage IN ('Planning', 'Design', 'Development', 'Client Review', 'Testing', 'Launch', 'Completed', 'On Hold')),
    start_date DATE,
    target_delivery_date DATE,
    completed_at TIMESTAMPTZ,
    budget_cents BIGINT DEFAULT 0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_projects_client_id ON public.projects(client_id);
CREATE INDEX idx_projects_stage ON public.projects(stage);

CREATE TRIGGER set_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 4. Table: project_deliverables (Milestones, Reviews & Feedback)
CREATE TABLE public.project_deliverables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    deliverable_type TEXT NOT NULL DEFAULT 'design_mockup' CHECK (deliverable_type IN ('design_mockup', 'prototype', 'staging_link', 'asset_bundle', 'milestone_signoff')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'approved', 'revisions_requested')),
    preview_url TEXT,
    feedback TEXT,
    approved_at TIMESTAMPTZ,
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    due_date DATE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_project_deliverables_project_id ON public.project_deliverables(project_id);
CREATE INDEX idx_project_deliverables_status ON public.project_deliverables(status);
CREATE INDEX idx_project_deliverables_sort ON public.project_deliverables(project_id, sort_order);

CREATE TRIGGER set_project_deliverables_updated_at
    BEFORE UPDATE ON public.project_deliverables
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
