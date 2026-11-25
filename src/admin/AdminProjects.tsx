import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import { ProjectPipeline } from '../components/ProjectPipeline';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  Card,
  Badge,
  Button,
  Modal,
  Field,
  Input,
  Textarea,
  EmptyState,
  ErrorBanner,
  SkeletonCard,
  cn,
} from '../components/portal-ui';
import { FolderGit2, CalendarClock, ChevronDown, ChevronUp } from 'lucide-react';

export function AdminProjects() {
  const { token } = usePortalAuth();
  const { getSearchParam } = useRouter();

  const [projects, setProjects] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [newProject, setNewProject] = useState({ clientId: '', title: '', description: '', category: 'Project Delivery', priority: 'normal', stage: 'Planning', targetDeliveryDate: '', assignedAdminId: '' });
  const [projectActionError, setProjectActionError] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [projectMessageDraft, setProjectMessageDraft] = useState('');
  const [messageVisibility, setMessageVisibility] = useState<'client_visible' | 'internal'>('client_visible');
  const [milestoneDraft, setMilestoneDraft] = useState({ title: '', description: '', weight: '1', dueDate: '' });
  const [externalApprovalReasons, setExternalApprovalReasons] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  const deepLinkedProjectId = getSearchParam('projectId');

  useEffect(() => {
    if (deepLinkedProjectId) {
      setExpandedProjectId(deepLinkedProjectId);
    }
  }, [deepLinkedProjectId]);

  useEffect(() => {
    if (!token) return;

    async function loadProjects() {
      try {
        setIsLoading(true);
        setLoadError(null);
        const headers = { Authorization: `Bearer ${token}` };
        const [workspaceResponse, clientsResponse, adminsResponse] = await Promise.all([
          fetch('/api/portal/admin/workspace', { headers }),
          fetch('/api/portal/admin/clients?status=active&limit=100', { headers }),
          fetch('/api/portal/admin/assignable-admins', { headers }),
        ]);
        if (!workspaceResponse.ok) throw new Error('Failed to load the project workspace');
        const workspace = await workspaceResponse.json();
        const clientDirectory = clientsResponse.ok ? await clientsResponse.json() : { clients: [] };
        const adminDirectory = adminsResponse.ok ? await adminsResponse.json() : { admins: [] };
        if (!workspace.success || !Array.isArray(workspace.projects) || !Array.isArray(workspace.requests)) {
          throw new Error('The project workspace returned an invalid response.');
        }
        setProjects(workspace.projects);
        setRequests(workspace.requests);
        setClients(Array.isArray(clientDirectory.clients) ? clientDirectory.clients : []);
        setAdmins(Array.isArray(adminDirectory.admins) ? adminDirectory.admins : []);
      } catch (err: any) {
        console.warn('Notice loading projects data:', err);
        setLoadError(err?.message || 'Unable to load client projects.');
      } finally {
        setIsLoading(false);
      }
    }

    loadProjects();
  }, [token, reloadKey]);

  const updateRequest = async (requestId: string, status: string, note = '') => {
    if (!token) return;
    try {
      setProjectActionError(null);
      const response = await fetch(`/api/portal/admin/service-requests/${requestId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, note, visibility: 'client_visible' }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to update request.');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to update request.');
    }
  };

  const recordExternalApproval = async (requestId: string) => {
    if (!token || !externalApprovalReasons[requestId]?.trim()) return;
    try {
      const response = await fetch(`/api/portal/admin/service-requests/${requestId}/record-approval`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: externalApprovalReasons[requestId].trim() }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to record external approval.');
      setExternalApprovalReasons((current) => ({ ...current, [requestId]: '' }));
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to record external approval.');
    }
  };

  const updateProject = async (projectId: string, updates: Record<string, string>) => {
    if (!token) return;
    try {
      setProjectActionError(null);
      const response = await fetch(`/api/portal/admin/projects/${projectId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to update project.');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to update project.');
    }
  };

  const createProject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || isSavingProject) return;
    try {
      setIsSavingProject(true);
      setProjectActionError(null);
      const response = await fetch('/api/portal/admin/projects', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(newProject),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to create project.');
      setShowCreateProject(false);
      setNewProject({ clientId: '', title: '', description: '', category: 'Project Delivery', priority: 'normal', stage: 'Planning', targetDeliveryDate: '', assignedAdminId: '' });
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to create project.');
    } finally {
      setIsSavingProject(false);
    }
  };

  const sendProjectMessage = async (projectId: string) => {
    if (!token || !projectMessageDraft.trim()) return;
    try {
      const response = await fetch(`/api/portal/admin/projects/${projectId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: projectMessageDraft.trim(), visibility: messageVisibility }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to save project message.');
      setProjectMessageDraft('');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to save project message.');
    }
  };

  const addMilestone = async (projectId: string) => {
    if (!token || !milestoneDraft.title.trim()) return;
    try {
      const response = await fetch(`/api/portal/admin/projects/${projectId}/milestones`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: milestoneDraft.title.trim(),
          description: milestoneDraft.description.trim(),
          weight: Number(milestoneDraft.weight),
          dueDate: milestoneDraft.dueDate || null,
          clientVisible: true,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to create milestone.');
      setMilestoneDraft({ title: '', description: '', weight: '1', dueDate: '' });
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to create milestone.');
    }
  };

  const updateMilestone = async (projectId: string, milestoneId: string, status: string) => {
    if (!token) return;
    try {
      const response = await fetch(`/api/portal/admin/projects/${projectId}/milestones/${milestoneId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to update milestone.');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setProjectActionError(error.message || 'Unable to update milestone.');
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[var(--portal-text)]">
            Project workspace
          </h2>
          <Badge tone="neutral" size="sm">
            {projects.length}
          </Badge>
        </div>
        <Button size="sm" variant="primary" onClick={() => setShowCreateProject(true)}>New project</Button>
      </div>

      {loadError && (
        <ErrorBanner
          title="Unable to load projects"
          message={loadError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}
      {projectActionError && <ErrorBanner message={projectActionError} />}

      {requests.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--portal-text)]">Incoming service requests</h3>
              <p className="text-xs text-[var(--portal-text-secondary)]">Review requests before approving delivery work.</p>
            </div>
            <Badge tone="neutral" size="sm">{requests.length}</Badge>
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {requests.map((request) => (
              <Card key={request.id} padding="md" className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-[var(--portal-text-muted)]">{request.client_profiles?.business_name || 'Client'} · {request.service_name_snapshot}</p>
                    <h3 className="text-sm font-semibold text-[var(--portal-text)] mt-1">{request.title}</h3>
                  </div>
                  <Badge tone={request.status === 'approved' ? 'success' : request.status === 'declined' ? 'neutral' : 'warning'} size="sm">{String(request.status).replace(/_/g, ' ')}</Badge>
                </div>
                <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">{request.brief || 'No additional brief supplied.'}</p>
                {!['approved', 'declined', 'cancelled'].includes(request.status) && (
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-[var(--portal-text-muted)]" htmlFor={`request-owner-${request.id}`}>Owner</label>
                  <select id={`request-owner-${request.id}`} className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={request.assigned_admin_id || ''} onChange={async (event) => {
                    const response = await fetch(`/api/portal/admin/service-requests/${request.id}`, {
                      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: request.status, assignedAdminId: event.target.value || null }),
                    });
                    if (response.ok) setReloadKey((key) => key + 1);
                  }}>
                    <option value="">Unassigned</option>
                    {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.fullName}</option>)}
                  </select>
                  </div>
                )}
                {Array.isArray(request.service_request_events) && request.service_request_events.length > 0 && (
                  <div className="rounded-lg bg-[var(--portal-surface-subtle)] px-3 py-2 flex flex-col gap-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--portal-text-muted)]">Request history</p>
                    {request.service_request_events.slice(-3).map((event: any) => (
                      <p key={event.id} className="text-[11px] text-[var(--portal-text-secondary)]">
                        {event.body || String(event.event_type).replace(/_/g, ' ')}
                        {event.visibility === 'internal' ? ' · Internal' : ''}
                      </p>
                    ))}
                  </div>
                )}
                {!['approved', 'declined', 'cancelled', 'awaiting_approval'].includes(request.status) && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--portal-border)]">
                    <Button size="sm" variant="secondary" onClick={() => updateRequest(request.id, 'under_review')}>Start review</Button>
                    <Button size="sm" variant="secondary" onClick={() => updateRequest(request.id, 'needs_information', 'Please provide the additional information needed to scope this request.')}>Request information</Button>
                    <Button size="sm" variant="secondary" onClick={() => updateRequest(request.id, 'proposal_preparation')}>Prepare proposal</Button>
                    {['under_review', 'proposal_preparation'].includes(request.status) && (
                      <Button size="sm" variant="primary" onClick={() => updateRequest(request.id, 'awaiting_approval')}>Send for approval</Button>
                    )}
                  </div>
                )}
                {request.status === 'awaiting_approval' && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-[var(--portal-border)]">
                    <p className="text-[11px] text-[var(--portal-text-muted)]">If the client approved outside the portal, record where and when it happened.</p>
                    <Input value={externalApprovalReasons[request.id] || ''} onChange={(event) => setExternalApprovalReasons((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="e.g. Client approved by WhatsApp on 19 Nov" />
                    <div className="flex justify-end"><Button size="sm" variant="secondary" disabled={!(externalApprovalReasons[request.id] || '').trim()} onClick={() => recordExternalApproval(request.id)}>Record external approval</Button></div>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {projects.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<FolderGit2 className="w-5 h-5" />}
            title="No projects have been created yet"
            description="When genuine client engagements are approved and launched, their pipelines and milestones will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {projects.map((proj) => {
            const isExpanded = expandedProjectId === proj.id;
            const isHighlighted = deepLinkedProjectId === proj.id;
            return (
              <Card
                key={proj.id}
                padding="md"
                className={cn(
                  'flex flex-col gap-4',
                  isHighlighted && 'border-[var(--portal-accent)]/60 ring-1 ring-[var(--portal-accent-soft)]'
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--portal-border)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                      <span>{proj.clientBusiness}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.category}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--portal-text)] mt-0.5 truncate">
                      {proj.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {proj.stage && (
                      <Badge tone="neutral" size="sm">
                        Stage: {proj.stage}
                      </Badge>
                    )}
                    {proj.estimatedCompletion && (
                      <Badge tone="info" size="sm">
                        Target: {proj.estimatedCompletion}
                      </Badge>
                    )}
                    <Button
                      variant={isExpanded ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                      rightIcon={
                        isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )
                      }
                      onClick={() => setExpandedProjectId(isExpanded ? null : proj.id)}
                    >
                      Follow-ups
                    </Button>
                  </div>
                </div>

                <ProjectPipeline currentStage={proj.stage} compact />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-[11px] text-[var(--portal-text-muted)]">Stage</label>
                  <select aria-label={`Stage for ${proj.title}`} className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={proj.stage || 'Planning'} onChange={(event) => updateProject(proj.id, { stage: event.target.value })}>
                    {['Planning', 'Design', 'Development', 'Client Review', 'Revisions', 'Testing', 'Launch', 'Completed', 'On Hold'].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
                  </select>
                  <label className="text-[11px] text-[var(--portal-text-muted)]">Priority</label>
                  <select aria-label={`Priority for ${proj.title}`} className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={proj.priority || 'normal'} onChange={(event) => updateProject(proj.id, { priority: event.target.value })}>
                    {['low', 'normal', 'high', 'urgent'].map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                  <label className="text-[11px] text-[var(--portal-text-muted)]">Owner</label>
                  <select aria-label={`Owner for ${proj.title}`} className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={proj.assignedAdminId || ''} onChange={(event) => updateProject(proj.id, { assignedAdminId: event.target.value })}>
                    <option value="">Unassigned</option>
                    {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.fullName}</option>)}
                  </select>
                </div>

                {isExpanded && (
                  <div className="pt-4 border-t border-[var(--portal-border)] flex flex-col gap-4">
                    <section className="flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="text-xs font-semibold text-[var(--portal-text)]">Milestones</h4>
                        <Badge tone="neutral" size="sm">{proj.milestones?.length || 0}</Badge>
                      </div>
                      {(proj.milestones || []).map((milestone: any) => (
                        <div key={milestone.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--portal-border)] px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[var(--portal-text)]">{milestone.title}</p>
                            <p className="text-[11px] text-[var(--portal-text-muted)]">Weight {milestone.weight} · {milestone.dueDate || 'No due date'}</p>
                          </div>
                          <select aria-label={`Milestone status for ${milestone.title}`} className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={milestone.status} onChange={(event) => updateMilestone(proj.id, milestone.id, event.target.value)}>
                            <option value="not_started">Not started</option>
                            <option value="in_progress">In progress</option>
                            <option value="blocked">Blocked</option>
                            <option value="completed">Completed</option>
                          </select>
                        </div>
                      ))}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <Input placeholder="New milestone title" value={milestoneDraft.title} onChange={(event) => setMilestoneDraft((current) => ({ ...current, title: event.target.value }))} />
                        <div className="grid grid-cols-2 gap-2">
                          <Input type="number" min="0.01" step="0.01" placeholder="Weight" value={milestoneDraft.weight} onChange={(event) => setMilestoneDraft((current) => ({ ...current, weight: event.target.value }))} />
                          <Input type="date" value={milestoneDraft.dueDate} onChange={(event) => setMilestoneDraft((current) => ({ ...current, dueDate: event.target.value }))} />
                        </div>
                      </div>
                      <Textarea rows={2} placeholder="Milestone description (optional)" value={milestoneDraft.description} onChange={(event) => setMilestoneDraft((current) => ({ ...current, description: event.target.value }))} />
                      <div className="flex justify-end"><Button size="sm" variant="secondary" disabled={!milestoneDraft.title.trim()} onClick={() => addMilestone(proj.id)}>Add milestone</Button></div>
                    </section>
                    <section className="flex flex-col gap-2">
                      <h4 className="text-xs font-semibold text-[var(--portal-text)]">Project communication</h4>
                      {(proj.messages || []).slice(-5).map((message: any) => (
                        <div key={message.id} className="rounded-lg border border-[var(--portal-border)] px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[var(--portal-text)]">{message.actor_role === 'admin' ? 'AVIO CLOUD' : 'Client'}</span>
                            <Badge tone={message.visibility === 'internal' ? 'warning' : 'neutral'} size="sm">{message.visibility === 'internal' ? 'Internal' : 'Client-visible'}</Badge>
                          </div>
                          <p className="text-xs text-[var(--portal-text-secondary)] whitespace-pre-wrap mt-1">{message.body}</p>
                        </div>
                      ))}

                      <div className="flex items-center gap-2">
                        <select aria-label="Message visibility" className="text-xs rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-2 py-1.5" value={messageVisibility} onChange={(event) => setMessageVisibility(event.target.value as 'client_visible' | 'internal')}>
                          <option value="client_visible">Client-visible update</option>
                          <option value="internal">Admin-only note</option>
                        </select>
                      </div>
                      <Textarea rows={3} maxLength={10000} value={projectMessageDraft} onChange={(event) => setProjectMessageDraft(event.target.value)} placeholder="Write a project update or internal note..." />
                      <div className="flex justify-end"><Button size="sm" variant="primary" disabled={!projectMessageDraft.trim()} onClick={() => sendProjectMessage(proj.id)}>Save message</Button></div>
                    </section>
                    <RecordFollowupsPanel
                      recordType="project"
                      recordId={proj.id}
                      recordLabel={`${proj.title} (${proj.clientBusiness})`}
                      defaultCategory="operations"
                      title="Project Deliverables & Operational Follow-ups"
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <Modal
        open={showCreateProject}
        onClose={() => !isSavingProject && setShowCreateProject(false)}
        title="Create project"
        description="Create delivery work for an existing client. This does not create an invoice or payment."
        size="md"
        preventClose={isSavingProject}
      >
        <form onSubmit={createProject} className="flex flex-col gap-3">
          <Field label="Client" htmlFor="new-project-client" required>
            <select id="new-project-client" required value={newProject.clientId} onChange={(event) => setNewProject((current) => ({ ...current, clientId: event.target.value }))} className="w-full rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-3 py-2 text-sm">
              <option value="">Select an existing client</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.businessName || client.contactName || client.email}</option>)}
            </select>
          </Field>
          <Field label="Project title" htmlFor="new-project-title" required>
            <Input id="new-project-title" required maxLength={180} value={newProject.title} onChange={(event) => setNewProject((current) => ({ ...current, title: event.target.value }))} />
          </Field>
          <Field label="Project owner" htmlFor="new-project-owner">
            <select id="new-project-owner" value={newProject.assignedAdminId} onChange={(event) => setNewProject((current) => ({ ...current, assignedAdminId: event.target.value }))} className="w-full rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] px-3 py-2 text-sm">
              <option value="">Unassigned</option>
              {admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.fullName}</option>)}
            </select>
          </Field>
          <Field label="Scope / description" htmlFor="new-project-description">
            <Textarea id="new-project-description" rows={4} maxLength={10000} value={newProject.description} onChange={(event) => setNewProject((current) => ({ ...current, description: event.target.value }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category" htmlFor="new-project-category">
              <Input id="new-project-category" value={newProject.category} onChange={(event) => setNewProject((current) => ({ ...current, category: event.target.value }))} />
            </Field>
            <Field label="Target date" htmlFor="new-project-target">
              <Input id="new-project-target" type="date" value={newProject.targetDeliveryDate} onChange={(event) => setNewProject((current) => ({ ...current, targetDeliveryDate: event.target.value }))} />
            </Field>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" disabled={isSavingProject} onClick={() => setShowCreateProject(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={isSavingProject} disabled={!newProject.clientId || !newProject.title.trim()}>Create project</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
