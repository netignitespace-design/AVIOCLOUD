import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useRouter } from '../../router/RouterContext';
import {
  Loader2,
  CheckCircle2,
  CalendarClock,
  ExternalLink,
  UserCheck,
  Edit3,
  PlayCircle,
  Ban,
  History,
  Flag,
  Sparkles,
} from 'lucide-react';
import {
  Modal,
  Button,
  Badge,
  Card,
  Field,
  Input,
  Select,
  Textarea,
  ErrorBanner,
  NoticeBanner,
} from '../../components/portal-ui';
import {
  AdminUserOption,
  CATEGORY_LABELS,
  FOLLOWUP_TYPE_LABELS,
  FollowupPriority,
  FollowupType,
  HydratedFollowup,
  PRIORITY_LABELS,
  RECORD_TYPE_LABELS,
  STATUS_LABELS,
  formatFollowupDateTime,
  getPriorityBadgeClass,
  getStatusBadgeClass,
  toJohannesburgDateAndTimeInputs,
} from './followupUtils';
import { FollowupFormModal } from './FollowupFormModal';

interface AuditEntry {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  description: string;
  createdAt: string;
}

interface FollowupDetailModalProps {
  followupId: string;
  initialAction?: 'view' | 'complete' | 'reschedule';
  onClose: () => void;
  onUpdated: () => void;
}

