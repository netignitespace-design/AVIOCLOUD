-- Isolated PostgreSQL 17 fixture for PM-12 schema validation.
-- This is synthetic test data/schema, not a production dump.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text
);

grant usage on schema public, auth to anon, authenticated, service_role;

create table public.client_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  business_name text not null,
  contact_name text not null,
  email text not null unique,
  phone text,
  billing_address jsonb not null default '{}'::jsonb,
  status text not null default 'active'
    check (status in ('active', 'suspended', 'archived', 'pending_onboarding')),
  currency text not null default 'ZAR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create table public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null default 'super_admin'
    check (role in ('super_admin', 'admin', 'operator')),
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  title text not null,
  description text,
  stage text not null default 'Planning'
    check (stage = any (array[
      'Planning', 'Design', 'Development', 'Client Review',
      'Testing', 'Launch', 'Completed', 'On Hold'
    ])),
  start_date date,
  target_delivery_date date,
  completed_at timestamptz,
  budget_cents bigint default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  document_type text not null check (document_type = any (array[
    'Agreement', 'Proposal', 'SLA', 'Specification', 'Asset', 'Receipt'
  ])),
  original_file_name text not null
    check (char_length(original_file_name) between 1 and 255),
  storage_bucket text not null default 'contracts-and-documents'
    check (storage_bucket = 'contracts-and-documents'),
  storage_path text not null unique,
  mime_type text not null
    check (mime_type = any (array['application/pdf', 'image/png', 'image/jpeg'])),
  file_size_bytes bigint not null
    check (file_size_bytes > 0 and file_size_bytes <= 15728640),
  uploaded_by uuid references auth.users(id) on delete set null,
  is_visible_to_client boolean not null default true,
  created_at timestamptz not null default now()
);

-- Match the privileged server-role grants used by the hosted Supabase project.
grant select, insert, update, delete on public.client_profiles,
  public.admin_users, public.projects, public.client_documents to service_role;

create or replace function public.is_admin()
returns boolean language sql stable
as $$ select coalesce(current_setting('test.is_admin', true), 'false')::boolean $$;

create or replace function public.get_current_client_id()
returns uuid language sql stable
as $$ select nullif(current_setting('test.client_id', true), '')::uuid $$;

grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.get_current_client_id() to authenticated, service_role;

alter table public.projects enable row level security;
create policy projects_test_read on public.projects
  for select to authenticated
  using (
    (select public.is_admin())
    or client_id = (select public.get_current_client_id())
  );
grant select on public.projects to authenticated;
