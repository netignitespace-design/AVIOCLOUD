-- ====================================================================
-- AVIO CLOUD — Authoritative Client Portal Persistence & Billing Schema
-- Version: 20261026000000_portal_persistence_and_billing.sql
-- Description: Core schema for projects, invoices, line items, payments,
--              receipts, support tickets, messages, checkout sessions,
--              durable webhook events, and atomic payment reconciliation.
-- ====================================================================

-- 1. Ensure required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 2. Additive Alterations to Existing public.client_profiles
-- ====================================================================
-- Note: public.client_profiles was established in 20261024000000_management_crm.sql.
-- We alter it strictly additively to support legacy mapping and billing address.
ALTER TABLE public.client_profiles 
    ADD COLUMN IF NOT EXISTS legacy_id TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS legacy_user_id TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS billing_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_client_profiles_legacy_id ON public.client_profiles(legacy_id);
CREATE INDEX IF NOT EXISTS idx_client_profiles_legacy_user_id ON public.client_profiles(legacy_user_id);

-- ====================================================================
-- 3. Projects Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_id TEXT UNIQUE,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Web Development',
    description TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'Planning',
    progress_percent INTEGER NOT NULL DEFAULT 0,
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    estimated_completion DATE,
    milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
    deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
    updates JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_projects_id_client_id UNIQUE (id, client_id),
    CONSTRAINT chk_projects_stage CHECK (stage IN (
        'Planning', 'Design', 'Development', 'Client Review', 'Revisions', 'Completed', 'On Hold'
    )),
    CONSTRAINT chk_projects_progress CHECK (progress_percent >= 0 AND progress_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_projects_client_id ON public.projects(client_id);
CREATE INDEX IF NOT EXISTS idx_projects_stage ON public.projects(stage);

-- ====================================================================
-- 4. Invoices Table (Financial Invariants & Balance Guarantees)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_id TEXT UNIQUE,
    invoice_number TEXT NOT NULL UNIQUE,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    project_id UUID,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    subtotal_cents BIGINT NOT NULL DEFAULT 0,
    vat_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 15.00,
    vat_amount_cents BIGINT NOT NULL DEFAULT 0,
    total_amount_cents BIGINT NOT NULL,
    amount_paid_cents BIGINT NOT NULL DEFAULT 0,
    remaining_balance_cents BIGINT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Draft',
    payment_terms TEXT NOT NULL DEFAULT 'Net 15 Days',
    banking_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    sent_at TIMESTAMPTZ,
    sent_by TEXT,
    paid_at TIMESTAMPTZ,
    payment_method TEXT,
    notes TEXT,
    internal_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_invoices_id_client_id UNIQUE (id, client_id),
    CONSTRAINT fk_invoices_project_client FOREIGN KEY (project_id, client_id)
        REFERENCES public.projects(id, client_id) ON DELETE SET NULL,
    CONSTRAINT chk_invoices_currency CHECK (currency = 'ZAR'),
    CONSTRAINT chk_invoices_subtotal_cents CHECK (subtotal_cents >= 0),
    CONSTRAINT chk_invoices_vat_amount_cents CHECK (vat_amount_cents >= 0),
    CONSTRAINT chk_invoices_total_amount_cents CHECK (total_amount_cents >= 0),
    CONSTRAINT chk_invoices_amount_paid_cents CHECK (amount_paid_cents >= 0),
    CONSTRAINT chk_invoices_remaining_balance_cents CHECK (remaining_balance_cents >= 0),
    CONSTRAINT chk_invoices_paid_limit CHECK (amount_paid_cents <= total_amount_cents),
    CONSTRAINT chk_invoices_balance_math CHECK (amount_paid_cents + remaining_balance_cents = total_amount_cents),
    CONSTRAINT chk_invoices_due_date CHECK (due_date >= issue_date),
    CONSTRAINT chk_invoices_status CHECK (status IN (
        'Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue', 'Void'
    ))
);

CREATE INDEX IF NOT EXISTS idx_invoices_client_id ON public.invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON public.invoices(due_date);

