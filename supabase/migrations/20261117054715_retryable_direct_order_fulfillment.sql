-- Atomic, idempotent, retryable provisioning after payment settlement.
-- Keep the existing payment ledger and invoice settlement function unchanged.

ALTER TABLE public.direct_orders
  ADD COLUMN IF NOT EXISTS fulfillment_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fulfillment_last_error text,
  ADD COLUMN IF NOT EXISTS fulfilled_at timestamptz;

ALTER TABLE public.management_services
  ADD COLUMN IF NOT EXISTS direct_order_id uuid
    REFERENCES public.direct_orders(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS management_services_direct_order_id_uidx
  ON public.management_services (direct_order_id)
  WHERE direct_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS direct_orders_pending_fulfillment_idx
  ON public.direct_orders (fulfillment_attempts, updated_at, created_at)
  WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.fulfill_direct_order_after_payment(p_invoice_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.direct_orders%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_client public.client_profiles%ROWTYPE;
  v_invitation public.client_invitations%ROWTYPE;
  v_match_count integer := 0;
  v_client_id uuid;
  v_service_id uuid;
  v_invitation_token text;
  v_email text;
  v_interval text;
  v_renewal_days integer;
  v_error text;
  v_sqlstate text;
BEGIN
  IF p_invoice_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invoice ID is required.');
  END IF;

  SELECT o.* INTO v_order
    FROM public.direct_orders AS o
   WHERE o.invoice_id = p_invoice_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'has_direct_order', false, 'fulfilled', false);
  END IF;

  SELECT i.* INTO v_invoice
    FROM public.invoices AS i
   WHERE i.id = p_invoice_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'The order invoice could not be found.');
  END IF;

  IF v_order.status = 'abandoned' THEN
    RETURN jsonb_build_object('success', true, 'has_direct_order', true, 'fulfilled', false, 'skipped', true);
  END IF;

  IF v_order.status = 'completed' THEN
    SELECT ms.id INTO v_service_id
      FROM public.management_services AS ms
     WHERE ms.direct_order_id = v_order.id
     LIMIT 1;

    IF v_service_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'has_direct_order', true, 'manual_review', true,
        'error', 'Completed order is missing its linked service; manual reconciliation is required.');
    END IF;

    IF v_order.client_id IS NOT NULL THEN
      SELECT ci.* INTO v_invitation
        FROM public.client_invitations AS ci
       WHERE ci.client_id = v_order.client_id
         AND lower(ci.email) = lower(v_order.contact_email)
         AND ci.status = 'pending'
         AND ci.expires_at > now()
       ORDER BY ci.created_at DESC
       LIMIT 1;
      IF FOUND THEN
        v_invitation_token := v_invitation.invitation_token;
      END IF;
    END IF;

    RETURN jsonb_build_object('success', true, 'has_direct_order', true, 'fulfilled', true,
      'duplicate', true, 'direct_order_id', v_order.id, 'client_id', v_order.client_id,
      'service_id', v_service_id, 'invitation_token', v_invitation_token,
      'package_name', v_order.package_name, 'business_name', v_order.business_name,
      'contact_name', v_order.contact_name);
  END IF;

  IF v_order.status <> 'pending' THEN
    RETURN jsonb_build_object('success', false, 'has_direct_order', true,
      'error', 'The direct order is not eligible for fulfillment.');
  END IF;

  -- No activation while any invoice balance remains.
  IF lower(coalesce(v_invoice.status, '')) <> 'paid'
     OR coalesce(v_invoice.remaining_balance_cents, 0) > 0 THEN
    RETURN jsonb_build_object('success', true, 'has_direct_order', true,
      'fulfilled', false, 'awaiting_full_payment', true);
  END IF;

  -- All provisioning changes are one subtransaction. On failure PostgreSQL rolls
  -- them back before the exception handler records the retry diagnostic.
  BEGIN
    v_email := lower(btrim(coalesce(v_order.contact_email, '')));
    IF v_email = '' OR position('@' in v_email) < 2 THEN
      RAISE EXCEPTION 'Direct order does not contain a valid contact email.';
    END IF;

    IF v_order.client_id IS NOT NULL
       AND v_invoice.client_id IS NOT NULL
       AND v_order.client_id <> v_invoice.client_id THEN
      RAISE EXCEPTION 'Direct order and invoice reference different client profiles.';
    END IF;

    v_client_id := coalesce(v_order.client_id, v_invoice.client_id);
    IF v_client_id IS NOT NULL THEN
      SELECT cp.* INTO v_client
        FROM public.client_profiles AS cp
       WHERE cp.id = v_client_id
       FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'The direct order client profile no longer exists.';
      END IF;
    ELSE
      SELECT count(*) INTO v_match_count
        FROM public.client_profiles AS cp
       WHERE lower(cp.email) = v_email;

      IF v_match_count > 1 THEN
        RAISE EXCEPTION 'Multiple client profiles match the direct order contact email.';
      ELSIF v_match_count = 1 THEN
        SELECT cp.* INTO v_client
          FROM public.client_profiles AS cp
         WHERE lower(cp.email) = v_email
         ORDER BY cp.created_at
         LIMIT 1
         FOR UPDATE;
      ELSE
        INSERT INTO public.client_profiles (
          business_name, contact_name, email, phone, status, currency
        )
        VALUES (
          coalesce(nullif(btrim(v_order.business_name), ''), nullif(btrim(v_order.contact_name), ''), v_email),
          coalesce(nullif(btrim(v_order.contact_name), ''), nullif(btrim(v_order.business_name), ''), v_email),
          v_email, v_order.contact_phone, 'active', coalesce(v_invoice.currency, 'ZAR')
        )
        RETURNING * INTO v_client;
      END IF;
      v_client_id := v_client.id;
    END IF;

    IF lower(coalesce(v_client.status, '')) IN ('suspended', 'archived') THEN
      RAISE EXCEPTION 'Suspended or archived client profiles cannot be activated by payment fulfillment.';
    END IF;

    IF v_client.user_id IS NULL AND lower(btrim(v_client.email)) <> v_email THEN
      RAISE EXCEPTION 'The order contact email does not match the unlinked client profile email.';
    END IF;

    IF v_client.status = 'pending_onboarding' THEN
      UPDATE public.client_profiles
         SET status = 'active', updated_at = now()
       WHERE id = v_client.id
       RETURNING * INTO v_client;
    END IF;

    IF v_invoice.client_id IS NOT NULL AND v_invoice.client_id <> v_client.id THEN
      RAISE EXCEPTION 'Invoice is already linked to a different client profile.';
    END IF;

    UPDATE public.invoices
       SET client_id = v_client.id, updated_at = now()
     WHERE id = p_invoice_id;

    SELECT ms.id INTO v_service_id
      FROM public.management_services AS ms
     WHERE ms.direct_order_id = v_order.id
     LIMIT 1
     FOR UPDATE;

    v_interval := CASE
      WHEN lower(coalesce(v_order.billing_interval, 'monthly')) = 'annual' THEN 'annual'
      ELSE 'monthly'
    END;
    v_renewal_days := CASE WHEN v_interval = 'annual' THEN 365 ELSE 30 END;

    IF v_service_id IS NULL THEN
      INSERT INTO public.management_services (
        client_id, service_type, service_status, agreed_price_cents,
        package_id, package_price_cents, billing_interval, billing_frequency,
        domain, start_date, next_renewal_date, metadata, direct_order_id
      )
      VALUES (
        v_client.id, v_order.package_name, 'active', v_order.package_price_cents,
        v_order.package_id, v_order.package_price_cents, v_interval, v_interval,
        v_order.website_url, current_date, current_date + v_renewal_days,
        jsonb_build_object('source', 'direct_order_payment_fulfillment',
          'directOrderId', v_order.id::text, 'invoiceId', p_invoice_id::text),
        v_order.id
      )
      RETURNING id INTO v_service_id;
    END IF;

    IF v_client.user_id IS NULL THEN
      SELECT ci.* INTO v_invitation
        FROM public.client_invitations AS ci
       WHERE ci.client_id = v_client.id
         AND lower(ci.email) = lower(v_client.email)
       ORDER BY ci.created_at DESC
       LIMIT 1
       FOR UPDATE;

      IF NOT FOUND THEN
        v_invitation_token := 'inv_' || replace(gen_random_uuid()::text, '-', '');
        INSERT INTO public.client_invitations (
          client_id, email, invitation_token, status, expires_at, created_by
        )
        VALUES (v_client.id, v_client.email, v_invitation_token, 'pending',
          now() + interval '14 days', NULL);
      ELSIF v_invitation.status = 'pending' AND v_invitation.expires_at > now() THEN
        v_invitation_token := v_invitation.invitation_token;
      ELSIF v_invitation.status IN ('pending', 'expired') THEN
        v_invitation_token := 'inv_' || replace(gen_random_uuid()::text, '-', '');
        UPDATE public.client_invitations
           SET invitation_token = v_invitation_token, status = 'pending',
               accepted_at = NULL, expires_at = now() + interval '14 days'
         WHERE id = v_invitation.id;
      ELSIF v_invitation.status = 'accepted' THEN
        RAISE EXCEPTION 'An accepted invitation exists but the client is not linked to an Auth user.';
      ELSE
        RAISE EXCEPTION 'A revoked portal invitation requires administrative review.';
      END IF;
    END IF;

    UPDATE public.direct_orders
       SET status = 'completed',
           client_id = v_client.id,
           fulfillment_attempts = fulfillment_attempts + 1,
           fulfillment_last_error = NULL,
           fulfilled_at = now(),
           updated_at = now()
     WHERE id = v_order.id;

    RETURN jsonb_build_object('success', true, 'has_direct_order', true, 'fulfilled', true,
      'duplicate', false, 'direct_order_id', v_order.id, 'client_id', v_client.id,
      'service_id', v_service_id, 'invitation_token', v_invitation_token,
      'package_name', v_order.package_name, 'business_name', v_client.business_name,
      'contact_name', v_client.contact_name);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT, v_sqlstate = RETURNED_SQLSTATE;
    UPDATE public.direct_orders
       SET fulfillment_attempts = fulfillment_attempts + 1,
           fulfillment_last_error = left(coalesce(v_error, 'Unknown fulfillment error.'), 500),
           updated_at = now()
     WHERE id = v_order.id;
    RETURN jsonb_build_object('success', false, 'has_direct_order', true,
      'error', 'Service provisioning did not complete. The order remains pending for automatic retry.',
      'sqlstate', v_sqlstate);
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.process_pending_direct_order_fulfillments(p_limit integer DEFAULT 5)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_row record;
  v_result jsonb;
  v_limit integer := least(greatest(coalesce(p_limit, 5), 1), 20);
  v_processed integer := 0;
  v_completed integer := 0;
  v_failed integer := 0;
  v_completed_orders jsonb := '[]'::jsonb;
