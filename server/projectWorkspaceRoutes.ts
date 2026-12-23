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
  };
};

const REQUEST_STATUSES = new Set([
  'submitted', 'under_review', 'needs_information',
  'proposal_preparation', 'awaiting_approval', 'approved', 'declined', 'cancelled',
]);
const PROJECT_STAGES = new Set([
  'Planning', 'Design', 'Development', 'Client Review',
  'Revisions', 'Testing', 'Launch', 'Completed', 'On Hold',
]);
const PROJECT_PRIORITIES = new Set(['low', 'normal', 'high', 'urgent']);

function clientId(req: PortalRequest): string | null {
  return req.clientUser?.clientId || req.clientUser?.id || null;
}
function authUserId(req: PortalRequest): string | null {
  return req.clientUser?.authUserId || null;
}
function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}
function progressFromMilestones(rows: any[]) {
  const visible = Array.isArray(rows) ? rows : [];
  if (!visible.length) return null;
  const total = visible.reduce((sum, item) => sum + Number(item.weight || 0), 0);
  if (!total) return null;
  const done = visible.filter((item) => item.status === 'completed')
    .reduce((sum, item) => sum + Number(item.weight || 0), 0);
  return Math.round((done / total) * 100);
}
function mapClientRequest(row: any) {
  const events = (Array.isArray(row.service_request_events) ? row.service_request_events : [])
    .filter((event: any) => event.visibility === 'client_visible')
    .map((event: any) => ({
      id: event.id,
      event_type: event.event_type,
      from_status: event.from_status,
      to_status: event.to_status,
      body: event.body,
      created_at: event.created_at,
    }));
  return {
    id: row.id,
    service_key: row.service_key,
    service_category: row.service_category,
    service_name_snapshot: row.service_name_snapshot,
    title: row.title,
    brief: row.brief,
    answers: row.answers,
    status: row.status,
    submitted_at: row.submitted_at,
    reviewed_at: row.reviewed_at,
    decision_at: row.decision_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    service_request_events: events,
  };
}

export function mapProject(row: any, includeInternal = false) {
  const milestoneRows = Array.isArray(row.project_milestones) ? row.project_milestones : [];
  const progressRows = includeInternal
    ? milestoneRows
    : milestoneRows.filter((item: any) => item.client_visible === true);
  const milestones = progressRows
    .slice()
    .sort((a: any, b: any) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
    .map((item: any) => ({
      id: item.id,
      title: item.title,
      description: item.description || '',
      dueDate: item.due_date || '',
      status: item.status === 'completed' ? 'completed' : item.status === 'in_progress' ? 'in_progress' : 'upcoming',
      weight: Number(item.weight || 1),
    }));
  const messageRows = (Array.isArray(row.project_messages) ? row.project_messages : [])
    .filter((item: any) => includeInternal || item.visibility === 'client_visible');
  const messages = messageRows.map((item: any) => includeInternal ? item : ({
    id: item.id, actor_role: item.actor_role, body: item.body, created_at: item.created_at,
  }));
  const activityRows = (Array.isArray(row.project_activity) ? row.project_activity : [])
    .filter((item: any) => includeInternal || item.visibility === 'client_visible');
  const activity = activityRows.map((item: any) => includeInternal ? item : ({
    id: item.id, event_type: item.event_type, body: item.body, created_at: item.created_at,
  }));
  const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const deliverables = (Array.isArray(row.project_deliverables) ? row.project_deliverables : []).map((item: any) => ({
    id: item.id,
    title: item.title,
    type: item.type || 'Deliverable',
    previewUrl: item.preview_url || undefined,
    status: item.status,
    submittedAt: item.submitted_at || item.created_at || '',
    approvedAt: item.approved_at || undefined,
    feedback: item.feedback || undefined,
  }));
  const updates = activity.map((item: any) => ({
    id: item.id,
    date: item.created_at,
    stage: row.stage,
    title: String(item.event_type || 'Project update').replace(/_/g, ' '),
    description: item.body || '',
    author: item.actor_role === 'admin' ? 'AVIO CLOUD' : item.actor_role,
  }));
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    description: row.description || '',
    category: row.service_category || metadata.category || 'Project Delivery',
    serviceKey: row.service_key || null,
    origin: includeInternal ? (row.origin || 'admin_created') : undefined,
    stage: row.stage,
    priority: includeInternal ? (row.priority || 'normal') : undefined,
    assignedAdminId: includeInternal ? (row.assigned_admin_id || null) : undefined,
    startDate: row.start_date || '',
    estimatedCompletion: row.target_delivery_date || '',
    targetDeliveryDate: row.target_delivery_date || null,
    completedAt: row.completed_at || null,
    progressPercent: progressFromMilestones(progressRows),
    progressConfigured: progressRows.length > 0,
    milestones,
    deliverables,
    updates,
    messages,
    activity,
    clientBusiness: row.client_profiles?.business_name || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
async function loadProjects(supabase: any, query: any, includeInternal: boolean) {
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row: any) => mapProject(row, includeInternal));
}
const PROJECT_SELECT = '*, client_profiles(business_name, email), project_deliverables(*), project_milestones(*), project_messages(*), project_activity(*)';