-- ====================================================================
-- 5. Invoice Line Items Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 1.0000,
    unit_price_cents BIGINT NOT NULL,
    total_cents BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_invoice_items_quantity CHECK (quantity > 0),
    CONSTRAINT chk_invoice_items_unit_price CHECK (unit_price_cents >= 0),
    CONSTRAINT chk_invoice_items_total CHECK (total_cents = ROUND(quantity * unit_price_cents))
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON public.invoice_items(invoice_id);

-- ====================================================================
-- 6. Receipt Sequence & Payments Table
-- ====================================================================
CREATE SEQUENCE IF NOT EXISTS public.receipt_number_seq START 1;

CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_id TEXT UNIQUE,
    receipt_number TEXT NOT NULL UNIQUE,
    invoice_id UUID NOT NULL,
    client_id UUID NOT NULL,
    amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    payment_method TEXT NOT NULL,
    gateway_provider TEXT,
    gateway_transaction_id TEXT,
    bank_reference TEXT,
    status TEXT NOT NULL DEFAULT 'Completed',
    recorded_by TEXT NOT NULL,
    previous_balance_cents BIGINT NOT NULL,
    new_balance_cents BIGINT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT fk_payments_invoice_client FOREIGN KEY (invoice_id, client_id)
        REFERENCES public.invoices(id, client_id) ON DELETE RESTRICT,
    CONSTRAINT chk_payments_currency CHECK (currency = 'ZAR'),
    CONSTRAINT chk_payments_amount_positive CHECK (amount_cents > 0),
    CONSTRAINT chk_payments_method CHECK (payment_method IN ('EFT', 'Online Gateway')),
    CONSTRAINT chk_payments_gateway_provider CHECK (gateway_provider IS NULL OR gateway_provider IN (
        'paystack', 'stripe', 'yoco', 'standard', 'manual_eft'
    )),
    CONSTRAINT chk_payments_status CHECK (status IN ('Pending', 'Completed', 'Refunded', 'Failed'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_txn 
    ON public.payments(gateway_provider, gateway_transaction_id) 
    WHERE gateway_transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_client_id ON public.payments(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_bank_ref ON public.payments(bank_reference) WHERE bank_reference IS NOT NULL;

-- ====================================================================
-- 7. Support Tickets & Ticket Messages
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_id TEXT UNIQUE,
    ticket_number TEXT NOT NULL UNIQUE,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    project_id UUID,
    category TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'Normal',
    status TEXT NOT NULL DEFAULT 'Submitted',
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_support_tickets_id_client_id UNIQUE (id, client_id),
    CONSTRAINT fk_tickets_project_client FOREIGN KEY (project_id, client_id)
        REFERENCES public.projects(id, client_id) ON DELETE SET NULL,
    CONSTRAINT chk_support_tickets_category CHECK (category IN (
        'Website Update', 'Technical Issue', 'Email / DNS', 'Billing / Plan', 'General Question'
    )),
    CONSTRAINT chk_support_tickets_priority CHECK (priority IN ('Low', 'Normal', 'High', 'Urgent')),
    CONSTRAINT chk_support_tickets_status CHECK (status IN ('Submitted', 'In Progress', 'Waiting for Client', 'Completed'))
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_client_id ON public.support_tickets(client_id);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status);

CREATE TABLE IF NOT EXISTS public.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    message TEXT NOT NULL,
    attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_internal BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_ticket_messages_role CHECK (sender_role IN ('client', 'support', 'system'))
);

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_id ON public.ticket_messages(ticket_id);

-- ====================================================================
-- 8. Checkout Sessions Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.checkout_sessions (
    id TEXT PRIMARY KEY,
    client_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    invoice_id UUID NOT NULL,
    amount_cents BIGINT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ZAR',
    client_email TEXT NOT NULL,
    client_business TEXT NOT NULL,
    checkout_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT fk_checkout_invoice_client FOREIGN KEY (invoice_id, client_id)
        REFERENCES public.invoices(id, client_id) ON DELETE CASCADE,
    CONSTRAINT chk_checkout_amount CHECK (amount_cents > 0),
    CONSTRAINT chk_checkout_status CHECK (status IN ('open', 'completed', 'expired'))
);

CREATE INDEX IF NOT EXISTS idx_checkout_sessions_invoice_id ON public.checkout_sessions(invoice_id);

-- ====================================================================
-- 9. Durable Webhook Events Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    event_id TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'received',
    payload JSONB NOT NULL,
    error_message TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT chk_webhook_provider CHECK (provider IN ('paystack', 'stripe', 'yoco', 'standard')),
    CONSTRAINT chk_webhook_status CHECK (status IN ('received', 'processing', 'processed', 'failed', 'ignored')),
    CONSTRAINT chk_webhook_retry_count CHECK (retry_count >= 0)
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_queue 
    ON public.webhook_events(status, locked_until) 
    WHERE status IN ('received', 'processing', 'failed');

-- ====================================================================
-- 10. Automatic Updated-At Triggers
-- ====================================================================
CREATE TRIGGER set_projects_updated_at
    BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_invoices_updated_at
    BEFORE UPDATE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_support_tickets_updated_at
    BEFORE UPDATE ON public.support_tickets
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_webhook_events_updated_at
    BEFORE UPDATE ON public.webhook_events
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ====================================================================
-- 11. Immutability Protection for Statutory Financial Records
-- ====================================================================
CREATE OR REPLACE FUNCTION public.prevent_financial_deletion()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Hard deletion of financial records is prohibited by statutory retention requirements. Mark as Void instead.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_no_delete_invoices
    BEFORE DELETE ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_deletion();

CREATE TRIGGER trg_no_delete_payments
    BEFORE DELETE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_deletion();

-- ====================================================================
-- 12. Helper Function for Current Client Profile Resolution
-- ====================================================================
CREATE OR REPLACE FUNCTION public.current_client_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.client_profiles WHERE user_id = auth.uid() LIMIT 1;
$$;

-- ====================================================================
-- 13. Atomic Payment Reconciliation Procedure
-- ====================================================================
CREATE OR REPLACE FUNCTION public.record_invoice_payment(
    p_invoice_id UUID,
    p_amount_cents BIGINT,
    p_payment_method TEXT,
    p_gateway_provider TEXT DEFAULT NULL,
    p_gateway_transaction_id TEXT DEFAULT NULL,
    p_bank_reference TEXT DEFAULT NULL,
    p_recorded_by TEXT DEFAULT 'System',
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_invoice RECORD;
    v_existing_payment RECORD;
    v_new_amount_paid BIGINT;
    v_new_balance BIGINT;
    v_new_status TEXT;
    v_receipt_number TEXT;
    v_receipt_seq BIGINT;
    v_payment_id UUID;
BEGIN
    -- 1. Validate Basic Monetary Arguments
    IF p_amount_cents <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero cents';
    END IF;

    -- 2. Gateway Transaction Idempotency & Conflict Check
    IF p_gateway_provider IS NOT NULL AND p_gateway_transaction_id IS NOT NULL THEN
        SELECT id, invoice_id, amount_cents INTO v_existing_payment
        FROM public.payments
        WHERE gateway_provider = p_gateway_provider
          AND gateway_transaction_id = p_gateway_transaction_id;

        IF FOUND THEN
            -- Check payload consistency
            IF v_existing_payment.invoice_id != p_invoice_id OR v_existing_payment.amount_cents != p_amount_cents THEN
                RAISE EXCEPTION 'Idempotency conflict: Gateway transaction % belongs to invoice % for % cents',
                    p_gateway_transaction_id, v_existing_payment.invoice_id, v_existing_payment.amount_cents;
            END IF;
            -- Safe duplicate recovery
            RETURN v_existing_payment.id;
        END IF;
    END IF;

    -- 3. Acquire Exclusive Pessimistic Row Lock on Target Invoice
    SELECT * INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice % not found', p_invoice_id;
    END IF;

    IF v_invoice.status = 'Void' THEN
        RAISE EXCEPTION 'Cannot record payment against voided invoice %', p_invoice_id;
    END IF;

    -- 4. Check Against Overpayment
    IF p_amount_cents > v_invoice.remaining_balance_cents THEN
        RAISE EXCEPTION 'Payment amount of % cents exceeds invoice remaining balance of % cents',
            p_amount_cents, v_invoice.remaining_balance_cents;
    END IF;

    -- 5. Calculate New Financial Balances
    v_new_amount_paid := v_invoice.amount_paid_cents + p_amount_cents;
    v_new_balance := v_invoice.total_amount_cents - v_new_amount_paid;

    IF v_new_balance = 0 THEN
        v_new_status := 'Paid';
    ELSE
        v_new_status := 'Partially Paid';
    END IF;

    -- 6. Generate Concurrency-Safe Sequential Receipt Number: RCT-YYYY-NNN
    v_receipt_seq := nextval('public.receipt_number_seq');
    v_receipt_number := 'RCT-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(v_receipt_seq::text, 3, '0');

    -- 7. Insert Immutable Payment Ledger Row
    INSERT INTO public.payments (
        receipt_number,
        invoice_id,
        client_id,
        amount_cents,
        currency,
        payment_method,
        gateway_provider,
        gateway_transaction_id,
        bank_reference,
        status,
        recorded_by,
        previous_balance_cents,
        new_balance_cents,
        notes
    ) VALUES (
        v_receipt_number,
        v_invoice.id,
        v_invoice.client_id,
        p_amount_cents,
        v_invoice.currency,
        p_payment_method,
        p_gateway_provider,
        p_gateway_transaction_id,
        p_bank_reference,
        'Completed',
        p_recorded_by,
        v_invoice.remaining_balance_cents,
        v_new_balance,
        p_notes
    ) RETURNING id INTO v_payment_id;

    -- 8. Mutate Invoice State Atomically
    UPDATE public.invoices
    SET amount_paid_cents = v_new_amount_paid,
        remaining_balance_cents = v_new_balance,
        status = v_new_status,
        paid_at = CASE WHEN v_new_status = 'Paid' THEN timezone('utc'::text, now()) ELSE paid_at END,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_invoice.id;

    -- 9. Record Immutable Audit Event
    INSERT INTO public.audit_events (
        actor_id,
        actor_name,
        actor_role,
        target_type,
        target_id,
        action,
        description,
        metadata
    ) VALUES (
        p_recorded_by,
        p_recorded_by,
        'system',
        'payment',
        v_payment_id::text,
        'PAYMENT_RECORDED',
        'Payment of R ' || (p_amount_cents / 100)::text || ' recorded for invoice ' || v_invoice.invoice_number,
        jsonb_build_object(
            'receiptNumber', v_receipt_number,
            'invoiceId', v_invoice.id,
            'amountCents', p_amount_cents,
            'remainingBalanceCents', v_new_balance,
            'gatewayProvider', p_gateway_provider,
            'gatewayTransactionId', p_gateway_transaction_id
        )
    );

    RETURN v_payment_id;
END;
$$;

-- Restrict procedure execution exclusively to service_role
REVOKE ALL ON FUNCTION public.record_invoice_payment FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_invoice_payment TO service_role;

-- ====================================================================
-- 14. Scoped Table Privileges & Row Level Security (RLS)
-- ====================================================================

-- Enable RLS on all newly created tables
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Revoke all permissions from PUBLIC and anon
REVOKE ALL ON public.projects FROM PUBLIC, anon;
REVOKE ALL ON public.invoices FROM PUBLIC, anon;
REVOKE ALL ON public.invoice_items FROM PUBLIC, anon;
REVOKE ALL ON public.payments FROM PUBLIC, anon;
REVOKE ALL ON public.support_tickets FROM PUBLIC, anon;
REVOKE ALL ON public.ticket_messages FROM PUBLIC, anon;
REVOKE ALL ON public.checkout_sessions FROM PUBLIC, anon;
REVOKE ALL ON public.webhook_events FROM PUBLIC, anon;

-- Grant scoped table privileges to authenticated role:
GRANT SELECT ON public.projects TO authenticated;
GRANT SELECT ON public.invoices TO authenticated;
GRANT SELECT ON public.invoice_items TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT, INSERT ON public.support_tickets TO authenticated;
GRANT SELECT, INSERT ON public.ticket_messages TO authenticated;
GRANT SELECT ON public.checkout_sessions TO authenticated;

-- For administrator mutations via direct Supabase client:
GRANT INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.invoices TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.invoice_items TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT UPDATE, DELETE ON public.support_tickets TO authenticated;
GRANT UPDATE, DELETE ON public.ticket_messages TO authenticated;
GRANT INSERT, UPDATE ON public.checkout_sessions TO authenticated;

-- --- RLS Policies for projects ---
CREATE POLICY "Clients can view own projects"
    ON public.projects FOR SELECT TO authenticated
    USING (client_id = public.current_client_profile_id() OR public.is_admin());

CREATE POLICY "Admins can manage projects"
    ON public.projects FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for invoices ---
CREATE POLICY "Clients can view own non-draft invoices"
    ON public.invoices FOR SELECT TO authenticated
    USING ((client_id = public.current_client_profile_id() AND status != 'Draft') OR public.is_admin());

CREATE POLICY "Admins can manage invoices"
    ON public.invoices FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for invoice_items ---
CREATE POLICY "Clients can view own invoice items"
    ON public.invoice_items FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.invoices inv
            WHERE inv.id = invoice_items.invoice_id
              AND (inv.client_id = public.current_client_profile_id() OR public.is_admin())
        )
    );

