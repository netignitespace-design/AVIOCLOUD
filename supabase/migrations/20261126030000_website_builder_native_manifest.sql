-- AVIO-native website builder: site-level manifest and immutable revisions.
-- Prepared for review only. Do not apply to production until the native editor
-- is accepted and its persistence/API release has passed the production gate.

alter table public.website_sites
  add column if not exists manifest jsonb not null default '{}'::jsonb,
  add column if not exists manifest_revision integer not null default 0;

alter table public.website_sites
  drop constraint if exists website_sites_manifest_object_check;
alter table public.website_sites
  add constraint website_sites_manifest_object_check
  check (jsonb_typeof(manifest) = 'object');

alter table public.website_sites
  drop constraint if exists website_sites_manifest_revision_check;
alter table public.website_sites
  add constraint website_sites_manifest_revision_check
  check (manifest_revision >= 0);

create table if not exists public.website_site_revisions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.website_sites(id) on delete cascade,
  revision integer not null check (revision > 0),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  change_note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint website_site_revisions_site_revision_unique unique (site_id, revision)
);

create index if not exists idx_website_site_revisions_history
  on public.website_site_revisions (site_id, revision desc);

alter table public.website_site_revisions enable row level security;
alter table public.website_site_revisions force row level security;
revoke all on table public.website_site_revisions from anon, authenticated;
grant all on table public.website_site_revisions to service_role;

create or replace function public.save_website_site_manifest(
  p_site_id uuid,
  p_expected_revision integer,
  p_manifest jsonb,
  p_change_note text,
  p_actor_id uuid
)
returns public.website_sites
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_site public.website_sites;
  v_next_revision integer;
begin
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid expected site manifest revision.' using errcode = '22023';
  end if;

  if p_manifest is null or jsonb_typeof(p_manifest) <> 'object' then
    raise exception 'Site manifest must be a JSON object.' using errcode = '22023';
  end if;

  if octet_length(p_manifest::text) > 262144 then
    raise exception 'Site manifest exceeds the 256 KB limit.' using errcode = '22001';
  end if;

  select * into v_site
  from public.website_sites
  where id = p_site_id
  for update;

  if not found then
    raise exception 'Website not found.' using errcode = 'P0002';
  end if;

  if v_site.manifest_revision <> p_expected_revision then
    raise exception 'Site manifest revision conflict.' using errcode = '40001';
  end if;

  if p_manifest->>'siteId' is distinct from p_site_id::text then
    raise exception 'Site manifest belongs to a different website.' using errcode = '22023';
  end if;

  v_next_revision := v_site.manifest_revision + 1;

  update public.website_sites
  set manifest = p_manifest,
      manifest_revision = v_next_revision,
      updated_by = p_actor_id,
      updated_at = now()
  where id = p_site_id
  returning * into v_site;

  insert into public.website_site_revisions (
    site_id, revision, manifest, change_note, created_by
  ) values (
    p_site_id, v_next_revision, p_manifest,
    left(coalesce(p_change_note, 'Updated site design'), 240),
    p_actor_id
  );

  return v_site;
end;
$$;

revoke all on function public.save_website_site_manifest(uuid, integer, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.save_website_site_manifest(uuid, integer, jsonb, text, uuid) to service_role;
