begin;

-- Existing websites remain AVIO Studio sites unless explicitly selected otherwise.
alter table public.website_sites
  add column if not exists platform text not null default 'avio';

do $platform_constraint$
begin
  alter table public.website_sites
    add constraint website_sites_platform_check
    check (platform in ('avio', 'wordpress'));
exception
  when duplicate_object then null;
end;
$platform_constraint$;

create table if not exists public.website_hosting_instances (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  provider text not null check (provider in ('hostafrica', 'hetzner', 'virtarix', 'other')),
  runtime text not null default 'wordpress' check (runtime = 'wordpress'),
  environment text not null default 'production' check (environment in ('production', 'staging')),
  region text not null check (char_length(btrim(region)) between 2 and 80),
  provider_resource_id text,
  origin_hostname text,
  plan_code text,
  status text not null default 'pending'
    check (status in ('pending', 'provisioning', 'ready', 'degraded', 'suspended', 'failed', 'deleting', 'deleted')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  last_health_check_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint website_hosting_instances_site_environment_unique unique (site_id, environment)
);

create unique index if not exists idx_website_hosting_instances_provider_resource
  on public.website_hosting_instances (provider, provider_resource_id)
  where provider_resource_id is not null;

create index if not exists idx_website_hosting_instances_status_updated
  on public.website_hosting_instances (status, updated_at desc);

create table if not exists public.website_hosting_operations (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  hosting_instance_id uuid references public.website_hosting_instances(id) on delete set null,
  operation_type text not null
    check (operation_type in ('provision', 'update', 'suspend', 'resume', 'backup', 'restore', 'delete', 'health_check')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  idempotency_key text not null
    check (char_length(idempotency_key) between 16 and 128 and idempotency_key ~ '^[A-Za-z0-9._:-]+$'),
  provider_request_id text,
  error_code text check (error_code is null or char_length(error_code) <= 80),
  error_message text check (error_message is null or char_length(error_message) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint website_hosting_operations_site_idempotency_unique unique (site_id, idempotency_key)
);

create index if not exists idx_website_hosting_operations_site_created
  on public.website_hosting_operations (site_id, created_at desc);

create index if not exists idx_website_hosting_operations_queue
  on public.website_hosting_operations (status, created_at)
  where status in ('queued', 'running');

create unique index if not exists idx_website_hosting_operations_one_active_per_site
  on public.website_hosting_operations (site_id)
  where status in ('queued', 'running');

alter table public.website_hosting_instances enable row level security;
alter table public.website_hosting_instances force row level security;
alter table public.website_hosting_operations enable row level security;
alter table public.website_hosting_operations force row level security;

revoke all on table public.website_hosting_instances from public, anon, authenticated;
revoke all on table public.website_hosting_operations from public, anon, authenticated;
grant all on table public.website_hosting_instances to service_role;
grant all on table public.website_hosting_operations to service_role;

comment on column public.website_sites.platform is
  'Website engine. Existing sites default to avio; wordpress uses the separate managed WordPress runtime.';
comment on table public.website_hosting_instances is
  'Server-only references to external website runtime resources. Never store provider credentials or database passwords here.';
comment on table public.website_hosting_operations is
  'Server-only idempotent lifecycle ledger for external website hosting operations. Error messages must be sanitized.';

commit;
