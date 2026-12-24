import type { Request, Response, Router, RequestHandler } from 'express';
import { domainToASCII } from 'node:url';
import { isIP } from 'node:net';
import { getSupabaseAdmin } from './supabase.js';

type PortalRequest = Request & {
  clientUser?: {
    id: string;
    clientId?: string;
    authUserId?: string;
    role?: string;
    availableRoles?: string[];
    portalAccess?: { admin?: boolean; client?: boolean };
  };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}

function isAdmin(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.admin === true
    && (req.clientUser?.role === 'admin' || Boolean(req.clientUser?.availableRoles?.includes('admin')))
    && String(req.headers['x-portal-role'] || 'admin').toLowerCase() !== 'client';
}

function isClient(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.client === true
    && (req.clientUser?.role === 'client' || Boolean(req.clientUser?.availableRoles?.includes('client')))
    && String(req.headers['x-portal-role'] || 'client').toLowerCase() !== 'admin';
}

function clientProfileId(req: PortalRequest): string | null {
  const id = req.clientUser?.clientId || req.clientUser?.id;
  return id && UUID_RE.test(id) ? id : null;
}

function normaliseDomain(value: unknown): string | null {
  const raw = String(value || '').trim().toLowerCase().replace(/\.$/, '');
  if (!raw || raw.length > 253 || raw.includes('://') || /[\s/@?#:]/.test(raw)) return null;
  const ascii = domainToASCII(raw);
  if (!ascii || ascii.length > 253) return null;
  const labels = ascii.split('.');
  const topLevelDomain = labels[labels.length - 1] || '';
  if (labels.length < 2 || topLevelDomain.length < 2 || !/^[a-z]/.test(topLevelDomain)
    || labels.some((label) => !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) return null;
  return ascii;
}

function featureUnavailable(res: Response, message: string) {
  return fail(res, 503, message + ' No registrar, DNS or nameserver request was sent.');
}

type CloudflareDnsRecord = {
  id: string;
  name: string;
  type: string;
  content: string;
  ttl: number;
  proxied?: boolean;
  priority?: number;
};

type DomainContext = {
  id: string;
  site_id: string;
  domain: string;
  provider_zone_id: string | null;
  client_id: string;
};

async function loadAuthorisedDomain(req: PortalRequest, domainId: string, res: Response): Promise<DomainContext | null> {
  const admin = isAdmin(req);
  const client = isClient(req);
  if (!admin && !client) {
    fail(res, 403, 'Your portal role cannot manage DNS for this domain.');
    return null;
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    fail(res, 503, 'Domain management is temporarily unavailable.');
    return null;
  }
  const { data: domain, error: domainError } = await supabase
    .from('website_site_domains')
    .select('id,site_id,domain,provider_zone_id')
    .eq('id', domainId)
    .maybeSingle();
  if (domainError) {
    console.error('[DomainPlatform] Domain access lookup failed:', domainError.message);
    fail(res, 503, 'Unable to verify domain access.');
    return null;
  }
  if (!domain) {
    fail(res, 404, 'The requested domain was not found.');
    return null;
  }
  const { data: site, error: siteError } = await supabase
    .from('website_sites')
    .select('id,client_id')
    .eq('id', domain.site_id)
    .maybeSingle();
  if (siteError) {
    console.error('[DomainPlatform] Website access lookup failed:', siteError.message);
    fail(res, 503, 'Unable to verify website ownership.');
    return null;
  }
  if (!site) {
    fail(res, 404, 'The website linked to this domain was not found.');
    return null;
  }
  if (!admin && site.client_id !== clientProfileId(req)) {
    fail(res, 403, 'You can only manage DNS for domains attached to your own website.');
    return null;
  }
  return {
    id: domain.id,
    site_id: domain.site_id,
    domain: domain.domain,
    provider_zone_id: domain.provider_zone_id || null,
    client_id: site.client_id,
  };
}

function cloudflareConfiguration(res: Response): string | null {
  if (process.env.CLOUDFLARE_DNS_MANAGEMENT_ENABLED !== 'true') {
    featureUnavailable(res, 'DNS management is disabled until the Cloudflare integration is enabled.');
    return null;
  }
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token || token.length < 20) {
    featureUnavailable(res, 'The Cloudflare API token is not configured.');
    return null;
  }
  return token;
}

async function cloudflareRequest<T>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>,
): Promise<T> {
  const response = await fetch('https://api.cloudflare.com/client/v4' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json().catch(() => null) as {
    success?: boolean;
    result?: T;
    errors?: Array<{ code?: number; message?: string }>;
  } | null;
  if (!response.ok || !payload?.success) {
    const providerMessage = payload?.errors?.[0]?.message;
    throw new Error(typeof providerMessage === 'string' && providerMessage.length < 180
      ? providerMessage
      : 'The DNS provider request failed.');
  }
  return payload.result as T;
}

function validDnsRecordInput(input: any, domain: string): Record<string, unknown> | null {
  const type = String(input?.type || '').toUpperCase();
  if (!['A', 'AAAA', 'CNAME', 'MX', 'TXT'].includes(type)) return null;
  let name = String(input?.name || '').trim().toLowerCase();
  if (name === '@') name = domain;
  name = name.replace(/\.$/, '');
  if (!name || name.length > 253 || /[\s/@?#:]/.test(name)) return null;
  if (name !== domain && !name.includes('.')) name = name + '.' + domain;
  const asciiName = domainToASCII(name);
  if (!asciiName || (asciiName !== domain && !asciiName.endsWith('.' + domain))) return null;
  const labels = asciiName.split('.');
  if (labels.some((label: string) => !label || label.length > 63
    || (label === '*' && !['A', 'AAAA', 'CNAME'].includes(type))
    || (type === 'TXT' && /^_[a-z0-9_-]+$/.test(label) ? false : label === '*' ? false : !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)))) return null;

  const content = String(input?.content ?? '').trim();
  if (!content || content.length > 2048 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(content)) return null;
  if (type === 'A' && isIP(content) !== 4) return null;
  if (type === 'AAAA' && isIP(content) !== 6) return null;
  if ((type === 'CNAME' || type === 'MX') && !normaliseDomain(content)) return null;

  const ttl = Number(input?.ttl ?? 1);
  if (!Number.isInteger(ttl) || (ttl !== 1 && (ttl < 60 || ttl > 86400))) return null;
  const proxied = input?.proxied === true;
  if (proxied && !['A', 'AAAA', 'CNAME'].includes(type)) return null;
  const record: Record<string, unknown> = { type, name: asciiName, content, ttl, proxied };
  if (type === 'MX') {
    const priority = Number(input?.priority);
    if (!Number.isInteger(priority) || priority < 0 || priority > 65535) return null;
    record.priority = priority;
  }
  return record;
}

async function verifyCloudflareZone(token: string, domain: DomainContext): Promise<boolean> {
  if (!domain.provider_zone_id || !/^[a-f0-9]{32}$/i.test(domain.provider_zone_id)) return false;
  const zone = await cloudflareRequest<{ id: string; name: string; name_servers?: string[] }>(
    token, '/zones/' + encodeURIComponent(domain.provider_zone_id), 'GET',
  );
  return zone.id === domain.provider_zone_id && String(zone.name || '').toLowerCase() === domain.domain.toLowerCase();
}

export function registerDomainPlatformRoutes(
  router: Router,
  options: { requirePortalAuth: RequestHandler },
) {
  const authenticated = [options.requirePortalAuth] as const;

  router.get('/domains/clients', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!isAdmin(req)) return fail(res, 403, 'Administrator access is required to choose a client account.');
      const supabase = getSupabaseAdmin();
      if (!supabase) return fail(res, 503, 'Client directory is temporarily unavailable.');
      const { data, error } = await supabase
        .from('client_profiles')
        .select('id,business_name,contact_name,status')
        .order('business_name', { ascending: true })
        .limit(500);
      if (error) {
        console.error('[DomainPlatform] Client directory lookup failed:', error.message);
        return fail(res, 503, 'Client directory is temporarily unavailable.');
      }
      return res.json({
        success: true,
        clients: (data || []).map((client: any) => ({
          id: client.id,
          businessName: client.business_name || client.contact_name || 'Client account',
          status: client.status || 'active',
        })),
      });
    } catch (error: any) {
      console.error('[DomainPlatform] Client directory failed:', error?.message || error);
      return fail(res, 500, 'Unable to load the client directory.');
    }
  });


  // Read-only inventory from the existing site-domain table. Sensitive verification
  // tokens and provider zone identifiers are deliberately never selected or returned.
  router.get('/domains', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      const admin = isAdmin(req);
      const client = isClient(req);
      if (!admin && !client) return fail(res, 403, 'Your portal role cannot access domain management.');

      const clientId = clientProfileId(req);
      if (!admin && !clientId) return fail(res, 401, 'Your client account could not be verified.');

      const requestedClientId = String(req.query.clientId || '').trim();
      if (admin && requestedClientId && !UUID_RE.test(requestedClientId)) {
        return fail(res, 400, 'Invalid client identifier.');
      }

      const supabase = getSupabaseAdmin();
      if (!supabase) return fail(res, 503, 'Domain inventory is temporarily unavailable.');

      let siteQuery = supabase.from('website_sites').select('id,name,client_id');
      if (!admin) siteQuery = siteQuery.eq('client_id', clientId);
      else if (requestedClientId) siteQuery = siteQuery.eq('client_id', requestedClientId);

      const { data: sites, error: sitesError } = await siteQuery.limit(500);
      if (sitesError) {
        console.error('[DomainPlatform] Website inventory lookup failed:', sitesError.message);
        return fail(res, 503, 'Website inventory is temporarily unavailable.');
      }

      const siteRows = sites || [];
      const siteIds = siteRows.map((site: any) => site.id).filter((id: unknown) => typeof id === 'string' && UUID_RE.test(id));
      if (!siteIds.length) return res.json({ success: true, domains: [], websites: [] });

      const { data: rows, error } = await supabase
        .from('website_site_domains')
        .select('id,site_id,domain,verification_status,ssl_status,verified_at,created_at,updated_at')
        .in('site_id', siteIds)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) {
        console.error('[DomainPlatform] Domain inventory lookup failed:', error.message);
        if (error.code === '42P01' || error.code === 'PGRST205' || error.code === '42703') {
          return featureUnavailable(res, 'The domain inventory schema is not installed yet.');
        }
        return fail(res, 503, 'Domain inventory is temporarily unavailable.');
      }

      const siteNames = new Map(siteRows.map((site: any) => [site.id, site.name || 'Website']));
      const domains = (rows || []).map((row: any) => ({
        id: row.id,
        siteId: row.site_id,
        siteName: siteNames.get(row.site_id) || 'Website',
        domain: row.domain,
        verificationStatus: row.verification_status,
        sslStatus: row.ssl_status,
        verifiedAt: row.verified_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));

      return res.json({
        success: true,
        domains,
        websites: siteRows.map((site: any) => ({ id: site.id, name: site.name || 'Website' })),
      });
    } catch (error: any) {
      console.error('[DomainPlatform] Domain inventory failed:', error?.message || error);
      return fail(res, 500, 'Unable to load your domain inventory.');
    }
  });

  router.post('/domains/search', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!isAdmin(req) && !isClient(req)) return fail(res, 403, 'Your portal role cannot search domains.');
    const domain = normaliseDomain(req.body?.domain);
    if (!domain) return fail(res, 400, 'Enter a valid domain name, such as yourbusiness.co.za.');
    if (process.env.DOMAIN_REGISTRAR_ENABLED !== 'true') {
      return featureUnavailable(res, 'Domain availability search is not enabled because the registrar connection is not configured.');
    }
    return featureUnavailable(res, 'The registrar adapter is not configured for live availability searches.');
  });

  router.post('/domains/connect', ...authenticated, async (req: PortalRequest, res: Response) => {
    const admin = isAdmin(req);
    const client = isClient(req);
    if (!admin && !client) return fail(res, 403, 'Your portal role cannot connect domains.');
    const domain = normaliseDomain(req.body?.domain);
    const siteId = String(req.body?.siteId || '').trim();
    if (!domain) return fail(res, 400, 'Enter a valid domain name.');
    if (!UUID_RE.test(siteId)) return fail(res, 400, 'Choose a website for this domain.');
    if (process.env.DOMAIN_MANAGEMENT_ENABLED !== 'true' || process.env.CLOUDFLARE_DNS_MANAGEMENT_ENABLED !== 'true') {
      return featureUnavailable(res, 'Domain connection is not enabled until the domain inventory and provider credentials are configured.');
    }
    const supabase = getSupabaseAdmin();
    if (!supabase) return fail(res, 503, 'Domain management is temporarily unavailable.');
    const { data: site, error } = await supabase.from('website_sites').select('id,client_id').eq('id', siteId).maybeSingle();
    if (error) return fail(res, 503, 'Unable to verify the selected website.');
    if (!site) return fail(res, 404, 'The selected website was not found.');
    if (!admin && site.client_id !== clientProfileId(req)) return fail(res, 403, 'You can only connect a domain to your own website.');
    return featureUnavailable(res, 'Domain connection is not enabled yet.');
  });

  router.post('/domains/transfer', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!isAdmin(req) && !isClient(req)) return fail(res, 403, 'Your portal role cannot transfer domains.');
    const domain = normaliseDomain(req.body?.domain);
    if (!domain) return fail(res, 400, 'Enter a valid domain name.');
    if (process.env.DOMAIN_REGISTRAR_ENABLED !== 'true') {
      return featureUnavailable(res, 'Registrar transfers are not enabled until the reseller connection is configured.');
    }
    const authCode = String(req.body?.authCode || '').trim();
    if (!authCode || authCode.length > 256) return fail(res, 400, 'Enter the transfer authorisation code.');
    return featureUnavailable(res, 'The registrar transfer adapter is not configured.');
  });


  router.get('/domains/:domainId/dns-records', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    const domain = await loadAuthorisedDomain(req, req.params.domainId, res);
    if (!domain) return;
    const token = cloudflareConfiguration(res);
    if (!token) return;
    if (!domain.provider_zone_id) return featureUnavailable(res, 'This domain has no managed Cloudflare DNS zone yet.');
    try {
      if (!await verifyCloudflareZone(token, domain)) return featureUnavailable(res, 'The linked Cloudflare zone does not match this domain.');
      const records = await cloudflareRequest<CloudflareDnsRecord[]>(
        token, '/zones/' + encodeURIComponent(domain.provider_zone_id) + '/dns_records?per_page=100', 'GET',
      );
      return res.json({
        success: true,
        records: (records || []).map((record) => ({
          id: record.id, name: record.name, type: record.type, content: record.content,
          ttl: record.ttl, proxied: Boolean(record.proxied), ...(record.priority !== undefined ? { priority: record.priority } : {}),
        })),
      });
    } catch (error: any) {
      console.error('[DomainPlatform] DNS list failed:', error?.message || 'provider error');
      return fail(res, 502, 'Unable to load DNS records from the provider.');
    }
  });

  router.post('/domains/:domainId/dns-records', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    const domain = await loadAuthorisedDomain(req, req.params.domainId, res);
    if (!domain) return;
    const token = cloudflareConfiguration(res);
    if (!token) return;
    if (!domain.provider_zone_id) return featureUnavailable(res, 'This domain has no managed Cloudflare DNS zone yet.');
    const record = validDnsRecordInput(req.body, domain.domain);
    if (!record) return fail(res, 400, 'Check the DNS record type, hostname, value, TTL and priority.');
    try {
      if (!await verifyCloudflareZone(token, domain)) return featureUnavailable(res, 'The linked Cloudflare zone does not match this domain.');
      const created = await cloudflareRequest<CloudflareDnsRecord>(
        token, '/zones/' + encodeURIComponent(domain.provider_zone_id) + '/dns_records', 'POST', record,
      );
      return res.status(201).json({ success: true, record: {
        id: created.id, name: created.name, type: created.type, content: created.content,
        ttl: created.ttl, proxied: Boolean(created.proxied), ...(created.priority !== undefined ? { priority: created.priority } : {}),
      } });
    } catch (error: any) {
      console.error('[DomainPlatform] DNS create failed:', error?.message || 'provider error');
      return fail(res, 502, 'Unable to create the DNS record with the provider.');
    }
  });

  router.patch('/domains/:domainId/dns-records/:recordId', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    if (!/^[a-f0-9]{32}$/i.test(req.params.recordId)) return fail(res, 400, 'Invalid DNS record identifier.');
    const domain = await loadAuthorisedDomain(req, req.params.domainId, res);
    if (!domain) return;
    const token = cloudflareConfiguration(res);
    if (!token) return;
    if (!domain.provider_zone_id) return featureUnavailable(res, 'This domain has no managed Cloudflare DNS zone yet.');
    const record = validDnsRecordInput(req.body, domain.domain);
    if (!record) return fail(res, 400, 'Check the DNS record type, hostname, value, TTL and priority.');
    try {
      if (!await verifyCloudflareZone(token, domain)) return featureUnavailable(res, 'The linked Cloudflare zone does not match this domain.');
      const updated = await cloudflareRequest<CloudflareDnsRecord>(
        token, '/zones/' + encodeURIComponent(domain.provider_zone_id) + '/dns_records/' + encodeURIComponent(req.params.recordId), 'PATCH', record,
      );
      return res.json({ success: true, record: {
        id: updated.id, name: updated.name, type: updated.type, content: updated.content,
        ttl: updated.ttl, proxied: Boolean(updated.proxied), ...(updated.priority !== undefined ? { priority: updated.priority } : {}),
      } });
    } catch (error: any) {
      console.error('[DomainPlatform] DNS update failed:', error?.message || 'provider error');
      return fail(res, 502, 'Unable to update the DNS record with the provider.');
    }
  });

  router.delete('/domains/:domainId/dns-records/:recordId', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    if (!/^[a-f0-9]{32}$/i.test(req.params.recordId)) return fail(res, 400, 'Invalid DNS record identifier.');
    const domain = await loadAuthorisedDomain(req, req.params.domainId, res);
    if (!domain) return;
    const token = cloudflareConfiguration(res);
    if (!token) return;
    if (!domain.provider_zone_id) return featureUnavailable(res, 'This domain has no managed Cloudflare DNS zone yet.');
    try {
      if (!await verifyCloudflareZone(token, domain)) return featureUnavailable(res, 'The linked Cloudflare zone does not match this domain.');
      await cloudflareRequest<{ id: string }>(
        token, '/zones/' + encodeURIComponent(domain.provider_zone_id) + '/dns_records/' + encodeURIComponent(req.params.recordId), 'DELETE',
      );
      return res.json({ success: true });
    } catch (error: any) {
      console.error('[DomainPlatform] DNS delete failed:', error?.message || 'provider error');
      return fail(res, 502, 'Unable to delete the DNS record with the provider.');
    }
  });

  router.get('/domains/:domainId/nameservers', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    const domain = await loadAuthorisedDomain(req, req.params.domainId, res);
    if (!domain) return;
    const token = cloudflareConfiguration(res);
    if (!token) return;
    if (!domain.provider_zone_id) return featureUnavailable(res, 'This domain has no managed Cloudflare DNS zone yet.');
    try {
      const zone = await cloudflareRequest<{ id: string; name: string; status: string; name_servers?: string[] }>(
        token, '/zones/' + encodeURIComponent(domain.provider_zone_id), 'GET',
      );
      if (zone.id !== domain.provider_zone_id || String(zone.name || '').toLowerCase() !== domain.domain.toLowerCase()) {
        return featureUnavailable(res, 'The linked Cloudflare zone does not match this domain.');
      }
      return res.json({ success: true, status: zone.status, nameservers: zone.name_servers || [] });
    } catch (error: any) {
      console.error('[DomainPlatform] Nameserver lookup failed:', error?.message || 'provider error');
      return fail(res, 502, 'Unable to load assigned nameservers from the provider.');
    }
  });

}
