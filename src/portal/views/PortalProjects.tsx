import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { ClientProject, ProjectDeliverable } from '../types';
import { ProjectPipeline } from '../../components/ProjectPipeline';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  Badge,
  Button,
  Tabs,
  Modal,
  ConfirmDialog,
  Field,
  Textarea,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
} from '../../components/portal-ui';
import {
  CheckCircle2,
  Clock,
  Circle,
  ExternalLink,
  FileCheck,
  FolderGit2,
} from 'lucide-react';

export function PortalProjects() {
  const { token } = usePortalAuth();

  const [projects, setProjects] = useState<ClientProject[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [projectMessages, setProjectMessages] = useState<any[]>([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [requestReplies, setRequestReplies] = useState<Record<string, string>>({});
  const [selectedProject, setSelectedProject] = useState<ClientProject | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Deliverable action modal states
  const [activeDeliverable, setActiveDeliverable] = useState<ProjectDeliverable | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'feedback' | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const headers = { Authorization: `Bearer ${token}` };
      const [projectResponse, requestResponse] = await Promise.all([
        fetch('/api/portal/workspace/projects', { headers }),
        fetch('/api/portal/service-requests', { headers }),
      ]);
      if (!projectResponse.ok || !requestResponse.ok) throw new Error('Unable to load your project workspace.');
      const [projectJson, requestJson] = await Promise.all([projectResponse.json(), requestResponse.json()]);
      if (!projectJson.success || !Array.isArray(projectJson.projects) ||
          !requestJson.success || !Array.isArray(requestJson.requests)) {
        throw new Error('The project workspace returned an invalid response.');
      }
      setProjects(projectJson.projects);
      setRequests(requestJson.requests);
      setSelectedProject((prev) => {
        if (prev && projectJson.projects.some((p: ClientProject) => p.id === prev.id)) {
          return projectJson.projects.find((p: ClientProject) => p.id === prev.id) || projectJson.projects[0];
        }
        return projectJson.projects[0] || null;
      });
    } catch (err: any) {
      setError(err.message || 'Error loading projects');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    const loadMessages = async () => {
      if (!token || !selectedProject?.id) {
        setProjectMessages([]);
        return;
      }
      try {
        const response = await fetch(`/api/portal/workspace/projects/${selectedProject.id}/messages`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('Unable to load project discussion.');
        const json = await response.json();
        if (!cancelled && json.success && Array.isArray(json.messages)) setProjectMessages(json.messages);
      } catch {
        if (!cancelled) setProjectMessages([]);
      }
    };
    loadMessages();
    return () => { cancelled = true; };
  }, [token, selectedProject?.id, reloadKey]);

  const sendProjectMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token || !selectedProject || !messageDraft.trim() || isSendingMessage) return;
    try {
      setIsSendingMessage(true);
      const response = await fetch(`/api/portal/workspace/projects/${selectedProject.id}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: messageDraft.trim() }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to send message.');
      setProjectMessages((current) => [...current, json.message]);
      setMessageDraft('');
    } catch (error: any) {
      setActionErrorMessage(error.message || 'Unable to send project message.');
    } finally {
      setIsSendingMessage(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [loadProjects, reloadKey]);

  const sendRequestReply = async (requestId: string) => {
    if (!token || !requestReplies[requestId]?.trim()) return;
    try {
      const response = await fetch(`/api/portal/service-requests/${requestId}/events`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: requestReplies[requestId].trim() }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to send your response.');
      setRequestReplies((current) => ({ ...current, [requestId]: '' }));
      setActionSuccessMessage('Your response has been sent to the AVIO CLOUD team.');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setActionErrorMessage(error.message || 'Unable to send your response.');
    }
  };

  const handleRequestDecision = async (requestId: string, decision: 'approve' | 'decline') => {
    if (!token) return;
    try {
      setIsSubmittingAction(true);
      setActionErrorMessage(null);
      const response = await fetch(`/api/portal/service-requests/${requestId}/decision`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success) throw new Error(json.error || 'Unable to record your decision.');
      setActionSuccessMessage(decision === 'approve' ? 'Proposal approved. Your project is being prepared.' : 'Proposal declined.');
      setReloadKey((key) => key + 1);
    } catch (error: any) {
      setActionErrorMessage(error.message || 'Unable to record your decision.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const closeActionModal = () => {
    if (isSubmittingAction) return;
    setActionType(null);
    setActiveDeliverable(null);
    setActionErrorMessage(null);
  };

  const handleApprove = async () => {
    if (!token || !selectedProject || !activeDeliverable) return;

    try {
      setIsSubmittingAction(true);
      setActionErrorMessage(null);
      const res = await fetch(
        `/api/portal/projects/${selectedProject.id}/deliverables/${activeDeliverable.id}/approve`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to approve deliverable');
      }

      const approvedAt = new Date().toISOString();
      setSelectedProject((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          deliverables: prev.deliverables.map((d) =>
            d.id === activeDeliverable.id ? { ...d, status: 'approved', approvedAt } : d
          ),
        };
      });

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                deliverables: p.deliverables.map((d) =>
                  d.id === activeDeliverable.id ? { ...d, status: 'approved', approvedAt } : d
                ),
              }
            : p
        )
      );

      setActionSuccessMessage(`Deliverable "${activeDeliverable.title}" approved.`);
      setActionType(null);
      setActiveDeliverable(null);
    } catch (err: any) {
      setActionErrorMessage(err.message || 'Error approving deliverable');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedProject || !activeDeliverable || !feedbackText.trim()) return;

    try {
      setIsSubmittingAction(true);
      setActionErrorMessage(null);
      const res = await fetch(
        `/api/portal/projects/${selectedProject.id}/deliverables/${activeDeliverable.id}/feedback`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ feedback: feedbackText }),
        }
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to submit feedback');
      }

      const newUpdate = {
        id: `upd_${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        stage: selectedProject.stage,
        title: `Revision requested: ${activeDeliverable.title}`,
        description: feedbackText,
        author: 'Client Feedback',
      };

      setSelectedProject((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          deliverables: prev.deliverables.map((d) =>
            d.id === activeDeliverable.id
              ? { ...d, status: 'revisions_requested', feedback: feedbackText }
              : d
          ),
          updates: [newUpdate, ...prev.updates],
        };
      });

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                deliverables: p.deliverables.map((d) =>
                  d.id === activeDeliverable.id
                    ? { ...d, status: 'revisions_requested', feedback: feedbackText }
                    : d
                ),
                updates: [newUpdate, ...p.updates],
              }
            : p
        )
      );

      setActionSuccessMessage('Feedback submitted to the engineering team.');
      setActionType(null);
      setActiveDeliverable(null);
      setFeedbackText('');
    } catch (err: any) {
      setActionErrorMessage(err.message || 'Error submitting feedback');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonCard rows={4} />
        <SkeletonCard rows={5} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard rows={4} />
          <SkeletonCard rows={4} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <ErrorBanner
        title="Unable to load projects"
        message={error}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (projects.length === 0 && requests.length === 0) {
    return (
      <Card padding="none">
        <EmptyState
          icon={<FolderGit2 className="w-5 h-5" />}
          title="No projects currently linked to this account"
          description="When your engagement starts and project milestones are established, your delivery pipeline and deliverables will appear here."
        />
      </Card>
    );
  }

  const pendingReviewCount = selectedProject
    ? selectedProject.deliverables.filter((d) => d.status === 'pending_review').length
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {actionSuccessMessage && (
        <NoticeBanner
          tone="success"
          message={actionSuccessMessage}
          onDismiss={() => setActionSuccessMessage(null)}
        />
      )}

      {actionErrorMessage && !actionType && (
        <ErrorBanner message={actionErrorMessage} />
      )}

      {requests.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--portal-text)]">Service requests</h3>
              <p className="text-xs text-[var(--portal-text-secondary)]">Requests are reviewed before they become active projects.</p>
            </div>
            <Badge tone="neutral" size="sm">{requests.length}</Badge>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {requests.map((request) => (
              <Card key={request.id} padding="md" className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wide text-[var(--portal-text-muted)]">{request.service_name_snapshot}</p>
                    <h4 className="text-sm font-semibold text-[var(--portal-text)] mt-1">{request.title}</h4>
                  </div>
                  <Badge tone={request.status === 'approved' ? 'success' : request.status === 'declined' ? 'neutral' : 'warning'} size="sm">
                    {String(request.status || 'submitted').replace(/_/g, ' ')}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed line-clamp-3">{request.brief || 'Your request has been received.'}</p>
                <p className="text-[11px] text-[var(--portal-text-muted)]">Submitted {request.submitted_at ? new Date(request.submitted_at).toLocaleDateString('en-ZA') : 'recently'}</p>
                {request.status === 'needs_information' && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-[var(--portal-border)]">
                    <p className="text-[11px] text-[var(--portal-text-muted)]">AVIO CLOUD needs additional information to continue.</p>
                    <Textarea rows={3} maxLength={10000} value={requestReplies[request.id] || ''} onChange={(event) => setRequestReplies((current) => ({ ...current, [request.id]: event.target.value }))} placeholder="Add the information requested..." />
                    <div className="flex justify-end"><Button size="sm" variant="primary" disabled={!(requestReplies[request.id] || '').trim()} onClick={() => sendRequestReply(request.id)}>Send response</Button></div>
                  </div>
                )}
                {request.status === 'awaiting_approval' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--portal-border)]">
                    <Button size="sm" variant="secondary" disabled={isSubmittingAction} onClick={() => handleRequestDecision(request.id, 'decline')}>Decline proposal</Button>
                    <Button size="sm" variant="primary" disabled={isSubmittingAction} onClick={() => handleRequestDecision(request.id, 'approve')}>Approve proposal</Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Project Selector Tabs (if multiple projects) */}
      {projects.length > 1 && selectedProject && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Tabs
            variant="segmented"
            ariaLabel="Select project"
            value={selectedProject.id}
            onChange={(projectId) => {
              const found = projects.find((p) => p.id === projectId);
              if (found) setSelectedProject(found);
            }}
            items={projects.map((proj) => ({
              id: proj.id,
              label: proj.title,
            }))}
          />
        </div>
      )}

      {selectedProject && (
        <div className="flex flex-col gap-6">
          {/* Metadata Summary + Visual Project Pipeline */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--portal-text-secondary)]">
              <span>{selectedProject.category || 'Project Delivery'}</span>
              {selectedProject.startDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Started {selectedProject.startDate}
                  </span>
                </>
              )}
              {typeof selectedProject.progressPercent === 'number' ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-medium text-[var(--portal-text)]">
                    {selectedProject.progressPercent}% complete
                  </span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--portal-text-muted)]">Progress not yet configured</span>
                </>
              )}
            </div>

            <ProjectPipeline
              currentStage={selectedProject.stage}
              projectName={selectedProject.title}
              description={selectedProject.description}
              estimatedCompletion={selectedProject.estimatedCompletion}
            />
          </div>

          {/* Deliverables & Sign-Off */}
          <Card padding="none" className="overflow-hidden">
            <CardHeader className="px-5 pt-5 pb-4 mb-0">
              <div>
                <CardTitle>Deliverables & sign-off</CardTitle>
                <CardDescription>
                  Review staged work and provide approval or revision requests.
                </CardDescription>
              </div>
              {pendingReviewCount > 0 ? (
                <Badge tone="warning" size="sm">
                  {pendingReviewCount} pending review
                </Badge>
              ) : (
                <Badge tone="neutral" size="sm">
                  {selectedProject.deliverables.length} item
                  {selectedProject.deliverables.length === 1 ? '' : 's'}
                </Badge>
              )}
            </CardHeader>

            {selectedProject.deliverables.length === 0 ? (
              <EmptyState
                icon={<FileCheck className="w-4 h-4" />}
                title="No deliverables staged yet"
                description="Staged previews and deliverables awaiting client sign-off will appear here."
              />
            ) : (
              <div className="divide-y divide-[var(--portal-border)]">
                {selectedProject.deliverables.map((del) => (
                  <div
                    key={del.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--portal-text)]">
                          {del.title}
                        </span>
                        <Badge
                          tone={
                            del.status === 'approved'
                              ? 'success'
                              : del.status === 'revisions_requested'
                              ? 'accent'
                              : 'warning'
                          }
                          size="sm"
                        >
                          {del.status === 'approved'
                            ? 'Approved'
                            : del.status === 'revisions_requested'
                            ? 'Revisions requested'
                            : 'Pending review'}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-[var(--portal-text-muted)] flex-wrap">
                        <span>{del.type}</span>
                        {del.submittedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Submitted {new Date(del.submittedAt).toLocaleDateString('en-ZA')}
                            </span>
                          </>
                        )}
                        {del.approvedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              Approved {new Date(del.approvedAt).toLocaleDateString('en-ZA')}
                            </span>
                          </>
                        )}
                      </div>

                      {del.feedback && (
                        <p className="text-xs text-[var(--portal-text-secondary)] bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] rounded-lg px-3 py-2 mt-1">
                          <span className="font-semibold text-[var(--portal-text)]">Note: </span>
                          {del.feedback}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {del.previewUrl && (
                        <a
                          href={del.previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] hover:border-[var(--portal-border-strong)] transition-colors whitespace-nowrap"
                        >
                          <span>Preview</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}

                      {del.status === 'pending_review' && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setActiveDeliverable(del);
                              setFeedbackText('');
                              setActionErrorMessage(null);
                              setActionType('feedback');
                            }}
                          >
                            Request revision
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setActiveDeliverable(del);
                              setActionErrorMessage(null);
                              setActionType('approve');
                            }}
                          >
                            Approve
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Milestones & Project Updates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Milestones */}
            <Card padding="none" className="overflow-hidden">
              <CardHeader className="px-5 pt-5 pb-4 mb-0">
                <div>
                  <CardTitle>Milestones</CardTitle>
                  <CardDescription>Planned delivery phases and target dates</CardDescription>
                </div>
              </CardHeader>

              {selectedProject.milestones.length === 0 ? (
                <EmptyState
                  icon={<Clock className="w-4 h-4" />}
                  title="No milestones listed"
                  description="Project milestones will be populated as planning completes."
                />
              ) : (
                <div className="divide-y divide-[var(--portal-border)]">
                  {selectedProject.milestones.map((ms) => (
                    <div key={ms.id} className="px-5 py-4 flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {ms.status === 'completed' ? (
                          <CheckCircle2
                            className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : ms.status === 'in_progress' ? (
                          <Clock
                            className="w-4 h-4 text-amber-600 dark:text-amber-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle
                            className="w-4 h-4 text-[var(--portal-text-muted)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-[var(--portal-text)]">
                            {ms.title}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-[var(--portal-text-muted)]">
                            {ms.dueDate}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                          {ms.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Project Discussion */}
            <Card padding="none" className="overflow-hidden">
              <CardHeader className="px-5 pt-5 pb-4 mb-0">
                <div>
                  <CardTitle>Project discussion</CardTitle>
                  <CardDescription>Messages shared with the AVIO CLOUD team about this project.</CardDescription>
                </div>
              </CardHeader>
              <div className="divide-y divide-[var(--portal-border)]">
                {projectMessages.length === 0 ? (
                  <p className="px-5 py-4 text-xs text-[var(--portal-text-muted)]">No project messages yet.</p>
                ) : projectMessages.map((message) => (
                  <div key={message.id} className="px-5 py-3 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--portal-text)]">{message.actor_role === 'admin' ? 'AVIO CLOUD' : 'You'}</span>
                      <span className="text-[11px] text-[var(--portal-text-muted)]">{new Date(message.created_at).toLocaleString('en-ZA')}</span>
                    </div>
                    <p className="text-xs text-[var(--portal-text-secondary)] whitespace-pre-wrap">{message.body}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={sendProjectMessage} className="p-4 border-t border-[var(--portal-border)] flex flex-col gap-2">
                <Textarea rows={3} maxLength={10000} value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Write a message about this project..." />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" variant="primary" isLoading={isSendingMessage} disabled={!messageDraft.trim()}>Send message</Button>
                </div>
              </form>
            </Card>

            {/* Updates Log */}
            <Card padding="none" className="overflow-hidden">
              <CardHeader className="px-5 pt-5 pb-4 mb-0">
                <div>
                  <CardTitle>Project updates</CardTitle>
                  <CardDescription>Chronological delivery notes and revisions</CardDescription>
                </div>
              </CardHeader>

              {selectedProject.updates.length === 0 ? (
                <EmptyState
                  icon={<FileCheck className="w-4 h-4" />}
                  title="No updates recorded yet"
                  description="Updates from engineering and milestone sign-offs will appear here."
                />
              ) : (
                <div className="divide-y divide-[var(--portal-border)]">
                  {selectedProject.updates.map((upd) => (
                    <div key={upd.id} className="px-5 py-4 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--portal-text)]">
                          {upd.title}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[var(--portal-text-muted)]">
                          {upd.date}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                        {upd.description}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--portal-text-muted)] pt-0.5">
                        <span>{upd.author}</span>
                        {upd.stage && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{upd.stage}</span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Approve Deliverable Confirmation */}
      <ConfirmDialog
        open={actionType === 'approve' && Boolean(activeDeliverable)}
        onCancel={closeActionModal}
        onConfirm={handleApprove}
        title="Approve deliverable"
        description={
          activeDeliverable
            ? `Confirm approval for "${activeDeliverable.title}"? This authorizes progression to the next milestone.`
            : undefined
        }
        confirmLabel="Confirm approval"
        isConfirming={isSubmittingAction}
      >
        {actionErrorMessage && <ErrorBanner message={actionErrorMessage} />}
      </ConfirmDialog>

      {/* Request Revision Modal */}
      <Modal
        open={actionType === 'feedback' && Boolean(activeDeliverable)}
        onClose={closeActionModal}
        title="Request revision"
        description={
          activeDeliverable
            ? `Detail the adjustments needed for "${activeDeliverable.title}".`
            : undefined
        }
        size="sm"
        preventClose={isSubmittingAction}
      >
        <form onSubmit={handleFeedback} className="flex flex-col gap-4">
          {actionErrorMessage && <ErrorBanner message={actionErrorMessage} />}

          <Field
            label="Revision notes"
            htmlFor="deliverable-revision-notes"
            required
          >
            <Textarea
              id="deliverable-revision-notes"
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Specific adjustments, copy edits, or design requests..."
              rows={4}
              required
            />
          </Field>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={closeActionModal}
              disabled={isSubmittingAction}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmittingAction}
              disabled={!feedbackText.trim()}
            >
              Submit revision request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
