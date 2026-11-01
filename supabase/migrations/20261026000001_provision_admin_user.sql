-- ====================================================================
-- AVIO CLOUD — Production Administrator Provisioning
-- Migration: 20261026000001_provision_admin_user.sql
-- Description: Idempotently provisions or elevates the administrator user
--              in Supabase Auth (auth.users) and synchronizes with
--              the authoritative public.admin_users table.
-- ====================================================================

-- Ensure required crypto extension is active
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    target_admin_email TEXT := 'netignite.space@gmail.com';
    target_admin_name  TEXT := 'AVIO Operations Admin';
    v_user_id          UUID;
BEGIN
    -- 1. Check if user already exists in auth.users
    SELECT id INTO v_user_id
    FROM auth.users
    WHERE lower(email) = lower(target_admin_email);

    IF v_user_id IS NOT NULL THEN
        -- 2A. User exists in Supabase Auth: Elevate app_metadata and confirm email
        UPDATE auth.users
        SET 
            raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin", "provider": "email", "providers": ["email"]}'::jsonb,
            raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', target_admin_name, 'role', 'admin'),
            email_confirmed_at = coalesce(email_confirmed_at, now()),
            updated_at = now()
        WHERE id = v_user_id;

        RAISE NOTICE 'Elevated existing auth user % (%) to admin role without modifying existing password', target_admin_email, v_user_id;
    ELSE
        -- 2B. User does not exist in auth.users: Safely insert new administrator with random unguessable hash
        v_user_id := gen_random_uuid();

        INSERT INTO auth.users (
            id,
            instance_id,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at,
            role,
            aud,
            confirmation_token
        ) VALUES (
            v_user_id,
            '00000000-0000-0000-0000-000000000000',
            lower(target_admin_email),
            crypt(encode(gen_random_bytes(32), 'hex'), gen_salt('bf')),
            now(),
            '{"provider": "email", "providers": ["email"], "role": "admin"}'::jsonb,
            jsonb_build_object('full_name', target_admin_name, 'role', 'admin'),
            now(),
            now(),
            'authenticated',
            'authenticated',
            encode(gen_random_bytes(32), 'hex')
        );

        RAISE NOTICE 'Created new auth user % with ID %. Set your private password via Supabase Auth password recovery or Dashboard.', target_admin_email, v_user_id;

        -- Insert identity if auth.identities table is present in the Supabase schema
        IF EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'auth' AND table_name = 'identities'
        ) THEN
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
                v_user_id,
                jsonb_build_object('sub', v_user_id::text, 'email', lower(target_admin_email)),
                'email',
                lower(target_admin_email),
                now(),
                now(),
                now()
            )
            ON CONFLICT DO NOTHING;
        END IF;

        RAISE NOTICE 'Created new auth user % with ID %', target_admin_email, v_user_id;
    END IF;

    -- 3. Synchronize with public.admin_users table
    INSERT INTO public.admin_users (
        user_id,
        email,
        full_name,
        created_at
    ) VALUES (
        v_user_id,
        lower(target_admin_email),
        target_admin_name,
        now()
    )
    ON CONFLICT (email) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        full_name = EXCLUDED.full_name;

    RAISE NOTICE 'Synchronized % with public.admin_users', target_admin_email;
END $$;
