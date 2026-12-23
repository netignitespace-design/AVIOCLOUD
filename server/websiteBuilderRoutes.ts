import type { Router, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from './supabase.js';
import { createRateLimiter, getClientIp } from './rateLimiter.js';
import { validateAvioSiteManifest } from '../src/portal/website-builder/engine/site.js';
import { AVIO_ASSET_ALLOWED_MIME_TYPES, AVIO_ASSET_MAX_BYTES, hasValidAvioImageSignature, validateAvioAsset } from '../src/portal/website-builder/engine/assets.js';
import {
  archiveWebsiteSite,
  assertSiteNotArchived,
  assertSitePublishable,
  deleteEmptyDraftWebsiteSite,
  restoreWebsiteSite,
  WebsiteSiteLifecycleError,
  type WebsiteLifecycleAction,
} from './websiteBuilderLifecycleService.js';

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
function failLifecycle(
  res: Response,
  auth: { status: number; code?: string; error: string; details?: Record<string, unknown> },
) {
  return res.status(auth.status).json({
    success: false,
    ...(auth.code ? { code: auth.code } : {}),
    ...(auth.details || {}),
    error: auth.error,
  });
}
function storageFailure(res: Response, context: string, error: any, fallback: string) {
  if (error instanceof WebsiteSiteLifecycleError) {
    return res.status(error.statusCode).json({
      success: false,
      code: error.code,
      ...(error.details || {}),
      error: error.message,
    });
  }
  const code = error?.code;
  console.error('[WebsiteBuilder] ' + context + ':', error?.message || error);
  if (code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205' || code === '42703' || code === 'NoSuchBucket') {
    return fail(res, 503, 'Website Studio storage is not installed or is out of date. No changes were saved. Contact AVIO support to complete the database setup.');
  }
  return fail(res, 500, fallback);
}
function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function jsonByteLength(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}
function containsAssetReference(value: unknown, assetId: string): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => containsAssetReference(item, assetId));
  const record = value as Record<string, unknown>;
  if (record.assetId === assetId) return true;
  return Object.values(record).some((item) => containsAssetReference(item, assetId));
}
function actorId(req: PortalRequest): string | null {
  const id = req.clientUser?.authUserId;
  return id && UUID_RE.test(id) ? id : null;
}
function clientProfileId(req: PortalRequest): string | null {
  return req.clientUser?.clientId || req.clientUser?.id || null;
}
function requestedPortalRole(req: PortalRequest): 'admin' | 'client' | 'affiliate' | undefined {
  const raw = String(req.headers?.['x-portal-role'] || '').trim().toLowerCase();
  return raw === 'admin' || raw === 'client' || raw === 'affiliate' ? raw : undefined;
}
function hasAdminPrivilege(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.admin === true
    && (req.clientUser?.role === 'admin' || Boolean(req.clientUser?.availableRoles?.includes('admin')));
}
function hasClientPrivilege(req: PortalRequest): boolean {
  return req.clientUser?.portalAccess?.client === true
    && (req.clientUser?.role === 'client' || Boolean(req.clientUser?.availableRoles?.includes('client')));
}
function isAdmin(req: PortalRequest): boolean {
  if (!hasAdminPrivilege(req)) return false;
  const requested = requestedPortalRole(req);
  if (requested && requested !== 'admin') return false;
  if (req.clientUser?.role && req.clientUser.role !== 'admin') return false;
  return true;
}
function isClient(req: PortalRequest): boolean {
  if (!hasClientPrivilege(req)) return false;
  const requested = requestedPortalRole(req);
  if (requested && requested !== 'client') return false;
  return true;
}
async function canAccessSite(supabase: any, siteId: string, req: PortalRequest): Promise<boolean> {
  if (isAdmin(req)) return true;
  const ownerId = clientProfileId(req);
  if (!isClient(req) || !ownerId) return false;
  const { data, error } = await supabase.from('website_sites').select('client_id').eq('id', siteId).maybeSingle();
  if (error) throw error;
  return Boolean(data && data.client_id === ownerId);
}
async function authorizeSiteAccess(
  supabase: any,
  siteId: string,
  req: PortalRequest,
): Promise<{ ok: true; site: any } | { ok: false; status: number; code?: string; error: string }> {
  if (!isAdmin(req) && !isClient(req)) {
    return { ok: false, status: 403, error: 'You do not have access to this website.' };
  }
  const { data: site, error } = await supabase.from('website_sites').select('*').eq('id', siteId).maybeSingle();
  if (error) throw error;
  if (!site) {
    return isAdmin(req)
      ? { ok: false, status: 404, code: 'WEBSITE_NOT_FOUND', error: 'Website not found.' }
      : { ok: false, status: 403, error: 'You do not have access to this website.' };
  }
  if (!isAdmin(req)) {
    const ownerId = clientProfileId(req);
    if (!ownerId || site.client_id !== ownerId) {
      return { ok: false, status: 403, error: 'You do not have access to this website.' };
    }
  }
  return { ok: true, site };
}
async function requireMutableSiteAccess(
  supabase: any,
  siteId: string,
  req: PortalRequest,
  action: WebsiteLifecycleAction,
): Promise<{ ok: true; site: any } | { ok: false; status: number; code?: string; error: string }> {
  const auth = await authorizeSiteAccess(supabase, siteId, req);
  if (!auth.ok) return auth;
  try {
    assertSiteNotArchived(auth.site, action);
  } catch (err) {
    if (err instanceof WebsiteSiteLifecycleError) {
      return { ok: false, status: err.statusCode, code: err.code, error: err.message };
    }
    throw err;
  }
  return auth;
}

