import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  getClientDocumentsFromSupabase,
  getClientInvoicesFromSupabase,
  getClientProjectsFromSupabase,
} from '../server/supabasePortalService.js';

const CLIENT_A = '11111111-1111-4111-8111-111111111111';
const CLIENT_B = '22222222-2222-4222-8222-222222222222';

function createMockSupabase(seed: Record<string, any[]>) {
  const signedPaths: string[] = [];
  const queries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];

  const client: any = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let selected = false;
      const builder: any = {
        select() { selected = true; return builder; },
        eq(column: string, value: unknown) { filters.push([column, value]); return builder; },
        order() { return builder; },
        then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
          const rows = (seed[table] || []).filter((row) =>
            filters.every(([column, value]) => row[column] === value)
          );
          queries.push({ table, filters: [...filters] });
          return Promise.resolve({ data: selected ? rows : rows, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
    storage: {
      from(bucket: string) {
        return {
          async createSignedUrl(path: string) {
            signedPaths.push(`${bucket}/${path}`);
            return { data: { signedUrl: `https://signed.invalid/${encodeURIComponent(path)}` }, error: null };
          },
        };
      },
    },
    signedPaths,
    queries,
  };
  return client;
}

async function run() {
  const supabase = createMockSupabase({
    client_documents: [
      { id: 'doc-a', client_id: CLIENT_A, title: 'A contract', document_type: 'Agreement', original_file_name: 'a.pdf', storage_bucket: 'contracts-and-documents', storage_path: `${CLIENT_A}/a.pdf`, mime_type: 'application/pdf', file_size_bytes: 1024, is_visible_to_client: true, created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'doc-b', client_id: CLIENT_B, title: 'B contract', document_type: 'Agreement', original_file_name: 'b.pdf', storage_bucket: 'contracts-and-documents', storage_path: `${CLIENT_B}/b.pdf`, mime_type: 'application/pdf', file_size_bytes: 1024, is_visible_to_client: true, created_at: '2026-12-02T00:00:00.000Z' },
      { id: 'doc-a-hidden', client_id: CLIENT_A, title: 'Internal file', document_type: 'Specification', original_file_name: 'internal.pdf', storage_bucket: 'contracts-and-documents', storage_path: `${CLIENT_A}/internal.pdf`, mime_type: 'application/pdf', file_size_bytes: 1024, is_visible_to_client: false, created_at: '2026-12-03T00:00:00.000Z' },
    ],
    invoices: [
      { id: 'inv-a', client_id: CLIENT_A, invoice_number: 'INV-A', status: 'issued', total_cents: 10000, remaining_balance_cents: 10000, invoice_items: [], created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'inv-b', client_id: CLIENT_B, invoice_number: 'INV-B', status: 'issued', total_cents: 20000, remaining_balance_cents: 20000, invoice_items: [], created_at: '2026-12-02T00:00:00.000Z' },
    ],
    projects: [
      { id: 'project-a', client_id: CLIENT_A, title: 'A project', stage: 'Planning', metadata: {}, project_deliverables: [], created_at: '2026-12-01T00:00:00.000Z' },
      { id: 'project-b', client_id: CLIENT_B, title: 'B project', stage: 'Planning', metadata: {}, project_deliverables: [], created_at: '2026-12-02T00:00:00.000Z' },
    ],
  });

  const documents = await getClientDocumentsFromSupabase(supabase, CLIENT_A);
  assert.deepEqual(documents.map((row: any) => row.id), ['doc-a']);
  assert.deepEqual(supabase.signedPaths, [`contracts-and-documents/${CLIENT_A}/a.pdf`]);
  assert.ok(!supabase.signedPaths.some((path: string) => path.includes(CLIENT_B)));
  assert.ok(!supabase.signedPaths.some((path: string) => path.includes('internal.pdf')));
  assert.ok(supabase.queries.find((query: any) => query.table === 'client_documents')?.filters.some(([key, value]: [string, unknown]) => key === 'client_id' && value === CLIENT_A));
  console.log('[PASS] Client document listing and signed URL issuance are restricted to the requested client and visible documents.');

  const invoices = await getClientInvoicesFromSupabase(supabase, CLIENT_A);
  assert.deepEqual(invoices.map((row: any) => row.id), ['inv-a']);
  assert.ok(supabase.queries.find((query: any) => query.table === 'invoices')?.filters.some(([key, value]: [string, unknown]) => key === 'client_id' && value === CLIENT_A));
  console.log('[PASS] Client invoice listing filters by the authenticated client profile ID.');

  const projects = await getClientProjectsFromSupabase(supabase, CLIENT_A);
  assert.deepEqual(projects.map((row: any) => row.id), ['project-a']);
  assert.ok(supabase.queries.find((query: any) => query.table === 'projects')?.filters.some(([key, value]: [string, unknown]) => key === 'client_id' && value === CLIENT_A));
  console.log('[PASS] Client project listing filters by the authenticated client profile ID.');

  const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
  const workspaceRoutes = fs.readFileSync('server/projectWorkspaceRoutes.ts', 'utf8');
  const documentMigration = fs.readFileSync('supabase/migrations/20261117230754_0020_client_document_storage.sql', 'utf8');
  const securityMigration = fs.readFileSync('supabase/migrations/20261121000315_pm_13_security_and_fk_index_hardening.sql', 'utf8');

  assert.ok(routes.includes("portalRouter.get('/projects/:id'") && routes.includes('getClientProjectFromSupabase(supabase, req.clientUser!.id, req.params.id)'), 'Project detail endpoint binds requested project to the caller client ID.');
  assert.ok(routes.includes("portalRouter.get('/invoices'") && routes.includes('getClientInvoicesFromSupabase(supabase, req.clientUser!.id)'), 'Invoice listing endpoint uses the authenticated client profile ID.');
  assert.ok(routes.includes("portalRouter.get('/documents'") && routes.includes('getClientDocumentsFromSupabase(supabase, getTargetClientId(req.clientUser!))'), 'Document endpoint derives ownership from the authenticated profile.');
  assert.ok(routes.includes('if (!paymentOwnerMatches || !invoiceOwnerMatches || !clientRecordMatches)'), 'Receipt endpoint requires payment, invoice and client record ownership to match.');
  assert.ok(workspaceRoutes.includes(".eq('id', req.params.id).eq('client_id', ownerId)"), 'Project workspace detail checks both project ID and caller ownership.');
  assert.ok(documentMigration.includes('cd.storage_path = storage.objects.name') && documentMigration.includes('cd.is_visible_to_client = true') && documentMigration.includes('cp.user_id = (select auth.uid())'), 'Storage RLS binds exact object, visibility and authenticated client ownership.');
  assert.ok(securityMigration.includes('create policy') && securityMigration.includes('client_id'), 'Security migration includes client-scoped row-level access policies.');
  console.log('[PASS] API ownership checks and document Storage RLS contracts are present.');

  console.log('CLIENT TENANT ISOLATION: ALL TESTS PASSED');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
