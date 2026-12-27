import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/domainPlatformRoutes.ts');
const portalRoutes = read('server/portalRoutes.ts');
const manager = read('src/portal/views/PortalDomainManager.tsx');
const platform = read('src/portal/views/PortalWebsitePlatformBeta.tsx');

assert.ok(portalRoutes.includes("import { registerDomainPlatformRoutes } from './domainPlatformRoutes.js';"));
assert.ok(portalRoutes.includes('registerDomainPlatformRoutes(portalRouter, { requirePortalAuth });'));
assert.ok(routes.includes(".eq('client_id', clientId)"));
assert.ok(routes.includes(".in('site_id', siteIds)"));
assert.ok(routes.includes(".select('id,site_id,domain,verification_status,ssl_status,verified_at,created_at,updated_at')"));
assert.ok(!routes.includes(".select('*')"), 'Domain inventory must not use a wildcard select.');
assert.ok(!routes.includes('verification_token: row.') && !manager.includes('verification_token'), 'Verification tokens must never be returned in domain inventory or exposed in browser state.');
assert.ok(routes.includes(".select('id,site_id,domain,provider_zone_id,verification_token,verification_status,created_at,updated_at')") && routes.includes("if (!admin && site.client_id !== clientProfileId(req))"), 'Verification tokens may only be read inside the server-side ownership-checked verification path.');
assert.ok(!routes.includes('provider_zone_id: row.'), 'Provider zone identifiers must never be returned in domain inventory responses.');
assert.ok(routes.includes("process.env.DOMAIN_REGISTRAR_ENABLED !== 'true'"));
assert.ok(routes.includes("process.env.DOMAIN_MANAGEMENT_ENABLED !== 'true'"));
assert.ok(routes.includes("process.env.CLOUDFLARE_DNS_MANAGEMENT_ENABLED !== 'true'"));
assert.ok(routes.includes('No registrar, DNS or nameserver request was sent.'));
assert.ok(manager.includes("domainRequest<{ domains: DomainRecord[]; websites: WebsiteOption[] }>('/domains')"));
assert.ok(manager.includes("'/domains/search'"));
assert.ok(manager.includes("'/domains/connect'"));
assert.ok(manager.includes("'/domains/transfer'"));
assert.ok(manager.includes("label: 'DNS records'") || manager.includes("label: 'DNS records'"));
assert.ok(manager.includes("label: 'Nameservers'"));
assert.ok(manager.includes("label: 'SSL & security'"));
assert.ok(manager.includes("label: 'Activity'"));
assert.ok(!manager.includes('authCode'), 'The UI must not collect EPP transfer codes before registrar setup.');
assert.ok(manager.includes('New DNS record') && manager.includes('Edit DNS record'), 'DNS records must have create and edit workflows.');
assert.ok(!platform.includes("PortalDomainManager"), 'The website platform must not embed the domain manager.');
assert.ok(!platform.includes("id: 'domains'") && !platform.includes("tab === 'domains'"), 'Domain management must not be a tab inside the website platform.');
assert.ok(platform.includes("navigate('/portal/domains')"), 'The website platform must link to the standalone Domains & DNS workspace.');


assert.ok(routes.includes("async function loadAuthorisedDomain("), 'DNS operations must resolve the domain and owning website before provider access.');
assert.ok(routes.includes("site.client_id !== clientProfileId(req)"), 'Clients must not access another client\'s DNS zone.');
assert.ok(routes.includes("process.env.CLOUDFLARE_API_TOKEN"), 'Cloudflare credentials must be read server-side from environment configuration.');
assert.ok(routes.includes("https://api.cloudflare.com/client/v4"), 'DNS operations must use the official Cloudflare API endpoint.');
assert.ok(routes.includes("verifyCloudflareZone(token, domain)"), 'The provider zone name and ID must be checked against the domain before DNS access.');
assert.ok(routes.includes("router.patch('/domains/:domainId/dns-records/:recordId'"), 'DNS records must support updates.');
assert.ok(routes.includes("router.delete('/domains/:domainId/dns-records/:recordId'"), 'DNS records must support deletion.');
assert.ok(routes.includes("router.get('/domains/:domainId/nameservers'"), 'The workspace must retrieve nameservers assigned to a managed zone.');
assert.ok(routes.includes("['A', 'AAAA', 'CNAME', 'MX', 'TXT']"), 'DNS input must be restricted to explicitly validated record types.');
assert.ok(routes.includes("AbortSignal.timeout(12000)"), 'Provider requests must have a bounded timeout.');
assert.ok(manager.includes("method: dnsEditor.id ? 'PATCH' : 'POST'"), 'The UI must create and update DNS records through authenticated server routes.');
assert.ok(manager.includes("method: 'DELETE'"), 'The UI must delete DNS records through authenticated server routes.');
assert.ok(manager.includes('/nameservers'), 'The UI must display provider-assigned nameservers.');

