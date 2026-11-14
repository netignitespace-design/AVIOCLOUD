-- ====================================================================
-- AVIO CLOUD — Schema Migration 0008: Unified Follow-ups & Reminders
-- Extends existing canonical table: public.crm_followups
-- Preserves the 27-table architecture (no duplicate follow-up tables)
--
-- IMPORTANT: Review carefully and execute manually in Supabase SQL Editor.
-- Compatible with existing public.crm_followups records.
-- ====================================================================

BEGIN;

-- 1. Drop legacy NOT NULL on lead_id so follow-ups can link to any ONE primary entity
ALTER TABLE public.crm_followups
    ALTER COLUMN lead_id DROP NOT NULL;

-- 2. Replace CASCADE on lead_id FK with RESTRICT so deleting a lead cannot
--    silently destroy follow-up history or violate the single-primary-link invariant
ALTER TABLE public.crm_followups
    DROP CONSTRAINT IF EXISTS crm_followups_lead_id_fkey;

ALTER TABLE public.crm_followups
    ADD CONSTRAINT crm_followups_lead_id_fkey
    FOREIGN KEY (lead_id) REFERENCES public.management_leads(id) ON DELETE RESTRICT;

-- 3. Add nullable UUID foreign keys to the remaining canonical parent entities
ALTER TABLE public.crm_followups
    ADD COLUMN IF NOT EXISTS client_id UUID REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES public.invoices(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS management_service_id UUID REFERENCES public.management_services(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS affiliate_id UUID REFERENCES public.affiliates(id) ON DELETE RESTRICT;

-- 4. Add unified operational, ownership, reminder, and automation columns
ALTER TABLE public.crm_followups
    ADD COLUMN IF NOT EXISTS title TEXT,
    ADD COLUMN IF NOT EXISTS category TEXT,
    ADD COLUMN IF NOT EXISTS priority TEXT,
    ADD COLUMN IF NOT EXISTS outcome TEXT,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS completed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    ADD COLUMN IF NOT EXISTS automation_key TEXT,
    ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS source TEXT;

-- 5. Safely backfill existing crm_followups rows before applying NOT NULL / CHECK constraints
UPDATE public.crm_followups
SET
    title = COALESCE(
        NULLIF(btrim(title), ''),
        CASE lower(coalesce(followup_type, 'task'))
            WHEN 'call' THEN 'Call Follow-up'
            WHEN 'email' THEN 'Email Follow-up'
            WHEN 'meeting' THEN 'Meeting Follow-up'
            ELSE 'Task Follow-up'
        END
    ),
    category = COALESCE(
        NULLIF(lower(btrim(category)), ''),
        CASE
            WHEN lead_id IS NOT NULL THEN 'sales'
            WHEN client_id IS NOT NULL THEN 'client'
            ELSE 'operations'
        END
    ),
    priority = COALESCE(NULLIF(lower(btrim(priority)), ''), 'normal'),
    source = COALESCE(NULLIF(lower(btrim(source)), ''), 'manual'),
    updated_at = COALESCE(updated_at, completed_at, created_at, timezone('utc'::text, now()));

-- Normalize any legacy status values while preserving operational meaning
-- Overdue is NEVER persisted; it is calculated dynamically at query/render time.
UPDATE public.crm_followups
SET status = CASE lower(btrim(coalesce(status, 'pending')))
    WHEN 'pending' THEN 'pending'
    WHEN 'open' THEN 'pending'
    WHEN 'todo' THEN 'pending'
    WHEN 'scheduled' THEN 'pending'
    WHEN 'overdue' THEN 'pending'
    WHEN 'in_progress' THEN 'in_progress'
    WHEN 'in progress' THEN 'in_progress'
    WHEN 'active' THEN 'in_progress'
    WHEN 'completed' THEN 'completed'
    WHEN 'done' THEN 'completed'
    WHEN 'closed' THEN 'completed'
    WHEN 'cancelled' THEN 'cancelled'
    WHEN 'canceled' THEN 'cancelled'
    WHEN 'void' THEN 'cancelled'
    ELSE 'pending'
END;

-- Enforce NOT NULL & column defaults after backfill
ALTER TABLE public.crm_followups
    ALTER COLUMN title SET NOT NULL,
    ALTER COLUMN category SET NOT NULL,
    ALTER COLUMN category SET DEFAULT 'sales',
    ALTER COLUMN priority SET NOT NULL,
    ALTER COLUMN priority SET DEFAULT 'normal',
    ALTER COLUMN status SET NOT NULL,
    ALTER COLUMN status SET DEFAULT 'pending',
    ALTER COLUMN source SET NOT NULL,
    ALTER COLUMN source SET DEFAULT 'manual';

-- 6. Drop any prior CHECK constraints on status / category / priority / source / title / single-link
--    before applying canonical constraints cleanly
DO $$
DECLARE
    v_con RECORD;
BEGIN
    FOR v_con IN
        SELECT conname, pg_get_constraintdef(oid) AS def
        FROM pg_constraint
        WHERE conrelid = 'public.crm_followups'::regclass
          AND contype = 'c'
    LOOP
        IF v_con.def ~* '\m(status|category|priority|source|title|num_nonnulls)\M'
           AND v_con.def !~* '\mfollowup_type\M' THEN
            EXECUTE format('ALTER TABLE public.crm_followups DROP CONSTRAINT IF EXISTS %I', v_con.conname);
        END IF;
    END LOOP;
END;
$$;

ALTER TABLE public.crm_followups
    DROP CONSTRAINT IF EXISTS chk_crm_followups_title_not_blank,
    DROP CONSTRAINT IF EXISTS chk_crm_followups_category,
    DROP CONSTRAINT IF EXISTS chk_crm_followups_priority,
    DROP CONSTRAINT IF EXISTS chk_crm_followups_status,
    DROP CONSTRAINT IF EXISTS chk_crm_followups_source,
    DROP CONSTRAINT IF EXISTS chk_crm_followups_single_primary_link;

ALTER TABLE public.crm_followups
    ADD CONSTRAINT chk_crm_followups_title_not_blank
        CHECK (length(btrim(title)) > 0),
    ADD CONSTRAINT chk_crm_followups_category
        CHECK (category IN ('sales', 'client', 'operations')),
    ADD CONSTRAINT chk_crm_followups_priority
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    ADD CONSTRAINT chk_crm_followups_status
        CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    ADD CONSTRAINT chk_crm_followups_source
        CHECK (source IN ('manual', 'automation')),
    ADD CONSTRAINT chk_crm_followups_single_primary_link
        CHECK (
            num_nonnulls(
                lead_id,
                client_id,
                project_id,
                invoice_id,
                management_service_id,
                affiliate_id
            ) = 1
        );

-- Unique constraint on automation_key for idempotent automated follow-up creation
-- PostgreSQL allows multiple NULL values while enforcing uniqueness for all non-null keys.
ALTER TABLE public.crm_followups
    DROP CONSTRAINT IF EXISTS uq_crm_followups_automation_key;

ALTER TABLE public.crm_followups
    ADD CONSTRAINT uq_crm_followups_automation_key UNIQUE (automation_key);

-- 7. Updated timestamp trigger (reuses existing public.handle_updated_at())
DROP TRIGGER IF EXISTS set_crm_followups_updated_at ON public.crm_followups;

CREATE TRIGGER set_crm_followups_updated_at
    BEFORE UPDATE ON public.crm_followups
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 8. Operational & foreign-key indexes
CREATE INDEX IF NOT EXISTS idx_crm_followups_scheduled_status
    ON public.crm_followups(scheduled_at, status);

CREATE INDEX IF NOT EXISTS idx_crm_followups_assigned_scheduled
    ON public.crm_followups(assigned_to, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_crm_followups_lead_id
    ON public.crm_followups(lead_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_client_id
    ON public.crm_followups(client_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_project_id
    ON public.crm_followups(project_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_invoice_id
    ON public.crm_followups(invoice_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_management_service_id
    ON public.crm_followups(management_service_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_affiliate_id
    ON public.crm_followups(affiliate_id);

CREATE INDEX IF NOT EXISTS idx_crm_followups_category_status
    ON public.crm_followups(category, status);

-- 9. Least-Privilege RLS & Grants for public.crm_followups ONLY
--    - Anonymous users: zero access
--    - Clients & Affiliates: zero access (never expose internal follow-up notes)
--    - Authenticated non-admins: blocked by revoked table grants + strict is_admin() RLS
--    - Backend service_role: full administrative operational access (after independent backend auth)
ALTER TABLE public.crm_followups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage crm_followups" ON public.crm_followups;

CREATE POLICY "Admins manage crm_followups"
    ON public.crm_followups
    FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

REVOKE ALL ON TABLE public.crm_followups FROM PUBLIC;
REVOKE ALL ON TABLE public.crm_followups FROM anon;
REVOKE ALL ON TABLE public.crm_followups FROM authenticated;

GRANT ALL ON TABLE public.crm_followups TO service_role;

COMMIT;
