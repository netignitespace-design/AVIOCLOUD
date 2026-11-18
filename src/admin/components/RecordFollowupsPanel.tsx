import React, { useState, useEffect, useCallback, useRef } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import {
  CalendarClock,
  Plus,
  Loader2,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Badge,
  cn,
} from '../../components/portal-ui';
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

  const [followups, setFollowups] = useState<HydratedFollowup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [selectedInitialAction, setSelectedInitialAction] = useState<'view' | 'complete'>('view');
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const queryParamKey: Record<PrimaryRecordType, string> = {
    lead: 'leadId',
    client: 'clientId',
    project: 'projectId',
    invoice: 'invoiceId',
    management_service: 'managementServiceId',
    affiliate: 'affiliateId',
  };

  const loadRecordFollowups = useCallback(async () => {
    const cleanRecordId = typeof recordId === 'string' ? recordId.trim() : '';
    if (!token || !cleanRecordId) {
      setIsLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestSeqRef.current;

    try {
      setIsLoading(true);
      setError(null);
      const paramKey = queryParamKey[recordType] || 'leadId';
      const params = new URLSearchParams({
        [paramKey]: cleanRecordId,
        limit: '50',
      });
      const res = await fetch(`/api/portal/admin/followups?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (controller.signal.aborted || reqId !== requestSeqRef.current) return;
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to load follow-ups.');
      }
      setFollowups(Array.isArray(json.followups) ? json.followups : []);
    } catch (err: any) {
      if (
        err?.name === 'AbortError' ||
        controller.signal.aborted ||
        reqId !== requestSeqRef.current
      ) {
        return;
      }
      setError(err?.message || 'Unable to fetch follow-ups for this record.');
    } finally {
      if (reqId === requestSeqRef.current && !controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [token, recordType, recordId]);

  useEffect(() => {
    loadRecordFollowups();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadRecordFollowups]);

  const handleMutation = () => {
    loadRecordFollowups();
    if (onChanged) onChanged();
  };

  const activeCount = followups.filter(
    (f) => f.status === 'pending' || f.status === 'in_progress'
  ).length;
  const overdueCount = followups.filter((f) => f.isOverdue).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-[var(--portal-text)] flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[var(--portal-text-muted)]" />
            <span>{title || `Follow-ups & Reminders (${followups.length})`}</span>
          </h4>
          <p className="text-[11px] text-[var(--portal-text-secondary)] mt-0.5">
            {activeCount} active{overdueCount > 0 ? ` · ${overdueCount} overdue` : ''} · Linked to{' '}
            {recordLabel}
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setShowCreateModal(true)}
        >
          Schedule Follow-up
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadRecordFollowups} />}

      {isLoading ? (
        <Card padding="lg" className="text-center text-xs text-[var(--portal-text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" />
          Loading follow-ups...
        </Card>
      ) : followups.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<CalendarClock className="w-5 h-5" />}
            title={
              error
                ? 'Follow-ups are currently unavailable'
                : 'No follow-ups scheduled for this record yet'
            }
            description={
              error ? undefined : 'Click Schedule Follow-up to add a reminder or client action.'
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {followups.map((fol, idx) => {
            if (!fol) return null;
            const isClosed = fol.status === 'completed' || fol.status === 'cancelled';
            const statusLabel =
              STATUS_LABELS[fol.displayStatus] ||
              STATUS_LABELS[fol.status] ||
              fol.displayStatus ||
              fol.status ||
              'Pending';
            const priorityLabel = PRIORITY_LABELS[fol.priority] || fol.priority || 'Normal';
            const categoryLabel = CATEGORY_LABELS[fol.category] || fol.category || 'Sales';
            const typeLabel =
              FOLLOWUP_TYPE_LABELS[fol.followupType] || fol.followupType || 'Task';
            return (
              <div
                key={fol.id || idx}
                onClick={() => {
                  if (!fol.id) return;
                  setSelectedInitialAction('view');
                  setSelectedDetailId(fol.id);
                }}
                className={cn(
                  'p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors',
                  fol.isOverdue
                    ? 'border-rose-500/35 bg-rose-500/5 hover:bg-rose-500/10'
                    : isClosed
                    ? 'border-[var(--portal-border)] bg-[var(--portal-surface)] opacity-70 hover:border-[var(--portal-border-strong)]'
                    : 'border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)]'
                )}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs text-[var(--portal-text)]">
                      {fol.title || 'Follow-up Reminder'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase ${getStatusBadgeClass(
                        fol.status,
                        Boolean(fol.isOverdue)
                      )}`}
                    >
                      {statusLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase ${getPriorityBadgeClass(
                        fol.priority
                      )}`}
                    >
                      {priorityLabel}
                    </span>
                    {fol.source === 'automation' && (
                      <Badge tone="neutral" size="sm">
                        <Sparkles className="w-3 h-3" />
                        <span>Auto</span>
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--portal-text-secondary)] font-mono">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatFollowupDateTime(fol.scheduledAt)} SAST
                    </span>
                    <span>{categoryLabel}</span>
                    <span>{typeLabel}</span>
                    {fol.assignedAdmin?.fullName && (
                      <span>Owner: {fol.assignedAdmin.fullName}</span>
                    )}
                  </div>

                  {fol.notes && (
                    <p className="text-xs text-[var(--portal-text-secondary)] line-clamp-2">
                      {fol.notes}
                    </p>
                  )}
                  {fol.outcome && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Outcome: {fol.outcome}
                    </p>
                  )}
                </div>

                <div
                  className="flex items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isClosed && (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<CheckCircle2 className="w-3 h-3" />}
                      onClick={() => {
                        setSelectedInitialAction('complete');
                        setSelectedDetailId(fol.id);
                      }}
                    >
                      Complete
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedInitialAction('view');
                      setSelectedDetailId(fol.id);
                    }}
                  >
                    Manage
                  </Button>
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
