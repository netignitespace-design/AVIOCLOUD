import type { Router, Request, Response } from 'express';
import { getSupabaseAdmin } from './supabase.js';

type PortalRequest = Request & {
  clientUser?: {
    id: string;
    clientId?: string;
    authUserId?: string;
    fullName?: string;
    role?: string;
    availableRoles?: string[];
    portalAccess?: { admin?: boolean; client?: boolean };
  };
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_PAGE_BYTES = 80 * 1024;

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}
function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function actorId(req: PortalRequest): string | null {
  const id = req.clientUser?.authUserId;
  return id && UUID_RE.test(id) ? id : null;
}
function clientProfileId(req: PortalRequest): string | null {
  return req.clientUser?.clientId || req.clientUser?.id || null;
}
function getDb() {
  return getSupabaseAdmin();
}
function isAdmin(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.admin === true && (req.clientUser?.role === 'admin' || Boolean(req.clientUser?.availableRoles?.includes('admin')));
}
function isClient(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.client === true && (req.clientUser?.role === 'client' || Boolean(req.clientUser?.availableRoles?.includes('client')));
}
async function canAccessSite(supabase: any, siteId: string, req: PortalRequest): Promise<boolean> {
  if (isAdmin(req)) return true;
  const ownerId = clientProfileId(req);
  if (!isClient(req) || !ownerId) return false;
  const { data, error } = await supabase.from('website_sites').select('client_id').eq('id', siteId).maybeSingle();
  if (error) throw error;
  return Boolean(data && data.client_id === ownerId);
}

