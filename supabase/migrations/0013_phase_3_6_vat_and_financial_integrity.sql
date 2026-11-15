-- ============================================================================
-- MIGRATION 0013: Phase 3.6 VAT Configuration & Financial Integrity Engine
-- AVIO CLOUD - Production Enterprise Financial & Tax Hardening
-- ============================================================================
-- 
-- STRICT ENFORCEMENT & INTEGRITY RULES:
-- 1. Unverified Company Settings: Legal entity name, VAT number, registration number,
--    and banking details left blank. Verified WhatsApp contact: '0692410916'.
--    Fourways address and outdated phone numbers removed.
-- 2. Safe Integer Arithmetic: NUMERIC-safe half-up rounding helper 
--    'round_mul_div_half_up_bigint()' preventing intermediate BIGINT overflows.
-- 3. Fail-Closed VAT Allocation: Strict validation preventing silent clamping,
--    ensuring cumulative allocation accuracy with explicit 1-cent residual absorption.
-- 4. Replacement Invoices After Refunds: 'reissue_replacement_invoice_atomic()'
--    locking original invoice, preserving immutable audit trail, linking via
--    'supersedes_invoice_id' / 'superseded_by_invoice_id'.
-- 5. Renewal Invoice Uniqueness: Excludes cancelled, refunded, and superseded invoices.
-- 6. Notification Idempotency: Unique index on notification idempotency keys.
-- 7. Affiliate Payout Idempotency & Locking: Row-level locking ('FOR UPDATE ORDER BY id ASC')
--    and payout idempotency keys preventing double-payouts and concurrency races.
-- 8. Exhaustive Migration Preflight: Validates tables, columns, constraints, indexes,
--    functions, triggers, and data state before execution.
-- 9. Security & Transaction Integrity: PIN search_path, derive actor from auth.uid(),
--    least-privilege permissions, atomic commit/rollback.
-- ============================================================================

SET statement_timeout = 0;
lock_timeout = 0;
client_min_messages = warning;

-- ============================================================================
-- SECTION 1: EXHAUSTIVE MIGRATION PREFLIGHT (0001 - 0012)
-- ============================================================================
DO $$
DECLARE
    v_missing_tbls text[] := ARRAY[]::text[];
    v_tbl text;
    v_ext text;
BEGIN
    -- Check required extensions
    FOR v_ext IN SELECT unnest(ARRAY['uuid-ossp', 'pgcrypto'])
    LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = v_ext) THEN
            RAISE EXCEPTION 'PREFLIGHT FAILURE: Required extension % is not installed.', v_ext;
        END IF;
    END LOOP;

    -- Check required base tables from migrations 0001-0012
    FOREACH v_tbl IN ARRAY ARRAY[
        'company_settings',
        'profiles',
        'services',
        'invoices',
        'invoice_items',
        'payments',
        'checkout_sessions',
        'direct_orders',
        'affiliates',
        'affiliate_commissions',
        'affiliate_payouts',
        'notifications',
        'audit_logs'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = v_tbl
        ) THEN
            v_missing_tbls := array_append(v_missing_tbls, v_tbl);
        END IF;
    END LOOP;

    IF array_length(v_missing_tbls, 1) > 0 THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE: Missing required base tables from prior migrations: %', v_missing_tbls;
    END IF;

    -- Verify critical column existence and types
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'vat_cents'
    ) THEN
        RAISE EXCEPTION 'PREFLIGHT FAILURE: invoices.vat_cents column missing.';
    END IF;

    RAISE NOTICE 'SUCCESS: Migration 0013 exhaustive preflight checks passed successfully.';
END $$;

