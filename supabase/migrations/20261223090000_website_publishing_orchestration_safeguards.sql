-- Website Studio preview publishing orchestration.
-- Additive and server-only. This migration is proposed in PR #112 and has
-- NOT been applied to production.

begin;

alter table public.website_deployments
  add column if not exists provider_version_id text,
  add column if not exists idempotency_key text,
  add column if not exists request_fingerprint text;

alter table public.website_deployments
  drop constraint if exists website_deployments_idempotency_key_format,
  add constraint website_deployments_idempotency_key_format
    check (idempotency_key is null or idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$'),
  drop constraint if exists website_deployments_request_fingerprint_format,
  add constraint website_deployments_request_fingerprint_format
    check (request_fingerprint is null or request_fingerprint ~ '^[a-f0-9]{64}$');

create unique index if not exists idx_website_deployments_site_idempotency
  on public.website_deployments (site_id, idempotency_key)
  where idempotency_key is not null;

create unique index if not exists idx_website_deployments_one_active_per_site
  on public.website_deployments (site_id)
  where status in ('queued', 'building');

create index if not exists idx_website_deployments_provider_version
  on public.website_deployments (provider, provider_project_id, provider_version_id)
  where provider_version_id is not null;

-- Keep release artifacts separate from customer uploads. Private bucket;
-- only the server's service-role client may read or write these immutable files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-releases',
  'website-releases',
  false,
  104857600,
  array[
    'text/html', 'text/css', 'application/javascript', 'application/json',
    'application/xml', 'text/plain', 'image/svg+xml', 'image/png',
    'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'image/x-icon',
    'font/woff', 'font/woff2', 'application/octet-stream'
  ]
)
on conflict (id) do update
  set name = excluded.name,
      public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read all Website Studio source rows in one SQL statement so the
-- publishing snapshot cannot combine different committed versions of the
-- site manifest, page drafts and asset metadata.
create or replace function public.get_website_publishing_source_snapshot(p_site_id uuid)
returns jsonb
language sql
security invoker
set search_path = public, pg_temp
as $snapshot$
  select jsonb_build_object(
    'site', jsonb_build_object(
      'id', s.id,
      'name', s.name,
      'client_id', s.client_id,
      'status', s.status,
      'manifest', s.manifest,
      'manifest_revision', s.manifest_revision
    ),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'slug', p.slug,
        'title', p.title,
        'is_homepage', p.is_homepage,
        'sort_order', p.sort_order,
        'draft_data', p.draft_data,
        'revision', p.revision,
        'updated_at', p.updated_at
      ) order by p.sort_order, p.created_at)
      from public.website_pages p
      where p.site_id = s.id
    ), '[]'::jsonb),
    'assets', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'storage_path', a.storage_path,
        'file_name', a.file_name,
        'mime_type', a.mime_type,
        'size_bytes', a.size_bytes,
        'alt_text', a.alt_text
      ) order by a.created_at)
      from public.website_assets a
      where a.site_id = s.id
    ), '[]'::jsonb)
  )
  from public.website_sites s
  where s.id = p_site_id;
$snapshot$;

revoke all on function public.get_website_publishing_source_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.get_website_publishing_source_snapshot(uuid) to service_role;

comment on function public.get_website_publishing_source_snapshot(uuid) is
  'Returns one MVCC-consistent snapshot of a website manifest, page drafts and private asset metadata. Service-role only.';

