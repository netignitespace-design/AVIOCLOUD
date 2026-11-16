-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Staging Financial Integration Test (Rollback-Only)
-- RUN STRICTLY ON DISPOSABLE / STAGING DATABASES ONLY.
-- Wraps all test fixtures inside BEGIN ... ROLLBACK so zero test rows persist.
-- ============================================================================

BEGIN;

DO $$
DECLARE
    v_tax                   RECORD;
    v_client_id             UUID;
    v_invoice_id            UUID;
    v_reissue_inv_id        UUID;
    v_aff_id                UUID;
    v_ref_id                UUID;
    v_pay1_res              JSONB;
    v_pay2_res              JSONB;
    v_pay3_res              JSONB;
    v_refund1_res           JSONB;
    v_refund2_res           JSONB;
    v_refund3_res           JSONB;
    v_reissue_blocked_res   JSONB;
    v_reissue_res           JSONB;
    v_inv_rec               RECORD;
    v_total_alloc_vat       BIGINT;
    v_comm_id               UUID;
BEGIN
    -- 1. Verify BigInt half-up rounding bounds
    IF public.round_mul_div_half_up_bigint(19999, 1500, 10000) <> 3000 THEN
        RAISE EXCEPTION 'BigInt rounding invariant failed for 19999 * 15%%';
    END IF;
    IF public.round_mul_div_half_up_bigint(5, 1, 2) <> 3 THEN
        RAISE EXCEPTION 'BigInt half-up invariant failed for 5/2';
    END IF;

    -- 2. Verify central VAT 4-gate activation rule (no permanent mutation; rolled back at end)
    UPDATE public.company_settings
    SET vat_enabled = false, vat_registration_number = NULL, vat_effective_date = NULL
    WHERE id = 1;
    SELECT * INTO v_tax FROM public.get_effective_tax_policy(CURRENT_DATE);
    IF v_tax.is_vat_active OR v_tax.effective_vat_rate_bps <> 0 THEN
        RAISE EXCEPTION 'Gate 1 failed: expected inactive 0 bps when vat_enabled=false';
    END IF;

    UPDATE public.company_settings
    SET vat_enabled = true,
        vat_registration_number = '4990123456',
        vat_effective_date = (CURRENT_DATE + 7)
    WHERE id = 1;
    SELECT * INTO v_tax FROM public.get_effective_tax_policy(CURRENT_DATE);
    IF v_tax.is_vat_active OR v_tax.effective_vat_rate_bps <> 0 THEN
        RAISE EXCEPTION 'Gate 4 failed: expected inactive 0 bps before vat_effective_date';
    END IF;

    UPDATE public.company_settings
    SET vat_enabled = true,
        vat_registration_number = '4990123456',
        vat_effective_date = CURRENT_DATE
    WHERE id = 1;
    SELECT * INTO v_tax FROM public.get_effective_tax_policy(CURRENT_DATE);
    IF NOT v_tax.is_vat_active OR v_tax.effective_vat_rate_bps <> 1500 THEN
        RAISE EXCEPTION 'Gate 5 failed: expected active 1500 bps on/after effective date';
    END IF;

    -- 3. Seed isolated synthetic client + affiliate + 15% VAT invoice (R 200.00 ex + R 30.00 VAT = R 230.00)
    INSERT INTO public.client_profiles (business_name, contact_name, email, status, currency)
    VALUES ('Staging Gate Test Client', 'Gate Tester', 'staging-gate-' || gen_random_uuid()::text || '@example.invalid', 'active', 'ZAR')
    RETURNING id INTO v_client_id;

    INSERT INTO public.invoices (
        invoice_number, client_id, issue_date, due_date, currency,
        subtotal_cents, vat_rate, vat_rate_bps, vat_enabled, vat_cents, total_cents, remaining_balance_cents, status
    ) VALUES (
        'INV-STG-' || substr(gen_random_uuid()::text, 1, 8), v_client_id, CURRENT_DATE, CURRENT_DATE + 14, 'ZAR',
        20000, 15.00, 1500, true, 3000, 23000, 23000, 'issued'
    )
    RETURNING id INTO v_invoice_id;

    -- 4. Split-installment settlement (10000 + 10000 + 3000 = 23000): verify cumulative VAT === 3000 exact
    v_pay1_res := public.settle_invoice_payment_atomic(
        v_invoice_id, 10000, 'paystack', 'STG-REF-1-' || gen_random_uuid()::text, 'ZAR', 'card'
    );
    v_pay2_res := public.settle_invoice_payment_atomic(
        v_invoice_id, 10000, 'paystack', 'STG-REF-2-' || gen_random_uuid()::text, 'ZAR', 'card'
    );
    v_pay3_res := public.settle_invoice_payment_atomic(
        v_invoice_id, 3000, 'paystack', 'STG-REF-3-' || gen_random_uuid()::text, 'ZAR', 'card'
    );

    IF NOT COALESCE((v_pay1_res->>'success')::boolean, false)
       OR NOT COALESCE((v_pay2_res->>'success')::boolean, false)
       OR NOT COALESCE((v_pay3_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Split settlement failed: %, %, %', v_pay1_res, v_pay2_res, v_pay3_res;
    END IF;

    SELECT status, remaining_balance_cents INTO v_inv_rec
    FROM public.invoices WHERE id = v_invoice_id;
    IF v_inv_rec.status <> 'paid' OR v_inv_rec.remaining_balance_cents <> 0 THEN
        RAISE EXCEPTION 'Invoice reconciliation mismatch after split payments: %', v_inv_rec;
    END IF;

    SELECT COALESCE(SUM(allocated_vat_cents), 0) INTO v_total_alloc_vat
    FROM public.payments WHERE invoice_id = v_invoice_id AND payment_status = 'success';
    IF v_total_alloc_vat <> 3000 THEN
        RAISE EXCEPTION 'Cumulative allocated VAT drift: expected 3000, got %', v_total_alloc_vat;
    END IF;

    -- 5. Verify affiliate commission + partial refund fail-closed reissue guard + full refund + replacement reissue
    INSERT INTO public.affiliates (full_name, email, referral_code, status)
    VALUES ('Staging Partner', 'stg-aff-' || gen_random_uuid()::text || '@example.invalid', 'STG' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6), 'Approved')
    RETURNING id INTO v_aff_id;

    INSERT INTO public.affiliate_referrals (affiliate_id, client_id, status, is_locked)
    VALUES (v_aff_id, v_client_id, 'Active Client', true)
    RETURNING id INTO v_ref_id;

    INSERT INTO public.affiliate_commissions (
        affiliate_id, referral_id, payment_id, invoice_id,
        qualifying_amount_cents, vat_rate, net_amount_cents, commission_rate, commission_amount_cents, status
    ) VALUES (
        v_aff_id, v_ref_id, (v_pay1_res->>'payment_id')::uuid, v_invoice_id,
        10000, 0.15, 8696, 0.20, 1739, 'Approved'
    )
    RETURNING id INTO v_comm_id;

    v_refund1_res := public.record_payment_refund_or_dispute_atomic(
        (v_pay1_res->>'payment_id')::uuid,
        'refunded',
        'Staging verification refund test (installment 1)',
        'stg-refund-1-' || gen_random_uuid()::text,
        NULL
    );
    IF NOT COALESCE((v_refund1_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Refund RPC failed on payment 1: %', v_refund1_res;
    END IF;

    -- Confirm reissue refuses while remaining active payments exist
    v_reissue_blocked_res := public.reissue_replacement_invoice_atomic(
        v_invoice_id,
        CURRENT_DATE + 14,
        'Should fail while active payments remain',
        true,
        NULL
    );
    IF COALESCE((v_reissue_blocked_res->>'success')::boolean, true)
       OR COALESCE(v_reissue_blocked_res->>'code', '') <> 'ACTIVE_PAYMENTS_REMAIN' THEN
        RAISE EXCEPTION 'Expected ACTIVE_PAYMENTS_REMAIN guard, got: %', v_reissue_blocked_res;
    END IF;

    -- Refund remaining payments, then reissue cleanly
    v_refund2_res := public.record_payment_refund_or_dispute_atomic(
        (v_pay2_res->>'payment_id')::uuid,
        'refunded',
        'Staging verification refund test (installment 2)',
        'stg-refund-2-' || gen_random_uuid()::text,
        NULL
    );
    v_refund3_res := public.record_payment_refund_or_dispute_atomic(
        (v_pay3_res->>'payment_id')::uuid,
        'refunded',
        'Staging verification refund test (installment 3)',
        'stg-refund-3-' || gen_random_uuid()::text,
        NULL
    );
    IF NOT COALESCE((v_refund2_res->>'success')::boolean, false)
       OR NOT COALESCE((v_refund3_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Refund RPC failed on remaining installments: %, %', v_refund2_res, v_refund3_res;
    END IF;

    v_reissue_res := public.reissue_replacement_invoice_atomic(
        v_invoice_id,
        CURRENT_DATE + 14,
        'Staging replacement invoice test',
        true,
        NULL
    );
    IF NOT COALESCE((v_reissue_res->>'success')::boolean, false) THEN
        RAISE EXCEPTION 'Reissue RPC failed: %', v_reissue_res;
    END IF;

    v_reissue_inv_id := (v_reissue_res->>'replacement_invoice_id')::uuid;
    IF v_reissue_inv_id IS NULL THEN
        RAISE EXCEPTION 'Replacement invoice ID missing from reissue RPC response: %', v_reissue_res;
    END IF;

    RAISE NOTICE 'PHASE 3.6 STAGING TRANSACTIONAL INTEGRATION TEST PASSED (rolling back fixture rows cleanly).';
END $$;

ROLLBACK;
