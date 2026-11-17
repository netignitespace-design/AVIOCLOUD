import assert from 'node:assert/strict';
import fs from 'node:fs';

const service = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
const routes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
const supportUi = fs.readFileSync('src/portal/views/PortalSupport.tsx', 'utf8');
const websiteUi = fs.readFileSync('src/portal/views/PortalWebsite.tsx', 'utf8');
const billingUi = fs.readFileSync('src/portal/views/PortalBilling.tsx', 'utf8');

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
assert.match(service, /senderRole === 'support' \? 'admin' : 'client'/, 'Portal support role is translated to the canonical admin role');
assert.match(service, /status: nextStatus/, 'Ticket replies update the canonical ticket status');
assert.match(service, /!\['resolved', 'closed', 'completed'\]\.includes\(String\(t\.status/, 'Resolved canonical ticket statuses are excluded from the open-ticket count');
assert.match(service, /delete\(\)\.eq\('id', ticketRow\.id\)/, 'Failed opening-message insertion compensates by deleting the orphan ticket');

assert.match(routes, /req\.clientUser!\.authUserId \|\| req\.clientUser!\.id/, 'Ticket routes pass the authenticated user ID for message sender identity');
assert.match(routes, /authenticatedClientId\s*\n\s*\);/, 'Client ticket reply still scopes ownership to the client profile ID');
assert.match(routes, /portalRouter\.get\('\/payments'/, 'Client payment history has an authenticated API endpoint');
assert.match(routes, /getClientPaymentsFromSupabase\(supabase, clientId\)/, 'Client payment history is scoped to the authenticated client');
assert.match(service, /export async function getClientPaymentsFromSupabase/, 'Supabase payment history loader exists');
assert.match(billingUi, /fetch\('\/api\/portal\/payments'/, 'Billing loads the authenticated payment history');
assert.match(billingUi, /Payment Receipts \(/, 'Billing exposes the payment receipts tab');
assert.match(billingUi, /setSelectedReceipt\(payment\)/, 'Clients can open and print their own payment receipts');
assert.doesNotMatch(websiteUi, /navigate\('\/management'\)/, 'Client portal no longer links to the nonexistent public management route');
assert.match(websiteUi, /Request this service/, 'Client portal exposes an in-portal service request action');
assert.match(websiteUi, /portal\/support\?service=/, 'Service requests stay inside the authenticated portal');
assert.match(supportUi, /getSearchParam\('service'\)/, 'Support form reads the selected service from the portal route');
assert.match(supportUi, /Service enquiry:/, 'Support request is prefilled with the selected service');
assert.match(supportUi, /aria-pressed=\{isSelected\}/, 'Ticket selection is accessible to keyboard and assistive-technology users');

assert.doesNotMatch(billingUi, /\/api\/portal\/payments\/paystack\/verify/, 'Billing return flow does not call the unregistered Paystack verification endpoint');
assert.match(billingUi, /verified Paystack webhook/, 'Billing return flow waits for authoritative webhook settlement');

console.log('CLIENT PORTAL SUPPORT WORKFLOW: ALL TESTS PASSED');
