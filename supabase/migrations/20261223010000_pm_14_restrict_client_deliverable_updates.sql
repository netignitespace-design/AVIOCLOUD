-- PM-14: prevent authenticated browser clients from changing protected deliverable fields.
-- Client approval and feedback remain available through the authenticated server API,
-- which validates project ownership and uses the trusted service-role backend.
-- This candidate migration is committed for review only and is NOT applied to production.

begin;

revoke update on table public.project_deliverables from authenticated;

drop policy if exists "Clients submit feedback on project_deliverables"
  on public.project_deliverables;

commit;