CREATE POLICY "Admins can manage invoice items"
    ON public.invoice_items FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for payments ---
CREATE POLICY "Clients can view own payments"
    ON public.payments FOR SELECT TO authenticated
    USING (client_id = public.current_client_profile_id() OR public.is_admin());

CREATE POLICY "Admins can manage payments"
    ON public.payments FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for support_tickets ---
CREATE POLICY "Clients can view own tickets"
    ON public.support_tickets FOR SELECT TO authenticated
    USING (client_id = public.current_client_profile_id() OR public.is_admin());

CREATE POLICY "Clients can create tickets for own profile"
    ON public.support_tickets FOR INSERT TO authenticated
    WITH CHECK (client_id = public.current_client_profile_id() OR public.is_admin());

CREATE POLICY "Admins can update and manage tickets"
    ON public.support_tickets FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for ticket_messages ---
CREATE POLICY "Clients can view non-internal messages on own tickets"
    ON public.ticket_messages FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.support_tickets st
            WHERE st.id = ticket_messages.ticket_id
              AND (st.client_id = public.current_client_profile_id() OR public.is_admin())
        )
        AND (is_internal = false OR public.is_admin())
    );

CREATE POLICY "Clients can post messages to own tickets without impersonation"
    ON public.ticket_messages FOR INSERT TO authenticated
    WITH CHECK (
        (
            EXISTS (
                SELECT 1 FROM public.support_tickets st
                WHERE st.id = ticket_messages.ticket_id
                  AND st.client_id = public.current_client_profile_id()
            )
            AND sender_id = auth.uid()
            AND sender_role = 'client'
            AND is_internal = false
        )
        OR public.is_admin()
    );