assert.ok(routes.includes("router.get('/domains/clients'"), 'Admin client directory route must be present.');
assert.ok(routes.includes("if (!isAdmin(req)) return fail(res, 403"), 'Client directory must be admin-only.');
assert.ok(manager.includes("'/domains/clients'") && manager.includes("'/domains?clientId='"), 'Admin inventory must be scoped to the selected client account.');
assert.ok(manager.includes('Client account'), 'Admin domain workspace must expose an accessible client selector.');

assert.ok(routes.includes("router.post('/domains/:domainId/verify'"), 'Domain onboarding must verify ownership before zone creation.');
assert.ok(routes.includes("randomBytes(32).toString('hex')"), 'Domain verification challenges must be cryptographically random.');
assert.ok(routes.includes("cloudflare-dns.com/dns-query"), 'Domain ownership must be checked using public DNS TXT answers.');
assert.ok(routes.includes("router.post('/domains/connect'") && routes.includes("verification_token: verificationToken"), 'Domain connection must persist a per-domain verification challenge.');
assert.ok(manager.includes('Verify ownership') && manager.includes('TXT value'), 'The client must be guided through domain ownership verification.');

assert.ok(routes.includes("router.get('/domains/:domainId/dns-scan'"), 'Domain onboarding must expose discovered DNS records for review.');
assert.ok(routes.includes("router.post('/domains/:domainId/dns-scan/import'"), 'DNS import must require an explicit server-side accept list.');
assert.ok(routes.includes("'/dns_records/scan/review'"), 'DNS discovery must use the provider scan review API.');
assert.ok(manager.includes('Discovered DNS records') && manager.includes('Import selected'), 'Clients must review and select discovered records before import.');

assert.ok(routes.includes("admin && !requestedClientId"), 'Admin domain inventory must require an explicit selected client scope.');
assert.ok(routes.includes("const authenticated = [options.requirePortalAuth, domainPortalLimiter]"), 'Domain routes must apply role-specific portal rate limits.');
assert.ok(routes.includes("res.setHeader('Cache-Control', 'no-store')"), 'Domain responses must not be cached by browsers or intermediaries.');

assert.ok(routes.includes("router.get('/domains/status'") && routes.includes("registrarReady: false"), 'Registrar actions must remain disabled until a real reseller adapter is ready.');
assert.ok(manager.includes("providerStatus.dnsReady") && manager.includes("providerStatus.registrarReady"), 'Domain actions must be gated by server-reported provider readiness.');

assert.ok(routes.includes("48 * 60 * 60 * 1000") && routes.includes("updated_at: new Date().toISOString()"), 'Domain ownership challenges must expire and rotate after 48 hours.');
assert.ok(routes.includes("res.setHeader('Cache-Control', 'no-store')") && routes.includes("clientPortalLimiter"), 'Domain challenge responses must be uncached and rate limited.');

assert.ok(manager.includes("getSearchParam('siteId')") && manager.includes("getSearchParam('domainId')"), 'Domain workspace must accept website and domain context from cross-workspace links.');
assert.ok(manager.includes("getSearchParam('clientId')") && manager.includes('useState(requestedClientId)'), 'Admin domain deep links must preserve the selected client scope across refresh.');
assert.ok(manager.includes("return requestedSiteId ? '' : nextDomains[0]?.id || ''"), 'A website with no domain must not display an unrelated website domain as its selected detail.');
assert.ok(manager.includes("requestedAction === 'connect'") && manager.includes("useState(requestedSiteId)"), 'A website deep link must open the connect flow with the selected website prefilled.');
assert.ok(manager.includes('const canManageDns = Boolean(providerStatus.dnsReady && selectedDomain?.verificationStatus === \'verified\')'), 'DNS controls must require both provider readiness and verified domain ownership.');
assert.ok(manager.includes("selectedDomain.verificationStatus !== 'verified'"), 'DNS and nameserver reads must not be attempted before domain verification.');
assert.ok(manager.includes("navigate('/portal/website/studio?siteId='"), 'A domain detail must link back to its associated website in Studio.');
assert.ok(manager.includes('A customer-facing domain activity history is not available yet'), 'The UI must not claim an activity feed exists before one is implemented.');

console.log('Domain platform contract tests passed.');
