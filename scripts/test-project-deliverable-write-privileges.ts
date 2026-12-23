import assert from 'node:assert/strict';
import fs from 'node:fs';

const baseline = fs.readFileSync('supabase/migrations/0006_rls_and_security.sql', 'utf8');
const hardening = fs.readFileSync('supabase/migrations/20261223074641_restrict_project_deliverable_client_updates.sql', 'utf8');
const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
const service = fs.readFileSync('server/supabasePortalService.ts', 'utf8');

assert.ok(baseline.includes('GRANT SELECT, UPDATE ON public.project_deliverables TO authenticated;'),
  'The original broad authenticated UPDATE grant is documented by migration 0006.');
assert.ok(hardening.includes('revoke update on table public.project_deliverables from public, anon, authenticated;'),
  'The forward migration revokes direct update from all public API roles.');
assert.ok(hardening.includes('grant select on table public.project_deliverables to authenticated;'),
  'Authenticated users retain read-only access.');
assert.ok(hardening.includes('grant all on table public.project_deliverables to service_role;'),
  'The trusted server role retains mutation privileges.');
assert.ok(hardening.includes('drop policy if exists "Clients submit feedback on project_deliverables"'),
  'The now-unneeded client UPDATE policy is removed.');
assert.ok(routes.includes("portalRouter.post('/projects/:id/deliverables/:delId/approve'") &&
  routes.includes("portalRouter.post('/projects/:id/deliverables/:delId/feedback'"),
  'Client approval and feedback remain routed through authenticated API endpoints.');
assert.ok(service.includes('.eq(\'project_id\', projectId)'),
  'Server-side deliverable writes remain constrained to the parent project.');

console.log('PROJECT DELIVERABLE WRITE PRIVILEGES: ALL TESTS PASSED');