CREATE POLICY "Admins can manage ticket messages"
    ON public.ticket_messages FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for checkout_sessions ---
CREATE POLICY "Clients can view own checkout sessions"
    ON public.checkout_sessions FOR SELECT TO authenticated
    USING (client_id = public.current_client_profile_id() OR public.is_admin());

CREATE POLICY "Admins can manage checkout sessions"
    ON public.checkout_sessions FOR ALL TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- --- RLS Policies for webhook_events ---
-- Webhooks are strictly handled server-side by service_role
CREATE POLICY "No client or admin access to webhook events"
    ON public.webhook_events FOR ALL TO authenticated
    USING (false)
    WITH CHECK (false);

-- ====================================================================
-- 15. Rollback Script (Commented Reference)
-- ====================================================================
/*
DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
DROP TRIGGER IF EXISTS trg_no_delete_invoices ON public.invoices;
DROP FUNCTION IF EXISTS public.prevent_financial_deletion();
DROP FUNCTION IF EXISTS public.record_invoice_payment(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.current_client_profile_id();

DROP TABLE IF EXISTS public.webhook_events;
DROP TABLE IF EXISTS public.checkout_sessions;
DROP TABLE IF EXISTS public.ticket_messages;
DROP TABLE IF EXISTS public.support_tickets;
DROP TABLE IF EXISTS public.payments;
DROP SEQUENCE IF EXISTS public.receipt_number_seq;
DROP TABLE IF EXISTS public.invoice_items;
DROP TABLE IF EXISTS public.invoices;
DROP TABLE IF EXISTS public.projects;

ALTER TABLE public.client_profiles 
    DROP COLUMN IF EXISTS legacy_id,
    DROP COLUMN IF EXISTS legacy_user_id,
    DROP COLUMN IF EXISTS billing_address,
    DROP COLUMN IF EXISTS metadata;
*/
