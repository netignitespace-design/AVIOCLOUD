/**
 * AVIO CLOUD — Administrator Provisioning Utility
 *
 * Provision or elevate an administrator account in Supabase Auth,
 * synchronize with public.admin_users, and ensure local database state.
 *
 * Usage:
 *   npx tsx scripts/provision-admin.ts [email] [password] [fullName]
 *
 * Example:
 *   npx tsx scripts/provision-admin.ts netignite.space@gmail.com <your-admin-password> "AVIO Operations Admin"
 */

import dotenv from 'dotenv';
import { getSupabaseAdmin, isSupabasePrivilegedConfigured } from '../server/supabase.js';
import { dbManager } from '../server/db.js';

dotenv.config();

async function main() {
  const args = process.argv.slice(2);
  const targetEmail = (args[0] || 'netignite.space@gmail.com').toLowerCase().trim();
  const targetPassword = args[1] || process.env.ADMIN_INITIAL_PASSWORD || '';
  const targetFullName = args[2] || process.env.ADMIN_INITIAL_FULL_NAME || 'AVIO Operations Admin';
  if (!targetPassword) {
    console.error('❌ Error: Password argument is required. Usage: npx tsx scripts/provision-admin.ts <email> <password> [fullName]');
    process.exit(1);
  }

  console.log('====================================================');
  console.log('🚀 AVIO CLOUD — Administrator Account Provisioning');
  console.log('====================================================');
  console.log(`Target Email:     ${targetEmail}`);
  console.log(`Full Name:        ${targetFullName}`);
  console.log(`Default Password: ${targetPassword.replace(/./g, '*')}`);
  console.log('----------------------------------------------------');

  // 1. Synchronize metadata in CRM store
  try {
    const localAdmin = dbManager.upsertAdminUser(targetEmail, targetFullName);
    console.log(`✅ [CRM Store]: Admin user "${targetEmail}" synchronized (ID: ${localAdmin.id})`);
  } catch (err: any) {
    console.warn(`⚠️  [Local Store Notice]: ${err.message}`);
  }

  // 2. Supabase Cloud Provisioning (if configured)
  const isPrivileged = isSupabasePrivilegedConfigured();
  if (isPrivileged) {
    console.log('\n📡 [Supabase Cloud]: Privileged service-role connection detected.');
    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      console.error('❌ Failed to initialize Supabase admin client.');
      process.exit(1);
    }

    try {
      // Check if user already exists
      const { data: userList, error: listError } = await supabaseAdmin.auth.admin.listUsers();
      if (listError) {
        throw new Error(`Failed to list Supabase users: ${listError.message}`);
      }

      const existingUser = userList?.users?.find(
        (u) => u.email?.toLowerCase().trim() === targetEmail
      );

      let authUserId: string;

      if (existingUser) {
        authUserId = existingUser.id;
        console.log(`ℹ️  [Supabase Auth]: Found existing user with ID: ${authUserId}. Elevating role...`);

        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
          app_metadata: { role: 'admin' },
          user_metadata: { role: 'admin', full_name: targetFullName },
          email_confirm: true,
          password: targetPassword,
        });

        if (updateError) {
          throw new Error(`Failed to elevate user in Supabase Auth: ${updateError.message}`);
        }
        console.log(`✅ [Supabase Auth]: User ${targetEmail} elevated to role 'admin' with confirmed email.`);
      } else {
        console.log(`ℹ️  [Supabase Auth]: Creating new administrator user...`);
        const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: targetPassword,
          email_confirm: true,
          app_metadata: { role: 'admin' },
          user_metadata: { role: 'admin', full_name: targetFullName },
        });

        if (createError || !newUser?.user) {
          throw new Error(`Failed to create admin in Supabase Auth: ${createError?.message}`);
        }

        authUserId = newUser.user.id;
        console.log(`✅ [Supabase Auth]: New admin account created with ID: ${authUserId}`);
      }

      // Synchronize with public.admin_users
      const { error: upsertError } = await supabaseAdmin
        .from('admin_users')
        .upsert(
          {
            user_id: authUserId,
            email: targetEmail,
            full_name: targetFullName,
          },
          { onConflict: 'email' }
        );

      if (upsertError) {
        console.warn(`⚠️  [Supabase DB Notice]: public.admin_users upsert warning: ${upsertError.message}`);
        console.warn('   Ensure migration 20261024000001_harden_auth_and_roles.sql has been executed.');
      } else {
        console.log(`✅ [Supabase DB]: Record synchronized in public.admin_users table.`);
      }
    } catch (err: any) {
      console.error(`❌ [Supabase Error]: ${err.message}`);
    }
  } else {
    console.log('\nℹ️  [Supabase Cloud]: SUPABASE_SERVICE_ROLE_KEY is not configured in this environment.');
    console.log('   Local preview store is provisioned. To provision directly into your Supabase project:');
    console.log('   Option A: Run this script with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY configured.');
    console.log('   Option B: Execute the SQL below in your Supabase SQL Editor:');
    console.log('\n----------------- COPY-PASTE SUPABASE SQL -----------------');
    console.log(`
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
    target_admin_email TEXT := '${targetEmail}';
    target_admin_name  TEXT := '${targetFullName}';
    target_admin_pass  TEXT := '${targetPassword}';
    v_user_id          UUID;
BEGIN
    SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(target_admin_email);

    IF v_user_id IS NOT NULL THEN
        UPDATE auth.users
        SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin", "provider": "email"}'::jsonb,
            raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', target_admin_name, 'role', 'admin'),
            email_confirmed_at = coalesce(email_confirmed_at, now()),
            updated_at = now()
        WHERE id = v_user_id;
    ELSE
        v_user_id := gen_random_uuid();
        INSERT INTO auth.users (
            id, instance_id, email, encrypted_password, email_confirmed_at,
            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
            role, aud, confirmation_token
        ) VALUES (
            v_user_id, '00000000-0000-0000-0000-000000000000',
            lower(target_admin_email), crypt(target_admin_pass, gen_salt('bf')), now(),
            '{"provider": "email", "providers": ["email"], "role": "admin"}'::jsonb,
            jsonb_build_object('full_name', target_admin_name, 'role', 'admin'),
            now(), now(), 'authenticated', 'authenticated', encode(gen_random_bytes(32), 'hex')
        );
    END IF;

    INSERT INTO public.admin_users (user_id, email, full_name, created_at)
    VALUES (v_user_id, lower(target_admin_email), target_admin_name, now())
    ON CONFLICT (email) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        full_name = EXCLUDED.full_name;

    RAISE NOTICE 'Admin successfully provisioned for % with ID %', target_admin_email, v_user_id;
END $$;
    `.trim());
    console.log('------------------------------------------------------------\n');
  }

  console.log('----------------------------------------------------');
  console.log('✨ Provisioning Summary:');
  console.log(`   Email:    ${targetEmail}`);
  console.log(`   Password: ${targetPassword}`);
  console.log(`   Sign In:  /login or /admin`);
  console.log('====================================================\n');
}

main().catch((err) => {
  console.error('Fatal error during admin provisioning:', err);
  process.exit(1);
});
