-- Tenant-isolated public enquiries submitted by customer websites.
-- SOURCE-ONLY: do not apply to production until the owner approves the
-- complete enquiry workflow, RLS review, portal UI and rollout/rollback plan.

begin;

create table if not exists public.website_enquiries (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete restrict,
  client_id uuid not null references public.client_profiles(id) on delete restrict,
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 160),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (phone is null or char_length(phone) <= 40),
  subject text not null check (char_length(btrim(subject)) between 1 and 160),
  message text not null check (char_length(btrim(message)) between 1 and 10000),
  form_data jsonb not null default '{}'::jsonb check (jsonb_typeof(form_data) = 'object'),
  source_path text check (source_path is null or char_length(source_path) <= 500),
  origin_host text not null check (char_length(origin_host) between 1 and 253),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived', 'spam')),
  idempotency_key text check (idempotency_key is null or idempotency_key ~ '^[A-Za-z0-9_-]{16,128}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint website_enquiries_site_idempotency_unique unique (site_id, idempotency_key)
);

create index if not exists idx_website_enquiries_client_created
  on public.website_enquiries (client_id, created_at desc);
create index if not exists idx_website_enquiries_site_status_created
  on public.website_enquiries (site_id, status, created_at desc);

alter table public.website_enquiries enable row level security;
alter table public.website_enquiries force row level security;
revoke all on table public.website_enquiries from public, anon, authenticated;
grant all on table public.website_enquiries to service_role;

comment on table public.website_enquiries is
  'Private customer enquiries submitted through verified published AVIO-managed websites; tenant ownership is enforced by the server API.';

commit;
