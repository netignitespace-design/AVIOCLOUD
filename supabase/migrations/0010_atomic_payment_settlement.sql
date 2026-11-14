-- ====================================================================
-- AVIO CLOUD — Migration 0010: Atomic Payment Settlement & Reference Uniqueness
-- Addresses concurrent duplicate settlement races across:
--   1. Portal Paystack browser verification (/api/portal/payments/paystack/verify)
--   2. Paystack webhook delivery (/api/payments/webhook/paystack)
--   3. Direct onboarding settlement (/api/services/charge-token)
--
-- IMPORTANT: DO NOT EXECUTE AUTOMATICALLY. Review before applying manually.
-- ====================================================================

BEGIN;

-- ====================================================================
-- 1. Guarantee Database-Level Reference & Idempotency Uniqueness
-- ====================================================================
-- Note: Migration 0003 defines `payments.gateway_reference TEXT NOT NULL UNIQUE`,
-- `checkout_sessions.session_reference TEXT NOT NULL UNIQUE`, and
-- `webhook_events.idempotency_key TEXT NOT NULL UNIQUE`.
-- Pre-flight check aborts cleanly if a drifted staging/production table has
-- duplicate non-null keys before creating the partial unique indexes.

DO $$
DECLARE
    v_dup_payments INT;
    v_dup_sessions INT;
    v_dup_webhooks INT;
BEGIN
    SELECT COUNT(*) INTO v_dup_payments FROM (
        SELECT gateway_reference FROM public.payments
        WHERE gateway_reference IS NOT NULL
        GROUP BY gateway_reference HAVING COUNT(*) > 1
    ) d;
    IF v_dup_payments > 0 THEN
        RAISE EXCEPTION 'Migration 0010 pre-flight failed: % duplicate non-null payments.gateway_reference group(s) detected.', v_dup_payments;
    END IF;

    SELECT COUNT(*) INTO v_dup_sessions FROM (
        SELECT session_reference FROM public.checkout_sessions
        WHERE session_reference IS NOT NULL
        GROUP BY session_reference HAVING COUNT(*) > 1
    ) d;
    IF v_dup_sessions > 0 THEN
        RAISE EXCEPTION 'Migration 0010 pre-flight failed: % duplicate non-null checkout_sessions.session_reference group(s) detected.', v_dup_sessions;
    END IF;

    SELECT COUNT(*) INTO v_dup_webhooks FROM (
        SELECT idempotency_key FROM public.webhook_events
        WHERE idempotency_key IS NOT NULL
        GROUP BY idempotency_key HAVING COUNT(*) > 1
    ) d;
    IF v_dup_webhooks > 0 THEN
        RAISE EXCEPTION 'Migration 0010 pre-flight failed: % duplicate non-null webhook_events.idempotency_key group(s) detected.', v_dup_webhooks;
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_reference_nonnull
    ON public.payments (gateway_reference)
    WHERE gateway_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_checkout_sessions_reference_nonnull
    ON public.checkout_sessions (session_reference)
    WHERE session_reference IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_webhook_events_idempotency_key_nonnull
    ON public.webhook_events (idempotency_key)
    WHERE idempotency_key IS NOT NULL;

-- ====================================================================
-- 2. Single-Transaction Atomic Invoice Settlement RPC
-- ====================================================================
-- Lock order (deadlock-safe across all callers):
--   1) public.invoices (FOR UPDATE)
--   2) public.checkout_sessions (FOR UPDATE, when matched)
--   3) public.payments (idempotency read + ON CONFLICT INSERT)
--   4) public.webhook_events (optional idempotency audit upsert)
--
-- Preserves:
--   - Authoritative invoice & checkout_session balance/currency validation
--   - Partial payments (0 < amount_cents <= remaining_balance_cents)
--   - Atomic ledger insert + trg_reconcile_invoice_payment balance/status sync
--   - Idempotent duplicate handling (same gateway_reference + same invoice/amount)
--   - Conflict rejection (same gateway_reference + differing invoice/amount)
--   - Strict rejection of expired or abandoned checkout sessions

