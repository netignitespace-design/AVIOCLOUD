import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../supabase/migrations/20261117220000_client_portal_support_alignment.sql');
const supportService = read('../server/supabasePortalService.ts');
const routes = read('../server/portalRoutes.ts');
const clientSupport = read('../src/portal/views/PortalSupport.tsx');
const portalApp = read('../src/portal/PortalApp.tsx');
const portalLayout = read('../src/portal/PortalLayout.tsx');
const servicesPage = read('../src/portal/views/PortalServices.tsx');
const websitePage = read('../src/portal/views/PortalWebsite.tsx');
const adminSupport = read('../src/admin/AdminSupport.tsx');
const billingPage = read('../src/portal/views/PortalBilling.tsx');
const projectPipeline = read('../src/components/ProjectPipeline.tsx');

assert.match(migration, /add column if not exists ticket_number text/i);
assert.match(migration, /add column if not exists description text/i);
assert.match(supportService, /status: 'open'/);
assert.match(supportService, /'in_progress' : 'waiting_on_client'/);
assert.match(supportService, /senderRole: 'client' \| 'admin'/);
assert.match(supportService, /sender_id: clientAuthUserId/);
assert.match(supportService, /const effectiveSenderId = senderId/);
assert.doesNotMatch(supportService, /sender_role: 'support'/);
assert.match(routes, /validCategories = new Set\(\['general', 'technical', 'billing', 'domain', 'urgent'\]\)/);
assert.match(routes, /validPriorities = new Set\(\['low', 'medium', 'high', 'critical'\]\)/);
assert.match(routes, /'admin',\s*message/);
assert.match(clientSupport, /waiting_on_client/);
assert.match(clientSupport, /Try again/);
assert.match(portalApp, /path === '\/portal\/services'/);
assert.match(portalLayout, /path: '\/portal\/services'/);
assert.match(servicesPage, /\/api\/management-leads/);
assert.match(servicesPage, /\/api\/design-leads/);
assert.match(websitePage, /navigate\('\/portal\/services'\)/);
assert.match(adminSupport, /msg\.senderRole === 'admin'/);

assert.ok(supportService.includes('project_deliverables(*)'));
assert.match(supportService, /status: 'revisions_requested'/);
assert.match(supportService, /updateClientProfileInSupabase/);
assert.match(routes, /updateClientProfileInSupabase/);
assert.ok(migration.includes('alter table public.client_profiles') && migration.includes('metadata jsonb not null default'));
assert.ok(supportService.includes("from('project_deliverables')"));
assert.ok(routes.includes("portalRouter.get('/payments'"));
assert.ok(billingPage.includes("setActiveTab('receipts')"));
assert.ok(billingPage.includes('/api/portal/payments'));
assert.ok(projectPipeline.includes("'Testing'") && projectPipeline.includes("'Launch'"));

console.log('Client portal support and service-selection regression checks passed.');
