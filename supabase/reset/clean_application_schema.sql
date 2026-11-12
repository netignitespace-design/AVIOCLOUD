-- ====================================================================
-- AVIO CLOUD — Safe Application Schema Reset Script
-- File: supabase/reset/clean_application_schema.sql
-- ====================================================================
-- PRECAUTIONS & SAFETY:
-- 1. This script targets application-owned objects in the 'public' schema only.
-- 2. It drops child tables first in strict reverse dependency order.
-- 3. Dropping tables automatically cascades and removes all associated triggers.
-- 4. IT PRESERVES ALL SUPABASE PLATFORM SCHEMAS:
--    - auth (User identities and credential stores)
--    - storage (Buckets and objects)
--    - extensions (uuid-ossp, pgcrypto, etc.)
--    - graphql, realtime, and vault infrastructure.
-- 5. It does NOT use 'DROP SCHEMA public CASCADE'.
-- 6. It does NOT use 'SET session_replication_role = replica'.
-- ====================================================================

-- CHECKPOINT 1: Verification Notice
DO $$
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'AVIO CLOUD — Safe Application Schema Reset Initiated';
    RAISE NOTICE 'Timestamp: %', timezone('utc'::text, now());
    RAISE NOTICE 'Operating Schema: public';
    RAISE NOTICE '=======================================================';
END;
$$ LANGUAGE plpgsql;

-- STEP 1: Safely Drop Cross-Table Foreign Key Constraints (if tables exist)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'direct_orders') THEN
        ALTER TABLE public.direct_orders DROP CONSTRAINT IF EXISTS fk_direct_orders_invoice;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'affiliate_commissions') THEN
        ALTER TABLE public.affiliate_commissions DROP CONSTRAINT IF EXISTS fk_commissions_payout;
    END IF;
END $$;

-- STEP 2: Drop Application-Owned Tables in Strict Reverse Topological Dependency Order
-- Note: Dropping a table with CASCADE drops its indexes, triggers, and foreign key constraints automatically
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.crm_followups CASCADE;
DROP TABLE IF EXISTS public.crm_stage_history CASCADE;
DROP TABLE IF EXISTS public.ticket_messages CASCADE;
DROP TABLE IF EXISTS public.support_tickets CASCADE;
DROP TABLE IF EXISTS public.project_deliverables CASCADE;
DROP TABLE IF EXISTS public.projects CASCADE;
DROP TABLE IF EXISTS public.affiliate_commissions CASCADE;
DROP TABLE IF EXISTS public.affiliate_payouts CASCADE;
DROP TABLE IF EXISTS public.affiliate_clicks CASCADE;
DROP TABLE IF EXISTS public.affiliate_referrals CASCADE;
DROP TABLE IF EXISTS public.affiliate_applications CASCADE;
DROP TABLE IF EXISTS public.affiliate_settings CASCADE;
DROP TABLE IF EXISTS public.affiliates CASCADE;
DROP TABLE IF EXISTS public.webhook_events CASCADE;
DROP TABLE IF EXISTS public.checkout_sessions CASCADE;
DROP TABLE IF EXISTS public.payments CASCADE;
DROP TABLE IF EXISTS public.invoice_items CASCADE;
DROP TABLE IF EXISTS public.invoices CASCADE;
DROP TABLE IF EXISTS public.direct_orders CASCADE;
DROP TABLE IF EXISTS public.management_services CASCADE;
DROP TABLE IF EXISTS public.service_packages CASCADE;
DROP TABLE IF EXISTS public.management_leads CASCADE;
DROP TABLE IF EXISTS public.client_invitations CASCADE;
DROP TABLE IF EXISTS public.client_profiles CASCADE;
DROP TABLE IF EXISTS public.admin_users CASCADE;

-- STEP 3: Drop Obsolete Legacy Tables and Views (if present from previous migrations)
DROP TABLE IF EXISTS public.websites CASCADE;
DROP VIEW IF EXISTS public.websites CASCADE;

-- STEP 4: Drop Custom Application Helper Functions
DROP FUNCTION IF EXISTS public.is_admin() CASCADE;
DROP FUNCTION IF EXISTS public.is_admin_user() CASCADE;
DROP FUNCTION IF EXISTS public.get_current_client_id() CASCADE;
DROP FUNCTION IF EXISTS public.get_current_affiliate_id() CASCADE;
DROP FUNCTION IF EXISTS public.record_crm_stage_history() CASCADE;
DROP FUNCTION IF EXISTS public.reconcile_invoice_on_payment() CASCADE;
DROP FUNCTION IF EXISTS public.handle_updated_at() CASCADE;

-- CHECKPOINT 2: Confirm Reset Completion
DO $$
BEGIN
    RAISE NOTICE '=======================================================';
    RAISE NOTICE 'AVIO CLOUD — Safe Reset Completed Successfully.';
    RAISE NOTICE 'Public application tables, functions, and views removed.';
    RAISE NOTICE 'Auth, Storage, and Extensions remain completely intact.';
    RAISE NOTICE 'Database is clean and ready for Migration Execution.';
    RAISE NOTICE '=======================================================';
END;
$$ LANGUAGE plpgsql;
