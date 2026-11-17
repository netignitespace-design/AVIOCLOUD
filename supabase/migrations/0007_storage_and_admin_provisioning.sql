-- ====================================================================
-- AVIO CLOUD — Schema Migration 0007: Storage Buckets & Admin Provisioning
-- Configures storage buckets (contracts, ticket attachments, branding)
-- and provisions authoritative administrator for kay@aviocloud.space
-- ====================================================================

-- 1. Configure Storage Buckets
-- Insert bucket records into storage.buckets if not already present
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
(
    'contracts-and-documents',
    'contracts-and-documents',
    false, -- Private bucket (accessed via signed URLs)
    15728640, -- 15 MB
    ARRAY['application/pdf', 'image/png', 'image/jpeg']::text[]
),
(
    'ticket-attachments',
    'ticket-attachments',
    false, -- Private bucket (accessed via signed URLs)
    26214400, -- 25 MB
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'application/zip']::text[]
),
(
    'branding-assets',
    'branding-assets',
    true,  -- Public read
    5242880,  -- 5 MB
    ARRAY['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/x-icon']::text[]
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Link an already-created Supabase Auth user to the authoritative admin record.
-- Passwords must only be created/reset through Supabase Auth. This migration
-- intentionally contains no password, password hash, or password-reset logic.
DO $$
DECLARE
    v_admin_email TEXT := 'kay@aviocloud.space';
    v_auth_user_id UUID;
BEGIN
    SELECT id INTO v_auth_user_id
    FROM auth.users
    WHERE lower(email) = lower(v_admin_email)
    LIMIT 1;

    IF v_auth_user_id IS NULL THEN
        RAISE EXCEPTION
            'Admin Auth user % does not exist. Create the user securely in Supabase Auth first, then rerun this migration.',
            v_admin_email;
    END IF;

    INSERT INTO public.admin_users (
        user_id,
        email,
        full_name,
        role,
        is_active,
        created_at,
        updated_at
    ) VALUES (
        v_auth_user_id,
        v_admin_email,
        'AVIO Cloud Operations',
        'super_admin',
        true,
        timezone('utc'::text, now()),
        timezone('utc'::text, now())
    )
    ON CONFLICT (email) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        full_name = EXCLUDED.full_name,
        role = 'super_admin',
        is_active = true,
        updated_at = timezone('utc'::text, now());

    RAISE NOTICE
        'Admin user % linked to public.admin_users as super_admin. Password was not changed.',
        v_admin_email;
END;
$$ LANGUAGE plpgsql;
