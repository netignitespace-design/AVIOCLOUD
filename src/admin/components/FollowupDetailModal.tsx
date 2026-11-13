import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import {
  X,
  Loader2,
  AlertCircle,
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
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [followup, setFollowup] = useState<HydratedFollowup | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditEntry[]>([]);
  const [admins, setAdmins] = useState<AdminUserOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  // Active sub-workflow panel
  const [activePanel, setActivePanel] = useState<'none' | 'reschedule' | 'complete' | 'cancel'>(
    initialAction === 'complete'
      ? 'complete'
      : initialAction === 'reschedule'
      ? 'reschedule'
      : 'none'
  );
  const [showEditModal, setShowEditModal] = useState(false);

  // Reschedule fields
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');

  // Complete fields
  const [outcome, setOutcome] = useState('');
  const [createNext, setCreateNext] = useState(false);
  const [nextTitle, setNextTitle] = useState('');
  const [nextType, setNextType] = useState<FollowupType>('call');
  const [nextPriority, setNextPriority] = useState<FollowupPriority>('normal');
  const [nextDate, setNextDate] = useState('');
  const [nextTime, setNextTime] = useState('09:00');
  const [nextNotes, setNextNotes] = useState('');

  // Cancel fields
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
      setActionNotice({ type: 'error', message: 'Please enter an outcome summary before completing.' });
      return;
    }
    if (createNext && (!nextTitle.trim() || !nextDate || !nextTime)) {
      setActionNotice({ type: 'error', message: 'Title, date, and time are required for the next follow-up.' });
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
      setActionNotice({ type: 'success', message: 'Follow-up cancelled cleanly (history preserved).' });
      setActivePanel('none');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: err.message || 'Unable to cancel follow-up.' });
    } finally {
      setIsMutating(false);
    }
  };

  const surface = isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]';
  const subSurface = isDark ? 'bg-[#0E0E13] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]';
  const inputCls = `w-full px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E2E8F0] text-[#18181B]'
  }`;

  const isClosed = followup?.status === 'completed' || followup?.status === 'cancelled';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className={`w-full max-w-3xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surface}`}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-inherit flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">
                Follow-up Detail
              </span>
              {followup && (
                <>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${getStatusBadgeClass(
                      followup.status,
                      followup.isOverdue
                    )}`}
                  >
                    {STATUS_LABELS[followup.displayStatus]}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${getPriorityBadgeClass(
                      followup.priority
                    )}`}
                  >
                    {PRIORITY_LABELS[followup.priority]}
                  </span>
                  {followup.source === 'automation' && (
                    <span className="px-2 py-0.5 rounded-md border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[10px] font-mono font-semibold inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Automated
                    </span>
                  )}
                </>
              )}
            </div>
            <h3 className="text-lg font-bold mt-1 truncate">
              {followup ? followup.title : 'Loading Follow-up...'}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 opacity-60">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="font-mono text-[11px]">Loading record & audit trail...</span>
            </div>
          ) : error || !followup ? (
            <div className="p-6 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error || 'Follow-up not found.'}</span>
            </div>
          ) : (
            <>
              {actionNotice && (
                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 ${
                    actionNotice.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                  }`}
                >
                  {actionNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{actionNotice.message}</span>
                </div>
              )}

              {/* Overdue Alert Banner */}
              {followup.isOverdue && (
                <div className="p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      This action is overdue (Scheduled for {formatFollowupDateTime(followup.scheduledAt)} SAST).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePanel('reschedule')}
                    className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Reschedule
                  </button>
                </div>
              )}

              {/* Action Toolbar */}
              {!isClosed && (
                <div className={`p-3 rounded-xl border flex flex-wrap items-center gap-2 ${subSurface}`}>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setShowEditModal(true)}
                    className="px-3 py-1.5 rounded-lg border border-inherit hover:bg-zinc-500/10 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setActivePanel(activePanel === 'reschedule' ? 'none' : 'reschedule')}
                    className="px-3 py-1.5 rounded-lg border border-inherit hover:bg-zinc-500/10 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Reschedule</span>
                  </button>

                  {followup.status === 'pending' && (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => handlePatch({ status: 'in_progress' }, 'Follow-up marked In Progress.')}
                      className="px-3 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Mark In Progress</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setActivePanel(activePanel === 'complete' ? 'none' : 'complete')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>

                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setActivePanel(activePanel === 'cancel' ? 'none' : 'cancel')}
                    className="px-3 py-1.5 rounded-lg border border-zinc-500/30 text-zinc-500 hover:bg-zinc-500/10 font-semibold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Cancel Follow-up</span>
                  </button>
                </div>
              )}

              {/* Quick Inline Ownership & Priority Controls */}
              {!isClosed && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <label className="text-[10px] font-mono uppercase opacity-60 flex items-center gap-1 mb-1">
                      <UserCheck className="w-3 h-3" />
                      <span>Reassign Administrator</span>
                    </label>
                    <select
                      disabled={isMutating}
                      value={followup.assignedTo || ''}
                      onChange={(e) =>
                        handlePatch(
                          { assignedTo: e.target.value || null },
                          'Follow-up ownership updated.'
                        )
                      }
                      className={inputCls}
                    >
                      <option value="">Unassigned</option>
                      {admins.map((adm) => (
                        <option key={adm.id} value={adm.id}>
                          {adm.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={`p-3 rounded-xl border ${subSurface}`}>
                    <label className="text-[10px] font-mono uppercase opacity-60 flex items-center gap-1 mb-1">
                      <Flag className="w-3 h-3" />
                      <span>Change Priority</span>
                    </label>
                    <select
                      disabled={isMutating}
                      value={followup.priority}
                      onChange={(e) =>
                        handlePatch({ priority: e.target.value }, 'Follow-up priority updated.')
                      }
                      className={inputCls}
                    >
                      {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Reschedule Panel */}
              {activePanel === 'reschedule' && !isClosed && (
                <form
                  onSubmit={handleRescheduleSubmit}
                  className={`p-4 rounded-xl border border-blue-500/30 bg-blue-500/5 space-y-3`}
                >
                  <h4 className="font-bold text-xs flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-blue-500" />
                    <span>Reschedule Follow-up (Africa/Johannesburg)</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">New Due Date *</label>
                      <input
                        type="date"
                        required
                        value={reschedDate}
                        onChange={(e) => setReschedDate(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">New Due Time *</label>
                      <input
                        type="time"
                        required
                        value={reschedTime}
                        onChange={(e) => setReschedTime(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePanel('none')}
                      className="px-3 py-1.5 rounded-lg border border-inherit text-xs cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      {isMutating ? 'Saving...' : 'Confirm Reschedule'}
                    </button>
                  </div>
                </form>
              )}

              {/* Complete + Optional Next Follow-up Panel */}
              {activePanel === 'complete' && !isClosed && (
                <form
                  onSubmit={handleCompleteSubmit}
                  className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3"
                >
                  <h4 className="font-bold text-xs flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Complete Follow-up &amp; Record Outcome</span>
                  </h4>

                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-70 mb-1">
                      Outcome / Result Summary *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={outcome}
                      onChange={(e) => setOutcome(e.target.value)}
                      placeholder="Summarize call/email result, client feedback, or decision reached..."
                      className={inputCls}
                    />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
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
                    <div className={`p-3 rounded-xl border space-y-3 ${subSurface}`}>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                            Next Follow-up Title *
                          </label>
                          <input
                            type="text"
                            required={createNext}
                            value={nextTitle}
                            onChange={(e) => setNextTitle(e.target.value)}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Type</label>
                          <select
                            value={nextType}
                            onChange={(e) => setNextType(e.target.value as FollowupType)}
                            className={inputCls}
                          >
                            {(Object.keys(FOLLOWUP_TYPE_LABELS) as FollowupType[]).map((ft) => (
                              <option key={ft} value={ft}>
                                {FOLLOWUP_TYPE_LABELS[ft]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Due Date *</label>
                          <input
                            type="date"
                            required={createNext}
                            value={nextDate}
                            onChange={(e) => setNextDate(e.target.value)}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Due Time *</label>
                          <input
                            type="time"
                            required={createNext}
                            value={nextTime}
                            onChange={(e) => setNextTime(e.target.value)}
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Priority</label>
                          <select
                            value={nextPriority}
                            onChange={(e) => setNextPriority(e.target.value as FollowupPriority)}
                            className={inputCls}
                          >
                            {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                              <option key={p} value={p}>
                                {PRIORITY_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">Next Follow-up Notes</label>
                        <input
                          type="text"
                          value={nextNotes}
                          onChange={(e) => setNextNotes(e.target.value)}
                          placeholder="Optional context for next action..."
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePanel('none')}
                      className="px-3 py-1.5 rounded-lg border border-inherit text-xs cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      {isMutating ? 'Completing...' : 'Complete Follow-up'}
                    </button>
                  </div>
                </form>
              )}

              {/* Cancel Panel */}
              {activePanel === 'cancel' && !isClosed && (
                <form
                  onSubmit={handleCancelSubmit}
                  className="p-4 rounded-xl border border-zinc-500/30 bg-zinc-500/5 space-y-3"
                >
                  <h4 className="font-bold text-xs">Cancel Follow-up (Record Preserved for Audit)</h4>
                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                      Reason (Optional)
                    </label>
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="e.g. Client resolved via email prior to call"
                      className={inputCls}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePanel('none')}
                      className="px-3 py-1.5 rounded-lg border border-inherit text-xs cursor-pointer"
                    >
                      Keep Open
                    </button>
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-4 py-1.5 rounded-lg bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 font-bold cursor-pointer"
                    >
                      {isMutating ? 'Cancelling...' : 'Confirm Cancellation'}
                    </button>
                  </div>
                </form>
              )}

              {/* Details Metadata Grid */}
              <div className={`p-4 rounded-xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 ${subSurface}`}>
                <div>
                  <span className="text-[10px] font-mono uppercase opacity-60 block">Linked Record</span>
                  <div className="font-bold mt-0.5">{followup.recordReference}</div>
                  <div className="text-[11px] opacity-75">{followup.contactOrBusinessName}</div>
                  <div className="text-[10px] font-mono opacity-60 mt-0.5">
                    {RECORD_TYPE_LABELS[followup.recordType]}
                    {followup.recordSecondaryInfo ? ` · ${followup.recordSecondaryInfo}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(followup.navigationPath);
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Open Linked Record</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase opacity-60 block">Schedule &amp; Classification</span>
                  <div className="mt-0.5 space-y-1">
                    <div>
                      <span className="opacity-60">Due: </span>
                      <span className="font-mono font-bold">{formatFollowupDateTime(followup.scheduledAt)} SAST</span>
                    </div>
                    <div>
                      <span className="opacity-60">Category: </span>
                      <span className="font-semibold">{CATEGORY_LABELS[followup.category]}</span>
                    </div>
                    <div>
                      <span className="opacity-60">Type: </span>
                      <span className="font-semibold">{FOLLOWUP_TYPE_LABELS[followup.followupType]}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase opacity-60 block">Ownership &amp; Lifecycle</span>
                  <div className="mt-0.5 space-y-1">
                    <div>
                      <span className="opacity-60">Assigned: </span>
                      <span className="font-semibold">{followup.assignedAdmin?.fullName || 'Unassigned'}</span>
                    </div>
                    <div>
                      <span className="opacity-60">Created by: </span>
                      <span>{followup.createdByAdmin?.fullName || (followup.source === 'automation' ? 'AVIO Automation' : 'Admin')}</span>
                    </div>
                    {followup.completedAt && (
                      <div>
                        <span className="opacity-60">Completed: </span>
                        <span className="font-mono">{formatFollowupDateTime(followup.completedAt)}</span>
                        {followup.completedByAdmin ? ` (${followup.completedByAdmin.fullName})` : ''}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Description & Outcome */}
              <div className="space-y-3">
                <div className={`p-4 rounded-xl border ${subSurface}`}>
                  <span className="text-[10px] font-mono uppercase opacity-60 block mb-1">
                    Description / Notes
                  </span>
                  <p className="whitespace-pre-wrap leading-relaxed opacity-90">
                    {followup.notes || 'No notes recorded.'}
                  </p>
                </div>

                {followup.outcome && (
                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5">
                    <span className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400 font-bold block mb-1">
                      Recorded Outcome
                    </span>
                    <p className="whitespace-pre-wrap leading-relaxed">{followup.outcome}</p>
                  </div>
                )}
              </div>

              {/* Audit Trail */}
              <div className={`p-4 rounded-xl border ${subSurface}`}>
                <h4 className="text-[10px] font-mono uppercase tracking-wider font-bold opacity-70 flex items-center gap-1.5 mb-3">
                  <History className="w-3.5 h-3.5" />
                  <span>Follow-up History (audit_logs)</span>
                </h4>
                {auditHistory.length === 0 ? (
                  <p className="text-[11px] opacity-60">
                    Created on {formatFollowupDateTime(followup.createdAt)}. No subsequent audit actions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {auditHistory.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-inherit last:border-b-0 last:pb-0"
                      >
                        <div>
                          <span className="font-mono text-[10px] font-bold uppercase opacity-75 mr-2">
                            {entry.action}
                          </span>
                          <span>{entry.description}</span>
                          <span className="block text-[10px] opacity-60 mt-0.5">By {entry.actorName}</span>
                        </div>
                        <span className="font-mono text-[10px] opacity-60 shrink-0">
                          {formatFollowupDateTime(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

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
    </div>
  );
}