CREATE OR REPLACE FUNCTION public.settle_invoice_payment_atomic(
    p_invoice_id        UUID,
    p_amount_cents      BIGINT,
    p_gateway           TEXT,
    p_gateway_reference TEXT,
    p_currency          TEXT DEFAULT 'ZAR',
    p_gateway_channel   TEXT DEFAULT NULL,
    p_raw_payload       JSONB DEFAULT '{}'::jsonb,
    p_session_reference TEXT DEFAULT NULL,
    p_idempotency_key   TEXT DEFAULT NULL,
    p_event_type        TEXT DEFAULT NULL,
    p_event_id          TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_clean_ref         TEXT := NULLIF(btrim(p_gateway_reference), '');
    v_session_ref       TEXT := COALESCE(NULLIF(btrim(p_session_reference), ''), NULLIF(btrim(p_gateway_reference), ''));
    v_norm_gateway      TEXT;
    v_norm_currency     TEXT := UPPER(COALESCE(NULLIF(btrim(p_currency), ''), 'ZAR'));
    v_invoice           public.invoices%ROWTYPE;
    v_session           public.checkout_sessions%ROWTYPE;
    v_has_session       BOOLEAN := false;
    v_existing_payment  public.payments%ROWTYPE;
    v_inserted_payment  public.payments%ROWTYPE;
    v_updated_invoice   public.invoices%ROWTYPE;
BEGIN
    IF p_invoice_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_INVOICE', 'error', 'Invoice ID is required.');
    END IF;

    IF v_clean_ref IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_REFERENCE', 'error', 'Gateway transaction reference is required.');
    END IF;

    IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_AMOUNT', 'error', 'Payment amount must be greater than zero cents.');
    END IF;

    v_norm_gateway := CASE LOWER(COALESCE(btrim(p_gateway), 'paystack'))
        WHEN 'paystack' THEN 'paystack'
        WHEN 'manual_eft' THEN 'manual_eft'
        WHEN 'bank_transfer' THEN 'bank_transfer'
        ELSE NULL
    END;

    IF v_norm_gateway IS NULL THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_GATEWAY', 'error', 'Unsupported payment gateway.');
    END IF;

    -- 1. Lock target invoice row first to serialize concurrent settlement attempts
    SELECT *
    INTO v_invoice
    FROM public.invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_NOT_FOUND', 'error', 'Invoice not found.');
    END IF;

    -- 2. Check idempotency BEFORE checking remaining_balance_cents = 0 so concurrent
    --    duplicate calls that arrive immediately after the winner commits return
    --    { success: true, duplicate: true } rather than an already-settled error.
    SELECT *
    INTO v_existing_payment
    FROM public.payments
    WHERE gateway_reference = v_clean_ref
    LIMIT 1;

    IF FOUND THEN
        IF v_existing_payment.invoice_id <> p_invoice_id
           OR v_existing_payment.amount_cents <> p_amount_cents
           OR UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) <> v_norm_currency THEN
            RETURN jsonb_build_object(
                'success', false,
                'conflict', true,
                'code', 'REFERENCE_CONFLICT',
                'error', 'Idempotency conflict: gateway reference already recorded against a different invoice, amount, or currency.'
            );
        END IF;

        IF v_session_ref IS NOT NULL THEN
            UPDATE public.checkout_sessions
            SET status = 'verified',
                updated_at = timezone('utc'::text, now())
            WHERE session_reference = v_session_ref
              AND status = 'initialized';
        END IF;

        IF NULLIF(btrim(p_idempotency_key), '') IS NOT NULL THEN
            INSERT INTO public.webhook_events (
                gateway, event_type, event_id, idempotency_key, status, payload, processed_at
            ) VALUES (
                v_norm_gateway,
                COALESCE(NULLIF(btrim(p_event_type), ''), 'charge.success'),
                COALESCE(NULLIF(btrim(p_event_id), ''), v_clean_ref),
                btrim(p_idempotency_key),
                'processed',
                COALESCE(p_raw_payload, '{}'::jsonb),
                timezone('utc'::text, now())
            )
            ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET
                status = 'processed',
                processed_at = timezone('utc'::text, now());
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'duplicate', true,
            'payment_id', v_existing_payment.id,
            'invoice_id', v_existing_payment.invoice_id,
            'invoice_number', v_invoice.invoice_number,
            'client_id', v_existing_payment.client_id,
            'amount_cents', v_existing_payment.amount_cents,
            'currency', v_existing_payment.currency,
            'gateway_reference', v_existing_payment.gateway_reference,
            'remaining_balance_cents', v_invoice.remaining_balance_cents,
            'invoice_status', v_invoice.status
        );
    END IF;

    -- 3. Validate invoice status, currency, and remaining balance (supports partial payments)
    IF LOWER(COALESCE(v_invoice.status, '')) IN ('cancelled', 'refunded', 'void') THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_UNPAYABLE', 'error', 'Cannot record payment against a cancelled, refunded, or voided invoice.');
    END IF;

    IF LOWER(COALESCE(v_invoice.status, '')) = 'paid' OR v_invoice.remaining_balance_cents <= 0 THEN
        RETURN jsonb_build_object('success', false, 'code', 'INVOICE_ALREADY_PAID', 'error', 'Invoice is already settled in full.');
    END IF;

    IF UPPER(COALESCE(v_invoice.currency, 'ZAR')) <> v_norm_currency THEN
        RETURN jsonb_build_object('success', false, 'code', 'CURRENCY_MISMATCH', 'error', 'Payment currency does not match invoice currency.');
    END IF;

    IF p_amount_cents > v_invoice.remaining_balance_cents THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'OVERPAYMENT',
            'error', format('Payment amount (%s cents) exceeds remaining balance (%s cents).', p_amount_cents, v_invoice.remaining_balance_cents)
        );
    END IF;

    -- 4. Lock and validate checkout_sessions record when present
    IF v_session_ref IS NOT NULL THEN
        SELECT *
        INTO v_session
        FROM public.checkout_sessions
        WHERE session_reference = v_session_ref
        FOR UPDATE;

        IF FOUND THEN
            v_has_session := true;

            IF v_session.invoice_id IS NOT NULL AND v_session.invoice_id <> p_invoice_id THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_INVOICE_MISMATCH', 'error', 'Checkout session does not belong to target invoice.');
            END IF;

            IF v_session.status IN ('expired', 'abandoned', 'verified') THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_INACTIVE', 'error', format('Checkout session cannot be settled because its status is %s.', v_session.status));
            END IF;

            IF v_session.status = 'initialized' AND v_session.expires_at <= timezone('utc'::text, now()) THEN
                UPDATE public.checkout_sessions
                SET status = 'expired', updated_at = timezone('utc'::text, now())
                WHERE id = v_session.id;

                RETURN jsonb_build_object('success', false, 'code', 'SESSION_EXPIRED', 'error', 'Checkout session has expired.');
            END IF;

            IF v_session.amount_cents <> p_amount_cents OR UPPER(COALESCE(v_session.currency, 'ZAR')) <> v_norm_currency THEN
                RETURN jsonb_build_object('success', false, 'code', 'SESSION_AMOUNT_MISMATCH', 'error', 'Payment amount or currency does not match initialized checkout session.');
            END IF;
        END IF;
    END IF;

    -- 5. Atomic ledger insertion with UNIQUE(gateway_reference) race protection
    INSERT INTO public.payments (
        invoice_id,
        client_id,
        amount_cents,
        currency,
        gateway,
        gateway_reference,
        gateway_channel,
        payment_status,
        paid_at,
        raw_payload
    ) VALUES (
        v_invoice.id,
        v_invoice.client_id,
        p_amount_cents,
        v_norm_currency,
        v_norm_gateway,
        v_clean_ref,
        NULLIF(btrim(p_gateway_channel), ''),
        'success',
        timezone('utc'::text, now()),
        COALESCE(p_raw_payload, '{}'::jsonb)
    )
    ON CONFLICT (gateway_reference) WHERE gateway_reference IS NOT NULL DO NOTHING
    RETURNING * INTO v_inserted_payment;

    IF v_inserted_payment.id IS NULL THEN
        -- Simultaneous transaction inserted the same gateway_reference first
        SELECT *
        INTO v_existing_payment
        FROM public.payments
        WHERE gateway_reference = v_clean_ref
        LIMIT 1;

        IF FOUND
           AND v_existing_payment.invoice_id = p_invoice_id
           AND v_existing_payment.amount_cents = p_amount_cents
           AND UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) = v_norm_currency THEN
            RETURN jsonb_build_object(
                'success', true,
                'duplicate', true,
                'payment_id', v_existing_payment.id,
                'invoice_id', v_existing_payment.invoice_id,
                'invoice_number', v_invoice.invoice_number,
                'client_id', v_existing_payment.client_id,
                'amount_cents', v_existing_payment.amount_cents,
                'currency', v_existing_payment.currency,
                'gateway_reference', v_existing_payment.gateway_reference
            );
        END IF;

        RETURN jsonb_build_object(
            'success', false,
            'conflict', true,
            'code', 'REFERENCE_CONFLICT',
            'error', 'Idempotency conflict: gateway reference already recorded.'
        );
    END IF;

    -- 6. Sync checkout session & webhook idempotency inside the same transaction
    IF v_has_session AND v_session.status = 'initialized' THEN
        UPDATE public.checkout_sessions
        SET status = 'verified',
            updated_at = timezone('utc'::text, now())
        WHERE id = v_session.id;
    END IF;

    IF NULLIF(btrim(p_idempotency_key), '') IS NOT NULL THEN
        INSERT INTO public.webhook_events (
            gateway, event_type, event_id, idempotency_key, status, payload, processed_at
        ) VALUES (
            v_norm_gateway,
            COALESCE(NULLIF(btrim(p_event_type), ''), 'charge.success'),
            COALESCE(NULLIF(btrim(p_event_id), ''), v_clean_ref),
            btrim(p_idempotency_key),
            'processed',
            COALESCE(p_raw_payload, '{}'::jsonb),
            timezone('utc'::text, now())
        )
        ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE SET
            status = 'processed',
            processed_at = timezone('utc'::text, now());
    END IF;

    -- Trigger trg_reconcile_invoice_payment has already updated public.invoices within this transaction
    SELECT *
    INTO v_updated_invoice
    FROM public.invoices
    WHERE id = v_invoice.id;

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'payment_id', v_inserted_payment.id,
        'invoice_id', v_inserted_payment.invoice_id,
        'invoice_number', v_updated_invoice.invoice_number,
        'client_id', v_inserted_payment.client_id,
        'amount_cents', v_inserted_payment.amount_cents,
        'currency', v_inserted_payment.currency,
        'gateway', v_inserted_payment.gateway,
        'gateway_reference', v_inserted_payment.gateway_reference,
        'paid_at', v_inserted_payment.paid_at,
        'previous_balance_cents', v_invoice.remaining_balance_cents,
        'remaining_balance_cents', v_updated_invoice.remaining_balance_cents,
        'invoice_status', v_updated_invoice.status
    );
END;
$$;

-- Restrict atomic settlement RPC strictly to backend service_role
REVOKE ALL ON FUNCTION public.settle_invoice_payment_atomic(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.settle_invoice_payment_atomic(UUID, BIGINT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT, TEXT)
    TO service_role;

COMMIT;