export function registerWebsiteBuilderRoutes(
  router: Router,
  middleware: { requirePortalAuth: any; getDb?: () => any }
) {
  const { requirePortalAuth } = middleware;
  const getDb = () => (middleware.getDb ? middleware.getDb() : getSupabaseAdmin());
  const authenticated = [requirePortalAuth] as const;
  const publishLimiter = createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_WEBSITE_PUBLISH_MAX) || 5,
    name: 'website-publish',
    message: 'Website preview publishing is limited. Wait before starting another release.',
    keyGenerator: (req: any) => 'website-publish:' + (
      req.clientUser?.authUserId || req.clientUser?.id || getClientIp(req)
    ),
  });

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
      return storageFailure(res, 'List sites failed', error, 'Unable to load Website Studio sites.');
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
      if (primaryDomain && (primaryDomain.length > 253 || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(primaryDomain))) {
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
      if (jsonByteLength(homepageData) > MAX_PAGE_BYTES) {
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
      return storageFailure(res, 'Create site failed', error, 'Unable to create the Website Studio site.');
    }
  });

  router.post('/website-builder/sites/:siteId/archive', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const auth = await authorizeSiteAccess(supabase, req.params.siteId, req);
      if (!auth.ok) return failLifecycle(res, auth);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const result = await archiveWebsiteSite(supabase, { siteId: req.params.siteId, actorId: actor });
      return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      return storageFailure(res, 'Archive site failed', error, 'Unable to archive the website.');
    }
  });

  router.post('/website-builder/sites/:siteId/restore', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const auth = await authorizeSiteAccess(supabase, req.params.siteId, req);
      if (!auth.ok) return failLifecycle(res, auth);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const result = await restoreWebsiteSite(supabase, { siteId: req.params.siteId, actorId: actor });
      return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      return storageFailure(res, 'Restore site failed', error, 'Unable to restore the website.');
    }
  });

  router.delete('/website-builder/sites/:siteId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const auth = await authorizeSiteAccess(supabase, req.params.siteId, req);
      if (!auth.ok) return failLifecycle(res, auth);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const result = await deleteEmptyDraftWebsiteSite(supabase, { siteId: req.params.siteId });
      return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      return storageFailure(res, 'Delete site failed', error, 'Unable to delete the website.');
    }
  });

  router.post('/website-builder/sites/:siteId/publish', ...authenticated, publishLimiter, async (req: PortalRequest, res: Response) => {
    try {
      // Keep the optional provider integration out of the portal's startup import
      // graph. A provider module failure must never take down unrelated portal APIs.
      const { publishWebsitePreview } = await import('./websitePublishingOrchestrator.js');
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const auth = await authorizeSiteAccess(supabase, req.params.siteId, req);
      if (!auth.ok) return failLifecycle(res, auth);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      await assertSitePublishable(supabase, { siteId: req.params.siteId });
      const idempotencyKey = String(req.get('Idempotency-Key') || '').trim();
      const result = await publishWebsitePreview(supabase, {
        siteId: req.params.siteId,
        actorId: actor,
        expectedClientId: auth.site.client_id,
        idempotencyKey,
      });
      return res.status(result.status === 'queued' || result.status === 'building' ? 202 : 200).json(result);
    } catch (error: any) {
      if (error?.name === 'WebsitePublishingError' && Number.isInteger(error.statusCode) && typeof error.code === 'string') {
        return res.status(error.statusCode).json({ success: false, code: error.code, error: error.message });
      }
      if (error?.code === 'ERR_MODULE_NOT_FOUND' || error?.code === 'ERR_UNKNOWN_FILE_EXTENSION' || error?.code === 'ERR_UNSUPPORTED_DIR_IMPORT') {
        console.error('[WebsiteBuilder] Preview publishing module failed to load:', error?.message || error);
        return fail(res, 503, 'Website preview publishing is temporarily unavailable. Other Website Studio features remain available.');
      }
      return storageFailure(res, 'Publish site failed', error, 'Unable to publish the website.');
    }
  });

  router.put('/website-builder/sites/:siteId/manifest', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      const body = req.body || {};
      const expectedRevision = body.expectedRevision;
      const manifest = body.manifest;
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      if (!Number.isInteger(expectedRevision) || expectedRevision < 0 || !isObject(manifest)) {
        return fail(res, 400, 'A valid expected revision and site manifest are required.');
      }
      if (manifest.siteId !== req.params.siteId) return fail(res, 400, 'The site manifest does not belong to this website.');
      const validation = validateAvioSiteManifest(manifest);
      if (!validation.valid) return fail(res, 400, validation.issues.map((item) => item.message).join(' '));
      if (jsonByteLength(manifest) > 256 * 1024) return fail(res, 413, 'The site manifest exceeds the 256 KB limit.');

      const { data: saved, error } = await supabase.rpc('save_website_site_manifest', {
        p_site_id: req.params.siteId,
        p_expected_revision: expectedRevision,
        p_manifest: manifest,
        p_change_note: typeof body.changeNote === 'string' ? body.changeNote.slice(0, 240) : 'Updated site design',
        p_actor_id: actor,
      });
      if (error) {
        if (error.code === '40001') return fail(res, 409, 'This website design was changed in another session. Reload the site before saving again.');
        if (error.code === '22001') return fail(res, 413, 'The site manifest exceeds the 256 KB limit.');
        if (error.code === '22023') return fail(res, 400, 'The site manifest is invalid.');
        throw error;
      }
      return res.status(200).json({ success: true, site: saved });
    } catch (error: any) {
      return storageFailure(res, 'Save site manifest failed', error, 'Unable to save the website design.');
    }
  });

  router.get('/website-builder/sites/:siteId/assets', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      if (!(await canAccessSite(supabase, req.params.siteId, req))) return fail(res, 403, 'You do not have access to this website.');
      const { data: rows, error } = await supabase.from('website_assets')
        .select('*').eq('site_id', req.params.siteId).order('created_at', { ascending: false }).limit(250);
      if (error) throw error;
      const assets = rows || [];
      if (assets.length === 0) return res.status(200).json({ success: true, assets: [] });
      // The website-assets bucket is private. Issue short-lived read URLs for
      // the authenticated editor; never assume public bucket access.
      const result = await Promise.all(assets.map(async (asset: any) => {
        const { data: signed, error: signedError } = await supabase.storage
          .from('website-assets').createSignedUrl(asset.storage_path, 60 * 60);
        if (signedError) throw signedError;
        if (!signed?.signedUrl) throw new Error('Unable to create a secure image preview URL.');
        return {
          id: asset.id,
          siteId: asset.site_id,
          fileName: asset.file_name,
          mimeType: asset.mime_type,
          sizeBytes: Number(asset.size_bytes),
          storageKey: asset.storage_path,
          url: signed.signedUrl,
          altText: asset.alt_text || '',
          createdAt: asset.created_at,
        };
      }));
      return res.status(200).json({ success: true, assets: result });
    } catch (error: any) {
      return storageFailure(res, 'List assets failed', error, 'Unable to load website images.');
    }
  });

  router.post('/website-builder/sites/:siteId/assets/upload-url', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const body = req.body || {};
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
      const sizeBytes = body.sizeBytes;
      const fileName = typeof body.fileName === 'string'
        ? body.fileName.trim().replace(/[\/\\\u0000-\u001f\u007f]/g, '_').slice(0, 255)
        : '';
      if (!(AVIO_ASSET_ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType)) return fail(res, 415, 'Use a JPEG, PNG, WebP, AVIF or GIF image.');
      if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > AVIO_ASSET_MAX_BYTES) return fail(res, 413, 'Images must be smaller than 20 MB.');
      if (!fileName) return fail(res, 400, 'A valid filename is required.');
      const extensionByMime: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/avif': 'avif',
        'image/gif': 'gif',
      };
      const storageKey = req.params.siteId + '/' + randomUUID() + '.' + extensionByMime[mimeType];
      const { data, error } = await supabase.storage.from('website-assets')
        .createSignedUploadUrl(storageKey, { upsert: false });
      if (error) throw error;
      return res.status(200).json({
        success: true,
        upload: { storageKey, token: data.token, signedUrl: data.signedUrl, fileName, mimeType, sizeBytes },
      });
    } catch (error: any) {
      return storageFailure(res, 'Create asset upload URL failed', error, 'Unable to prepare the image upload.');
    }
  });

  router.post('/website-builder/sites/:siteId/assets', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const body = req.body || {};
      const storageKey = typeof body.storageKey === 'string' ? body.storageKey : '';
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 255) : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
      const sizeBytes = body.sizeBytes;
      const altText = typeof body.altText === 'string' ? body.altText.trim().slice(0, 500) : '';
      if (!storageKey.startsWith(req.params.siteId + '/') || storageKey.split('/').length !== 2 || storageKey.includes('..')) {
        return fail(res, 400, 'The uploaded image does not belong to this website.');
      }
      if (!(AVIO_ASSET_ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType) || !Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > AVIO_ASSET_MAX_BYTES || !fileName) {
        return fail(res, 400, 'The uploaded image metadata is invalid.');
      }
      const folder = storageKey.split('/')[0];
      const objectName = storageKey.split('/')[1];
      const { data: objects, error: listError } = await supabase.storage.from('website-assets').list(folder, { search: objectName, limit: 10 });
      if (listError) throw listError;
      const uploaded = (objects || []).find((item: any) => item.name === objectName);
      if (!uploaded) return fail(res, 409, 'The image upload has not completed. Try uploading it again.');
      const metadata = (uploaded.metadata || {}) as Record<string, unknown>;
      if (metadata.size !== undefined && Number(metadata.size) !== sizeBytes) return fail(res, 400, 'The uploaded image size does not match the upload request.');
      if (metadata.mimetype && metadata.mimetype !== mimeType) return fail(res, 415, 'The uploaded image format does not match the upload request.');

      // Do not trust browser-provided MIME metadata. Inspect the actual private
      // object bytes before registering the image in the media library.
      const { data: uploadedBlob, error: downloadError } = await supabase.storage.from('website-assets').download(storageKey);
      if (downloadError) throw downloadError;
      if (!uploadedBlob) return fail(res, 409, 'The uploaded image could not be read. Try uploading it again.');
      const uploadedBytes = new Uint8Array(await uploadedBlob.arrayBuffer());
      const rejectUpload = async (status: number, message: string) => {
        const { error: cleanupError } = await supabase.storage.from('website-assets').remove([storageKey]);
        if (cleanupError) throw cleanupError;
        return fail(res, status, message);
      };
      if (uploadedBytes.byteLength !== sizeBytes) return await rejectUpload(400, 'The uploaded image size does not match the upload request.');
      if (!hasValidAvioImageSignature(uploadedBytes, mimeType)) return await rejectUpload(415, 'The uploaded file contents do not match a supported image format.');

      // Asset metadata is durable; the URL is only a short-lived editor
      // preview. It must never be treated as a public storage URL.
      const { data: signed, error: signedError } = await supabase.storage
        .from('website-assets').createSignedUrl(storageKey, 60 * 60);
      if (signedError) throw signedError;
      if (!signed?.signedUrl) throw new Error('Unable to create a secure image preview URL.');
      const assetCandidate = {
        id: randomUUID(),
        siteId: req.params.siteId,
        fileName,
        mimeType,
        sizeBytes,
        storageKey,
        url: signed.signedUrl,
        altText,
      };
      const validation = validateAvioAsset(assetCandidate);
      if (!validation.valid) return fail(res, 400, validation.issues.join(' '));

      const { data: inserted, error } = await supabase.from('website_assets').insert({
        id: assetCandidate.id,
        site_id: req.params.siteId,
        storage_path: storageKey,
        file_name: fileName,
        mime_type: mimeType,
        size_bytes: sizeBytes,
        alt_text: altText,
        created_by: actor,
      }).select('*').single();
      if (error) {
        await supabase.storage.from('website-assets').remove([storageKey]);
        throw error;
      }
      return res.status(201).json({ success: true, asset: { ...assetCandidate, createdAt: inserted.created_at } });
    } catch (error: any) {
      return storageFailure(res, 'Finalise asset upload failed', error, 'Unable to save the uploaded image.');
    }
  });

  router.patch('/website-builder/sites/:siteId/assets/:assetId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId) || !UUID_RE.test(req.params.assetId)) return fail(res, 400, 'Invalid asset identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');

      const rawAltText = req.body?.altText;
      if (typeof rawAltText !== 'string' || rawAltText.trim().length > 500) {
        return fail(res, 400, 'Alternative text must be 500 characters or fewer.');
      }
      const altText = rawAltText.trim();

      const { data: existing, error: lookupError } = await supabase.from('website_assets')
        .select('*').eq('id', req.params.assetId).eq('site_id', req.params.siteId).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) return fail(res, 404, 'Image not found.');

      const { data: updated, error: updateError } = await supabase.from('website_assets')
        .update({ alt_text: altText })
        .eq('id', req.params.assetId)
        .eq('site_id', req.params.siteId)
        .select('*')
        .single();
      if (updateError) throw updateError;

      const { data: signed, error: signedError } = await supabase.storage
        .from('website-assets').createSignedUrl(updated.storage_path, 60 * 60);
      if (signedError) throw signedError;
      if (!signed?.signedUrl) throw new Error('Unable to create a secure image preview URL.');

      return res.status(200).json({
        success: true,
        asset: {
          id: updated.id,
          siteId: updated.site_id,
          fileName: updated.file_name,
          mimeType: updated.mime_type,
          sizeBytes: Number(updated.size_bytes),
          storageKey: updated.storage_path,
          url: signed.signedUrl,
          altText: updated.alt_text || '',
          createdAt: updated.created_at,
        },
      });
    } catch (error: any) {
      return storageFailure(res, 'Update asset metadata failed', error, 'Unable to update the image alternative text.');
    }
  });

  router.delete('/website-builder/sites/:siteId/assets/:assetId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId) || !UUID_RE.test(req.params.assetId)) return fail(res, 400, 'Invalid asset identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const { data: asset, error: lookupError } = await supabase.from('website_assets')
        .select('id,storage_path').eq('id', req.params.assetId).eq('site_id', req.params.siteId).maybeSingle();
      if (lookupError) throw lookupError;
      if (!asset) return fail(res, 404, 'Image not found.');
      const { data: pageRows, error: pagesError } = await supabase.from('website_pages')
        .select('draft_data,published_data').eq('site_id', req.params.siteId);
      if (pagesError) throw pagesError;
      if ((pageRows || []).some((row: any) => containsAssetReference(row.draft_data, req.params.assetId) || containsAssetReference(row.published_data, req.params.assetId))) {
        return fail(res, 409, 'This image is still used by a website page. Replace it before deleting.');
      }
      const { data: siteRow, error: siteError } = await supabase.from('website_sites')
        .select('manifest').eq('id', req.params.siteId).maybeSingle();
      if (siteError) throw siteError;
      if (containsAssetReference(siteRow?.manifest, req.params.assetId)) {
        return fail(res, 409, 'This image is still used by a global website part. Replace it before deleting.');
      }
      const { error: removeError } = await supabase.storage.from('website-assets').remove([asset.storage_path]);
      if (removeError) throw removeError;
      const { error } = await supabase.from('website_assets').delete().eq('id', req.params.assetId).eq('site_id', req.params.siteId);
      if (error) throw error;
      return res.status(200).json({ success: true });
    } catch (error: any) {
      return storageFailure(res, 'Delete asset failed', error, 'Unable to delete the image.');
    }
  });

  router.get('/website-builder/sites/:siteId/pages', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'preview_draft');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const { data, error } = await supabase.from('website_pages').select('*')
        .eq('site_id', req.params.siteId).order('sort_order').order('created_at');
      if (error) throw error;
      return res.status(200).json({ success: true, pages: data || [] });
    } catch (error: any) {
      return storageFailure(res, 'List pages failed', error, 'Unable to load site pages.');
    }
  });

  router.post('/website-builder/sites/:siteId/pages', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      const body = req.body || {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
      const data = isObject(body.data) ? body.data : { root: { props: {} }, content: [] };
      if (!actor) return fail(res, 401, 'Your administrator identity could not be verified.');
      if (!title || title.length > 160 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || jsonByteLength(data) > MAX_PAGE_BYTES) {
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
      return storageFailure(res, 'Create page failed', error, 'Unable to create the page.');
    }
  });

  router.get('/website-builder/pages/:pageId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data, error } = await supabase.from('website_pages').select('*, website_sites(id, client_id, name, primary_domain, status)')
        .eq('id', req.params.pageId).maybeSingle();
      if (error) throw error;
      if (!data) return fail(res, 404, 'Page not found.');
      const mutable = await requireMutableSiteAccess(supabase, data.site_id, req, 'preview_draft');
      if (!mutable.ok) return failLifecycle(res, mutable);
      return res.status(200).json({ success: true, page: data });
    } catch (error: any) {
      return storageFailure(res, 'Get page failed', error, 'Unable to load the page.');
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
      const mutable = await requireMutableSiteAccess(supabase, pageOwner.site_id, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      const body = req.body || {};
      const expectedRevision = Number(body.expectedRevision);
      const data = body.data;
      if (!actor) return fail(res, 401, 'Your administrator identity could not be verified.');
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1 || !isObject(data) || jsonByteLength(data) > MAX_PAGE_BYTES) {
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
      return storageFailure(res, 'Save page failed', error, 'Unable to save the page.');
    }
  });

  router.patch('/website-builder/pages/:pageId/metadata', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: page, error: pageError } = await supabase.from('website_pages')
        .select('id, site_id, title, slug, sort_order, is_homepage')
        .eq('id', req.params.pageId).maybeSingle();
      if (pageError) throw pageError;
      if (!page) return fail(res, 404, 'Page not found.');
      const mutable = await requireMutableSiteAccess(supabase, page.site_id, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);

      const body = req.body || {};
      const updates: Record<string, any> = {};
      if (body.title !== undefined) {
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) {
          return fail(res, 400, 'Page title must contain between 1 and 160 characters.');
        }
        updates.title = body.title.trim();
      }
      if (body.slug !== undefined) {
        if (typeof body.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug) || body.slug.length > 120) {
          return fail(res, 400, 'Page URL must use lowercase letters, numbers and single hyphens.');
        }
        updates.slug = body.slug;
      }
      if (body.sortOrder !== undefined) {
        if (!Number.isInteger(body.sortOrder) || body.sortOrder < 0 || body.sortOrder > 1000) {
          return fail(res, 400, 'Page order is invalid.');
        }
        updates.sort_order = body.sortOrder;
      }
      if (Object.keys(updates).length === 0) return fail(res, 400, 'No page settings were supplied.');
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      updates.updated_by = actor;
      updates.updated_at = new Date().toISOString();

      const { data: saved, error } = await supabase.from('website_pages')
        .update(updates).eq('id', req.params.pageId).select('*').single();
      if (error?.code === '23505') return fail(res, 409, 'Another page already uses this URL.');
      if (error) throw error;
      return res.status(200).json({ success: true, page: saved });
    } catch (error: any) {
      return storageFailure(res, 'Update page settings failed', error, 'Unable to update page settings.');
    }
  });

  router.post('/website-builder/pages/:pageId/duplicate', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: source, error: sourceError } = await supabase.from('website_pages')
        .select('*').eq('id', req.params.pageId).maybeSingle();
      if (sourceError) throw sourceError;
      if (!source) return fail(res, 404, 'Page not found.');
      const mutable = await requireMutableSiteAccess(supabase, source.site_id, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');

      const body = req.body || {};
      const title = typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 160)
        : (source.title + ' copy').slice(0, 160);
      const baseSlug = typeof body.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug)
        ? body.slug
        : (source.slug + '-copy').slice(0, 120);
      const { count, error: countError } = await supabase.from('website_pages')
        .select('id', { count: 'exact', head: true }).eq('site_id', source.site_id);
      if (countError) throw countError;
      let slug = baseSlug;
      let suffix = 2;
      let availableSlug = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const { data: collision, error: collisionError } = await supabase.from('website_pages')
          .select('id').eq('site_id', source.site_id).eq('slug', slug).maybeSingle();
        if (collisionError) throw collisionError;
        if (!collision) {
          availableSlug = true;
          break;
        }
        slug = baseSlug.slice(0, Math.max(1, 110 - String(suffix).length)) + '-' + suffix++;
      }
      if (!availableSlug) return fail(res, 409, 'A unique URL could not be generated for the duplicate page.');

      const { data: duplicate, error: insertError } = await supabase.from('website_pages')
        .insert({
          site_id: source.site_id,
          slug,
          title,
          is_homepage: false,
          sort_order: (count ?? 0),
          draft_data: source.draft_data,
          seo: source.seo ?? {},
          created_by: actor,
          updated_by: actor,
        })
        .select('*').single();
      if (insertError) throw insertError;

      const { error: revisionError } = await supabase.from('website_page_revisions')
        .insert({
          page_id: duplicate.id,
          revision: 1,
          data: duplicate.draft_data,
          change_note: 'Duplicated from ' + source.title,
          created_by: actor,
        });
      if (revisionError) {
        await supabase.from('website_pages').delete().eq('id', duplicate.id);
        throw revisionError;
      }
      return res.status(201).json({ success: true, page: duplicate });
    } catch (error: any) {
      return storageFailure(res, 'Duplicate page failed', error, 'Unable to duplicate this page.');
    }
  });

  router.post('/website-builder/pages/:pageId/homepage', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: page, error: pageError } = await supabase.from('website_pages')
        .select('id, site_id').eq('id', req.params.pageId).maybeSingle();
      if (pageError) throw pageError;
      if (!page) return fail(res, 404, 'Page not found.');
      const mutable = await requireMutableSiteAccess(supabase, page.site_id, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const { data, error } = await supabase.rpc('set_website_homepage', {
        p_site_id: page.site_id,
        p_page_id: page.id,
        p_actor_id: actor,
      });
      if (error?.code === '42883' || error?.code === 'PGRST202') {
        return fail(res, 503, 'Homepage management requires the approved Website Builder schema extension.');
      }
      if (error) throw error;
      return res.status(200).json({ success: true, page: data });
    } catch (error: any) {
      return storageFailure(res, 'Set homepage failed', error, 'Unable to change the homepage.');
    }
  });

  router.post('/website-builder/sites/:siteId/pages/reorder', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid website identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const mutable = await requireMutableSiteAccess(supabase, req.params.siteId, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      const pageIds = req.body?.pageIds;
      if (!Array.isArray(pageIds) || pageIds.length < 1 || pageIds.length > 100 || pageIds.some((id: unknown) => typeof id !== 'string' || !UUID_RE.test(id))) {
        return fail(res, 400, 'A valid ordered list of page IDs is required.');
      }
      const actor = actorId(req);
      if (!actor) return fail(res, 401, 'Your account identity could not be verified.');
      const { data, error } = await supabase.rpc('reorder_website_pages', {
        p_site_id: req.params.siteId,
        p_page_ids: pageIds,
        p_actor_id: actor,
      });
      if (error?.code === '42883' || error?.code === 'PGRST202') {
        return fail(res, 503, 'Page ordering requires the approved Website Builder schema extension.');
      }
      if (error) throw error;
      return res.status(200).json({ success: true, pages: data || [] });
    } catch (error: any) {
      return storageFailure(res, 'Reorder pages failed', error, 'Unable to reorder website pages.');
    }
  });

  router.delete('/website-builder/pages/:pageId', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: page, error: pageError } = await supabase.from('website_pages')
        .select('id, site_id, is_homepage').eq('id', req.params.pageId).maybeSingle();
      if (pageError) throw pageError;
      if (!page) return fail(res, 404, 'Page not found.');
      const mutable = await requireMutableSiteAccess(supabase, page.site_id, req, 'edit');
      if (!mutable.ok) return failLifecycle(res, mutable);
      if (page.is_homepage) return fail(res, 409, 'The homepage cannot be deleted. Set another page as the homepage first.');
      const { count, error: countError } = await supabase.from('website_pages').select('id', { count: 'exact', head: true }).eq('site_id', page.site_id);
      if (countError) throw countError;
      if ((count ?? 0) <= 1) return fail(res, 409, 'A website must keep at least one page.');
      const { error } = await supabase.from('website_pages').delete().eq('id', req.params.pageId);
      if (error) throw error;
      return res.status(200).json({ success: true, deletedPageId: req.params.pageId });
    } catch (error: any) {
      return storageFailure(res, 'Delete page failed', error, 'Unable to delete the page.');
    }
  });

  router.get('/website-builder/pages/:pageId/revisions', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.pageId)) return fail(res, 400, 'Invalid page identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: pageOwner, error: ownerError } = await supabase.from('website_pages').select('site_id').eq('id', req.params.pageId).maybeSingle();
      if (ownerError) throw ownerError;
      if (!pageOwner) return fail(res, 404, 'Page not found.');
      if (!(await canAccessSite(supabase, pageOwner.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      const { data, error } = await supabase.from('website_page_revisions').select('id, page_id, revision, change_note, created_by, created_at')
        .eq('page_id', req.params.pageId).order('revision', { ascending: false }).limit(100);
      if (error) throw error;
      return res.status(200).json({ success: true, revisions: data || [] });
    } catch (error: any) {
      return storageFailure(res, 'Load revisions failed', error, 'Unable to load page history.');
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
      const { data: page, error: pageError } = await supabase.from('website_pages')
        .select('id, revision, site_id').eq('id', req.params.pageId).maybeSingle();
      if (pageError) throw pageError;
      if (!page) return fail(res, 404, 'Page not found.');
      if (!(await canAccessSite(supabase, page.site_id, req))) return fail(res, 403, 'You do not have access to this website.');
      const mutable = await requireMutableSiteAccess(supabase, page.site_id, req, 'restore_revision');
      if (!mutable.ok) return failLifecycle(res, mutable);

      // Check ownership before reading the immutable snapshot. This avoids
      // disclosing revision existence to callers who do not own the site.
      const { data: snapshot, error: snapshotError } = await supabase.from('website_page_revisions')
        .select('data').eq('page_id', req.params.pageId).eq('revision', revision).maybeSingle();
      if (snapshotError) throw snapshotError;
      if (!snapshot) return fail(res, 404, 'The requested revision was not found.');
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
      return storageFailure(res, 'Restore revision failed', error, 'Unable to restore the selected revision.');
    }
  });
  // Customer enquiries are visible only inside the owning website's portal.
  router.get('/website-builder/sites/:siteId/enquiries', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.siteId)) return fail(res, 400, 'Invalid site identifier.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      if (!(await canAccessSite(supabase, req.params.siteId, req))) return fail(res, 403, 'You do not have access to this website.');
      const requestedLimit = Number(req.query.limit || 50);
      const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 50;
      const { data, error } = await supabase.from('website_enquiries')
        .select('id, site_id, contact_name, email, phone, subject, message, form_data, source_path, status, created_at, updated_at')
        .eq('site_id', req.params.siteId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return res.status(200).json({ success: true, enquiries: data || [] });
    } catch (error: any) {
      return storageFailure(res, 'List website enquiries failed', error, 'Unable to load website enquiries.');
    }
  });

  router.patch('/website-builder/enquiries/:enquiryId/status', ...authenticated, async (req: PortalRequest, res: Response) => {
    try {
      if (!UUID_RE.test(req.params.enquiryId)) return fail(res, 400, 'Invalid enquiry identifier.');
      const status = req.body?.status;
      if (!['new', 'read', 'replied', 'archived', 'spam'].includes(status)) return fail(res, 400, 'Select a valid enquiry status.');
      const supabase = getDb();
      if (!supabase) return fail(res, 503, 'Website Builder storage is unavailable.');
      const { data: enquiry, error: enquiryError } = await supabase.from('website_enquiries')
        .select('id, site_id').eq('id', req.params.enquiryId).maybeSingle();
      if (enquiryError) throw enquiryError;
      if (!enquiry) return fail(res, 404, 'Enquiry not found.');
      if (!(await canAccessSite(supabase, enquiry.site_id, req))) return fail(res, 403, 'You do not have access to this enquiry.');
      const { data, error } = await supabase.from('website_enquiries')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', req.params.enquiryId).eq('site_id', enquiry.site_id)
        .select('id, status, updated_at').single();
      if (error) throw error;
      return res.status(200).json({ success: true, enquiry: data });
    } catch (error: any) {
      return storageFailure(res, 'Update website enquiry failed', error, 'Unable to update the enquiry.');
    }
  });

}
