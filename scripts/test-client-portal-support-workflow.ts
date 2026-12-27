import assert from 'node:assert/strict';
import fs from 'node:fs';

const service = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
const supportUi = fs.readFileSync('src/portal/views/PortalSupport.tsx', 'utf8');
const websiteUi = fs.readFileSync('src/portal/views/PortalWebsiteServices.tsx', 'utf8');
const websiteWorkspaceUi = fs.readFileSync('src/portal/views/PortalWebsite.tsx', 'utf8');
const billingUi = fs.readFileSync('src/portal/views/PortalBilling.tsx', 'utf8');
const adminClientUi = fs.readFileSync('src/admin/pages/ClientDetailView.tsx', 'utf8');
const documentMigration = fs.readFileSync('supabase/migrations/20261117230754_0020_client_document_storage.sql', 'utf8');
const securityMigration = fs.readFileSync('supabase/migrations/20261121000315_pm_13_security_and_fk_index_hardening.sql', 'utf8');

function includes(source: string, expected: string, description: string) {
  assert.ok(source.includes(expected), description);
}

// Database and API responses use canonical lower-case values; the portal maps them to labels.
for (const [dbValue, uiValue] of [
  ['general', 'General Question'], ['technical', 'Technical Issue'], ['billing', 'Billing / Plan'], ['domain', 'Email / DNS'],
  ['medium', 'Normal'], ['critical', 'Urgent'], ['open', 'Open'], ['in_progress', 'In Progress'],
  ['waiting_on_client', 'Waiting for Client'], ['resolved', 'Resolved'], ['closed', 'Closed'],
]) {
  includes(service, dbValue, `Support service contains canonical value: ${dbValue}`);
  includes(supportUi, uiValue, `Support portal contains display label: ${uiValue}`);
}
includes(service, "status: 'open'", 'New tickets use the database-supported open status');
includes(service, 'senderAuthUserId: string = clientId', 'Ticket creation accepts the authenticated auth.users ID');
includes(service, 'sender_id: senderAuthUserId', 'Opening message sender references auth.users');
includes(service, "sender_role: 'client'", 'Opening message is recorded as a client message');
includes(service, 'sender_role: senderRole', 'Replies persist the authenticated sender role');
includes(routes, "'admin',", 'Admin replies use the database-supported admin sender role');
includes(service, 'status: nextStatus', 'Ticket replies update the canonical ticket status');
includes(service, "['resolved', 'closed', 'completed'].includes(String(t.status", 'Resolved canonical ticket statuses are excluded from the open-ticket count');
includes(service, ".delete().eq('id', ticketRow.id)", 'Failed opening-message insertion compensates by deleting the orphan ticket');

includes(routes, 'req.clientUser!.authUserId || req.clientUser!.id', 'Ticket routes pass the authenticated user ID for message sender identity');
includes(routes, 'authenticatedClientId', 'Client ticket replies retain client-profile ownership scoping');
includes(routes, "portalRouter.get('/payments'", 'Client payment history has an authenticated API endpoint');
includes(routes, 'getClientPaymentsFromSupabase(supabase, clientId)', 'Client payment history is scoped to the authenticated client');
includes(service, 'export async function getClientPaymentsFromSupabase', 'Supabase payment history loader exists');
includes(billingUi, "fetch('/api/portal/payments'", 'Billing loads the authenticated payment history');
includes(billingUi, 'Payment Receipts (', 'Billing exposes the payment receipts tab');
includes(billingUi, 'setSelectedReceipt(payment)', 'Clients can open and print their own payment receipts');
assert.ok(!websiteUi.includes("navigate('/management')"), 'Client portal no longer links to the nonexistent public management route');
includes(websiteUi, 'Request this service', 'Client portal exposes an in-portal service request action');
includes(websiteUi, 'portal/support?service=', 'Service requests stay inside the authenticated portal');
includes(websiteWorkspaceUi, 'My Websites', 'The website workspace is the client portal website landing view');
includes(supportUi, "new URLSearchParams(window.location.search).get('service')", 'Support form reads the selected service from the portal route');
includes(supportUi, 'Service enquiry:', 'Support request is prefilled with the selected service');
includes(supportUi, "new URLSearchParams(window.location.search).get('service')", 'Support request form reads the service query parameter');
includes(supportUi, 'aria-pressed={isSelected}', 'Ticket selection is accessible to keyboard and assistive-technology users');