export function FollowupDetailModal({
  followupId,
  initialAction = 'view',
  onClose,
  onUpdated,
}: FollowupDetailModalProps) {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [followup, setFollowup] = useState<HydratedFollowup | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditEntry[]>([]);
  const [admins, setAdmins] = useState<AdminUserOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const [activePanel, setActivePanel] = useState<'none' | 'reschedule' | 'complete' | 'cancel'>(
    initialAction === 'complete'
      ? 'complete'
      : initialAction === 'reschedule'
      ? 'reschedule'
      : 'none'
  );
  const [showEditModal, setShowEditModal] = useState(false);

  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');

  const [outcome, setOutcome] = useState('');
  const [createNext, setCreateNext] = useState(false);
  const [nextTitle, setNextTitle] = useState('');
  const [nextType, setNextType] = useState<FollowupType>('call');
  const [nextPriority, setNextPriority] = useState<FollowupPriority>('normal');
  const [nextDate, setNextDate] = useState('');
  const [nextTime, setNextTime] = useState('09:00');
  const [nextNotes, setNextNotes] = useState('');

  const [cancelReason, setCancelReason] = useState('');

  const loadDetail = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const [detailRes, adminsRes] = await Promise.all([
        fetch(`/api/portal/admin/followups/${followupId}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/admin/followups/administrators', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const detailJson = await detailRes.json();
      if (!detailRes.ok || !detailJson.success || !detailJson.followup) {
        throw new Error(detailJson.error || 'Failed to load follow-up details.');
      }

      const f: HydratedFollowup = detailJson.followup;
      setFollowup(f);
      setAuditHistory(detailJson.auditHistory || []);

      const dt = toJohannesburgDateAndTimeInputs(f.scheduledAt);
      setReschedDate(dt.date);
      setReschedTime(dt.time);

      const defaultNextDt = toJohannesburgDateAndTimeInputs(
        new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
      );
      setNextDate(defaultNextDt.date);
      setNextTime(defaultNextDt.time);
      setNextTitle(`Next step: ${f.recordReference}`);
      setNextType(f.followupType);

      if (adminsRes.ok) {
        const admJson = await adminsRes.json();
        if (admJson.success && Array.isArray(admJson.administrators)) {
          setAdmins(admJson.administrators);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error loading follow-up details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [followupId, token]);

  const handlePatch = async (payload: Record<string, any>, successMsg: string) => {
    if (!token || !followup) return;
    try {
      setIsMutating(true);
      setActionNotice(null);
      const res = await fetch(`/api/portal/admin/followups/${followup.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Update failed.');
      }
      setActionNotice({ type: 'success', message: successMsg });
      setActivePanel('none');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Unable to update follow-up.' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedDate || !reschedTime) {
      setActionNotice({ type: 'error', message: 'Please specify both date and time.' });
      return;
    }
    await handlePatch(
      { dueDate: reschedDate, dueTime: reschedTime },
      'Follow-up rescheduled successfully.'
    );
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !followup) return;
    if (!outcome.trim()) {
      setActionNotice({
        type: 'error',
        message: 'Please enter an outcome summary before completing.',
      });
      return;
    }
    if (createNext && (!nextTitle.trim() || !nextDate || !nextTime)) {
      setActionNotice({
        type: 'error',
        message: 'Title, date, and time are required for the next follow-up.',
      });
      return;
    }

    try {
      setIsMutating(true);
      setActionNotice(null);
      const body: any = { outcome: outcome.trim() };
      if (createNext) {
        body.createNext = {
          title: nextTitle.trim(),
          followupType: nextType,
          priority: nextPriority,
          dueDate: nextDate,
          dueTime: nextTime,
          notes: nextNotes.trim() || undefined,
        };
      }

      const res = await fetch(`/api/portal/admin/followups/${followup.id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to complete follow-up.');
      }
      setActionNotice({
        type: 'success',
        message: json.nextFollowup
          ? 'Follow-up completed and next follow-up scheduled.'
          : 'Follow-up marked completed.',
      });
      setActivePanel('none');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Unable to complete follow-up.' });
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !followup) return;
    try {
      setIsMutating(true);
      setActionNotice(null);
      const res = await fetch(`/api/portal/admin/followups/${followup.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: cancelReason.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to cancel follow-up.');
      }
      setActionNotice({
        type: 'success',
        message: 'Follow-up cancelled cleanly (history preserved).',
      });
      setActivePanel('none');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Unable to cancel follow-up.' });
    } finally {
      setIsMutating(false);
    }
  };

  const isClosed = followup?.status === 'completed' || followup?.status === 'cancelled';

  return (
    <>
      <Modal
        open={true}
        onClose={onClose}
        size="lg"
        title={followup ? followup.title : 'Follow-up Detail'}
        description={
          followup ? (
            <span className="inline-flex items-center gap-2 flex-wrap pt-0.5">
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase ${getStatusBadgeClass(
                  followup.status,
                  followup.isOverdue
                )}`}
              >
                {STATUS_LABELS[followup.displayStatus]}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase ${getPriorityBadgeClass(
                  followup.priority
                )}`}
              >
                {PRIORITY_LABELS[followup.priority]}
              </span>
              {followup.source === 'automation' && (
                <Badge tone="neutral" size="sm">
                  <Sparkles className="w-3 h-3" />
                  <span>Automated</span>
                </Badge>
              )}
            </span>
          ) : (
            'Loading record & audit trail...'
          )
        }
      >
        <div className="space-y-5 text-xs">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-[var(--portal-text-muted)]">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="font-mono text-[11px]">Loading record &amp; audit trail...</span>
            </div>
          ) : error || !followup ? (
            <ErrorBanner message={error || 'Follow-up not found.'} />
          ) : (
            <>
              {actionNotice && (
                <NoticeBanner
                  tone={actionNotice.type === 'success' ? 'success' : 'danger'}
                  message={actionNotice.message}
                  onDismiss={() => setActionNotice(null)}
                />
              )}

              {/* Overdue Alert Banner */}
              {followup.isOverdue && (
                <NoticeBanner
                  tone="danger"
                  message={`This action is overdue (Scheduled for ${formatFollowupDateTime(
                    followup.scheduledAt
                  )} SAST).`}
                  action={
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => setActivePanel('reschedule')}
                    >
                      Reschedule
                    </Button>
                  }
                />
              )}

              {/* Action Toolbar */}
              {!isClosed && (
                <Card padding="sm" surface="subtle" className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() => setShowEditModal(true)}
                  >
                    Edit
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setActivePanel(activePanel === 'reschedule' ? 'none' : 'reschedule')
                    }
                  >
                    Reschedule
                  </Button>

                  {followup.status === 'pending' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isMutating}
                      leftIcon={<PlayCircle className="w-3.5 h-3.5" />}
                      onClick={() =>
                        handlePatch({ status: 'in_progress' }, 'Follow-up marked In Progress.')
                      }
                    >
                      Mark In Progress
                    </Button>
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isMutating}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() =>
                      setActivePanel(activePanel === 'complete' ? 'none' : 'complete')
                    }
                  >
                    Complete
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isMutating}
                    leftIcon={<Ban className="w-3.5 h-3.5" />}
                    onClick={() => setActivePanel(activePanel === 'cancel' ? 'none' : 'cancel')}
                    className="ml-auto"
                  >
                    Cancel Follow-up
                  </Button>
                </Card>
              )}

              {/* Quick Inline Ownership & Priority Controls */}
              {!isClosed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Card padding="sm" surface="subtle">
                    <Field
                      label={
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          <span>Reassign Administrator</span>
                        </span>
                      }
                    >
                      <Select
                        disabled={isMutating}
                        value={followup.assignedTo || ''}
                        onChange={(e) =>
                          handlePatch(
                            { assignedTo: e.target.value || null },
                            'Follow-up ownership updated.'
                          )
                        }
                      >
                        <option value="">Unassigned</option>
                        {admins.map((adm) => (
                          <option key={adm.id} value={adm.id}>
                            {adm.fullName}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </Card>

                  <Card padding="sm" surface="subtle">
                    <Field
                      label={
                        <span className="inline-flex items-center gap-1">
                          <Flag className="w-3 h-3" />
                          <span>Change Priority</span>
                        </span>
                      }
                    >
                      <Select
                        disabled={isMutating}
                        value={followup.priority}
                        onChange={(e) =>
                          handlePatch({ priority: e.target.value }, 'Follow-up priority updated.')
                        }
                      >
                        {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                          <option key={p} value={p}>
                            {PRIORITY_LABELS[p]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </Card>
                </div>
              )}

              {/* Reschedule Panel */}
              {activePanel === 'reschedule' && !isClosed && (
                <Card padding="sm" className="border-sky-500/30 bg-sky-500/5">
                  <form onSubmit={handleRescheduleSubmit} className="space-y-3">
                    <h4 className="font-semibold text-xs flex items-center gap-1.5 text-[var(--portal-text)]">
                      <CalendarClock className="w-4 h-4 text-sky-500" />
                      <span>Reschedule Follow-up (Africa/Johannesburg)</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field label="New Due Date" required>
                        <Input
                          type="date"
                          required
                          value={reschedDate}
                          onChange={(e) => setReschedDate(e.target.value)}
                        />
                      </Field>
                      <Field label="New Due Time" required>
                        <Input
                          type="time"
                          required
                          value={reschedTime}
                          onChange={(e) => setReschedTime(e.target.value)}
                        />
                      </Field>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActivePanel('none')}
                      >
                        Close
                      </Button>
                      <Button type="submit" variant="primary" size="sm" isLoading={isMutating}>
                        Confirm Reschedule
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Complete + Optional Next Follow-up Panel */}
              {activePanel === 'complete' && !isClosed && (
                <Card padding="sm" className="border-emerald-500/30 bg-emerald-500/5">
                  <form onSubmit={handleCompleteSubmit} className="space-y-3">
                    <h4 className="font-semibold text-xs flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Complete Follow-up &amp; Record Outcome</span>
                    </h4>

                    <Field label="Outcome / Result Summary" required>
                      <Textarea
                        rows={3}
                        required
                        value={outcome}
                        onChange={(e) => setOutcome(e.target.value)}
                        placeholder="Summarize call/email result, client feedback, or decision reached..."
                      />
                    </Field>

                    <label className="flex items-center gap-2 cursor-pointer select-none pt-1 text-[var(--portal-text)]">
                      <input
                        type="checkbox"
                        checked={createNext}
                        onChange={(e) => setCreateNext(e.target.checked)}
                        className="w-4 h-4 rounded"
                      />
                      <span className="font-semibold">
                        Schedule a Next Follow-up linked to {followup.recordReference}
                      </span>
                    </label>

                    {createNext && (
                      <Card padding="sm" surface="subtle" className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <Field label="Next Follow-up Title" required>
                              <Input
                                type="text"
                                required={createNext}
                                value={nextTitle}
                                onChange={(e) => setNextTitle(e.target.value)}
                              />
                            </Field>
                          </div>
                          <Field label="Type">
                            <Select
                              value={nextType}
                              onChange={(e) => setNextType(e.target.value as FollowupType)}
                            >
                              {(Object.keys(FOLLOWUP_TYPE_LABELS) as FollowupType[]).map((ft) => (
                                <option key={ft} value={ft}>
                                  {FOLLOWUP_TYPE_LABELS[ft]}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <Field label="Due Date" required>
                            <Input
                              type="date"
                              required={createNext}
                              value={nextDate}
                              onChange={(e) => setNextDate(e.target.value)}
                            />
                          </Field>
                          <Field label="Due Time" required>
                            <Input
                              type="time"
                              required={createNext}
                              value={nextTime}
                              onChange={(e) => setNextTime(e.target.value)}
                            />
                          </Field>
                          <Field label="Priority">
                            <Select
                              value={nextPriority}
                              onChange={(e) =>
                                setNextPriority(e.target.value as FollowupPriority)
                              }
                            >
                              {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                                <option key={p} value={p}>
                                  {PRIORITY_LABELS[p]}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>

                        <Field label="Next Follow-up Notes">
                          <Input
                            type="text"
                            value={nextNotes}
                            onChange={(e) => setNextNotes(e.target.value)}
                            placeholder="Optional context for next action..."
                          />
                        </Field>
                      </Card>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActivePanel('none')}
                      >
                        Close
                      </Button>
                      <Button type="submit" variant="primary" size="sm" isLoading={isMutating}>
                        Complete Follow-up
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Cancel Panel */}
              {activePanel === 'cancel' && !isClosed && (
                <Card padding="sm" surface="subtle">
                  <form onSubmit={handleCancelSubmit} className="space-y-3">
                    <h4 className="font-semibold text-xs text-[var(--portal-text)]">
                      Cancel Follow-up (Record Preserved for Audit)
                    </h4>
                    <Field label="Reason (Optional)">
                      <Input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="e.g. Client resolved via email prior to call"
                      />
                    </Field>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setActivePanel('none')}
                      >
                        Keep Open
                      </Button>
                      <Button type="submit" variant="primary" size="sm" isLoading={isMutating}>
                        Confirm Cancellation
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              {/* Details Metadata Grid */}
              <Card
                padding="sm"
                surface="subtle"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div>
                  <span className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)] block">
                    Linked Record
                  </span>
                  <div className="font-semibold mt-0.5 text-[var(--portal-text)]">
                    {followup.recordReference}
                  </div>
                  <div className="text-[11px] text-[var(--portal-text-secondary)]">
                    {followup.contactOrBusinessName}
                  </div>
                  <div className="text-[10px] font-mono text-[var(--portal-text-muted)] mt-0.5">
                    {RECORD_TYPE_LABELS[followup.recordType]}
                    {followup.recordSecondaryInfo ? ` · ${followup.recordSecondaryInfo}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(followup.navigationPath);
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#B9380E] dark:text-[#FF9A72] hover:underline cursor-pointer"
                  >
                    <span>Open Linked Record</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)] block">
                    Schedule &amp; Classification
                  </span>
                  <div className="mt-0.5 space-y-1">
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Due: </span>
                      <span className="font-mono font-semibold text-[var(--portal-text)]">
                        {formatFollowupDateTime(followup.scheduledAt)} SAST
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Category: </span>
                      <span className="font-semibold">{CATEGORY_LABELS[followup.category]}</span>
                    </div>
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Type: </span>
                      <span className="font-semibold">
                        {FOLLOWUP_TYPE_LABELS[followup.followupType]}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)] block">
                    Ownership &amp; Lifecycle
                  </span>
                  <div className="mt-0.5 space-y-1">
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Assigned: </span>
                      <span className="font-semibold">
                        {followup.assignedAdmin?.fullName || 'Unassigned'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Created by: </span>
                      <span>
                        {followup.createdByAdmin?.fullName ||
                          (followup.source === 'automation' ? 'AVIO Automation' : 'Admin')}
                      </span>
                    </div>
                    {followup.completedAt && (
                      <div>
                        <span className="text-[var(--portal-text-muted)]">Completed: </span>
                        <span className="font-mono">
                          {formatFollowupDateTime(followup.completedAt)}
                        </span>
                        {followup.completedByAdmin
                          ? ` (${followup.completedByAdmin.fullName})`
                          : ''}
                      </div>
                    )}
                  </div>
                </div>
              </Card>

              {/* Description & Outcome */}
              <div className="space-y-3">
                <Card padding="sm" surface="subtle">
                  <span className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)] block mb-1">
                    Description / Notes
                  </span>
                  <p className="whitespace-pre-wrap leading-relaxed text-[var(--portal-text)]">
                    {followup.notes || 'No notes recorded.'}
                  </p>
                </Card>

                {followup.outcome && (
                  <Card padding="sm" className="border-emerald-500/30 bg-emerald-500/5">
                    <span className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-bold block mb-1">
                      Recorded Outcome
                    </span>
                    <p className="whitespace-pre-wrap leading-relaxed text-[var(--portal-text)]">
                      {followup.outcome}
                    </p>
                  </Card>
                )}
              </div>

              {/* Audit Trail */}
              <Card padding="sm" surface="subtle">
                <h4 className="text-[10px] font-mono uppercase tracking-wider font-semibold text-[var(--portal-text-muted)] flex items-center gap-1.5 mb-3">
                  <History className="w-3.5 h-3.5" />
                  <span>Follow-up History</span>
                </h4>
                {auditHistory.length === 0 ? (
                  <p className="text-[11px] text-[var(--portal-text-muted)]">
                    Created on {formatFollowupDateTime(followup.createdAt)}. No subsequent audit
                    actions recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--portal-border)]">
                    {auditHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div>
                          <span className="font-mono text-[10px] font-bold uppercase text-[var(--portal-text)] mr-2">
                            {entry.action}
                          </span>
                          <span className="text-[var(--portal-text-secondary)]">
                            {entry.description}
                          </span>
                          <span className="block text-[10px] text-[var(--portal-text-muted)] mt-0.5">
                            By {entry.actorName}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--portal-text-muted)] shrink-0 tabular-nums">
                          {formatFollowupDateTime(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </Modal>

      {showEditModal && followup && (
        <FollowupFormModal
          mode="edit"
          initialFollowup={followup}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            setShowEditModal(false);
            loadDetail();
            onUpdated();
          }}
        />
      )}
    </>
  );
}
