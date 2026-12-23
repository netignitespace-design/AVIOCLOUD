-- AVIO Website Studio publishing orchestration safeguards.
-- Additive only: no customer deployments or provider configuration are changed.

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

-- Repeated requests with the same client-supplied key return the original
-- deployment record rather than creating another release/deployment attempt.
create unique index if not exists idx_website_deployments_site_idempotency
  on public.website_deployments (site_id, idempotency_key)
  where idempotency_key is not null;

-- A site may have only one in-flight provider publish at a time, even when
-- separate serverless instances receive simultaneous requests.
create unique index if not exists idx_website_deployments_one_active_per_site
  on public.website_deployments (site_id)
  where status in ('queued', 'building');

create index if not exists idx_website_deployments_provider_version
  on public.website_deployments (provider, provider_project_id, provider_version_id)
  where provider_version_id is not null;

comment on column public.website_deployments.provider_version_id is
  'Provider-specific immutable version identifier used to verify a deployment and perform a controlled rollback.';
comment on column public.website_deployments.idempotency_key is
  'Client-supplied opaque key for deduplicating a publish request per website.';
comment on column public.website_deployments.request_fingerprint is
  'SHA-256 fingerprint of the validated source snapshot associated with the idempotency key.';

commit;
