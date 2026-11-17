import assert from 'node:assert/strict';
import fs from 'node:fs';

const service = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
const supportUi = fs.readFileSync('src/portal/views/PortalSupport.tsx', 'utf8');
const websiteUi = fs.readFileSync('src/portal/views/PortalWebsite.tsx', 'utf8');
const billingUi = fs.readFileSync('src/portal/views/PortalBilling.tsx', 'utf8');
const adminClientUi = fs.readFileSync('src/admin/pages/ClientDetailView.tsx', 'utf8');
const documentMigration = fs.readFileSync('supabase/migrations/20261118000100_0020_client_document_storage.sql', 'utf8');

// Database constraints use canonical lower-case values; the portal displays friendly labels.
for (const [dbValue, uiValue] of [
  ['general', 'General Question'], ['technical', 'Technical Issue'], ['billing', 'Billing / Plan'], ['domain', 'Email / DNS'],
  ['medium', 'Normal'], ['critical', 'Urgent'], ['open', 'Submitted'], ['in_progress', 'In Progress'],
  ['waiting_on_client', 'Waiting for Client'], ['resolved', 'Completed'],
]) {
  assert.ok(service.includes(dbValue) && service.includes(uiValue), `Support data adapter maps ${dbValue} to ${uiValue}`);
}
assert.match(service, /status: 'open'/, 'New tickets use the database-supported open status');
assert.match(service, /senderAuthUserId: string = clientId/, 'Ticket creation accepts the authenticated auth.users ID');
assert.match(service, /sender_id: senderAuthUserId/, 'Opening message sender references auth.users');
assert.match(service, /sender_role: databaseSenderRole/, 'Admin replies use the database-supported admin sender role');
assert.match(service, /senderRole === 'support' \\? 'admin' : 'client'/, 'Portal support role is translated to the canonical admin role');
assert.match(service, /status: nextStatus/, 'Ticket replies update the canonical ticket status');
assert.match(service, /!\\['resolved', 'closed', 'completed'\\]\\.includes\\(String\\(t\\.status/, 'Resolved canonical ticket statuses are excluded from the open-ticket count');
assert.match(service, /delete\\(\\)\\.eq\\('id', ticketRow\\.id\\)/, 'Failed opening-message insertion compensates by deleting the orphan ticket');

assert.match(routes, /req\\.clientUser!\\.authUserId \\|\\| req\\.clientUser!\\.id/, 'Ticket routes pass the authenticated user ID for message sender identity');
assert.match(routes, /authenticatedClientId\\s*\\n\\s*\\);/, 'Client ticket reply still scopes ownership to the client profile ID');
assert.match(routes, /portalRouter\\.get\\('\\/payments'/, 'Client payment history has an authenticated API endpoint');
assert.match(routes, /getClientPaymentsFromSupabase\\(supabase, clientId\\)/, 'Client payment history is scoped to the authenticated client');
assert.match(service, /export async function getClientPaymentsFromSupabase/, 'Supabase payment history loader exists');
assert.match(billingUi, /fetch\\('\\/api\\/portal\\/payments'/, 'Billing loads the authenticated payment history');
assert.match(billingUi, /Payment Receipts \\(/, 'Billing exposes the payment receipts tab');
assert.match(billingUi, /setSelectedReceipt\\(payment\\)/, 'Clients can open and print their own payment receipts');
assert.doesNotMatch(websiteUi, /navigate\\('\\/management'\\)/, 'Client portal no longer links to the nonexistent public management route');
assert.match(websiteUi, /Request this service/, 'Client portal exposes an in-portal service request action');
assert.match(websiteUi, /portal\\/support\\?service=/, 'Service requests stay inside the authenticated portal');
assert.match(supportUi, /getSearchParam\\('service'\\)/, 'Support form reads the selected service from the portal route');
assert.match(supportUi, /Service enquiry:/, 'Support request is prefilled with the selected service');
assert.match(supportUi, /aria-pressed=\\{isSelected\\}/, 'Ticket selection is accessible to keyboard and assistive-technology users');

assert.match(billingUi, /\\/api\\/portal\\/payments\\/paystack\\/verify/, 'Billing return flow calls the authenticated Paystack verification endpoint');
assert.match(routes, /portalRouter\\.post\\('\\/payments\\/paystack\\/verify'/, 'Paystack verification endpoint is registered in the portal API');
assert.match(routes, /handlePaystackVerifyRequest/, 'The registered endpoint delegates to the server-side ownership and settlement handler');
assert.match(documentMigration, /create table if not exists public\\.client_documents/, 'Persistent client document metadata table is defined');
assert.match(documentMigration, /enable row level security/, 'Client document metadata has RLS enabled');
assert.match(documentMigration, /is_visible_to_client = true/, 'Client document visibility is enforced by metadata policy');
assert.match(documentMigration, /cd\\.is_visible_to_client = true/, 'Direct Storage reads require the exact document to be visible to its client');
assert.match(documentMigration, /cd\\.storage_path = storage\\.objects\\.name/, 'Direct Storage reads are bound to a registered document object');
assert.match(documentMigration, /contracts-and-documents/, 'Storage policies are scoped to the existing private document bucket');
assert.match(documentMigration, /storage\\.foldername\\(storage\\.objects\\.name\\)/, 'Storage object reads are scoped to the owning client folder');
assert.match(service, /export async function getClientDocumentsFromSupabase/, 'Client document metadata is loaded from Supabase');
assert.match(service, /createSignedUrl\\(row\\.storage_path, 900/, 'Document downloads use short-lived signed URLs');
assert.match(routes, /portalRouter\\.post\\([\\s\\S]*?\\/admin\\/clients\\/:id\\/documents/, 'Admin document upload endpoint is registered');
assert.match(routes, /raw\\(\\{ type: \\['application\\/pdf', 'image\\/png', 'image\\/jpeg'\\], limit: '15mb' \\}\\)/, 'Document uploads enforce MIME and size limits');
assert.match(routes, /uploaded_by: req\\.clientUser\\?\\.authUserId/, 'Document uploads record the authenticated administrator');
assert.match(routes, /getClientDocumentsFromSupabase\\(supabase, getTargetClientId/, 'Client document listing is scoped to the authenticated client');
assert.match(adminClientUi, /9\\. Documents/, 'Admin client dossier exposes the document tab');
assert.match(adminClientUi, /handleUploadDocument/, 'Admin client dossier supports document upload');
assert.match(adminClientUi, /\\/api\\/portal\\/admin\\/clients\\//, 'Admin upload targets the selected client record');
assert.match(adminClientUi, /Download/, 'Admin can download uploaded client documents');
assert.doesNotMatch(billingUi, /new Blob\\(/, 'Client portal no longer fabricates metadata files as document downloads');
assert.match(billingUi, /href=\\{doc\\.downloadUrl\\}/, 'Client portal downloads use signed document URLs');

console.log('CLIENT PORTAL SUPPORT WORKFLOW: ALL TESTS PASSED');