export function registerProjectWorkspaceRoutes(
  router: Router,
  middleware: {
    requirePortalAuth: any;
    requireActiveClientAuth: any;
    requireAdminAuth: any;
  }
) {
  const { requirePortalAuth, requireActiveClientAuth, requireAdminAuth } = middleware;

  // Client service requests are client-owned records, not CRM prospect leads.
  router.post('/service-requests', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const ownerId = clientId(req);
      const actorId = authUserId(req);
      const body = req.body || {};
      const serviceKey = typeof body.serviceKey === 'string' ? body.serviceKey.trim() : '';
      const category = typeof body.serviceCategory === 'string' ? body.serviceCategory.trim() : '';
      const brief = typeof body.brief === 'string' ? body.brief.trim() : '';
      const key = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
      const answers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : null;
      if (!ownerId || !actorId) return fail(res, 401, 'Your authenticated client profile could not be verified. Please sign in again.');
      if (!/^[a-z0-9][a-z0-9_-]{1,79}$/.test(serviceKey) || !['design', 'management'].includes(category) ||
          brief.length < 10 || brief.length > 10000 || !answers || JSON.stringify(answers).length > 12000 ||
          key.length < 8 || key.length > 200) {
        return fail(res, 400, 'Enter a valid service, requirements and request key.');
      }
      const supabase = getSupabaseAdmin();
      if (!supabase) return fail(res, 503, 'Service request storage is unavailable. No local fallback was used.');

      const { data: existing, error: lookupError } = await supabase
        .from('service_requests').select('*')
        .eq('client_id', ownerId).eq('idempotency_key', key).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        const { data: eventRows, error: eventLookupError } = await supabase.from('service_request_events')
          .select('id').eq('request_id', existing.id).eq('event_type', 'system').limit(1);
        if (eventLookupError) throw eventLookupError;
        if (!eventRows?.length) {
          const { error: eventInsertError } = await supabase.from('service_request_events').insert({
            request_id: existing.id, event_type: 'system', to_status: existing.status,
            actor_user_id: actorId, actor_role: 'client',
            body: 'Service request submitted.', visibility: 'client_visible',
          });
          if (eventInsertError) throw eventInsertError;
        }
        const { data: visibleEvents, error: visibleEventError } = await supabase.from('service_request_events')
          .select('*').eq('request_id', existing.id).eq('visibility', 'client_visible').order('created_at', { ascending: true });
        if (visibleEventError) throw visibleEventError;
        return res.status(200).json({ success: true, request: mapClientRequest({ ...existing, service_request_events: visibleEvents || [] }), duplicate: true });
      }

      const { data: profile, error: profileError } = await supabase
        .from('client_profiles').select('id, user_id, status')
        .eq('id', ownerId).eq('user_id', actorId).eq('status', 'active').maybeSingle();
      if (profileError) throw profileError;
      if (!profile) return fail(res, 403, 'An active client profile could not be verified.');

      if (category === 'design' && !['business-websites', 'dashboards-systems', 'custom-digital-solutions'].includes(serviceKey)) {
        return fail(res, 400, 'Choose a valid design and development service.');
      }
      let packageKey: string | null = null;
      const designNames: Record<string, string> = {
        'business-websites': 'Business Websites',
        'dashboards-systems': 'Dashboards & Systems',
        'custom-digital-solutions': 'Custom Digital Solutions',
      };
      let serviceName = '';
      if (category === 'design') {
        serviceName = designNames[serviceKey] || '';
      } else {
        const { data: servicePackage, error: packageError } = await supabase
          .from('service_packages').select('id, name, is_active')
          .eq('id', serviceKey).eq('is_active', true).maybeSingle();
        if (packageError) throw packageError;
        if (!servicePackage) return fail(res, 400, 'This managed service plan is no longer available.');
        packageKey = servicePackage.id;
        serviceName = servicePackage.name;
      }
      if (!serviceName || serviceName.length > 120) return fail(res, 400, 'The selected service is invalid.');
      const title = serviceName;

      const { data: created, error: createError } = await supabase
        .from('service_requests')
        .insert({
          client_id: ownerId,
          requested_by: actorId,
          service_key: serviceKey,
          service_category: category,
          service_name_snapshot: serviceName,
          package_key: packageKey,
          title,
          brief,
          answers,
          answers_schema_version: 1,
          status: 'submitted',
          idempotency_key: key,
        })
        .select('*').single();
      if (createError) {
        if (createError.code === '23505') {
          const { data: retry } = await supabase.from('service_requests').select('*')
            .eq('client_id', ownerId).eq('idempotency_key', key).maybeSingle();
          if (retry) return res.status(200).json({ success: true, request: retry, duplicate: true });
        }
        throw createError;
      }
      const { error: eventError } = await supabase.from('service_request_events').insert({
        request_id: created.id, event_type: 'system', to_status: 'submitted',
        actor_user_id: actorId, actor_role: 'client',
        body: 'Service request submitted.', visibility: 'client_visible',
      });
      if (eventError) throw eventError;
      const { data: visibleEvents, error: visibleEventError } = await supabase.from('service_request_events')
        .select('*').eq('request_id', created.id).eq('visibility', 'client_visible').order('created_at', { ascending: true });
      if (visibleEventError) throw visibleEventError;
      return res.status(201).json({ success: true, request: mapClientRequest({ ...created, service_request_events: visibleEvents || [] }) });
    } catch (error: any) {
      console.error('Project workspace request creation failed:', error);
      return fail(res, 500, 'Unable to submit your service request. Please try again.');
    }
  });

  router.get('/service-requests', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      if (!supabase) return fail(res, 503, 'Service requests are temporarily unavailable.');
      const { data, error } = await supabase.from('service_requests').select('*, service_request_events(*)')
        .eq('client_id', ownerId).order('created_at', { ascending: false });
      if (error) throw error;
      const requests = (data || []).map((item: any) => mapClientRequest(item));
      return res.json({ success: true, requests });
    } catch {
      return fail(res, 500, 'Unable to load service requests.');
    }
  });

  router.post('/service-requests/:id/events', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      const actorId = authUserId(req);
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      if (!supabase || !ownerId || !actorId) return fail(res, 503, 'Request discussion is temporarily unavailable.');
      if (!body || body.length > 10000) return fail(res, 400, 'Enter a message up to 10,000 characters.');
      const { data: request, error: requestError } = await supabase.from('service_requests')
        .select('id, status').eq('id', req.params.id).eq('client_id', ownerId).maybeSingle();
      if (requestError) throw requestError;
      if (!request) return fail(res, 404, 'Service request not found.');
      if (request.status !== 'needs_information') return fail(res, 409, 'This request is not waiting for additional information.');
      const { data: event, error } = await supabase.from('service_request_events').insert({
        request_id: request.id, event_type: 'client_response',
        from_status: request.status, to_status: request.status,
        actor_user_id: actorId, actor_role: 'client',
        body, visibility: 'client_visible',
      }).select('*').single();
      if (error) throw error;
      return res.status(201).json({ success: true, event: { id: event.id, event_type: event.event_type, body: event.body, created_at: event.created_at } });
    } catch {
      return fail(res, 500, 'Unable to send your request response.');
    }
  });

  router.post('/service-requests/:id/decision', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      const actorId = authUserId(req);
      if (!supabase || !ownerId || !actorId) return fail(res, 503, 'Request decisions are temporarily unavailable.');
      const decision = req.body?.decision;
      const { data: request, error: readError } = await supabase.from('service_requests').select('id, status')
        .eq('id', req.params.id).eq('client_id', ownerId).maybeSingle();
      if (readError) throw readError;
      if (!request) return fail(res, 404, 'Service request not found.');
      if (request.status !== 'awaiting_approval') return fail(res, 409, 'This request is not awaiting a decision.');
      if (decision === 'approve') {
        const { data: projectId, error } = await supabase.rpc('approve_service_request_and_create_project', {
          p_request_id: request.id, p_actor_user_id: actorId, p_actor_role: 'client', p_external_decision_reason: null,
        });
        if (error) throw error;
        return res.json({ success: true, projectId });
      }
      if (decision !== 'decline') return fail(res, 400, 'Choose approve or decline.');
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 2000) : '';
      const { data: declined, error: updateError } = await supabase.from('service_requests').update({
        status: 'declined', decision_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', request.id).eq('client_id', ownerId).eq('status', 'awaiting_approval').select('id').maybeSingle();
      if (updateError) throw updateError;
      if (!declined) return fail(res, 409, 'This request has already been updated. Refresh and try again.');
      const { error: eventError } = await supabase.from('service_request_events').insert({
        request_id: request.id, event_type: 'decision_recorded', from_status: 'awaiting_approval',
        to_status: 'declined', actor_user_id: actorId, actor_role: 'client',
        body: reason || 'Client declined the proposal.', visibility: 'client_visible',
      });
      if (eventError) throw eventError;
      return res.json({ success: true, status: 'declined' });
    } catch (error: any) {
      console.error('Project workspace client decision failed:', error);
      return fail(res, 500, 'Unable to record your decision.');
    }
  });

  router.get('/admin/workspace', requirePortalAuth, requireAdminAuth, async (_req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      if (!supabase) return fail(res, 503, 'Project workspace is temporarily unavailable.');
      const [requestResult, projectResult] = await Promise.all([
        supabase.from('service_requests').select('*, client_profiles(business_name, contact_name, email), service_request_events(*)').order('created_at', { ascending: false }),
        supabase.from('projects').select(PROJECT_SELECT).order('updated_at', { ascending: false }),
      ]);
      if (requestResult.error) throw requestResult.error;
      if (projectResult.error) throw projectResult.error;
      return res.json({
        success: true,
        requests: requestResult.data || [],
        projects: (projectResult.data || []).map((row: any) => mapProject(row, true)),
      });
    } catch (error: any) {
      console.error('Admin project workspace read failed:', error);
      return fail(res, 500, 'Unable to load the project workspace.');
    }
  });

  router.patch('/admin/service-requests/:id', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      if (!supabase || !actorId) return fail(res, 503, 'Request management is temporarily unavailable.');
      const status = typeof req.body?.status === 'string' ? req.body.status : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
      const visibility = req.body?.visibility === 'internal' ? 'internal' : 'client_visible';
      if (!REQUEST_STATUSES.has(status) || status === 'approved' || note.length > 10000) return fail(res, 400, 'Choose a valid request status and note. Approval must use the atomic approval action.');
      const { data: request, error: readError } = await supabase.from('service_requests').select('id, status, assigned_admin_id')
        .eq('id', req.params.id).maybeSingle();
      if (readError) throw readError;
      if (!request) return fail(res, 404, 'Service request not found.');
      const transitions: Record<string, string[]> = {
        submitted: ['submitted', 'under_review', 'needs_information', 'proposal_preparation', 'declined', 'cancelled'],
        under_review: ['under_review', 'needs_information', 'proposal_preparation', 'awaiting_approval', 'declined', 'cancelled'],
        needs_information: ['needs_information', 'under_review', 'proposal_preparation', 'declined', 'cancelled'],
        proposal_preparation: ['proposal_preparation', 'needs_information', 'awaiting_approval', 'declined', 'cancelled'],
        awaiting_approval: ['awaiting_approval', 'declined', 'cancelled'],
        approved: ['approved'],
        declined: ['declined'],
        cancelled: ['cancelled'],
      };
      if (!(transitions[request.status] || []).includes(status)) {
        return fail(res, 409, 'That request status transition is not allowed.');
      }
      const updates: Record<string, any> = { status, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      if (req.body?.assignedAdminId !== undefined) {
        const assignedAdminId = req.body.assignedAdminId || null;
        if (assignedAdminId) {
          const { data: admin, error: adminError } = await supabase.from('admin_users').select('id')
            .eq('id', assignedAdminId).eq('is_active', true).maybeSingle();
          if (adminError) throw adminError;
          if (!admin) return fail(res, 400, 'Choose an active administrator.');
        }
        updates.assigned_admin_id = assignedAdminId;
      }
      const { data: updated, error: updateError } = await supabase.from('service_requests')
        .update(updates)
        .eq('id', request.id).select('*').single();
      if (updateError) throw updateError;
      if (note || request.status !== status) {
        const { error: eventError } = await supabase.from('service_request_events').insert({
          request_id: request.id, event_type: visibility === 'internal' ? 'internal_note' : 'status_changed',
          from_status: request.status, to_status: status, actor_user_id: actorId,
          actor_role: 'admin', body: note || null, visibility,
        });
        if (eventError) throw eventError;
      }
      if (req.body?.assignedAdminId !== undefined && (req.body.assignedAdminId || null) !== (request.assigned_admin_id || null)) {
        const { error: assignmentEventError } = await supabase.from('service_request_events').insert({
          request_id: request.id, event_type: 'internal_note', from_status: status, to_status: status,
          actor_user_id: actorId, actor_role: 'admin', body: 'Request ownership updated.',
          visibility: 'internal',
        });
        if (assignmentEventError) throw assignmentEventError;
      }
      return res.json({ success: true, request: updated });
    } catch (error: any) {
      console.error('Admin request update failed:', error);
      return fail(res, 500, 'Unable to update the service request.');
    }
  });

  router.post('/admin/service-requests/:id/record-approval', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (!supabase || !actorId) return fail(res, 503, 'Request approval is temporarily unavailable.');
      if (reason.length < 3 || reason.length > 2000) return fail(res, 400, 'An auditable reason is required.');
      const { data: request, error: readError } = await supabase.from('service_requests').select('id, status')
        .eq('id', req.params.id).maybeSingle();
      if (readError) throw readError;
      if (!request) return fail(res, 404, 'Service request not found.');
      if (request.status !== 'awaiting_approval') return fail(res, 409, 'Request is not awaiting approval.');
      const { data: projectId, error } = await supabase.rpc('approve_service_request_and_create_project', {
        p_request_id: request.id, p_actor_user_id: actorId, p_actor_role: 'admin',
        p_external_decision_reason: reason,
      });
      if (error) throw error;
      return res.json({ success: true, projectId });
    } catch (error: any) {
      console.error('Admin request approval failed:', error);
      return fail(res, 500, 'Unable to approve this request.');
    }
  });

  router.post('/admin/projects', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const body = req.body || {};
      const ownerId = typeof body.clientId === 'string' ? body.clientId : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const stage = typeof body.stage === 'string' ? body.stage : 'Planning';
      const priority = typeof body.priority === 'string' ? body.priority : 'normal';
      if (!supabase || !actorId) return fail(res, 503, 'Project creation is temporarily unavailable.');
      if (!ownerId || !title || title.length > 180 || description.length > 10000 ||
          !PROJECT_STAGES.has(stage) || !PROJECT_PRIORITIES.has(priority)) {
        return fail(res, 400, 'Enter a valid client, title, description, stage and priority.');
      }
      const { data: client, error: clientError } = await supabase.from('client_profiles')
        .select('id').eq('id', ownerId).maybeSingle();
      if (clientError) throw clientError;
      if (!client) return fail(res, 404, 'Select an existing client profile.');
      const assignedAdminId = req.body?.assignedAdminId || null;
      if (assignedAdminId) {
        const { data: admin, error: adminError } = await supabase.from('admin_users').select('id')
          .eq('id', assignedAdminId).eq('is_active', true).maybeSingle();
        if (adminError) throw adminError;
        if (!admin) return fail(res, 400, 'Choose an active administrator.');
      }
      const { data: project, error } = await supabase.from('projects').insert({
        client_id: ownerId, title, description, stage, origin: 'admin_created',
        priority, assigned_admin_id: assignedAdminId,
        start_date: req.body?.startDate || null, target_delivery_date: req.body?.targetDeliveryDate || null,
        metadata: { category: typeof body.category === 'string' ? body.category.slice(0, 80) : 'Project Delivery' },
      }).select('*').single();
      if (error) throw error;
      const { error: activityError } = await supabase.from('project_activity').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'admin',
        event_type: 'project_created', body: 'Project created by AVIO CLOUD.',
        visibility: 'client_visible', metadata: {},
      });
      if (activityError) throw activityError;
      return res.status(201).json({ success: true, project: mapProject(project, true) });
    } catch (error: any) {
      console.error('Admin project creation failed:', error);
      return fail(res, 500, 'Unable to create the project.');
    }
  });

  router.patch('/admin/projects/:id', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const body = req.body || {};
      if (!supabase || !actorId) return fail(res, 503, 'Project updates are temporarily unavailable.');
      const updates: Record<string, any> = {};
      if (body.stage !== undefined) {
        if (!PROJECT_STAGES.has(body.stage)) return fail(res, 400, 'Choose a valid project stage.');
        updates.stage = body.stage;
      }
      if (body.priority !== undefined) {
        if (!PROJECT_PRIORITIES.has(body.priority)) return fail(res, 400, 'Choose a valid project priority.');
        updates.priority = body.priority;
      }
      if (body.assignedAdminId !== undefined) {
        const assignedAdminId = body.assignedAdminId || null;
        if (assignedAdminId) {
          const { data: admin, error: adminError } = await supabase.from('admin_users').select('id')
            .eq('id', assignedAdminId).eq('is_active', true).maybeSingle();
          if (adminError) throw adminError;
          if (!admin) return fail(res, 400, 'Choose an active administrator.');
        }
        updates.assigned_admin_id = assignedAdminId;
      }
      if (body.targetDeliveryDate !== undefined) updates.target_delivery_date = body.targetDeliveryDate || null;
      if (!Object.keys(updates).length) return fail(res, 400, 'No valid project changes were supplied.');
      updates.updated_at = new Date().toISOString();
      const { data: project, error } = await supabase.from('projects').update(updates)
        .eq('id', req.params.id).select('*').maybeSingle();
      if (error) throw error;
      if (!project) return fail(res, 404, 'Project not found.');
      const { error: activityError } = await supabase.from('project_activity').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'admin',
        event_type: 'project_updated', body: 'Project details or delivery status updated.',
        visibility: 'client_visible', metadata: { changed_fields: Object.keys(updates).filter((key) => key !== 'updated_at') },
      });
      if (activityError) throw activityError;
      return res.json({ success: true, project: mapProject(project, true) });
    } catch (error: any) {
      console.error('Admin project update failed:', error);
      return fail(res, 500, 'Unable to update the project.');
    }
  });

  router.get('/workspace/projects', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      if (!supabase || !ownerId) return fail(res, 503, 'Projects are temporarily unavailable.');
      const projects = await loadProjects(supabase, supabase.from('projects').select(PROJECT_SELECT)
        .eq('client_id', ownerId).order('updated_at', { ascending: false }), false);
      return res.json({ success: true, projects });
    } catch (error: any) {
      console.error('Client project workspace read failed:', error);
      return fail(res, 500, 'Unable to load your projects.');
    }
  });

  router.get('/workspace/projects/:id/messages', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      if (!supabase || !ownerId) return fail(res, 503, 'Project discussion is temporarily unavailable.');
      const { data: project, error: projectError } = await supabase.from('projects').select('id')
        .eq('id', req.params.id).eq('client_id', ownerId).maybeSingle();
      if (projectError) throw projectError;
      if (!project) return fail(res, 404, 'Project not found.');
      const { data, error } = await supabase.from('project_messages').select('*')
        .eq('project_id', project.id).eq('visibility', 'client_visible').order('created_at', { ascending: true });
      if (error) throw error;
      const messages = (data || []).map((item: any) => ({
        id: item.id, actor_role: item.actor_role, body: item.body, created_at: item.created_at,
      }));
      return res.json({ success: true, messages });
    } catch {
      return fail(res, 500, 'Unable to load project discussion.');
    }
  });

  router.post('/workspace/projects/:id/messages', requirePortalAuth, requireActiveClientAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const ownerId = clientId(req);
      const actorId = authUserId(req);
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      if (!supabase || !ownerId || !actorId) return fail(res, 503, 'Project discussion is temporarily unavailable.');
      if (!body || body.length > 10000) return fail(res, 400, 'Enter a message up to 10,000 characters.');
      const { data: project, error: projectError } = await supabase.from('projects').select('id')
        .eq('id', req.params.id).eq('client_id', ownerId).maybeSingle();
      if (projectError) throw projectError;
      if (!project) return fail(res, 404, 'Project not found.');
      const { data: message, error } = await supabase.from('project_messages').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'client',
        body, visibility: 'client_visible',
      }).select('*').single();
      if (error) throw error;
      const { error: activityError } = await supabase.from('project_activity').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'client',
        event_type: 'client_message', body: 'A client added a project message.',
        visibility: 'client_visible', metadata: {},
      });
      if (activityError) throw activityError;
      return res.status(201).json({ success: true, message: { id: message.id, actor_role: message.actor_role, body: message.body, created_at: message.created_at } });
    } catch {
      return fail(res, 500, 'Unable to send your message.');
    }
  });

  router.post('/admin/projects/:id/messages', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const visibility = req.body?.visibility === 'internal' ? 'internal' : 'client_visible';
      if (!supabase || !actorId) return fail(res, 503, 'Project discussion is temporarily unavailable.');
      if (!body || body.length > 10000) return fail(res, 400, 'Enter a message up to 10,000 characters.');
      const { data: project, error: projectError } = await supabase.from('projects').select('id')
        .eq('id', req.params.id).maybeSingle();
      if (projectError) throw projectError;
      if (!project) return fail(res, 404, 'Project not found.');
      const { data: message, error } = await supabase.from('project_messages').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'admin', body, visibility,
      }).select('*').single();
      if (error) throw error;
      const { error: activityError } = await supabase.from('project_activity').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'admin',
        event_type: visibility === 'internal' ? 'internal_note_added' : 'admin_message',
        body: visibility === 'internal' ? 'An internal project note was added.' : 'AVIO CLOUD added a project update.',
        visibility, metadata: {},
      });
      if (activityError) throw activityError;
      return res.status(201).json({ success: true, message });
    } catch {
      return fail(res, 500, 'Unable to send the project message.');
    }
  });

  router.post('/admin/projects/:id/milestones', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const body = req.body || {};
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const weight = Number(body.weight ?? 1);
      if (!supabase || !actorId) return fail(res, 503, 'Milestone management is temporarily unavailable.');
      if (!title || title.length > 180 || !Number.isFinite(weight) || weight <= 0 || weight > 100000) {
        return fail(res, 400, 'Enter a milestone title and a positive weight.');
      }
      const { data: project, error: projectError } = await supabase.from('projects').select('id')
        .eq('id', req.params.id).maybeSingle();
      if (projectError) throw projectError;
      if (!project) return fail(res, 404, 'Project not found.');
      const { data: milestone, error } = await supabase.from('project_milestones').insert({
        project_id: project.id, title, description: String(body.description || '').slice(0, 5000),
        status: 'not_started', due_date: body.dueDate || null,
        sort_order: Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
        weight, client_visible: body.clientVisible !== false, created_by: actorId, updated_by: actorId,
      }).select('*').single();
      if (error) throw error;
      await supabase.from('project_activity').insert({
        project_id: project.id, actor_user_id: actorId, actor_role: 'admin',
        event_type: 'milestone_created', body: 'A project milestone was added.',
        visibility: milestone.client_visible ? 'client_visible' : 'internal',
        metadata: { milestone_id: milestone.id },
      });
      return res.status(201).json({ success: true, milestone });
    } catch {
      return fail(res, 500, 'Unable to create the milestone.');
    }
  });

  router.patch('/admin/projects/:id/milestones/:milestoneId', requirePortalAuth, requireAdminAuth, async (req: PortalRequest, res: Response) => {
    try {
      const supabase = getSupabaseAdmin();
      const actorId = authUserId(req);
      const body = req.body || {};
      if (!supabase || !actorId) return fail(res, 503, 'Milestone management is temporarily unavailable.');
      const updates: Record<string, any> = { updated_by: actorId, updated_at: new Date().toISOString() };
      if (body.title !== undefined) {
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 180) return fail(res, 400, 'Enter a valid milestone title.');
        updates.title = body.title.trim();
      }
      if (body.description !== undefined) updates.description = String(body.description).slice(0, 5000);
      if (body.status !== undefined) {
        if (!['not_started', 'in_progress', 'blocked', 'completed'].includes(body.status)) return fail(res, 400, 'Choose a valid milestone status.');
        updates.status = body.status;
        updates.completed_at = body.status === 'completed' ? new Date().toISOString() : null;
      }
      if (body.weight !== undefined) {
        const weight = Number(body.weight);
        if (!Number.isFinite(weight) || weight <= 0 || weight > 100000) return fail(res, 400, 'Milestone weight must be positive.');
        updates.weight = weight;
      }
      if (body.dueDate !== undefined) updates.due_date = body.dueDate || null;
      if (body.clientVisible !== undefined) updates.client_visible = body.clientVisible === true;
      const { data: milestone, error } = await supabase.from('project_milestones').update(updates)
        .eq('id', req.params.milestoneId).eq('project_id', req.params.id).select('*').maybeSingle();
      if (error) throw error;
      if (!milestone) return fail(res, 404, 'Milestone not found.');
      await supabase.from('project_activity').insert({
        project_id: req.params.id, actor_user_id: actorId, actor_role: 'admin',
        event_type: 'milestone_updated', body: 'A project milestone was updated.',
        visibility: milestone.client_visible ? 'client_visible' : 'internal',
        metadata: { milestone_id: milestone.id, status: milestone.status },
      });
      return res.json({ success: true, milestone });
    } catch {
      return fail(res, 500, 'Unable to update the milestone.');
    }
  });
}