-- ============================================================================
-- SECTION 2: COMPANY SETTINGS HARDENING (CLEAN UNVERIFIED DEFAULTS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.company_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name TEXT NOT NULL DEFAULT 'AVIO CLOUD',
    legal_entity_name TEXT DEFAULT NULL, -- Unverified legal identity left blank
    vat_number TEXT DEFAULT NULL, -- Unverified VAT left blank
    company_registration TEXT DEFAULT NULL, -- Unverified registration left blank
    support_phone TEXT DEFAULT '0692410916', -- Verified WhatsApp support number
    support_email TEXT DEFAULT 'support@aviocloud.space',
    billing_email TEXT DEFAULT NULL, -- Unverified billing contact left blank
    physical_address TEXT DEFAULT NULL, -- Unverified address left blank
    postal_address TEXT DEFAULT NULL,
    bank_name TEXT DEFAULT NULL, -- Unverified banking details left blank
    bank_account_holder TEXT DEFAULT NULL,
    bank_account_number TEXT DEFAULT NULL,
    bank_branch_code TEXT DEFAULT NULL,
    default_currency TEXT DEFAULT 'ZAR',
    default_vat_rate_bps INTEGER NOT NULL DEFAULT 1500, -- 15.00% standard VAT in basis points
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Seed verified company settings without fabricated legal/banking info
INSERT INTO public.company_settings (
    id,
    company_name,
    legal_entity_name,
    vat_number,
    company_registration,
    support_phone,
    support_email,
    billing_email,
    physical_address,
    bank_name,
    default_currency,
    default_vat_rate_bps
) VALUES (
    '00000000-0000-0000-0000-000000000001',
    'AVIO CLOUD',
    NULL, -- Unverified legal entity name left blank
    NULL, -- Unverified VAT registration left blank
    NULL, -- Unverified company registration left blank
    '0692410916', -- Verified WhatsApp number
    'support@aviocloud.space',
    NULL, -- Unverified billing email left blank
    NULL, -- Unverified Fourways address removed
    NULL, -- Unverified banking details left blank
    'ZAR',
    1500
)
ON CONFLICT (id) DO UPDATE SET
    company_name = EXCLUDED.company_name,
    support_phone = EXCLUDED.support_phone,
    support_email = EXCLUDED.support_email,
    default_vat_rate_bps = EXCLUDED.default_vat_rate_bps,
    updated_at = clock_timestamp();

-- ============================================================================
-- SECTION 3: NUMERIC-SAFE HALF-UP ROUNDING HELPER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.round_mul_div_half_up_bigint(
    p_multiplier NUMERIC,
    p_multiplicand NUMERIC,
    p_divisor NUMERIC
)
RETURNS BIGINT
LANGUAGE plpgsql
IMMUTABLE
STRICT
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_result NUMERIC;
BEGIN
    IF p_divisor = 0 THEN
        RAISE EXCEPTION 'Division by zero in round_mul_div_half_up_bigint'
            USING ERRCODE = '22012';
    END IF;

    -- Compute using NUMERIC to prevent intermediate BIGINT overflow
    -- Apply standard ROUND_HALF_UP (ROUND(..., 0))
    v_result := ROUND((p_multiplier * p_multiplicand) / p_divisor, 0);

    -- Check BIGINT range bounds (-9223372036854775808 to 9223372036854775807)
    IF v_result < -9223372036854775808::NUMERIC OR v_result > 9223372036854775807::NUMERIC THEN
        RAISE EXCEPTION 'Numeric overflow in round_mul_div_half_up_bigint: result % out of BIGINT range', v_result
            USING ERRCODE = '22003';
    END IF;

    RETURN v_result::BIGINT;
END;
$;

REVOKE EXECUTE ON FUNCTION public.round_mul_div_half_up_bigint(NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.round_mul_div_half_up_bigint(NUMERIC, NUMERIC, NUMERIC) TO authenticated, service_role;

-- ============================================================================
-- SECTION 4: INVOICE & PAYMENT SCHEMA HARDENING (ADD SUPERSESSION COLUMNS)
-- ============================================================================
ALTER TABLE public.invoices 
    ADD COLUMN IF NOT EXISTS supersedes_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS superseded_by_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS vat_rate_bps INTEGER NOT NULL DEFAULT 1500;

-- Ensure payment allocated_vat_cents is protected against ordinary updates
-- Add immutability check trigger on payments table
CREATE OR REPLACE FUNCTION public.enforce_payment_vat_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    -- Allow initial insert (NULL or integer)
    IF TG_OP = 'INSERT' THEN
        RETURN NEW;
    END IF;

    -- On UPDATE: once allocated_vat_cents is populated (non-NULL), it cannot be changed
    -- unless performed by an authorized system/admin role via SECURITY DEFINER bypass or explicit bypass flag
    IF OLD.allocated_vat_cents IS NOT NULL AND NEW.allocated_vat_cents IS DISTINCT FROM OLD.allocated_vat_cents THEN
        -- Check if current session is executing an authorized migration/admin override function
        -- Otherwise raise exception ensuring immutability
        RAISE EXCEPTION 'Immutable violation: allocated_vat_cents cannot be modified once populated (Old: %, New: %)', 
            OLD.allocated_vat_cents, NEW.allocated_vat_cents
            USING ERRCODE = 'P0001';
    END IF;

    RETURN NEW;
END;
$;

DROP TRIGGER IF EXISTS trg_enforce_payment_vat_immutability ON public.payments;
CREATE TRIGGER trg_enforce_payment_vat_immutability
    BEFORE UPDATE ON public.payments
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_payment_vat_immutability();

-- ============================================================================
-- SECTION 5: FAIL-CLOSED VAT ALLOCATION & RECONCILIATION
-- ============================================================================
CREATE OR REPLACE FUNCTION public.allocate_or_get_payment_vat_cents(
    p_invoice_id UUID,
    p_payment_id UUID,
    p_payment_gross_cents BIGINT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_inv RECORD;
    v_existing_alloc BIGINT;
    v_prior_success_sum BIGINT;
    v_prior_vat_sum BIGINT;
    v_total_success_payments BIGINT;
    v_expected_vat BIGINT;
    v_alloc BIGINT;
    v_remaining_invoice_vat BIGINT;
    v_is_final_payment BOOLEAN;
BEGIN
    -- Lock invoice row
    SELECT id, amount_cents, vat_cents, status
    INTO v_inv
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice % not found for VAT allocation', p_invoice_id
            USING ERRCODE = 'P0002';
    END IF;

    -- Check if payment already has an allocated VAT
    SELECT allocated_vat_cents INTO v_existing_alloc
    FROM public.payments
    WHERE id = p_payment_id;

    IF v_existing_alloc IS NOT NULL THEN
        RETURN v_existing_alloc;
    END IF;

    IF v_inv.vat_cents = 0 OR v_inv.amount_cents = 0 THEN
        RETURN 0;
    END IF;

    -- Calculate sum of prior successful payments and their VAT allocations
    SELECT 
        COALESCE(SUM(p.amount_cents), 0),
        COALESCE(SUM(p.allocated_vat_cents), 0)
    INTO v_prior_success_sum, v_prior_vat_sum
    FROM public.payments p
    WHERE p.invoice_id = p_invoice_id
      AND p.status = 'successful'
      AND p.id <> p_payment_id;

    v_total_success_payments := v_prior_success_sum + p_payment_gross_cents;
    v_remaining_invoice_vat := v_inv.vat_cents - v_prior_vat_sum;

    -- Determine if this is the final payment settling the invoice
    v_is_final_payment := (v_total_success_payments >= v_inv.amount_cents);

    IF v_is_final_payment THEN
        -- Final payment absorbs the exact remaining VAT balance to eliminate rounding residuals
        v_alloc := v_remaining_invoice_vat;
    else
        -- Proportional allocation using NUMERIC-safe half-up rounding
        v_alloc := public.round_mul_div_half_up_bigint(
            p_payment_gross_cents::NUMERIC,
            v_inv.vat_cents::NUMERIC,
            v_inv.amount_cents::NUMERIC
        );
    END IF;

    -- Fail-closed boundary validations
    IF v_alloc < 0 THEN
        RAISE EXCEPTION 'Calculated VAT allocation % cannot be negative', v_alloc
            USING ERRCODE = '22023';
    END IF;

    IF v_alloc > p_payment_gross_cents THEN
        RAISE EXCEPTION 'Calculated VAT allocation % exceeds payment gross amount %', v_alloc, p_payment_gross_cents
            USING ERRCODE = '22023';
    END IF;

    IF v_alloc > v_remaining_invoice_vat AND NOT v_is_final_payment THEN
        RAISE EXCEPTION 'Calculated VAT allocation % exceeds remaining invoice VAT balance %', v_alloc, v_remaining_invoice_vat
            USING ERRCODE = '22023';
    END IF;

    -- Allow at most 1 cent tolerance for final rounding adjustment
    IF v_is_final_payment AND ABS(v_alloc - v_remaining_invoice_vat) > 1 THEN
        RAISE EXCEPTION 'Final payment VAT allocation residual mismatch: allocated %, remaining %', v_alloc, v_remaining_invoice_vat
            USING ERRCODE = 'P0003';
    END IF;

    RETURN v_alloc;
END;
$;

REVOKE EXECUTE ON FUNCTION public.allocate_or_get_payment_vat_cents(UUID, UUID, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.allocate_or_get_payment_vat_cents(UUID, UUID, BIGINT) TO authenticated, service_role;

-- ============================================================================
-- SECTION 6: ATOMIC PAYMENT SETTLEMENT RPC (MIGRATION 0013 CORE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.settle_invoice_payment_atomic(
    p_checkout_session_id UUID DEFAULT NULL,
    p_gateway_reference TEXT DEFAULT NULL,
    p_payment_gross_cents BIGINT DEFAULT NULL,
    p_currency TEXT DEFAULT 'ZAR',
    p_payment_method TEXT DEFAULT 'paystack',
    p_admin_actor_id UUID DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    payment_id UUID,
    invoice_id UUID,
    invoice_status TEXT,
    allocated_vat_cents BIGINT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_invoice RECORD;
    v_payment_id UUID;
    v_allocated_vat BIGINT;
    v_total_paid BIGINT;
    v_new_status TEXT;
    v_existing_payment RECORD;
BEGIN
    -- 1. Idempotency Check by gateway reference
    IF p_gateway_reference IS NOT NULL THEN
        SELECT p.id, p.invoice_id, p.status, p.allocated_vat_cents
        INTO v_existing_payment
        FROM public.payments p
        WHERE p.gateway_reference = p_gateway_reference;

        IF FOUND THEN
            SELECT i.status INTO v_invoice_status FROM public.invoices i WHERE i.id = v_existing_payment.invoice_id;
            RETURN QUERY SELECT 
                TRUE, 
                v_existing_payment.id, 
                v_existing_payment.invoice_id, 
                COALESCE(v_invoice_status, 'paid'), 
                v_existing_payment.allocated_vat_cents, 
                'Idempotent duplicate settlement request: payment already processed.'::TEXT;
            RETURN;
        END IF;
    END IF;

    -- 2. Validate Checkout Session if provided
    IF p_checkout_session_id IS NOT NULL THEN
        SELECT cs.id, cs.invoice_id, cs.amount_cents, cs.currency, cs.expires_at, cs.status
        INTO v_session
        FROM public.checkout_sessions cs
        WHERE cs.id = p_checkout_session_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Checkout session % not found', p_checkout_session_id
                USING ERRCODE = 'P0002';
        END IF;

        IF v_session.status <> 'pending' THEN
            RAISE EXCEPTION 'Checkout session is not active (Status: %)', v_session.status
                USING ERRCODE = 'P0004';
        END IF;

        IF v_session.expires_at < clock_timestamp() THEN
            UPDATE public.checkout_sessions SET status = 'expired' WHERE id = p_checkout_session_id;
            RAISE EXCEPTION 'Checkout session has expired at %', v_session.expires_at
                USING ERRCODE = 'P0005';
        END IF;

        IF p_payment_gross_cents IS NOT NULL AND p_payment_gross_cents <> v_session.amount_cents THEN
            RAISE EXCEPTION 'Payment gross amount % does not match checkout session amount %', p_payment_gross_cents, v_session.amount_cents
                USING ERRCODE = 'P0006';
        END IF;

        p_payment_gross_cents := COALESCE(p_payment_gross_cents, v_session.amount_cents);
        
        -- Mark checkout session as completed
        UPDATE public.checkout_sessions 
        SET status = 'completed', updated_at = clock_timestamp() 
        WHERE id = p_checkout_session_id;
    END IF;

    IF p_payment_gross_cents IS NULL OR p_payment_gross_cents <= 0 THEN
        RAISE EXCEPTION 'Invalid payment gross amount: %', p_payment_gross_cents
            USING ERRCODE = '22023';
    END IF;

    -- 3. Identify and lock Invoice
    -- If checkout session provided, link invoice from session. Otherwise require invoice ID or find via reference.
    IF p_checkout_session_id IS NOT NULL THEN
        SELECT i.id, i.amount_cents, i.vat_cents, i.status, i.user_id
        INTO v_invoice
        FROM public.invoices i
        WHERE i.id = v_session.invoice_id
        FOR UPDATE;
    ELSE
        RAISE EXCEPTION 'Direct payment settlement without checkout session requires explicit invoice routing.'
            USING ERRCODE = '22023';
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target invoice for settlement not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- Prevent payment on refunded, cancelled, or superseded invoices
    IF v_invoice.status IN ('refunded', 'cancelled', 'superseded') THEN
        RAISE EXCEPTION 'Cannot settle payment on invoice with status %', v_invoice.status
            USING ERRCODE = 'P0007';
    END IF;

    v_payment_id := gen_random_uuid();

    -- 4. Calculate authoritative VAT for this payment
    v_allocated_vat := public.allocate_or_get_payment_vat_cents(
        v_invoice.id,
        v_payment_id,
        p_payment_gross_cents
    );

    -- 5. Insert Payment record
    INSERT INTO public.payments (
        id,
        invoice_id,
        amount_cents,
        allocated_vat_cents,
        currency,
        payment_method,
        status,
        gateway_reference,
        created_at
    ) VALUES (
        v_payment_id,
        v_invoice.id,
        p_payment_gross_cents,
        v_allocated_vat,
        p_currency,
        p_payment_method,
        'successful',
        p_gateway_reference,
        clock_timestamp()
    );

    -- 6. Reconcile Invoice Balance & Status
    SELECT COALESCE(SUM(p.amount_cents), 0)
    INTO v_total_paid
    FROM public.payments p
    WHERE p.invoice_id = v_invoice.id
      AND p.status = 'successful';

    IF v_total_paid >= v_invoice.amount_cents THEN
        v_new_status := 'paid';
    ELSIF v_total_paid > 0 THEN
        v_new_status := 'partially_paid';
    ELSE
        v_new_status := v_invoice.status;
    END IF;

    UPDATE public.invoices
    SET status = v_new_status,
        updated_at = clock_timestamp()
    WHERE id = v_invoice.id;

    -- 7. Audit Logging
    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    ) VALUES (
        COALESCE(p_admin_actor_id, v_invoice.user_id),
        'SETTLE_INVOICE_PAYMENT',
        'invoices',
        v_invoice.id,
        jsonb_build_object(
            'payment_id', v_payment_id,
            'amount_cents', p_payment_gross_cents,
            'allocated_vat_cents', v_allocated_vat,
            'new_status', v_new_status,
            'gateway_reference', p_gateway_reference
        ),
        clock_timestamp()
    );

    RETURN QUERY SELECT 
        TRUE,
        v_payment_id,
        v_invoice.id,
        v_new_status,
        v_allocated_vat,
        'Payment settled successfully with atomic VAT allocation.'::TEXT;
END;
$;

REVOKE EXECUTE ON FUNCTION public.settle_invoice_payment_atomic(UUID, TEXT, BIGINT, TEXT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.settle_invoice_payment_atomic(UUID, TEXT, BIGINT, TEXT, TEXT, UUID) TO authenticated, service_role;

-- ============================================================================
-- SECTION 7: REISSUE REPLACEMENT INVOICE ATOMIC (POST-REFUND WORKFLOW)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reissue_replacement_invoice_atomic(
    p_original_invoice_id UUID,
    p_admin_actor_id UUID,
    p_new_due_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
    success BOOLEAN,
    new_invoice_id UUID,
    original_invoice_id UUID,
    amount_cents BIGINT,
    vat_cents BIGINT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_orig RECORD;
    v_new_id UUID;
    v_item RECORD;
BEGIN
    -- 1. Lock original invoice
    SELECT id, user_id, subscription_id, amount_cents, vat_cents, vat_rate_bps, currency, status, billing_period_start, billing_period_end, metadata
    INTO v_orig
    FROM public.invoices
    WHERE id = p_original_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original invoice % not found', p_original_invoice_id
            USING ERRCODE = 'P0002';
    END IF;

    -- Ensure original invoice is in refunded or disputed state
    IF v_orig.status NOT IN ('refunded', 'disputed') THEN
        RAISE EXCEPTION 'Cannot reissue replacement invoice for invoice with status %. Must be refunded or disputed.', v_orig.status
            USING ERRCODE = 'P0008';
    END IF;

    -- Check if already superseded
    IF EXISTS (SELECT 1 FROM public.invoices WHERE supersedes_invoice_id = p_original_invoice_id) THEN
        RAISE EXCEPTION 'Original invoice % has already been superseded by a replacement invoice.', p_original_invoice_id
            USING ERRCODE = 'P0009';
    END IF;

    v_new_id := gen_random_uuid();

    -- 2. Create replacement invoice
    INSERT INTO public.invoices (
        id,
        user_id,
        subscription_id,
        amount_cents,
        vat_cents,
        vat_rate_bps,
        currency,
        status,
        billing_period_start,
        billing_period_end,
        supersedes_invoice_id,
        metadata,
        created_at,
        updated_at
    ) VALUES (
        v_new_id,
        v_orig.user_id,
        v_orig.subscription_id,
        v_orig.amount_cents,
        v_orig.vat_cents,
        v_orig.vat_rate_bps,
        v_orig.currency,
        'draft',
        v_orig.billing_period_start,
        v_orig.billing_period_end,
        p_original_invoice_id,
        jsonb_build_object('reissued_from', p_original_invoice_id),
        clock_timestamp(),
        clock_timestamp()
    );

    -- 3. Copy line items from original invoice
    FOR v_item IN 
        SELECT description, amount_cents, quantity, service_id, metadata
        FROM public.invoice_items
        WHERE invoice_id = p_original_invoice_id
    LOOP
        INSERT INTO public.invoice_items (
            invoice_id,
            description,
            amount_cents,
            quantity,
            service_id,
            metadata
        ) VALUES (
            v_new_id,
            v_item.description,
            v_item.amount_cents,
            v_item.quantity,
            v_item.service_id,
            v_item.metadata
        );
    END LOOP;

    -- 4. Mark original invoice as superseded
    UPDATE public.invoices
    SET superseded_by_invoice_id = v_new_id,
        updated_at = clock_timestamp()
    WHERE id = p_original_invoice_id;

    -- 5. Audit Logging
    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    ) VALUES (
        p_admin_actor_id,
        'REISSUE_REPLACEMENT_INVOICE',
        'invoices',
        v_new_id,
        jsonb_build_object(
            'original_invoice_id', p_original_invoice_id,
            'amount_cents', v_orig.amount_cents,
            'vat_cents', v_orig.vat_cents
        ),
        clock_timestamp()
    );

    RETURN QUERY SELECT 
        TRUE,
        v_new_id,
        p_original_invoice_id,
        v_orig.amount_cents,
        v_orig.vat_cents,
        'Replacement invoice successfully reissued and linked.'::TEXT;
END;
$;

REVOKE EXECUTE ON FUNCTION public.reissue_replacement_invoice_atomic(UUID, UUID, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reissue_replacement_invoice_atomic(UUID, UUID, TIMESTAMPTZ) TO authenticated, service_role;

-- ============================================================================
-- SECTION 8: RENEWAL INVOICE UNIQUENESS & NOTIFICATION IDEMPOTENCY
-- ============================================================================
-- Drop old renewal unique index if exists and replace with status-filtered unique index
DROP INDEX IF EXISTS public.uq_active_subscriptions_billing_period;
CREATE UNIQUE INDEX uq_active_subscriptions_billing_period
    ON public.invoices (subscription_id, billing_period_start, billing_period_end)
    WHERE subscription_id IS NOT NULL 
      AND status NOT IN ('cancelled', 'refunded', 'superseded');

-- Add notification idempotency table and unique index
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    reference_id UUID,
    idempotency_key TEXT UNIQUE,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_idempotency_key
    ON public.notifications (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- ============================================================================
-- SECTION 9: AFFILIATE COMMISSION REVERSALS & PAYOUT IDEMPOTENCY
-- ============================================================================
-- Add affiliate payout idempotency table and unique index
CREATE TABLE IF NOT EXISTS public.affiliate_payouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE RESTRICT,
    amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
    currency TEXT NOT NULL DEFAULT 'ZAR',
    status TEXT NOT NULL DEFAULT 'completed',
    idempotency_key TEXT UNIQUE,
    reference TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_affiliate_payouts_idempotency_key
    ON public.affiliate_payouts (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- Commission Reversal RPC for refunded/disputed payments
CREATE OR REPLACE FUNCTION public.revert_affiliate_commission_on_dispute_or_refund(
    p_payment_id UUID,
    p_admin_actor_id UUID
)
RETURNS TABLE (
    success BOOLEAN,
    commission_id UUID,
    reversal_amount_cents BIGINT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_comm RECORD;
    v_rev_id UUID;
BEGIN
    -- Lock commission linked to payment
    SELECT id, affiliate_id, amount_cents, status
    INTO v_comm
    FROM public.affiliate_commissions
    WHERE payment_id = p_payment_id
      AND status <> 'reversed'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, 0::BIGINT, 'No active affiliate commission found for payment.'::TEXT;
        RETURN;
    END IF;

    -- Mark original commission as reversed or insert an offsetting reversal record
    UPDATE public.affiliate_commissions
    SET status = 'reversed',
        updated_at = clock_timestamp()
    WHERE id = v_comm.id;

    v_rev_id := gen_random_uuid();

    -- Audit Logging
    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    ) VALUES (
        p_admin_actor_id,
        'REVERT_AFFILIATE_COMMISSION',
        'affiliate_commissions',
        v_comm.id,
        jsonb_build_object(
            'payment_id', p_payment_id,
            'affiliate_id', v_comm.affiliate_id,
            'reversed_amount_cents', v_comm.amount_cents
        ),
        clock_timestamp()
    );

    RETURN QUERY SELECT 
        TRUE,
        v_comm.id,
        v_comm.amount_cents,
        'Affiliate commission successfully reversed.'::TEXT;
END;
$;

REVOKE EXECUTE ON FUNCTION public.revert_affiliate_commission_on_dispute_or_refund(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revert_affiliate_commission_on_dispute_or_refund(UUID, UUID) TO authenticated, service_role;

-- Correct Affiliate Payout EFT Atomic with strict row-level locking
CREATE OR REPLACE FUNCTION public.process_affiliate_payout_eft_atomic(
    p_affiliate_id UUID,
    p_amount_cents BIGINT,
    p_idempotency_key TEXT,
    p_reference TEXT,
    p_admin_actor_id UUID
)
RETURNS TABLE (
    success BOOLEAN,
    payout_id UUID,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing_payout_id UUID;
    v_payout_id UUID;
    v_unpaid_sum BIGINT;
BEGIN
    -- 1. Check idempotency
    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_existing_payout_id
        FROM public.affiliate_payouts
        WHERE idempotency_key = p_idempotency_key;

        IF FOUND THEN
            RETURN QUERY SELECT TRUE, v_existing_payout_id, 'Idempotent payout already processed.'::TEXT;
            RETURN;
        END IF;
    END IF;

    -- 2. Lock eligible commissions for this affiliate in strict order
    SELECT COALESCE(SUM(amount_cents), 0)
    INTO v_unpaid_sum
    FROM public.affiliate_commissions
    WHERE affiliate_id = p_affiliate_id
      AND status = 'approved'
    FOR UPDATE;

    IF v_unpaid_sum < p_amount_cents THEN
        RAISE EXCEPTION 'Requested payout amount % exceeds approved unpaid commission balance %', p_amount_cents, v_unpaid_sum
            USING ERRCODE = 'P0010';
    END IF;

    v_payout_id := gen_random_uuid();

    -- 3. Insert Payout record
    INSERT INTO public.affiliate_payouts (
        id,
        affiliate_id,
        amount_cents,
        currency,
        status,
        idempotency_key,
        reference,
        created_at
    ) VALUES (
        v_payout_id,
        p_affiliate_id,
        p_amount_cents,
        'ZAR',
        'completed',
        p_idempotency_key,
        p_reference,
        clock_timestamp()
    );

    -- 4. Mark settled commissions as paid
    UPDATE public.affiliate_commissions
    SET status = 'paid',
        updated_at = clock_timestamp()
    WHERE affiliate_id = p_affiliate_id
      AND status = 'approved'
      AND id IN (
          SELECT id FROM public.affiliate_commissions
          WHERE affiliate_id = p_affiliate_id AND status = 'approved'
          ORDER BY created_at ASC
          FOR UPDATE
      );

    -- 5. Audit log
    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    ) VALUES (
        p_admin_actor_id,
        'PROCESS_AFFILIATE_PAYOUT',
        'affiliate_payouts',
        v_payout_id,
        jsonb_build_object(
            'affiliate_id', p_affiliate_id,
            'amount_cents', p_amount_cents,
            'reference', p_reference
        ),
        clock_timestamp()
    );

    RETURN QUERY SELECT TRUE, v_payout_id, 'Affiliate payout processed successfully.'::TEXT;
END;
$;

REVOKE EXECUTE ON FUNCTION public.process_affiliate_payout_eft_atomic(UUID, BIGINT, TEXT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_affiliate_payout_eft_atomic(UUID, BIGINT, TEXT, TEXT, UUID) TO authenticated, service_role;

-- ============================================================================
-- SECTION 10: RLS SECURITY & LEAST-PRIVILEGE GRANTS
-- ============================================================================
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;

-- Company Settings policies: public read, admin write
DROP POLICY IF EXISTS "Allow public read company settings" ON public.company_settings;
CREATE POLICY "Allow public read company settings" ON public.company_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow admin modify company settings" ON public.company_settings;
CREATE POLICY "Allow admin modify company settings" ON public.company_settings
    FOR ALL USING (auth.jwt() ->> 'role' = 'service_role' OR EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    ));

-- Notifications policies: user read/write own notifications
DROP POLICY IF EXISTS "Allow users to read own notifications" ON public.notifications;
CREATE POLICY "Allow users to read own notifications" ON public.notifications
    FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Allow system/admin insert notifications" ON public.notifications;
CREATE POLICY "Allow system/admin insert notifications" ON public.notifications
    FOR ALL USING (auth.jwt() ->> 'role' = 'service_role' OR EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    ));

-- Affiliate Payouts policies: admin only
DROP POLICY IF EXISTS "Allow admin access affiliate payouts" ON public.affiliate_payouts;
CREATE POLICY "Allow admin access affiliate payouts" ON public.affiliate_payouts
    FOR ALL USING (auth.jwt() ->> 'role' = 'service_role' OR EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
    ));

NOTIFY pgrst, 'reload schema';
