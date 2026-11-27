/**
 * AVIO CLOUD — Admin Resources & Content Management API Routes
 *
 * Mounted on `portalRouter` at `/api/portal/admin/resources*`.
 * Strictly enforces `requirePortalAuth` and `requireAdminAuth` on every route.
 * Fails closed (503) in production if Supabase service-role credentials are missing.
 */

import type { Router, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './portalRoutes.js';
import { getSupabaseAdmin } from './supabase.js';
import { ConflictError, NotFoundError, ValidationError } from './followupsService.js';
import {
  archiveResourceArticle,
  bulkScheduleResourceArticles,
  cancelResourceSchedule,
  createResourceArticle,
  deleteResourceArticle,
  getAdminResourceDetail,
  getResourceCalendar,
  listAdminResources,
  publishDueScheduledArticles,
  publishResourceArticle,
  ResourceAdminActor,
  scheduleResourceArticle,
  unpublishResourceArticle,
  updateResourceArticle,
} from './resourcesService.js';

interface ResourceRouteAuthDeps {
  requirePortalAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
  requireAdminAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => any;
}

function resolveActor(req: AuthenticatedRequest): ResourceAdminActor {
  return {
    id: req.clientUser?.id || null,
    authUserId: req.clientUser?.authUserId || null,
    email: req.clientUser?.email || null,
    fullName: req.clientUser?.fullName || null,
    role: req.clientUser?.adminRole || req.clientUser?.role || 'admin',
  };
}

function getSupabaseForResources(res: Response) {
  const supabase = getSupabaseAdmin();
  if (!supabase && process.env.NODE_ENV === 'production') {
    res.status(503).json({
      success: false,
      error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured in production.',
    });
    return { ok: false as const, supabase: null };
  }
  return { ok: true as const, supabase };
}

function handleResourceError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof ValidationError || err instanceof NotFoundError || err instanceof ConflictError) {
    return res.status(err.statusCode).json({ success: false, error: err.message });
  }
  const msg = String(err?.message || '');
  if (/must be|is required|characters or fewer|slug|invalid/i.test(msg) && !msg.includes('Unable to')) {
    return res.status(400).json({ success: false, error: msg });
  }
  const pgCode = String(err?.code || '');
  if (pgCode === '22P02' || pgCode === '23514' || pgCode === '23502') {
    return res.status(400).json({ success: false, error: msg || fallbackMessage });
  }
  if (pgCode === '23505' || pgCode === '23503') {
    return res.status(409).json({ success: false, error: msg || fallbackMessage });
  }
  return res.status(500).json({ success: false, error: msg || fallbackMessage });
}

export function registerResourcesAdminRoutes(router: Router, deps: ResourceRouteAuthDeps) {
  const { requirePortalAuth, requireAdminAuth } = deps;

  router.get('/admin/resources', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const result = await listAdminResources(db.supabase, {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
        sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      return res.status(200).json({ success: true, ...result });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error loading resources dashboard.');
    }
  });

  router.get('/admin/resources/calendar', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const calendar = await getResourceCalendar(db.supabase, month);
      return res.status(200).json({ success: true, ...calendar });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error loading editorial calendar.');
    }
  });

  router.post('/admin/resources/bulk-schedule', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      const result = await bulkScheduleResourceArticles(db.supabase, items, resolveActor(req), req.ip);
      return res.status(200).json({
        success: true,
        ...result,
        message: `Scheduled ${result.updatedCount} article${result.updatedCount === 1 ? '' : 's'} successfully.`,
      });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error bulk scheduling articles.');
    }
  });

  router.post('/admin/resources/run-scheduled-check', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const runResult = await publishDueScheduledArticles(db.supabase);
      return res.status(200).json({ success: true, ...runResult });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error running scheduled publication check.');
    }
  });

  router.get('/admin/resources/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const detail = await getAdminResourceDetail(db.supabase, req.params.id);
      return res.status(200).json({ success: true, ...detail });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error loading resource article.');
    }
  });

  router.post('/admin/resources', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await createResourceArticle(db.supabase, req.body || {}, resolveActor(req), req.ip);
      return res.status(201).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error creating resource article.');
    }
  });

  const handleUpdate = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await updateResourceArticle(db.supabase, req.params.id, req.body || {}, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error updating resource article.');
    }
  };

  router.patch('/admin/resources/:id', requirePortalAuth, requireAdminAuth, handleUpdate);
  router.put('/admin/resources/:id', requirePortalAuth, requireAdminAuth, handleUpdate);

  router.post('/admin/resources/:id/publish', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await publishResourceArticle(db.supabase, req.params.id, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error publishing resource article.');
    }
  });

  router.post('/admin/resources/:id/unpublish', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await unpublishResourceArticle(db.supabase, req.params.id, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error unpublishing resource article.');
    }
  });

  router.post('/admin/resources/:id/schedule', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await scheduleResourceArticle(db.supabase, req.params.id, req.body || {}, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error scheduling resource article.');
    }
  });

  router.post('/admin/resources/:id/cancel-schedule', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await cancelResourceSchedule(db.supabase, req.params.id, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error cancelling scheduled publication.');
    }
  });

  router.post('/admin/resources/:id/archive', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const article = await archiveResourceArticle(db.supabase, req.params.id, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, article });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error archiving resource article.');
    }
  });

  router.delete('/admin/resources/:id', requirePortalAuth, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getSupabaseForResources(res);
      if (!db.ok) return;
      const result = await deleteResourceArticle(db.supabase, req.params.id, resolveActor(req), req.ip);
      return res.status(200).json({ success: true, ...result });
    } catch (err: any) {
      return handleResourceError(res, err, 'Error deleting resource article.');
    }
  });
}