BEGIN
  FOR v_row IN
    SELECT o.invoice_id
      FROM public.direct_orders AS o
      JOIN public.invoices AS i ON i.id = o.invoice_id
     WHERE o.status = 'pending'
       AND i.status = 'paid'
       AND i.remaining_balance_cents = 0
     ORDER BY o.fulfillment_attempts ASC, o.updated_at ASC, o.created_at ASC
     LIMIT v_limit
     FOR UPDATE OF o SKIP LOCKED
  LOOP
    v_result := public.fulfill_direct_order_after_payment(v_row.invoice_id);
    v_processed := v_processed + 1;
    IF coalesce((v_result ->> 'success')::boolean, false)
       AND coalesce((v_result ->> 'fulfilled')::boolean, false) THEN
      v_completed := v_completed + 1;
      IF NOT coalesce((v_result ->> 'duplicate')::boolean, false) THEN
        v_completed_orders := v_completed_orders || jsonb_build_array(v_result);
      END IF;
    ELSIF NOT coalesce((v_result ->> 'success')::boolean, false) THEN
      v_failed := v_failed + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('processed', v_processed, 'completed', v_completed,
    'failed', v_failed, 'completed_orders', v_completed_orders);
END;
$function$;

REVOKE ALL ON FUNCTION public.fulfill_direct_order_after_payment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_direct_order_after_payment(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.process_pending_direct_order_fulfillments(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_pending_direct_order_fulfillments(integer) TO service_role;
