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

-- 2. Provision Supabase Auth User & Authoritative Admin Record
-- Sets up kay@aviocloud.space with password '@Kagiso1996king' in auth.users and public.admin_users
DO $$
DECLARE
    v_admin_email TEXT := 'kay@aviocloud.space';
    v_admin_password TEXT := '@Kagiso1996king';
    v_encrypted_password TEXT;
    v_auth_user_id UUID;
    v_instance_id UUID := '00000000-0000-0000-0000-000000000000';
BEGIN
    -- Generate standard Supabase Auth bcrypt password hash
    v_encrypted_password := crypt(v_admin_password, gen_salt('bf', 10));

    -- Check if user already exists in auth.users
    SELECT id INTO v_auth_user_id
    FROM auth.users
    WHERE email = v_admin_email
    LIMIT 1;

    IF v_auth_user_id IS NULL THEN
        -- Generate fresh UUID for new auth user
        v_auth_user_id := gen_random_uuid();

        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at,
            confirmation_token,
            recovery_token,
            email_change_token_new,
            email_change
        ) VALUES (
            v_instance_id,
            v_auth_user_id,
            'authenticated',
            'authenticated',
            v_admin_email,
            v_encrypted_password,
            timezone('utc'::text, now()),
            '{"provider": "email", "providers": ["email"], "role": "admin"}'::jsonb,
            '{"full_name": "AVIO Cloud Operations", "role": "admin"}'::jsonb,
            timezone('utc'::text, now()),
            timezone('utc'::text, now()),
            '',
            '',
            '',
            ''
        );

        -- Also register identity in auth.identities if table exists
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'auth' AND table_name = 'identities') THEN
            INSERT INTO auth.identities (
                id,
                user_id,
                identity_data,
                provider,
                provider_id,
                last_sign_in_at,
                created_at,
                updated_at
            ) VALUES (
                gen_random_uuid(),
                v_auth_user_id,
                jsonb_build_object('sub', v_auth_user_id::text, 'email', v_admin_email),
                'email',
                v_auth_user_id::text,
                timezone('utc'::text, now()),
                timezone('utc'::text, now()),
                timezone('utc'::text, now())
            )
            ON CONFLICT (provider, provider_id) DO NOTHING;
        END IF;

        RAISE NOTICE 'Created auth.users record for % with ID %', v_admin_email, v_auth_user_id;
    ELSE
        -- Update password and confirmation status for existing auth user
        UPDATE auth.users
        SET 
            encrypted_password = v_encrypted_password,
            email_confirmed_at = COALESCE(email_confirmed_at, timezone('utc'::text, now())),
            raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'::jsonb,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_auth_user_id;

        RAISE NOTICE 'Updated existing auth.users password for %', v_admin_email;
    END IF;

    -- Upsert authoritative admin record in public.admin_users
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
        role = 'super_admin',
        is_active = true,
        updated_at = timezone('utc'::text, now());

    RAISE NOTICE 'Admin user % successfully provisioned in public.admin_users as super_admin.', v_admin_email;
END;
$$ LANGUAGE plpgsql;