export function registerWebsiteBuilderRoutes(
  router: Router,
  middleware: { requirePortalAuth: any }
) {
  const { requirePortalAuth } = middleware;
  const authenticated = [requirePortalAuth] as const;

  router.get('/website-builder/sites', ...authenticated, async (_req: PortalRequest, res: Response) => {
    try {
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable. No local fallback was used.');
      let query = supabase.from('website_sites').select('*, client_profiles(business_name, email)');
      if (!isAdmin(_req)) {
        const ownerId = clientProfileId(_req);
        if (!isClient(_req) || !ownerId) return fail(res, 403, 'Client website access is required.');
        query = query.eq('client_id', ownerId);
      }
      const { data, error } = await query.order('updated_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json({ success: true, sites: data || [] });
    } catch (error: any) {
      console.error('[WebsiteBuilder] List sites failed:', error?.message || error);
      return fail(res, 500, 'Unable to load Website Studio sites.');
    }
  });

  router.post('/website-builder/sites', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable. No local fallback was used.');
      if (!isAdmin(req) && !isClient(req)) return fail(res, 403, 'A verified client or AVIO administrator account is required.');
      const actor = actorId(req);
      const body = req.body || {};
      const clientId = isAdmin(req)
        ? (typeof body.clientId === 'string' ? body.clientId.trim() : '')
        : (clientProfileId(req) || '');
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const primaryDomain = typeof body.primaryDomain === 'string' ? body.primaryDomain.trim().toLowerCase() : null;
      if (!actor) return fail(res, 401, 'Your account identity could not be verified. Sign in again.');
      if (!UUID_RE.test(clientId) || name.length < 1 || name.length > 160) {
        return fail(res, 400, 'Select a valid client and enter a site name.');
      }
      if (primaryDomain && (primaryDomain.length > 253 || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}$/i.test(primaryDomain))) {
        return fail(res, 400, 'Enter a valid primary domain name.');
      }
      const { data: client, error: clientError } = await supabase
        .from('client_profiles').select('id').eq('id', clientId).maybeSingle();
      if (clientError) throw clientError;
      if (!client) return fail(res, 404, 'The selected client could not be found.');

      const { data: site, error: siteError } = await supabase
        .from('website_sites')
        .insert({ client_id: clientId, name, primary_domain: primaryDomain || null, created_by: actor, updated_by: actor })
        .select('*').single();
      if (siteError) throw siteError;

      const homepageData = isObject(body.homepageData) ? body.homepageData : { root: { props: {} }, content: [] };
      if (JSON.stringify(homepageData).length > MAX_PAGE_BYTES) {
        await supabase.from('website_sites').delete().eq('id', site.id);
        return fail(res, 413, 'The initial page content is too large.');
      }
      const { data: page, error: pageError } = await supabase
        .from('website_pages')
        .insert({
          site_id: site.id, slug: 'home', title: 'Home', is_homepage: true,
          draft_data: homepageData, created_by: actor, updated_by: actor,
        })
        .select('*').single();
      if (pageError) {
        await supabase.from('website_sites').delete().eq('id', site.id);
        throw pageError;
      }
      const { error: revisionError } = await supabase
        .from('website_page_revisions')
        .insert({ page_id: page.id, revision: 1, data: homepageData, change_note: 'Initial page', created_by: actor });
      if (revisionError) {
        await supabase.from('website_sites').delete().eq('id', site.id);
        throw revisionError;
      }
      return res.status(201).json({ success: true, site, page });
    } catch (error: any) {
      console.error('[WebsiteBuilder] Create site failed:', error?.message || error);
      return fail(res, 500, 'Unable to create the Website Studio site.');
    }
  });

  router.get('/website-builder/sites/:siteId/pages', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      if (!(await canAccessSite(supabase, req.params.siteId, req))) return fail(res, 403, 'You do not have access to this website.');
      const { data, error } = await supabase.from('website_pages').select('*')
        .eq('site_id', req.params.siteId).order('sort_order').order('created_at');
      if (error) throw error;
      return res.status(200).json({ success: true, pages: data || [] });
    } catch (error: any) {
      console.error('[WebsiteBuilder] List pages failed:', error?.message || error);
      return fail(res, 500, 'Unable to load site pages.');
    }
  });

  router.post('/website-builder/sites/:siteId/pages', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      if (!(await canAccessSite(supabase, req.params.siteId, req))) return fail(res, 403, 'You do not have access to this website.');
      const actor = actorId(req);
      const body = req.body || {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
      const data = isObject(body.data) ? body.data : { root: { props: {} }, content: [] };
      if (!actor) return fail(res, 401, 'Your administrator identity could not be verified.');
      if (!title || title.length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || JSON.stringify(data).length > MAX_PAGE_BYTES) {
        return fail(res, 400, 'Enter a valid page title, URL slug and page document.');
      }
      const { data: site, error: siteError } = await supabase.from('website_sites').select('id').eq('id', req.params.siteId).maybeSingle();
      if (siteError) throw siteError;
      if (!site) return fail(res, 404, 'Site not found.');
      const { data: page, error } = await supabase.from('website_pages').insert({
        site_id: req.params.siteId, title, slug, draft_data: data,
        sort_order: Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
        created_by: actor, updated_by: actor,
      }).select('*').single();
      if (error) throw error;
      const { error: revisionError } = await supabase.from('website_page_revisions').insert({
        page_id: page.id, revision: 1, data, change_note: 'Page created', created_by: actor,
      });
      if (revisionError) {
        await supabase.from('website_pages').delete().eq('id', page.id);
        throw revisionError;
      }
      return res.status(201).json({ success: true, page });
    } catch (error: any) {
      if (error?.code === '23505') return fail(res, 409, 'A page with this URL slug already exists.');
      console.error('[WebsiteBuilder] Create page failed:', error?.message || error);
      return fail(res, 500, 'Unable to create the page.');
    }
  });

  router.get('/website-builder/pages/:pageId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data, error } = await supabase.from('website_pages').select('*, website_sites(id, client_id, name, primary_domain)')
        .eq('id', req.params.pageId).maybeSingle();
      if (error) throw error;
      if (!data) return fail(res, 404, 'Page not found.');
      if (!(await canAccessSite(supabase, data.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      return res.status(200).json({ success: true, page: data });
    } catch (error: any) {
      console.error('[WebsiteBuilder] Get page failed:', error?.message || error);
      return fail(res, 500, 'Unable to load the page.');
    }
  });

  router.put('/website-builder/pages/:pageId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: pageOwner, error: ownerError } = await supabase.from('website_pages').select('site_id').eq('id', req.params.pageId).maybeSingle();
      if (ownerError) throw ownerError;
      if (!pageOwner) return fail(res, 404, 'Page not found.');
      if (!(await canAccessSite(supabase, pageOwner.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      const actor = actorId(req);
      const body = req.body || {};
      const expectedRevision = Number(body.expectedRevision);
      const data = body.data;
      if (!actor) return fail(res, 401, 'Your administrator identity could not be verified.');
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1 || !isObject(data) || JSON.stringify(data).length > MAX_PAGE_BYTES) {
        return fail(res, 400, 'The page document or revision number is invalid.');
      }
      const { data: saved, error } = await supabase.rpc('save_website_page_revision', {
        p_page_id: req.params.pageId,
        p_expected_revision: expectedRevision,
        p_data: data,
        p_change_note: typeof body.changeNote === 'string' ? body.changeNote.slice(0, 500) : null,
        p_actor_id: actor,
      });
      if (error?.code === '40001') return fail(res, 409, 'This page changed in another session. Reload the latest version before saving.');
      if (error) throw error;
      return res.status(200).json({ success: true, page: saved });
    } catch (error: any) {
      console.error('[WebsiteBuilder] Save page failed:', error?.message || error);
      return fail(res, 500, 'Unable to save the page.');
    }
  });

  router.get('/website-builder/pages/:pageId/revisions', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: pageOwner, error: ownerError } = await supabase.from('website_pages').select('site_id').eq('id', req.params.pageId).maybeSingle();\n      if (ownerError) throw ownerError;\n      if (!pageOwner) return fail(res, 404, 'Page not found.');\n      if (!(await canAccessSite(supabase, pageOwner.site_id, req))) return fail(res, 403, 'You do not have access to this website.');\n      const { data: pageOwner, error: ownerError } = await supabase.from('website_pages').select('site_id').eq('id', req.params.pageId).maybeSingle();
      if (ownerError) throw ownerError;
      if (!pageOwner) return fail(res, 404, 'Page not found.');
      if (!(await canAccessSite(supabase, pageOwner.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      const { data, error } = await supabase.from('website_page_revisions').select('id, page_id, revision, change_note, created_by, created_at')
        .eq('page_id', req.params.pageId).order('revision', { ascending: false }).limit(100);
      if (error) throw error;
      return res.status(200).json({ success: true, revisions: data || [] });
    } catch (error: any) {
      console.error('[WebsiteBuilder] Load revisions failed:', error?.message || error);
      return fail(res, 500, 'Unable to load page history.');
    }
  });

  router.post('/website-builder/pages/:pageId/restore/:revision', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const revision = Number(req.params.revision);
      if (!Number.isInteger(revision) || revision < 1) return fail(res, 400, 'Invalid revision number.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your administrator identity could not be verified.');
      const [{ data: page, error: pageError }, { data: snapshot, error: snapshotError }] = await Promise.all([
        supabase.from('website_pages').select('id, revision').eq('id', req.params.pageId).maybeSingle(),
        supabase.from('website_page_revisions').select('data').eq('page_id', req.params.pageId).eq('revision', revision).maybeSingle(),
      ]);
      if (pageError) throw pageError;
      if (snapshotError) throw snapshotError;
      if (!page || !snapshot) return fail(res, 404, 'The requested revision was not found.');
      const { data: pageOwner, error: ownerError } = await supabase.from('website_pages').select('site_id').eq('id', req.params.pageId).maybeSingle();
      if (ownerError) throw ownerError;
      if (!pageOwner || !(await canAccessSite(supabase, pageOwner.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      const { data: saved, error } = await supabase.rpc('save_website_page_revision', {
        p_page_id: req.params.pageId,
        p_expected_revision: page.revision,
        p_data: snapshot.data,
        p_change_note: 'Restored revision ' + revision,
        p_actor_id: actor,
      });
      if (error?.code === '40001') return fail(res, 409, 'This page changed in another session. Reload the latest version.');
      if (error) throw error;
      return res.status(200).json({ success: true, page: saved });
    } catch (error: any) {
      console.error('[WebsiteBuilder] Restore revision failed:', error?.message || error);
      return fail(res, 500, 'Unable to restore the selected revision.');
    }
  });
}
