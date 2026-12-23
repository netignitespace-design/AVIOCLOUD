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
assert.ok(!routes.includes('verification_token'), 'Verification tokens must never be selected or returned to the portal.');
assert.ok(!routes.includes('provider_zone_id'), 'Provider zone identifiers must remain server-side.');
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
assert.ok(manager.includes('No DNS changes can be made from this workspace yet.'));
assert.ok(platform.includes("<PortalDomainManager />"), 'The Domains tab must render the dedicated domain workspace.');

console.log('Domain platform contract tests passed.');
