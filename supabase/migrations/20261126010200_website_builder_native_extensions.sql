-- AVIO-native Website Builder extensions.
-- SOURCE-ONLY CHANGE: do not apply to production until the owner explicitly
-- approves the schema/Storage rollout and the preflight/rollback review.
--
-- Reconciled following production read-only preflight on pplamrgldcnslslmhdoo:
--   - Preserves existing 1 site, 1 page, 5 page revisions, 0 assets intact.
--   - Enforces 262144-byte (256 KB) manifest cap and image/avif Storage MIME type.
--   - Resolves contradictory release deletion behavior: website_releases and
--     website_deployments reference website_sites(id) with ON DELETE RESTRICT
--     (instead of ON DELETE CASCADE colliding with trg_website_releases_immutable),
--     and adds archived_at soft-archival timestamps for sites/releases.
--   - Adds all 10 non-partial covering B-tree foreign-key indexes across the
--     6 core advisor findings and 4 new extension FKs (no project_id column).
--   - Keeps all 4 extension tables server-only (ENABLE + FORCE RLS, zero
--     browser-facing policies, service_role only) and website-assets private.

begin;

alter table public.website_sites
  add column if not exists manifest jsonb not null default '{}'::jsonb
    check (jsonb_typeof(manifest) = 'object'),
  add column if not exists manifest_revision integer not null default 0
    check (manifest_revision >= 0),
  add column if not exists archived_at timestamptz;

create or replace function public.save_website_site_manifest(
  p_site_id uuid,
  p_expected_revision integer,
  p_manifest jsonb,
  p_change_note text default null,
  p_actor_id uuid default null
)
returns public.website_sites
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  saved_site public.website_sites;
begin
  if p_manifest is null
     or jsonb_typeof(p_manifest) <> 'object'
     or octet_length(p_manifest::text) > 262144 then
    raise exception 'invalid_site_manifest' using errcode = '22023';
  end if;

  update public.website_sites
     set manifest = p_manifest,
         manifest_revision = manifest_revision + 1,
         updated_by = p_actor_id,
         updated_at = now()
   where id = p_site_id
     and manifest_revision = p_expected_revision
  returning * into saved_site;

  if not found then
    raise exception 'site_manifest_revision_conflict' using errcode = '40001';
  end if;

  return saved_site;
end;
$$;

create or replace function public.set_website_homepage(
  p_site_id uuid,
  p_page_id uuid,
  p_actor_id uuid default null
)
returns public.website_pages
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  selected_page public.website_pages;
begin
  perform 1
    from public.website_sites
   where id = p_site_id
   for update;

  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;

  perform 1
    from public.website_pages
   where id = p_page_id
     and site_id = p_site_id
   for update;

  if not found then
    raise exception 'website_page_not_found' using errcode = 'P0002';
  end if;

  update public.website_pages
     set is_homepage = false,
         updated_by = p_actor_id,
         updated_at = now()
   where site_id = p_site_id
     and is_homepage = true
     and id <> p_page_id;

  update public.website_pages
     set is_homepage = true,
         updated_by = p_actor_id,
         updated_at = now()
   where id = p_page_id
     and site_id = p_site_id
  returning * into selected_page;

  return selected_page;
end;
$$;

create or replace function public.reorder_website_pages(
  p_site_id uuid,
  p_page_ids uuid[],
  p_actor_id uuid default null
)
returns setof public.website_pages
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  expected_count integer;
  supplied_count integer;
  unique_count integer;
  changed_count integer;
