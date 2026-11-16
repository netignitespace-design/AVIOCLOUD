-- ============================================================================
-- AVIO CLOUD — Phase 3.6 Staging Read-Only Verification: Function Signatures
-- Verifies exact parameter types, SECURITY DEFINER, and pinned search_path.
-- ============================================================================

WITH expected_functions(proname, expected_args) AS (
    VALUES
        ('get_effective_tax_policy', 'p_as_of_date date'),
        ('get_effective_vat_rate_bps', 'p_as_of_date date'),
        ('round_mul_div_half_up_bigint', 'p_value numeric, p_multiplier numeric, p_divisor numeric'),
        ('enforce_payment_vat_immutability', ''),
        ('allocate_or_get_payment_vat_cents', 'p_invoice_id uuid, p_payment_id uuid, p_payment_amount_cents bigint'),
        ('backfill_legacy_payment_vat_allocations', ''),
        ('reconcile_invoice_on_payment', ''),
        ('settle_invoice_payment_atomic', 'p_invoice_id uuid, p_amount_cents bigint, p_gateway text, p_gateway_reference text, p_currency text, p_gateway_channel text, p_raw_payload jsonb, p_session_reference text, p_idempotency_key text, p_event_type text, p_event_id text'),
        ('enforce_commission_and_reversal_immutability', ''),
        ('reverse_affiliate_commission_atomic', 'p_payment_id uuid, p_reversal_type text, p_reason text, p_idempotency_key text, p_actor_auth_user_id uuid'),
        ('commission_payment_is_settled', 'p_payment_id uuid'),
        ('record_payment_refund_or_dispute_atomic', 'p_payment_id uuid, p_target_status text, p_reason text, p_idempotency_key text, p_actor_auth_user_id uuid'),
        ('reissue_replacement_invoice_atomic', 'p_original_invoice_id uuid, p_new_due_date date, p_reason text, p_apply_current_tax_policy boolean, p_actor_auth_user_id uuid'),
        ('process_affiliate_payout_eft_atomic', 'p_affiliate_id uuid, p_bank_reference text, p_idempotency_key text, p_commission_ids uuid[], p_requested_amount_cents bigint, p_notes text, p_actor_auth_user_id uuid')
)
SELECT
    e.proname,
    pg_get_function_identity_arguments(p.oid) AS actual_identity_args,
    pg_get_function_result(p.oid) AS return_type,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config,
    CASE
        WHEN p.oid IS NULL THEN 'MISSING'
        WHEN pg_get_function_identity_arguments(p.oid) = e.expected_args
         AND p.prosecdef = true
         AND EXISTS (
             SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
             WHERE cfg LIKE 'search_path=%'
         ) THEN 'OK'
        ELSE 'CHECK_CONFIG'
    END AS status
FROM expected_functions e
LEFT JOIN pg_proc p
       ON p.pronamespace = 'public'::regnamespace
      AND p.proname = e.proname
ORDER BY e.proname;

-- Assert zero missing functions or unpinned search_path
DO $$
DECLARE
    v_bad_count INT;
BEGIN
    SELECT COUNT(*) INTO v_bad_count
    FROM (
        VALUES
            ('get_effective_tax_policy'),
            ('get_effective_vat_rate_bps'),
            ('round_mul_div_half_up_bigint'),
            ('allocate_or_get_payment_vat_cents'),
            ('settle_invoice_payment_atomic'),
            ('reverse_affiliate_commission_atomic'),
            ('record_payment_refund_or_dispute_atomic'),
            ('reissue_replacement_invoice_atomic'),
            ('process_affiliate_payout_eft_atomic')
    ) AS req(fn_name)
    LEFT JOIN pg_proc p
           ON p.pronamespace = 'public'::regnamespace
          AND p.proname = req.fn_name
    WHERE p.oid IS NULL
       OR p.prosecdef IS NOT TRUE
       OR NOT EXISTS (
           SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
           WHERE cfg LIKE 'search_path=%'
       );

    IF v_bad_count > 0 THEN
        RAISE EXCEPTION 'Function signature / SECURITY DEFINER / search_path check failed for % function(s).', v_bad_count;
    END IF;
END $$;
