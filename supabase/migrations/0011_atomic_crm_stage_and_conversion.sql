-- ====================================================================
-- AVIO CLOUD — Migration 0011: Atomic CRM Stage Transitions, History & Conversion
-- Phase 2.1.1:
--   1. Case-insensitive unique protection on public.client_profiles(email)
--   2. Trigger-safe duplicate-free crm_stage_history coordination
--   3. Single-transaction atomic lead conversion RPC (convert_lead_to_client_atomic)
--   4. Single-transaction atomic stage transition + history RPC (update_management_lead_stage_atomic)
--   5. Strict SECURITY DEFINER, search_path, and service_role-only EXECUTE grants
--
-- IMPORTANT: DO NOT EXECUTE AUTOMATICALLY. Review before applying manually.
-- ====================================================================

BEGIN;

-- ====================================================================
-- 1. Enforce Case-Insensitive Email Uniqueness on public.client_profiles
-- ====================================================================
-- Pre-flight check aborts cleanly if legacy case-variant duplicates exist
-- before creating the functional unique index.

DO $$
DECLARE
    v_dup_clients INT;
BEGIN
    SELECT COUNT(*) INTO v_dup_clients FROM (
        SELECT LOWER(BTRIM(email)) AS norm_email
        FROM public.client_profiles
        WHERE email IS NOT NULL
        GROUP BY LOWER(BTRIM(email))
        HAVING COUNT(*) > 1
    ) d;

    IF v_dup_clients > 0 THEN
        RAISE EXCEPTION 'Migration 0011 pre-flight failed: % case-insensitive duplicate client_profiles email group(s) detected.', v_dup_clients;
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_client_profiles_email_lower
    ON public.client_profiles (LOWER(BTRIM(email)));

-- ====================================================================
-- 2. Coordinate Trigger trg_record_crm_stage_history With Atomic RPCs
-- ====================================================================
-- Preserves automatic audit history on direct SQL DML updates to
-- management_leads.pipeline_stage while preventing duplicate rows when
-- an atomic RPC sets the transaction-local GUC `app.skip_stage_history_trigger = 'true'`
-- and writes the authoritative crm_stage_history row with exact changed_by + reason.

CREATE OR REPLACE FUNCTION public.record_crm_stage_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
    IF (TG_OP = 'UPDATE' AND OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage) THEN
        IF COALESCE(current_setting('app.skip_stage_history_trigger', true), 'false') = 'true' THEN
            RETURN NEW;
        END IF;

        INSERT INTO public.crm_stage_history (
            lead_id,
            from_stage,
            to_stage,
            changed_by,
            reason,
            created_at
        ) VALUES (
            NEW.id,
            OLD.pipeline_stage,
            NEW.pipeline_stage,
            NEW.assigned_to,
            'Stage progression update',
            timezone('utc'::text, now())
        );
    END IF;
    RETURN NEW;
END;
$$;

-- ====================================================================
-- 3. Single-Transaction Atomic & Concurrent-Safe Lead Conversion RPC
-- ====================================================================
-- Guarantees:
--   - Row lock (FOR UPDATE) on management_leads
--   - Transaction-scoped advisory lock on normalized email + UNIQUE index + ON CONFLICT
--   - Idempotent reuse and preservation of existing converted_client_id
--   - Upgrades existing pending_onboarding client_profiles row to active (never touches management_services)
--   - Sets pipeline_stage = 'won', probability_percent = 100, converted_client_id
--   - Inserts single crm_stage_history entry ONLY when transitioning into 'won'
--   - Syncs affiliate_referrals within the same transaction
--   - Any failure rolls back the entire transaction cleanly (lead never left marked 'won' without client)