begin
  if p_page_ids is null or cardinality(p_page_ids) = 0 then
    raise exception 'empty_page_order' using errcode = '22023';
  end if;

  select count(distinct ids.page_id) into unique_count
    from unnest(p_page_ids) as ids(page_id);
  if cardinality(p_page_ids) <> unique_count then
    raise exception 'duplicate_page_id' using errcode = '22023';
  end if;

  perform 1 from public.website_sites where id = p_site_id for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;

  select count(*) into expected_count
    from public.website_pages
   where site_id = p_site_id;

  select count(*) into supplied_count
    from public.website_pages
   where site_id = p_site_id
     and id = any(p_page_ids);

  if expected_count <> cardinality(p_page_ids)
     or supplied_count <> cardinality(p_page_ids) then
    raise exception 'page_order_must_include_every_site_page' using errcode = '22023';
  end if;

  update public.website_pages as page
     set sort_order = ordering.ordinality - 1,
         updated_by = p_actor_id,
         updated_at = now()
    from unnest(p_page_ids) with ordinality as ordering(page_id, ordinality)
   where page.id = ordering.page_id
     and page.site_id = p_site_id;

  get diagnostics changed_count = row_count;
  if changed_count <> expected_count then
    raise exception 'page_order_update_incomplete' using errcode = '40001';
  end if;

  return query
    select *
      from public.website_pages
     where site_id = p_site_id
     order by sort_order asc, created_at asc;
end;
$$;

