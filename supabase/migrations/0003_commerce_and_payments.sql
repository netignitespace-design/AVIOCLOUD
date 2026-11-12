-- ====================================================================
-- AVIO CLOUD — Schema Migration 0003: Commerce, Billing & Paystack Payments
-- Canonical Tables: direct_orders, invoices, invoice_items, payments,
--                   checkout_sessions, webhook_events
-- ====================================================================

-- 1. Table: direct_orders
CREATE TABLE public.direct_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    package_id TEXT NOT NULL REFERENCES public.service_packages(id) ON DELETE RESTRICT,
    package_name TEXT NOT NULL,
    package_price_cents BIGINT NOT NULL,
    billing_interval TEXT NOT NULL DEFAULT 'monthly',
    business_name TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    contact_phone TEXT,
    website_url TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'abandoned')),
    invoice_id UUID, -- Foreign key cross-reference to invoices set after invoice creation
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_direct_orders_client_id ON public.direct_orders(client_id);
CREATE INDEX idx_direct_orders_contact_email ON public.direct_orders(contact_email);
CREATE INDEX idx_direct_orders_status ON public.direct_orders(status);

CREATE TRIGGER set_direct_orders_updated_at
    BEFORE UPDATE ON public.direct_orders
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. Table: invoices
CREATE TABLE public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    order_id UUID REFERENCES public.direct_orders(id) ON DELETE SET NULL,
    invoice_number TEXT NOT NULL UNIQUE,
    subtotal_cents BIGINT NOT NULL,
    vat_rate NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    vat_cents BIGINT NOT NULL,
    total_cents BIGINT NOT NULL,
    remaining_balance_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'overdue', 'cancelled', 'refunded')),
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    paid_at TIMESTAMPTZ,
    payment_method TEXT,
    banking_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_invoices_client_id ON public.invoices(client_id);
CREATE INDEX idx_invoices_invoice_number ON public.invoices(invoice_number);
CREATE INDEX idx_invoices_status ON public.invoices(status);
CREATE INDEX idx_invoices_due_date ON public.invoices(due_date);

CREATE TRIGGER set_invoices_updated_at
    BEFORE UPDATE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Resolve circular relationship cleanly
ALTER TABLE public.direct_orders
    ADD CONSTRAINT fk_direct_orders_invoice
    FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE SET NULL;

CREATE INDEX idx_direct_orders_invoice_id ON public.direct_orders(invoice_id);

-- 3. Table: invoice_items
CREATE TABLE public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price_cents BIGINT NOT NULL,
    amount_cents BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_invoice_items_invoice_id ON public.invoice_items(invoice_id);

-- 4. Table: payments
CREATE TABLE public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    gateway TEXT NOT NULL DEFAULT 'paystack' CHECK (gateway IN ('paystack', 'manual_eft', 'bank_transfer')),
    gateway_reference TEXT NOT NULL UNIQUE,
    gateway_channel TEXT,
    payment_status TEXT NOT NULL DEFAULT 'success' CHECK (payment_status IN ('success', 'failed', 'refunded', 'disputed')),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_payments_invoice_id ON public.payments(invoice_id);
CREATE INDEX idx_payments_client_id ON public.payments(client_id);
CREATE INDEX idx_payments_gateway_ref ON public.payments(gateway_reference);
CREATE INDEX idx_payments_paid_at ON public.payments(paid_at DESC);

-- Automated financial reconciliation trigger: updates invoice remaining balance and status
CREATE OR REPLACE FUNCTION public.reconcile_invoice_on_payment()
RETURNS TRIGGER AS $$
DECLARE
    v_total_paid BIGINT;
    v_invoice_total BIGINT;
BEGIN
    IF (NEW.payment_status = 'success') THEN
        SELECT COALESCE(SUM(amount_cents), 0)
        INTO v_total_paid
        FROM public.payments
        WHERE invoice_id = NEW.invoice_id AND payment_status = 'success';

        SELECT total_cents INTO v_invoice_total
        FROM public.invoices
        WHERE id = NEW.invoice_id;

        UPDATE public.invoices
        SET 
            remaining_balance_cents = GREATEST(0, v_invoice_total - v_total_paid),
            status = CASE 
                WHEN (v_invoice_total - v_total_paid) <= 0 THEN 'paid'
                ELSE status
            END,
            paid_at = CASE 
                WHEN (v_invoice_total - v_total_paid) <= 0 AND paid_at IS NULL THEN NEW.paid_at
                ELSE paid_at
            END,
            payment_method = NEW.gateway,
            updated_at = timezone('utc'::text, now())
        WHERE id = NEW.invoice_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_reconcile_invoice_payment
    AFTER INSERT OR UPDATE OF payment_status ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.reconcile_invoice_on_payment();

-- 5. Table: checkout_sessions
CREATE TABLE public.checkout_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_reference TEXT NOT NULL UNIQUE,
    client_id UUID REFERENCES public.client_profiles(id) ON DELETE SET NULL,
    order_id UUID REFERENCES public.direct_orders(id) ON DELETE SET NULL,
    invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'initialized' CHECK (status IN ('initialized', 'verified', 'expired', 'abandoned')),
    authorization_url TEXT,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (timezone('utc'::text, now()) + interval '2 hours'),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_checkout_sessions_reference ON public.checkout_sessions(session_reference);
CREATE INDEX idx_checkout_sessions_order_id ON public.checkout_sessions(order_id);
CREATE INDEX idx_checkout_sessions_invoice_id ON public.checkout_sessions(invoice_id);

CREATE TRIGGER set_checkout_sessions_updated_at
    BEFORE UPDATE ON public.checkout_sessions
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Table: webhook_events (Idempotency Registry)
CREATE TABLE public.webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gateway TEXT NOT NULL DEFAULT 'paystack',
    event_type TEXT NOT NULL,
    event_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'processed', 'failed', 'ignored')),
    payload JSONB NOT NULL,
    error_message TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX idx_webhook_events_idempotency_key ON public.webhook_events(idempotency_key);
CREATE INDEX idx_webhook_events_gateway_event ON public.webhook_events(gateway, event_type);
CREATE INDEX idx_webhook_events_status ON public.webhook_events(status);
