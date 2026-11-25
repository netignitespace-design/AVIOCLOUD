-- AVIO Website Studio core persistence.
-- Tables are server-only. The portal API authenticates administrators before
-- using the Supabase service-role client; no browser key can read or mutate them.

create table if not exists public.website_sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  primary_domain text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_sites_client_updated
  on public.website_sites (client_id, updated_at desc);

create table if not exists public.website_pages (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  is_homepage boolean not null default false,
  draft_data jsonb not null default '{"content":[],"root":{"props":{}}}'::jsonb
    check (jsonb_typeof(draft_data) = 'object'),
  published_data jsonb
    check (published_data is null or jsonb_typeof(published_data) = 'object'),
  seo jsonb not null default '{}'::jsonb check (jsonb_typeof(seo) = 'object'),
  sort_order integer not null default 0,
  revision integer not null default 1 check (revision > 0),
  published_revision integer,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint website_pages_site_slug_unique unique (site_id, slug)
);

create unique index if not exists idx_website_pages_single_homepage
  on public.website_pages (site_id) where is_homepage = true;
create index if not exists idx_website_pages_site_order
  on public.website_pages (site_id, sort_order, created_at);

create table if not exists public.website_page_revisions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.website_pages(id) on delete cascade,
  revision integer not null check (revision > 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  change_note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint website_page_revisions_page_revision_unique unique (page_id, revision)
);

create index if not exists idx_website_page_revisions_history
  on public.website_page_revisions (page_id, revision desc);

create table if not exists public.website_assets (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  alt_text text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_website_assets_site_created
  on public.website_assets (site_id, created_at desc);

alter table public.website_sites enable row level security;
alter table public.website_sites force row level security;
alter table public.website_pages enable row level security;
alter table public.website_pages force row level security;
alter table public.website_page_revisions enable row level security;
alter table public.website_page_revisions force row level security;
alter table public.website_assets enable row level security;
alter table public.website_assets force row level security;

revoke all on table public.website_sites from anon, authenticated;
revoke all on table public.website_pages from anon, authenticated;
revoke all on table public.website_page_revisions from anon, authenticated;
revoke all on table public.website_assets from anon, authenticated;
grant all on table public.website_sites to service_role;
grant all on table public.website_pages to service_role;
grant all on table public.website_page_revisions to service_role;
grant all on table public.website_assets to service_role;

create or replace function public.save_website_page_revision(
  p_page_id uuid,
  p_expected_revision integer,
  p_data jsonb,
  p_change_note text default null,
  p_actor_id uuid default null
)
returns public.website_pages
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  saved_page public.website_pages;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 81920 then
    raise exception 'invalid_page_data' using errcode = '22023';
  end if;

  update public.website_pages
     set draft_data = p_data,
         revision = revision + 1,
         updated_by = p_actor_id,
         updated_at = now()
   where id = p_page_id
     and revision = p_expected_revision
  returning * into saved_page;

  if not found then
    raise exception 'revision_conflict' using errcode = '40001';
  end if;

  insert into public.website_page_revisions (
    page_id, revision, data, change_note, created_by
  ) values (
    saved_page.id, saved_page.revision, p_data,
    nullif(left(coalesce(p_change_note, ''), 500), ''),
    p_actor_id
  );

  return saved_page;
end;
$$;

revoke all on function public.save_website_page_revision(uuid, integer, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.save_website_page_revision(uuid, integer, jsonb, text, uuid) to service_role;

comment on table public.website_sites is 'AVIO Website Studio site records, owned by a client profile and managed through the authenticated AVIO admin API.';
comment on table public.website_pages is 'Multi-page Puck documents with separate draft and published snapshots.';
comment on table public.website_page_revisions is 'Immutable page snapshots used for editor history, restore points and audit.';
comment on table public.website_assets is 'Metadata for media stored in a private AVIO-managed Supabase Storage bucket.';