revoke all on function public.save_website_site_manifest(uuid, integer, jsonb, text, uuid) from public, anon, authenticated;
revoke all on function public.set_website_homepage(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.reorder_website_pages(uuid, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.save_website_site_manifest(uuid, integer, jsonb, text, uuid) to service_role;
grant execute on function public.set_website_homepage(uuid, uuid, uuid) to service_role;
grant execute on function public.reorder_website_pages(uuid, uuid[], uuid) to service_role;

-- Private object storage. Browser uploads/downloads use short-lived signed URLs
-- created by the server-side service-role client; the bucket is never public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-assets',
  'website-assets',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
)
on conflict (id) do update
  set name = excluded.name,
      public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.website_site_repositories (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null unique references public.website_sites(id) on delete cascade,
  provider text not null default 'github' check (provider in ('github')),
  repository_id bigint not null,
  repository_owner text not null check (char_length(btrim(repository_owner)) between 1 and 100),
  repository_name text not null check (char_length(btrim(repository_name)) between 1 and 100),
  default_branch text not null default 'main',
  installation_id bigint,
  status text not null default 'pending' check (status in ('pending', 'ready', 'error', 'archived')),
  last_verified_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (repository_owner, repository_name)
);

-- Immutable release snapshots. Retention model:
--   * site_id uses ON DELETE RESTRICT (never ON DELETE CASCADE) so deleting a
--     site or cascading from client_profiles cannot collide with the DELETE guard.
--   * Sites that have releases or deployments must be archived (website_sites.status =
--     'archived', website_sites.archived_at = now()) rather than hard-deleted.
--   * Release rows may only transition lifecycle metadata (status, published_at,
--     archived_at); snapshot payload columns and DELETE operations are permanently blocked.
create table if not exists public.website_releases (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete restrict,
  release_number integer not null check (release_number > 0),
  release_manifest jsonb not null check (jsonb_typeof(release_manifest) = 'object'),
  export_sha256 text not null check (export_sha256 ~ '^[a-f0-9]{64}$'),
  renderer_version text not null,
  status text not null default 'prepared' check (status in ('prepared', 'published', 'failed', 'superseded', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  archived_at timestamptz,
  unique (site_id, release_number)
);

create index if not exists idx_website_releases_site_created
  on public.website_releases (site_id, release_number desc);

create or replace function public.prevent_website_release_snapshot_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'website_release_snapshots_are_immutable' using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.site_id is distinct from old.site_id
     or new.release_number is distinct from old.release_number
     or new.release_manifest is distinct from old.release_manifest
     or new.export_sha256 is distinct from old.export_sha256
     or new.renderer_version is distinct from old.renderer_version
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'website_release_snapshots_are_immutable' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_website_release_snapshot_mutation() from public, anon, authenticated;
grant execute on function public.prevent_website_release_snapshot_mutation() to service_role;

drop trigger if exists trg_website_releases_immutable on public.website_releases;
create trigger trg_website_releases_immutable
before update or delete on public.website_releases
for each row execute function public.prevent_website_release_snapshot_mutation();

create table if not exists public.website_deployments (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete restrict,
  release_id uuid not null references public.website_releases(id) on delete restrict,
  provider text not null check (provider in ('cloudflare-workers', 'cloudflare-pages')),
  provider_project_id text not null,
  provider_deployment_id text,
  environment text not null check (environment in ('preview', 'production')),
  status text not null default 'queued' check (status in ('queued', 'building', 'ready', 'failed', 'rolled_back')),
  preview_url text,
  production_url text,
  commit_sha text,
  error_code text,
  error_message text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_deployments_site_created
  on public.website_deployments (site_id, created_at desc);

create table if not exists public.website_site_domains (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  domain text not null unique,
  verification_token text not null,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'failed')),
  ssl_status text not null default 'pending' check (ssl_status in ('pending', 'provisioning', 'active', 'failed')),
  provider_zone_id text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_site_domains_site
  on public.website_site_domains (site_id, created_at desc);

-- Full non-partial B-tree indexes covering all 6 core unindexed FK advisor
-- findings and all 4 new FK columns on extension tables.
create index if not exists idx_website_sites_created_by
  on public.website_sites (created_by);
create index if not exists idx_website_sites_updated_by
  on public.website_sites (updated_by);
create index if not exists idx_website_pages_created_by
  on public.website_pages (created_by);
create index if not exists idx_website_pages_updated_by
  on public.website_pages (updated_by);
create index if not exists idx_website_page_revisions_created_by
  on public.website_page_revisions (created_by);
create index if not exists idx_website_assets_created_by
  on public.website_assets (created_by);
create index if not exists idx_website_site_repositories_created_by
  on public.website_site_repositories (created_by);
create index if not exists idx_website_releases_created_by
  on public.website_releases (created_by);
create index if not exists idx_website_deployments_release_id
  on public.website_deployments (release_id);
create index if not exists idx_website_deployments_created_by
  on public.website_deployments (created_by);

-- These tables are internal control-plane data. All browser access is denied;
-- the AVIO server uses service_role after checking the portal identity/owner.
alter table public.website_site_repositories enable row level security;
alter table public.website_site_repositories force row level security;
alter table public.website_releases enable row level security;
alter table public.website_releases force row level security;
alter table public.website_deployments enable row level security;
alter table public.website_deployments force row level security;
alter table public.website_site_domains enable row level security;
alter table public.website_site_domains force row level security;

revoke all on table public.website_site_repositories from public, anon, authenticated;
revoke all on table public.website_releases from public, anon, authenticated;
revoke all on table public.website_deployments from public, anon, authenticated;
revoke all on table public.website_site_domains from public, anon, authenticated;
grant all on table public.website_site_repositories to service_role;
grant all on table public.website_releases to service_role;
grant all on table public.website_deployments to service_role;
grant all on table public.website_site_domains to service_role;

comment on table public.website_site_repositories is 'AVIO-owned GitHub repository mapping for a client website; no GitHub credentials are stored here.';
comment on table public.website_releases is 'Immutable AVIO-native site snapshots used for preview, publishing, archival retention and rollback.';
comment on table public.website_deployments is 'Provider-neutral deployment attempts and outcomes for immutable website releases.';
comment on table public.website_site_domains is 'Client website custom-domain verification and SSL lifecycle metadata.';
comment on column public.website_sites.manifest is 'AVIO-native global design system, site parts and route metadata.';
comment on column public.website_sites.manifest_revision is 'Optimistic concurrency revision for site-wide manifest saves.';
comment on column public.website_sites.archived_at is 'UTC timestamp when a website was archived rather than deleted to preserve immutable release and deployment history.';
comment on column public.website_releases.archived_at is 'Optional UTC timestamp when an immutable release snapshot was archived during site retirement.';

commit;