CREATE OR REPLACE FUNCTION public.convert_lead_to_client_atomic(
    p_lead_id    UUID,
    p_changed_by UUID DEFAULT NULL,
    p_reason     TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_lead              public.management_leads%ROWTYPE;
    v_client            public.client_profiles%ROWTYPE;
    v_updated_lead      public.management_leads%ROWTYPE;
    v_history_row       public.crm_stage_history%ROWTYPE;
    v_has_history       BOOLEAN := false;
    v_changed_by        UUID := NULL;
    v_clean_email       TEXT;
    v_client_id         UUID := NULL;
    v_is_new_client     BOOLEAN := false;
    v_previous_stage    TEXT;
    v_clean_reason      TEXT := COALESCE(NULLIF(BTRIM(p_reason), ''), 'Lead converted to client profile');
BEGIN
    IF p_lead_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_LEAD_ID',
            'error', 'Lead ID is required.'
        );
    END IF;

    -- Validate changed_by against admin_users(id) if supplied
    IF p_changed_by IS NOT NULL THEN
        SELECT id INTO v_changed_by
        FROM public.admin_users
        WHERE id = p_changed_by
        LIMIT 1;
    END IF;

    -- 1. Lock lead row to serialize concurrent conversions on the same lead
    SELECT *
    INTO v_lead
    FROM public.management_leads
    WHERE id = p_lead_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'LEAD_NOT_FOUND',
            'error', 'Lead not found.'
        );
    END IF;

    v_previous_stage := v_lead.pipeline_stage;
    v_clean_email := LOWER(BTRIM(COALESCE(v_lead.email, '')));

    -- Serialize concurrent client creations across different leads sharing the same email
    IF v_clean_email <> '' THEN
        PERFORM pg_advisory_xact_lock(hashtext(v_clean_email));
    END IF;

    -- 2. Preserve existing converted_client_id if valid
    IF v_lead.converted_client_id IS NOT NULL THEN
        SELECT *
        INTO v_client
        FROM public.client_profiles
        WHERE id = v_lead.converted_client_id
        FOR UPDATE;

        IF FOUND THEN
            v_client_id := v_client.id;
            IF v_client.status = 'pending_onboarding' THEN
                UPDATE public.client_profiles
                SET status = 'active',
                    updated_at = timezone('utc'::text, now())
                WHERE id = v_client_id;
            END IF;
        END IF;
    END IF;

    -- 3. Otherwise locate existing client profile case-insensitively by email
    IF v_client_id IS NULL THEN
        IF v_clean_email = '' THEN
            RETURN jsonb_build_object(
                'success', false,
                'code', 'INVALID_EMAIL',
                'error', 'Cannot convert lead to client profile without a valid email address.'
            );
        END IF;

        SELECT *
        INTO v_client
        FROM public.client_profiles
        WHERE LOWER(BTRIM(email)) = v_clean_email
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE;

        IF FOUND THEN
            v_client_id := v_client.id;
            IF v_client.status = 'pending_onboarding' THEN
                UPDATE public.client_profiles
                SET status = 'active',
                    updated_at = timezone('utc'::text, now())
                WHERE id = v_client_id;
            END IF;
        END IF;
    END IF;

    -- 4. Otherwise insert a single canonical client_profiles record with ON CONFLICT safety
    IF v_client_id IS NULL THEN
        INSERT INTO public.client_profiles (
            business_name,
            contact_name,
            email,
            phone,
            billing_address,
            status,
            currency
        ) VALUES (
            COALESCE(NULLIF(BTRIM(v_lead.business_name), ''), NULLIF(BTRIM(v_lead.contact_name), ''), v_clean_email),
            COALESCE(NULLIF(BTRIM(v_lead.contact_name), ''), v_clean_email),
            v_clean_email,
            COALESCE(v_lead.phone, ''),
            '{}'::jsonb,
            'active',
            'ZAR'
        )
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_client_id;

        IF v_client_id IS NOT NULL THEN
            v_is_new_client := true;
        ELSE
            -- Concurrent transaction won the insert race; re-select the winner
            SELECT id
            INTO v_client_id
            FROM public.client_profiles
            WHERE LOWER(BTRIM(email)) = v_clean_email
            ORDER BY created_at ASC
            LIMIT 1
            FOR UPDATE;

            IF v_client_id IS NULL THEN
                RAISE EXCEPTION 'Failed to resolve or create client profile during lead conversion.';
            END IF;
        END IF;
    END IF;

    -- 5. Atomically update management_leads and record single crm_stage_history row
    PERFORM set_config('app.skip_stage_history_trigger', 'true', true);

    UPDATE public.management_leads
    SET converted_client_id = COALESCE(v_lead.converted_client_id, v_client_id),
        pipeline_stage = 'won',
        probability_percent = 100,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_lead.id
    RETURNING * INTO v_updated_lead;

    IF v_previous_stage IS DISTINCT FROM 'won' THEN
        INSERT INTO public.crm_stage_history (
            lead_id,
            from_stage,
            to_stage,
            changed_by,
            reason,
            created_at
        ) VALUES (
            v_lead.id,
            v_previous_stage,
            'won',
            v_changed_by,
            v_clean_reason,
            timezone('utc'::text, now())
        )
        RETURNING * INTO v_history_row;
        v_has_history := true;
    END IF;

    -- 6. Sync affiliate_referrals within the same transaction
    UPDATE public.affiliate_referrals
    SET client_id = COALESCE(v_lead.converted_client_id, v_client_id),
        status = 'Active Client',
        is_locked = true,
        converted_at = COALESCE(converted_at, timezone('utc'::text, now())),
        updated_at = timezone('utc'::text, now())
    WHERE lead_id = v_lead.id
       OR (v_clean_email <> '' AND LOWER(BTRIM(referred_email)) = v_clean_email);

    RETURN jsonb_build_object(
        'success', true,
        'client_id', COALESCE(v_lead.converted_client_id, v_client_id),
        'is_new_client', v_is_new_client,
        'stage_changed', (v_previous_stage IS DISTINCT FROM 'won'),
        'from_stage', v_previous_stage,
        'to_stage', 'won',
        'lead', to_jsonb(v_updated_lead),
        'history_entry', CASE WHEN v_has_history THEN to_jsonb(v_history_row) ELSE NULL END
    );