create or replace function public.reserve_website_release_and_deployment(
  p_site_id uuid,
  p_release_id uuid,
  p_deployment_id uuid,
  p_idempotency_key text,
  p_request_fingerprint text,
  p_release_manifest jsonb,
  p_export_sha256 text,
  p_renderer_version text,
  p_actor_id uuid,
  p_provider_project_id text
)
returns table (
  release_id uuid,
  deployment_id uuid,
  release_number integer,
  created boolean,
  deployment_status text
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  site_row public.website_sites%rowtype;
  existing_row public.website_deployments%rowtype;
  next_release_number integer;
begin
  if p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$' then
    raise exception 'invalid_website_publish_idempotency_key' using errcode = '22023';
  end if;
  if p_request_fingerprint is null
     or p_request_fingerprint !~ '^[a-f0-9]{64}$'
     or p_export_sha256 is null
     or p_export_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  -- A Vercel invocation is bounded to five minutes. If a process dies after
  -- reserving a deployment, expire the abandoned reservation after ten
  -- minutes so it cannot block future publishes indefinitely. Any provider
  -- version from that attempt remains untrusted until a new release verifies.
  update public.website_deployments d
     set status = 'failed',
         error_code = 'PUBLISH_STALE_TIMEOUT',
         error_message = 'The previous preview publish exceeded its execution window. Start a new attempt.',
         updated_at = now()
   where d.site_id = p_site_id
     and d.status in ('queued', 'building')
     and coalesce(d.updated_at, d.created_at) < now() - interval '10 minutes';

  update public.website_releases r
     set status = 'failed'
    from public.website_deployments d
   where d.site_id = p_site_id
     and d.release_id = r.id
     and d.status = 'failed'
     and d.error_code = 'PUBLISH_STALE_TIMEOUT'
     and r.status in ('prepared', 'published');

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

create or replace function public.complete_website_release_deployment(
  p_deployment_id uuid,
  p_release_id uuid,
  p_provider_deployment_id text,
  p_provider_version_id text,
  p_commit_sha text,
  p_preview_url text
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $complete$
begin
  if p_provider_deployment_id is null or char_length(btrim(p_provider_deployment_id)) not between 1 and 255
     or p_provider_version_id is null
     or p_provider_version_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}
  'Contains a bearer-capability preview URL. This column is server-only; never expose it in logs or public site data.';
comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;

     or p_commit_sha is null or p_commit_sha !~ '^[a-f0-9]{40,64}
  'Contains a bearer-capability preview URL. This column is server-only; never expose it in logs or public site data.';
comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;

     or p_preview_url is null
     or p_preview_url !~ '^https://[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/\?__avio_preview=[A-Za-z0-9_-]{43}
  'Contains a bearer-capability preview URL. This column is server-only; never expose it in logs or public site data.';
comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_verified_website_deployment' using errcode = '22023';
  end if;

  update public.website_releases
     set status = 'published',
         published_at = now()
   where id = p_release_id
     and status = 'prepared';
  if not found then
    raise exception 'website_release_not_prepared' using errcode = '55000';
  end if;

  update public.website_deployments
     set status = 'ready',
         provider_deployment_id = p_provider_deployment_id,
         provider_version_id = p_provider_version_id,
         commit_sha = p_commit_sha,
         preview_url = p_preview_url,
         error_code = null,
         error_message = null,
         updated_at = now()
   where id = p_deployment_id
     and release_id = p_release_id
     and status = 'building';
  if not found then
    raise exception 'website_deployment_not_building' using errcode = '55000';
  end if;
end;
$complete$;

revoke all on function public.complete_website_release_deployment(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.complete_website_release_deployment(uuid, uuid, text, text, text, text) to service_role;

create or replace function public.fail_website_release_deployment(
  p_deployment_id uuid,
  p_release_id uuid,
  p_status text,
  p_error_code text,
  p_error_message text,
  p_provider_deployment_id text default null,
  p_provider_version_id text default null
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $fail$
begin
  if p_status not in ('failed', 'rolled_back')
     or p_error_code is null or char_length(btrim(p_error_code)) not between 1 and 100
     or p_error_message is null or char_length(p_error_message) > 500 then
    raise exception 'invalid_website_deployment_failure_state' using errcode = '22023';
  end if;

  update public.website_deployments
     set status = p_status,
         error_code = p_error_code,
         error_message = p_error_message,
         provider_deployment_id = coalesce(nullif(p_provider_deployment_id, ''), provider_deployment_id),
         provider_version_id = coalesce(nullif(p_provider_version_id, ''), provider_version_id),
         updated_at = now()
   where id = p_deployment_id
     and release_id = p_release_id;
  if not found then
    raise exception 'website_deployment_not_found' using errcode = 'P0002';
  end if;

  update public.website_releases
     set status = 'failed'
   where id = p_release_id
     and status in ('prepared', 'published');
  if not found then
    raise exception 'website_release_not_found' using errcode = 'P0002';
  end if;
end;
$fail$;

revoke all on function public.fail_website_release_deployment(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.fail_website_release_deployment(uuid, uuid, text, text, text, text, text) to service_role;

comment on function public.complete_website_release_deployment(uuid, uuid, text, text, text, text) is
  'Atomically marks an immutable release published and its verified preview deployment ready. Service-role only.';
comment on function public.fail_website_release_deployment(uuid, uuid, text, text, text, text, text) is
  'Atomically records a failed or rolled-back preview deployment and marks its release failed. Service-role only.';

comment on column public.website_deployments.preview_url is
  'Contains a bearer-capability preview URL. This column is server-only; never expose it in logs or public site data.';
comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the complete immutable source snapshot, including manifest, page data, media metadata and exported file hashes.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
 then
    raise exception 'invalid_website_publish_fingerprint' using errcode = '22023';
  end if;
  if p_release_manifest is null
     or jsonb_typeof(p_release_manifest) <> 'object'
     or octet_length(p_release_manifest::text) > 2097152 then
    raise exception 'invalid_website_release_manifest' using errcode = '22023';
  end if;
  if p_provider_project_id is null or char_length(btrim(p_provider_project_id)) not between 1 and 255 then
    raise exception 'invalid_website_provider_project' using errcode = '22023';
  end if;

  select * into site_row
    from public.website_sites
   where id = p_site_id
   for update;
  if not found then
    raise exception 'website_not_found' using errcode = 'P0002';
  end if;
  if site_row.status = 'archived' then
    raise exception 'website_archived' using errcode = '55000';
  end if;

  select * into existing_row
    from public.website_deployments
   where site_id = p_site_id
     and idempotency_key = p_idempotency_key;
  if found then
    if existing_row.request_fingerprint <> p_request_fingerprint then
      raise exception 'website_publish_idempotency_key_reused' using errcode = '22023';
    end if;
    return query
      select existing_row.release_id, existing_row.id,
             r.release_number, false, existing_row.status
        from public.website_releases r
       where r.id = existing_row.release_id;
    return;
  end if;

  if exists (
    select 1 from public.website_deployments d
     where d.site_id = p_site_id
       and d.status in ('queued', 'building')
  ) then
    raise exception 'website_publish_already_in_progress' using errcode = '55006';
  end if;

  select coalesce(max(r.release_number), 0) + 1
    into next_release_number
    from public.website_releases r
   where r.site_id = p_site_id;

  insert into public.website_releases (
    id, site_id, release_number, release_manifest,
    export_sha256, renderer_version, status, created_by
  ) values (
    p_release_id, p_site_id, next_release_number, p_release_manifest,
    p_export_sha256, p_renderer_version, 'prepared', p_actor_id
  );

  insert into public.website_deployments (
    id, site_id, release_id, provider, provider_project_id,
    environment, status, created_by, idempotency_key, request_fingerprint
  ) values (
    p_deployment_id, p_site_id, p_release_id, 'cloudflare-workers',
    p_provider_project_id, 'preview', 'queued', p_actor_id,
    p_idempotency_key, p_request_fingerprint
  );

  return query
    select p_release_id, p_deployment_id, next_release_number, true, 'queued'::text;
end;
$$;

revoke all on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) from public, anon, authenticated;
grant execute on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) to service_role;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';
comment on function public.reserve_website_release_and_deployment(
  uuid, uuid, uuid, text, text, jsonb, text, text, uuid, text
) is
  'Atomically reserves an immutable website release and preview deployment, enforcing per-site idempotency and one active publish. Service-role only.';

commit;
