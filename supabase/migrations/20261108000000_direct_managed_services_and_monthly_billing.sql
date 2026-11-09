-- AVIO CLOUD — Migration: Direct Managed Services Purchases & Monthly Billing Engine
-- Supports Path A Direct Package Purchases, Order Persistence, and Monthly Recurring Invoices

-- 1. Direct Orders Table
CREATE TABLE IF NOT EXISTS public.direct_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT UNIQUE NOT NULL,
    package_id TEXT NOT NULL,
    package_name TEXT NOT NULL,
    package_price_cents BIGINT NOT NULL,
    vat_amount_cents BIGINT NOT NULL DEFAULT 0,
    total_amount_cents BIGINT NOT NULL,
    customer_full_name TEXT NOT NULL,
    customer_business_name TEXT,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    website_url TEXT,
    requirements TEXT,
    status TEXT DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'paid', 'cancelled', 'expired')),
    invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    service_id UUID REFERENCES public.management_services(id) ON DELETE SET NULL,
    affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE SET NULL,
    referral_code TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Enhance management_services with renewal tracking fields
ALTER TABLE public.management_services 
    ADD COLUMN IF NOT EXISTS package_id TEXT,
    ADD COLUMN IF NOT EXISTS package_price_cents BIGINT,
    ADD COLUMN IF NOT EXISTS billing_frequency TEXT DEFAULT 'monthly',
    ADD COLUMN IF NOT EXISTS last_renewal_date DATE,
    ADD COLUMN IF NOT EXISTS next_renewal_date DATE,
    ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN DEFAULT true;

-- 3. Enhance invoices table with direct order & renewal metadata
ALTER TABLE public.invoices
    ADD COLUMN IF NOT EXISTS direct_order_id UUID REFERENCES public.direct_orders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.management_services(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS billing_period TEXT,
    ADD COLUMN IF NOT EXISTS billing_period_start DATE,
    ADD COLUMN IF NOT EXISTS billing_period_end DATE;

-- 4. Enable Row Level Security (RLS) on direct_orders
ALTER TABLE public.direct_orders ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies for direct_orders
CREATE POLICY "Admins have full access to direct_orders"
    ON public.direct_orders FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE users.id = auth.uid() AND users.role = 'admin'
        )
    );

CREATE POLICY "Public users can create direct_orders"
    ON public.direct_orders FOR INSERT
    WITH CHECK (true);

CREATE POLICY "Clients can view their own direct_orders"
    ON public.direct_orders FOR SELECT
    USING (
        customer_email = current_setting('request.jwt.claims', true)::json->>'email'
        OR
        EXISTS (
            SELECT 1 FROM public.client_profiles
            WHERE client_profiles.id = direct_orders.client_id
            AND client_profiles.user_id = auth.uid()
        )
    );

-- 6. Indexes for high-performance renewal queries & order lookups
CREATE INDEX IF NOT EXISTS idx_direct_orders_customer_email ON public.direct_orders(customer_email);
CREATE INDEX IF NOT EXISTS idx_direct_orders_status ON public.direct_orders(status);
CREATE INDEX IF NOT EXISTS idx_management_services_next_renewal ON public.management_services(next_renewal_date) WHERE service_status = 'active';
