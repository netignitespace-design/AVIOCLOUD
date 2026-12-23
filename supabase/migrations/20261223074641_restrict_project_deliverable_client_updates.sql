-- AVIO CLOUD security hardening: clients must not directly mutate project deliverables.
-- Client approvals and revision feedback are recorded through authenticated server routes.
-- Applied to production 2026-12-23; Supabase migration ledger version 20261223074641.

begin;

-- 0006 granted UPDATE to the entire authenticated role and paired it with a row-only
-- ownership policy. That policy did not restrict columns such as status, approved_at,
-- approved_by or preview_url. Remove direct browser update privilege for every public
-- API role. The server's service_role retains its explicit administrative grant.
revoke update on table public.project_deliverables from public, anon, authenticated;
grant select on table public.project_deliverables to authenticated;
grant all on table public.project_deliverables to service_role;

drop policy if exists "Clients submit feedback on project_deliverables"
  on public.project_deliverables;

comment on table public.project_deliverables is
  'Client-visible deliverables. Client approvals and revision feedback are written only through authenticated server-side routes using service_role; direct authenticated table updates are disabled.';

commit;