includes(billingUi, '/api/portal/payments/paystack/verify', 'Billing return flow calls the authenticated Paystack verification endpoint');
includes(routes, "portalRouter.post('/payments/paystack/verify'", 'Paystack verification endpoint is registered in the portal API');
includes(routes, 'handlePaystackVerifyRequest', 'The registered endpoint delegates to the server-side ownership and settlement handler');
includes(documentMigration, 'create table if not exists public.client_documents', 'Persistent client document metadata table is defined');
includes(documentMigration, 'enable row level security', 'Client document metadata has RLS enabled');
includes(documentMigration, 'is_visible_to_client = true', 'Client document visibility is enforced by metadata policy');
includes(documentMigration, 'cd.is_visible_to_client = true', 'Direct Storage reads require the exact document to be visible to its client');
includes(documentMigration, 'cd.storage_path = storage.objects.name', 'Direct Storage reads are bound to a registered document object');
includes(documentMigration, 'contracts-and-documents', 'Storage policies are scoped to the existing private document bucket');
includes(documentMigration, 'storage.foldername(storage.objects.name)', 'Storage object reads are scoped to the owning client folder');
assert.ok(!documentMigration.toLowerCase().includes('for all'), 'Client document metadata has no direct browser-wide mutation policy');
includes(service, 'export async function getClientDocumentsFromSupabase', 'Client document metadata is loaded from Supabase');
includes(service, 'createSignedUrl(row.storage_path, 900', 'Document downloads use short-lived signed URLs');
includes(routes, '/admin/clients/:id/documents', 'Admin document upload endpoint is registered');
includes(routes, "limit: '15mb'", 'Document uploads enforce a 15 MB limit');
includes(routes, 'function isValidDocumentFileSignature', 'Document uploads validate actual file signatures instead of trusting the Content-Type header');
includes(routes, "file.subarray(0, 5).toString('ascii') === '%PDF-'", 'PDF uploads require the PDF file signature');
includes(routes, '0x89, 0x50, 0x4e, 0x47', 'PNG uploads require the PNG file signature');
includes(routes, 'file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff', 'JPEG uploads require the JPEG file signature');
includes(routes, 'uploaded file content does not match its declared', 'Mismatched upload content is rejected before storage');

includes(routes, "uploaded_by: req.clientUser?.authUserId", 'Document uploads record the authenticated administrator');
includes(routes, 'getClientDocumentsFromSupabase(supabase, getTargetClientId', 'Client document listing is scoped to the authenticated client');
includes(adminClientUi, '9. Documents', 'Admin client dossier exposes the document tab');
includes(adminClientUi, 'handleUploadDocument', 'Admin client dossier supports document upload');
includes(adminClientUi, '/api/portal/admin/clients/', 'Admin upload targets the selected client record');
includes(adminClientUi, 'Download', 'Admin can download uploaded client documents');
assert.ok(!billingUi.includes('new Blob('), 'Client portal no longer fabricates metadata files as document downloads');
includes(billingUi, 'href={doc.downloadUrl}', 'Client portal downloads use signed document URLs');
includes(securityMigration, 'create policy "Users insert ticket messages"', 'Ticket message insert policy is replaced with strict sender attribution');
includes(securityMigration, 'and archived_at is null', 'Archived affiliates cannot resolve an active RLS affiliate identity');
includes(routes, "if (!affRecord.archived_at && affStatus === 'approved')", 'Portal authentication blocks archived affiliates even when their programme status remains Approved');

includes(securityMigration, 'ticket_messages.sender_id = (select auth.uid())', 'Authenticated ticket inserts must use the real auth.users sender ID');
includes(securityMigration, 'au.full_name = ticket_messages.sender_name', 'Admin ticket sender display name is checked against the authoritative admin profile');
includes(securityMigration, 'cp.contact_name = ticket_messages.sender_name', 'Client ticket sender display name is checked against the authoritative client profile');
assert.ok(!securityMigration.includes('ticket_messages.sender_id IS NULL'), 'Direct authenticated ticket inserts cannot omit the sender identity');
includes(securityMigration, 'revoke execute on function public.commission_payment_is_settled(uuid)', 'Privileged payment helper explicitly disallows anonymous/public execution');
includes(securityMigration, 'to authenticated, service_role', 'Self-scoped payment helper remains available to authenticated portal users and the server');
for (const indexName of [
  'project_milestones_created_by_fkey_idx',
  'project_milestones_updated_by_fkey_idx',
  'projects_service_request_client_fkey_idx',
  'service_requests_client_requester_fkey_idx',
  'service_requests_requested_by_fkey_idx',
]) {
  includes(securityMigration, indexName, `Missing foreign-key index: ${indexName}`);
}


console.log('CLIENT PORTAL SUPPORT WORKFLOW: ALL TESTS PASSED');
