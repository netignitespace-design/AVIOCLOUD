-- ============================================================================
-- AVIO CLOUD — SUPABASE ROLE SEPARATION & AUTHORITATIVE CLEANUP SCRIPT
-- Run this script in your Supabase SQL Editor to ensure strict separation
-- between Admin accounts and Client profiles.
-- ============================================================================

-- 1. Ensure admin_users table has correct constraints and indexes
create table if not exists public.admin_users (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null unique,
  email text not null unique,
  full_name text not null,
  role text not null default 'admin', -- 'super_admin' or 'admin'
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Ensure client_profiles table has user_id reference
create table if not exists public.client_profiles (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null unique,
  email text not null,
  contact_name text not null,
  business_name text not null,
  phone text,
  status text not null default 'active', -- 'active', 'suspended', 'archived'
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. Link existing admin users to auth.users by email if user_id is null
update public.admin_users
set user_id = auth.users.id,
    updated_at = now()
from auth.users
where public.admin_users.user_id is null
  and lower(trim(public.admin_users.email)) = lower(trim(auth.users.email));

-- 4. Link existing client profiles to auth.users by email if user_id is null
update public.client_profiles
set user_id = auth.users.id,
    updated_at = now()
from auth.users
where public.client_profiles.user_id is null
  and lower(trim(public.client_profiles.email)) = lower(trim(auth.users.email));

-- 5. CRITICAL SECURITY FIX:
-- Remove or archive any client profile entry that accidentally belongs to an active administrator
-- (Ensures administrators cannot log in through the Client Portal).
update public.client_profiles
set status = 'archived',
    updated_at = now()
from public.admin_users
where public.client_profiles.user_id = public.admin_users.user_id
  and public.admin_users.is_active = true;

-- Alternatively, delete the accidental client profile for pure admins:
delete from public.client_profiles
using public.admin_users
where public.client_profiles.user_id = public.admin_users.user_id
  and public.admin_users.is_active = true;

-- 6. Ensurekay@aviocloud.space is correctly set up as super_admin and active
insert into public.admin_users (user_id, email, full_name, role, is_active)
select 
  id,
  email,
  coalesce(raw_user_meta_data->>'full_name', 'AVIO Cloud Operations'),
  'super_admin',
  true
from auth.users
where lower(trim(email)) = 'kay@aviocloud.space'
on conflict (email) do update
set user_id = excluded.user_id,
    role = 'super_admin',
    is_active = true,
    updated_at = now();

-- 7. Verify current admin and client assignments
select 'ADMIN USERS' as category, email, role, is_active::text, user_id::text from public.admin_users
union all
select 'CLIENT PROFILES' as category, email, status, 'active'::text, user_id::text from public.client_profiles;
