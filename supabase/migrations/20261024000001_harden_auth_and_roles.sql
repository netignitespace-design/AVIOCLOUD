-- ====================================================================
-- AVIO CLOUD — Auth Hardening, Admin Role Verification & RLS Security
-- Version: 20261024000001_harden_auth_and_roles.sql
-- Description: Hardens administrator role authorization to prevent
--              privilege escalation via user-controlled metadata.
-- ====================================================================

-- 1. Create a dedicated admin_users table managed solely by system administrators
CREATE TABLE IF NOT EXISTS public.admin_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL DEFAULT 'AVIO Operations Admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_admin_users_email ON public.admin_users(email);
CREATE INDEX IF NOT EXISTS idx_admin_users_user_id ON public.admin_users(user_id);

-- Enable RLS on admin_users
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- 2. Hardened is_admin() function:
-- Checks trusted app_metadata->>'role' = 'admin' (service_role only, client cannot edit)
-- OR checks presence in public.admin_users table
-- OR checks designated operations emails from signed JWT
-- NEVER trusts user-editable raw_user_meta_data!
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN (
        coalesce(current_setting('request.jwt.claims', true)::jsonb->'app_metadata'->>'role', '') = 'admin'
        OR EXISTS (
            SELECT 1 FROM public.admin_users au
            WHERE au.user_id = auth.uid()
               OR au.email = lower(trim(coalesce(current_setting('request.jwt.claims', true)::jsonb->>'email', '')))
        )
        OR lower(trim(coalesce(current_setting('request.jwt.claims', true)::jsonb->>'email', ''))) IN ('admin@aviocloud.co.za')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. RLS Policies for admin_users:
-- Only verified administrators can view admin users
DO $$ BEGIN
    DROP POLICY IF EXISTS "Admins can view admin_users" ON public.admin_users;
EXCEPTION WHEN undefined_object THEN null;
END $$;

CREATE POLICY "Admins can view admin_users"
    ON public.admin_users
    FOR SELECT
    TO authenticated
    USING (public.is_admin());

-- 4. Helper function to check if current user is an active client
CREATE OR REPLACE FUNCTION public.is_active_client()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.client_profiles cp
        WHERE cp.user_id = auth.uid()
          AND cp.status = 'Active'
          AND cp.portal_status = 'Active'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
