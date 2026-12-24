import type { Request, Response, Router, RequestHandler } from 'express';
import { domainToASCII } from 'node:url';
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
    if (!isAdmin(req) && !isClient(req)) return fail(res, 403, 'Your portal role cannot view DNS records.');
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    if (process.env.CLOUDFLARE_DNS_MANAGEMENT_ENABLED !== 'true') {
      return featureUnavailable(res, 'DNS record management is not enabled until the Cloudflare DNS connection is configured.');
    }
    return featureUnavailable(res, 'The Cloudflare DNS adapter is not configured.');
  });

  router.post('/domains/:domainId/dns-records', ...authenticated, async (req: PortalRequest, res: Response) => {
    if (!isAdmin(req) && !isClient(req)) return fail(res, 403, 'Your portal role cannot change DNS records.');
    if (!UUID_RE.test(req.params.domainId)) return fail(res, 400, 'Invalid domain identifier.');
    if (process.env.CLOUDFLARE_DNS_MANAGEMENT_ENABLED !== 'true') {
      return featureUnavailable(res, 'DNS record changes are not enabled until the Cloudflare DNS connection is configured.');
    }
    return featureUnavailable(res, 'The Cloudflare DNS adapter is not configured.');
  });
}
