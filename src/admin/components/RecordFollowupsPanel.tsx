import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  CalendarClock,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  FOLLOWUP_TYPE_LABELS,
  FollowupCategory,
  HydratedFollowup,
  PRIORITY_LABELS,
  PrimaryRecordType,
  STATUS_LABELS,
  formatFollowupDateTime,
  getPriorityBadgeClass,
  getStatusBadgeClass,
} from './followupUtils';
import { FollowupFormModal } from './FollowupFormModal';
import { FollowupDetailModal } from './FollowupDetailModal';

interface RecordFollowupsPanelProps {
  recordType: PrimaryRecordType;
  recordId: string;
  recordLabel: string;
  defaultCategory: FollowupCategory;
  title?: string;
  onChanged?: () => void;
}

export function RecordFollowupsPanel({
  recordType,
  recordId,
  recordLabel,
  defaultCategory,
  title,
  onChanged,
}: RecordFollowupsPanelProps) {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [followups, setFollowups] = useState<HydratedFollowup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [selectedInitialAction, setSelectedInitialAction] = useState<'view' | 'complete'>('view');

  const queryParamKey: Record<PrimaryRecordType, string> = {
    lead: 'leadId',
    client: 'clientId',
    project: 'projectId',
    invoice: 'invoiceId',
    management_service: 'managementServiceId',
    affiliate: 'affiliateId',
  };

  const loadRecordFollowups = useCallback(async () => {
    if (!token || !recordId) return;
    try {
      setIsLoading(true);
      setError(null);
      const params = new URLSearchParams({
        [queryParamKey[recordType]]: recordId,
        limit: '50',
      });
      const res = await fetch(`/api/portal/admin/followups?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to load follow-ups.');
      }
      setFollowups(json.followups || []);
    } catch (err: any) {
      setError(err.message || 'Unable to fetch follow-ups for this record.');
    } finally {
      setIsLoading(false);
    }
  }, [token, recordType, recordId]);

  useEffect(() => {
    loadRecordFollowups();
  }, [loadRecordFollowups]);

  const handleMutation = () => {
    loadRecordFollowups();
    if (onChanged) onChanged();
  };

  const activeCount = followups.filter((f) => f.status === 'pending' || f.status === 'in_progress').length;
  const overdueCount = followups.filter((f) => f.isOverdue).length;

  const surface = isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-blue-500" />
            <span>{title || `Follow-ups & Reminders (${followups.length})`}</span>
          </h4>
          <p className="text-[11px] opacity-65 mt-0.5">
            {activeCount} active{overdueCount > 0 ? ` · ${overdueCount} overdue` : ''} · Linked to {recordLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Schedule Follow-up</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className={`p-8 rounded-2xl border text-center text-xs opacity-60 ${surface}`}>
          <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" />
          Loading follow-ups...
        </div>
      ) : followups.length === 0 ? (
        <div className={`p-8 rounded-2xl border text-center text-xs opacity-65 ${surface}`}>
          No follow-ups scheduled for this record yet. Click &ldquo;Schedule Follow-up&rdquo; to create one.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {followups.map((fol) => {
            const isClosed = fol.status === 'completed' || fol.status === 'cancelled';
            return (
              <div
                key={fol.id}
                onClick={() => {
                  setSelectedInitialAction('view');
                  setSelectedDetailId(fol.id);
                }}
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors ${
                  fol.isOverdue
                    ? 'border-red-500/40 bg-red-500/5 hover:bg-red-500/10'
                    : isClosed
                    ? `${surface} opacity-70`
                    : `${surface} hover:border-blue-500/40`
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs">{fol.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[9px] font-mono font-bold uppercase ${getStatusBadgeClass(
                        fol.status,
                        fol.isOverdue
                      )}`}
                    >
                      {STATUS_LABELS[fol.displayStatus]}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[9px] font-mono font-bold uppercase ${getPriorityBadgeClass(
                        fol.priority
                      )}`}
                    >
                      {PRIORITY_LABELS[fol.priority]}
                    </span>
                    {fol.source === 'automation' && (
                      <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400 inline-flex items-center gap-0.5">
                        <Sparkles className="w-3 h-3" />
                        Auto
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-70 font-mono">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatFollowupDateTime(fol.scheduledAt)} SAST
                    </span>
                    <span>{CATEGORY_LABELS[fol.category]}</span>
                    <span>{FOLLOWUP_TYPE_LABELS[fol.followupType]}</span>
                    {fol.assignedAdmin && <span>Owner: {fol.assignedAdmin.fullName}</span>}
                  </div>

                  {fol.notes && <p className="text-xs opacity-80 line-clamp-2">{fol.notes}</p>}
                  {fol.outcome && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Outcome: {fol.outcome}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {!isClosed && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedInitialAction('complete');
                        setSelectedDetailId(fol.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Complete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInitialAction('view');
                      setSelectedDetailId(fol.id);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-inherit text-[11px] font-semibold hover:bg-zinc-500/10 cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showCreateModal && (
        <FollowupFormModal
          mode="create"
          lockedRecord={{
            recordType,
            recordId,
            recordLabel,
            defaultCategory,
          }}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            handleMutation();
          }}
        />
      )}

      {selectedDetailId && (
        <FollowupDetailModal
          followupId={selectedDetailId}
          initialAction={selectedInitialAction}
          onClose={() => setSelectedDetailId(null)}
          onUpdated={handleMutation}
        />
      )}
    </div>
  );
}
