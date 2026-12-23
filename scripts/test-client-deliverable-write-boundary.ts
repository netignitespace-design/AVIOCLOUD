import assert from 'node:assert/strict';
import fs from 'node:fs';

const migrationPath = 'supabase/migrations/20261223010000_pm_14_restrict_client_deliverable_updates.sql';
const migration = fs.readFileSync(migrationPath, 'utf8');
const schema = fs.readFileSync('supabase/migrations/0006_rls_and_security.sql', 'utf8');
const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
const service = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
const workspace = fs.readFileSync('server/projectWorkspaceRoutes.ts', 'utf8');

assert.match(schema, /GRANT SELECT, UPDATE ON public\.project_deliverables TO authenticated;/,
  'The historical broad UPDATE grant is present and must be explicitly restricted by the candidate migration.');
assert.match(migration, /revoke\s+update\s+on\s+table\s+public\.project_deliverables\s+from\s+authenticated/i,
  'Authenticated browser clients must not retain table-wide UPDATE privileges.');
assert.match(migration, /drop\s+policy\s+if\s+exists\s+"Clients submit feedback on project_deliverables"/i,
  'The row-level update policy must not re-enable direct authenticated writes.');
assert.doesNotMatch(migration, /grant\s+update\s+on\s+table\s+public\.project_deliverables\s+to\s+authenticated/i,
  'The candidate migration must not re-grant table-wide UPDATE.');

assert.match(routes, /portalRouter\.post\('\/projects\/:id\/deliverables\/:delId\/approve',\s*requirePortalAuth,\s*requireActiveClientAuth/,
  'Approval must remain behind authenticated active-client middleware.');
assert.match(routes, /portalRouter\.post\('\/projects\/:id\/deliverables\/:delId\/feedback',\s*requirePortalAuth,\s*requireActiveClientAuth/,
  'Feedback must remain behind authenticated active-client middleware.');
assert.match(service, /getClientProjectFromSupabase\(supabase,\s*clientId,\s*projectId\)/,
  'Server-side deliverable mutations must first resolve the project for the caller client.');
assert.match(service, /\.eq\('id',\s*deliverableId\)\s*\.eq\('project_id',\s*projectId\)/,
  'Deliverable updates must bind both deliverable ID and owning project ID.');
assert.match(workspace, /requireAdminAuth/,
  'Administrative project mutations remain behind admin authorization.');

console.log('[PASS] Direct authenticated writes to project deliverables are revoked by the candidate migration.');
console.log('[PASS] Client approval and feedback remain available through authenticated, ownership-checked server routes.');
console.log('CLIENT DELIVERABLE WRITE BOUNDARY: ALL TESTS PASSED');
