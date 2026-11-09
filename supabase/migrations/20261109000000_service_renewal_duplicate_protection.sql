-- AVIO CLOUD — Migration: Service-Level Billing Period Unique Protection
-- Enforces database-level duplicate protection so a service can never be billed twice in the same billing period.

-- 1. Ensure service_id and billing_period columns exist on invoices
ALTER TABLE public.invoices
    ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.management_services(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS billing_period TEXT;

-- 2. Create partial unique index on (service_id, billing_period)
-- This enforces hard database-level concurrency safety against duplicate renewal invoices per service per billing period.
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_service_billing_period 
    ON public.invoices (service_id, billing_period) 
    WHERE service_id IS NOT NULL AND billing_period IS NOT NULL;

-- 3. Create index for fast query lookups on (client_id, service_id, billing_period)
CREATE INDEX IF NOT EXISTS idx_invoices_service_billing_period 
    ON public.invoices (service_id, billing_period);