END;
$$;

-- ====================================================================
-- 4. Single-Transaction Atomic Lead Update & Stage History RPC
-- ====================================================================
-- Used by ALL backend stage-changing paths:
--   - PATCH /api/portal/admin/management-leads/:id
--   - POST  /api/portal/admin/management-leads/:id/approve
--   - POST  /api/portal/admin/management-leads/:id/decline
--   - POST  /api/portal/admin/management-leads/bulk-decline
--
-- Guarantees:
--   - Enforces exact canonical stages: new, contacted, discovery, proposal, negotiation, won, lost
--   - Validates assigned_to against active admin_users
--   - Preserves existing converted_client_id
--   - When target stage is 'won', delegates to convert_lead_to_client_atomic inside the same
--     transaction and aborts/rolls back if conversion fails
--   - Prevents duplicate crm_stage_history entries (no-op stage updates insert 0 rows;
--     trigger skipped transaction-locally)

CREATE OR REPLACE FUNCTION public.update_management_lead_stage_atomic(
    p_lead_id      UUID,
    p_target_stage TEXT DEFAULT NULL,
    p_updates      JSONB DEFAULT '{}'::jsonb,
    p_changed_by   UUID DEFAULT NULL,
    p_reason       TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_lead              public.management_leads%ROWTYPE;
    v_updated_lead      public.management_leads%ROWTYPE;
    v_history_row       public.crm_stage_history%ROWTYPE;
    v_has_history       BOOLEAN := false;
    v_updates           JSONB := COALESCE(p_updates, '{}'::jsonb);
    v_previous_stage    TEXT;
    v_next_stage        TEXT;
    v_changed_by        UUID := NULL;
    v_assigned_to       UUID;
    v_admin_active      BOOLEAN;
    v_converted_id      UUID;
    v_prob              INT;
    v_deal_val          BIGINT;
    v_effective_email   TEXT;
    v_conv_res          JSONB;
BEGIN
    IF p_lead_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_LEAD_ID',
            'error', 'Lead ID is required.'
        );
    END IF;

    IF p_changed_by IS NOT NULL THEN
        SELECT id INTO v_changed_by
        FROM public.admin_users
        WHERE id = p_changed_by
        LIMIT 1;
    END IF;

    -- 1. Lock target lead row
    SELECT *
    INTO v_lead
    FROM public.management_leads
    WHERE id = p_lead_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'LEAD_NOT_FOUND',
            'error', 'Lead not found.'
        );
    END IF;

    v_previous_stage := v_lead.pipeline_stage;
    v_next_stage := COALESCE(
        NULLIF(LOWER(BTRIM(p_target_stage)), ''),
        NULLIF(LOWER(BTRIM(v_updates->>'pipeline_stage')), ''),
        v_previous_stage
    );

    IF v_next_stage NOT IN ('new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost') THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_STAGE',
            'error', format('Invalid pipeline stage "%s". Canonical stages are: new, contacted, discovery, proposal, negotiation, won, lost.', v_next_stage)
        );
    END IF;

    -- 2. Validate assigned_to if included in update payload
    v_assigned_to := v_lead.assigned_to;
    IF v_updates ? 'assigned_to' THEN
        IF v_updates->>'assigned_to' IS NULL OR BTRIM(v_updates->>'assigned_to') = '' THEN
            v_assigned_to := NULL;
        ELSE
            BEGIN
                v_assigned_to := BTRIM(v_updates->>'assigned_to')::uuid;
            EXCEPTION WHEN invalid_text_representation THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'code', 'INVALID_ASSIGNED_ADMIN',
                    'error', format('Invalid assigned administrator UUID "%s".', v_updates->>'assigned_to')
                );
            END;

            SELECT is_active INTO v_admin_active
            FROM public.admin_users
            WHERE id = v_assigned_to
            LIMIT 1;

            IF NOT FOUND THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'code', 'INVALID_ASSIGNED_ADMIN',
                    'error', format('Assigned administrator with ID "%s" does not exist.', v_assigned_to)
                );
            END IF;

            IF NOT v_admin_active THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'code', 'INACTIVE_ADMIN',
                    'error', 'Assigned administrator is inactive and cannot receive new assignments.'
                );
            END IF;
        END IF;
    END IF;

    -- 3. Never accept or modify converted_client_id via generic stage update;
    --    only convert_lead_to_client_atomic sets converted_client_id on 'won' conversion.
    v_converted_id := v_lead.converted_client_id;

    -- Pre-validate conversion email requirement before mutating lead row
    v_effective_email := LOWER(BTRIM(COALESCE(
        NULLIF(BTRIM(v_updates->>'email'), ''),
        v_lead.email,
        ''
    )));
    IF v_next_stage = 'won' AND v_converted_id IS NULL AND v_effective_email = '' THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_EMAIL',
            'error', 'Cannot convert lead to client profile without a valid email address.'
        );
    END IF;

    v_prob := CASE
        WHEN (v_updates ? 'probability_percent') AND jsonb_typeof(v_updates->'probability_percent') <> 'null'
            THEN (v_updates->>'probability_percent')::int
        WHEN v_next_stage = 'won' THEN 100
        WHEN v_next_stage = 'lost' THEN 0
        ELSE v_lead.probability_percent
    END;

    v_deal_val := CASE
        WHEN (v_updates ? 'deal_value_cents') AND jsonb_typeof(v_updates->'deal_value_cents') <> 'null'
            THEN (v_updates->>'deal_value_cents')::bigint
        ELSE v_lead.deal_value_cents
    END;

    IF COALESCE(v_deal_val, 0) < 0 OR COALESCE(v_prob, 0) < 0 OR COALESCE(v_prob, 0) > 100 THEN
        RETURN jsonb_build_object(
            'success', false,
            'code', 'INVALID_COMMERCIAL_VALUE',
            'error', 'Deal value cents must be non-negative and probability percent must be between 0 and 100.'
        );
    END IF;

    -- Suppress duplicate trigger; atomic function records authoritative stage history
    PERFORM set_config('app.skip_stage_history_trigger', 'true', true);

    -- 4. Update non-stage fields first (leave pipeline_stage at v_previous_stage if 'won'
    --    so convert_lead_to_client_atomic sees the true previous stage and rolls back cleanly on failure)
    UPDATE public.management_leads
    SET lead_source = COALESCE(NULLIF(BTRIM(v_updates->>'lead_source'), ''), v_lead.lead_source),
        business_name = COALESCE(NULLIF(BTRIM(v_updates->>'business_name'), ''), v_lead.business_name),
        contact_name = COALESCE(NULLIF(BTRIM(v_updates->>'contact_name'), ''), v_lead.contact_name),
        email = COALESCE(NULLIF(LOWER(BTRIM(v_updates->>'email')), ''), v_lead.email),
        phone = CASE WHEN v_updates ? 'phone' THEN (v_updates->>'phone') ELSE v_lead.phone END,
        service_interested = COALESCE(NULLIF(BTRIM(v_updates->>'service_interested'), ''), v_lead.service_interested),
        budget_range = CASE WHEN v_updates ? 'budget_range' THEN (v_updates->>'budget_range') ELSE v_lead.budget_range END,
        pipeline_stage = CASE WHEN v_next_stage = 'won' THEN v_previous_stage ELSE v_next_stage END,
        deal_value_cents = v_deal_val,
        probability_percent = v_prob,
        assigned_to = v_assigned_to,
        converted_client_id = v_converted_id,
        notes = CASE WHEN v_updates ? 'notes' THEN (v_updates->>'notes') ELSE v_lead.notes END,
        metadata = CASE
            WHEN (v_updates ? 'metadata') AND jsonb_typeof(v_updates->'metadata') = 'object'
                THEN v_updates->'metadata'
            ELSE v_lead.metadata
        END,
        updated_at = timezone('utc'::text, now())
    WHERE id = v_lead.id
    RETURNING * INTO v_updated_lead;

    -- 5. Branch: 'won' executes atomic conversion + history in this same transaction
    IF v_next_stage = 'won' THEN
        SELECT public.convert_lead_to_client_atomic(v_lead.id, v_changed_by, p_reason)
        INTO v_conv_res;

        IF COALESCE(v_conv_res->>'success', 'false') <> 'true' THEN
            -- Raise exception so PostgreSQL rolls back the entire transaction including step 4
            RAISE EXCEPTION USING
                ERRCODE = 'P0001',
                MESSAGE = COALESCE(v_conv_res->>'error', 'Atomic lead conversion failed.');
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'lead', v_conv_res->'lead',
            'client_id', v_conv_res->'client_id',
            'is_new_client', v_conv_res->'is_new_client',
            'stage_changed', (v_previous_stage IS DISTINCT FROM 'won'),
            'from_stage', v_previous_stage,
            'to_stage', 'won',
            'history_entry', v_conv_res->'history_entry'
        );
    END IF;

    -- 6. Non-'won' stage transition: insert single crm_stage_history row inside the same transaction
    IF v_previous_stage IS DISTINCT FROM v_next_stage THEN
        INSERT INTO public.crm_stage_history (
            lead_id,
            from_stage,
            to_stage,
            changed_by,
            reason,
            created_at
        ) VALUES (
            v_lead.id,
            v_previous_stage,
            v_next_stage,
            v_changed_by,
            NULLIF(BTRIM(p_reason), ''),
            timezone('utc'::text, now())
        )
        RETURNING * INTO v_history_row;
        v_has_history := true;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'lead', to_jsonb(v_updated_lead),
        'client_id', v_updated_lead.converted_client_id,
        'is_new_client', false,
        'stage_changed', (v_previous_stage IS DISTINCT FROM v_next_stage),
        'from_stage', v_previous_stage,
        'to_stage', v_next_stage,
        'history_entry', CASE WHEN v_has_history THEN to_jsonb(v_history_row) ELSE NULL END
    );
END;
$$;

-- ====================================================================
-- 5. Strict Least-Privilege Routine Grants (service_role Only)
-- ====================================================================
REVOKE ALL ON FUNCTION public.record_crm_stage_history()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_crm_stage_history()
    TO service_role;

REVOKE ALL ON FUNCTION public.convert_lead_to_client_atomic(UUID, UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.convert_lead_to_client_atomic(UUID, UUID, TEXT)
    TO service_role;

REVOKE ALL ON FUNCTION public.update_management_lead_stage_atomic(UUID, TEXT, JSONB, UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_management_lead_stage_atomic(UUID, TEXT, JSONB, UUID, TEXT)
    TO service_role;

COMMIT;
