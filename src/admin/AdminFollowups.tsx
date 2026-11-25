import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import {
  Plus,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  MetricCard,
  NoticeBanner,
  SearchInput,
  Select,
  SkeletonTable,
  Tabs,
  cn,
} from '../components/portal-ui';
import {
  AdminUserOption,
  CATEGORY_LABELS,
  FOLLOWUP_TYPE_LABELS,
  FollowupCategory,
  FollowupMetrics,
  FollowupPriority,
  FollowupView,
  HydratedFollowup,
  PRIORITY_LABELS,
  PrimaryRecordType,
  RECORD_TYPE_LABELS,
  STATUS_LABELS,
  formatFollowupDateTime,
  getPriorityBadgeClass,
  getStatusBadgeClass,
} from './components/followupUtils';
import { FollowupFormModal } from './components/FollowupFormModal';
import { FollowupDetailModal } from './components/FollowupDetailModal';

const VIEW_TABS: { id: FollowupView; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
];

export function AdminFollowups() {
  const { token } = usePortalAuth();
  const { navigate, getSearchParam } = useRouter();

  // Dashboard state
  const [followups, setFollowups] = useState<HydratedFollowup[]>([]);
  const [metrics, setMetrics] = useState<FollowupMetrics | null>(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Admin list for assignee filter
  const [admins, setAdmins] = useState<AdminUserOption[]>([]);

  // Active view & filters
  const [activeView, setActiveView] = useState<FollowupView>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [assignedToFilter, setAssignedToFilter] = useState<string>('all');
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // Modals & action notices
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedFollowupId, setSelectedFollowupId] = useState<string | null>(null);
  const [selectedInitialAction, setSelectedInitialAction] = useState<'view' | 'complete'>('view');
  const [isScanningReminders, setIsScanningReminders] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Deep-link ?followupId=...
  const deepLinkedFollowupId = getSearchParam('followupId');
  useEffect(() => {
    if (deepLinkedFollowupId) {
      setSelectedInitialAction('view');
      setSelectedFollowupId(deepLinkedFollowupId);
    }
  }, [deepLinkedFollowupId]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load active administrators once
  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/portal/admin/followups/administrators', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.administrators)) {
          setAdmins(json.administrators);
        }
      })
      .catch((err) => console.warn('Notice loading follow-up administrators:', err));
    return () => {
      active = false;
    };
  }, [token]);

  const loadFollowups = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setApiError(null);

      const params = new URLSearchParams();
      params.set('view', activeView);
      params.set('page', String(page));
      params.set('limit', '20');
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (priorityFilter !== 'all') params.set('priority', priorityFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (assignedToFilter !== 'all') params.set('assignedTo', assignedToFilter);
      if (recordTypeFilter !== 'all') params.set('recordType', recordTypeFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (debouncedSearch) params.set('search', debouncedSearch);

      const res = await fetch(`/api/portal/admin/followups?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to load follow-ups (HTTP ${res.status}).`);
      }

      setFollowups(json.followups || []);
      if (json.metrics) setMetrics(json.metrics);
      if (json.pagination) setPagination(json.pagination);
    } catch (err: any) {
      setApiError(err.message || 'Unable to connect to the Follow-ups service.');
    } finally {
      setIsLoading(false);
    }
  }, [
    token,
    activeView,
    page,
    categoryFilter,
    priorityFilter,
    statusFilter,
    assignedToFilter,
    recordTypeFilter,
    dateFrom,
    dateTo,
    debouncedSearch,
  ]);

  useEffect(() => {
    loadFollowups();
  }, [loadFollowups]);

  const handleScanReminders = async () => {
    if (!token || isScanningReminders) return;
    try {
      setIsScanningReminders(true);
      setActionNotice(null);
      const res = await fetch('/api/portal/admin/followups/scan-reminders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Reminder scan failed.');
      }
      const createdAutomations = Number(json.automatedCreated || 0);
      const alertsSent = Number(json.remindersSent || 0) + Number(json.overdueAlertsSent || 0);

      setActionNotice({
        type: 'success',
        message:
          createdAutomations > 0 || alertsSent > 0
            ? `Reminder scan complete: ${createdAutomations} new automated follow-up(s) created, ${alertsSent} notification alert(s) dispatched.`
            : 'Reminder & automation scan complete: all follow-ups and automated checks are already up to date.',
      });
      await loadFollowups();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        message: err.message || 'Error scanning reminders and automations.',
      });
    } finally {
      setIsScanningReminders(false);
    }
  };

  const hasActiveFilters =
    activeView !== 'all' ||
    categoryFilter !== 'all' ||
    priorityFilter !== 'all' ||
    statusFilter !== 'all' ||
    assignedToFilter !== 'all' ||
    recordTypeFilter !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(debouncedSearch);

  const handleClearFilters = () => {
    setActiveView('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
    setStatusFilter('all');
    setAssignedToFilter('all');
    setRecordTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const renderMetricTile = (
    label: string,
    state: FollowupMetrics['dueToday'] | undefined,
    targetView: FollowupView,
    tone: 'warning' | 'danger' | 'info' | 'success',
    sublabel: string
  ) => {
    const isError = state?.status === 'error';
    const isSelected = activeView === targetView;
    const valueNode =
      isLoading && !metrics ? (
        '—'
      ) : isError ? (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Unavailable: {state?.error || 'Query error'}</span>
        </span>
      ) : (
        state?.count ?? 0
      );

    return (
      <MetricCard
        label={label}
        value={valueNode}
        tone={isError ? 'danger' : tone}
        hint={sublabel}
        onClick={() => {
          setActiveView(targetView);
          setPage(1);
        }}
        className={cn(isSelected && 'border-[var(--portal-accent)] ring-1 ring-[var(--portal-accent-soft)]')}
      />
    );
  };

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[var(--portal-text-secondary)]">
          Unified operational queue across CRM leads, client accounts, projects, invoices, managed services, and affiliate partners (SAST / UTC+02:00).
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleScanReminders}
            isLoading={isScanningReminders}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Check Reminders
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreateModal(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New Follow-up
          </Button>
        </div>
      </div>

      {/* Action Feedback Notice */}
      {actionNotice && (
        <NoticeBanner
          tone={actionNotice.type === 'success' ? 'success' : 'danger'}
          message={actionNotice.message}
          onDismiss={() => setActionNotice(null)}
        />
      )}

      {/* 4 Live Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {renderMetricTile(
          'Due Today',
          metrics?.dueToday,
          'today',
          'warning',
          'Pending / In Progress today'
        )}
        {renderMetricTile(
          'Overdue',
          metrics?.overdue,
          'overdue',
          'danger',
          'Past scheduled deadline'
        )}
        {renderMetricTile(
          'Upcoming',
          metrics?.upcoming,
          'upcoming',
          'info',
          'Scheduled after today'
        )}
        {renderMetricTile(
          'Completed This Month',
          metrics?.completedThisMonth,
          'completed',
          'success',
          'Current SAST calendar month'
        )}
      </div>

      {/* View Tabs + Combined Filters Card */}
      <Card padding="sm" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--portal-border)]">
          <Tabs
            variant="segmented"
            ariaLabel="Follow-up queue views"
            value={activeView}
            onChange={(val) => {
              setActiveView(val);
              setPage(1);
            }}
            items={VIEW_TABS}
          />

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              Clear all filters
            </Button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          <div className="sm:col-span-2 xl:col-span-2">
            <SearchInput
              value={searchInput}
              onChange={(val) => setSearchInput(val)}
              placeholder="Search title, client, lead, invoice #, domain..."
            />
          </div>

          <Select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Categories</option>
            {(Object.keys(CATEGORY_LABELS) as FollowupCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Priorities</option>
            {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="overdue">Overdue</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>

          <Select
            aria-label="Filter by assigned administrator"
            value={assignedToFilter}
            onChange={(e) => {
              setAssignedToFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {admins.map((adm) => (
              <option key={adm.id} value={adm.id}>
                {adm.fullName}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by related record type"
            value={recordTypeFilter}
            onChange={(e) => {
              setRecordTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Record Types</option>
            {(Object.keys(RECORD_TYPE_LABELS) as PrimaryRecordType[]).map((rt) => (
              <option key={rt} value={rt}>
                {RECORD_TYPE_LABELS[rt]}
              </option>
            ))}
          </Select>
        </div>

        {/* Date Range Filter Row */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)] flex items-center gap-1.5">
            <Filter className="w-3 h-3" />
            <span>Due Date Range (SAST):</span>
          </span>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label="Date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-auto min-h-[34px] py-1.5"
            />
            <span className="text-[var(--portal-text-muted)]">to</span>
            <Input
              type="date"
              aria-label="Date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="w-auto min-h-[34px] py-1.5"
            />
          </div>
        </div>
      </Card>

      {/* API Error Banner */}
      {apiError && (
        <ErrorBanner
          title="Failed to retrieve follow-ups from database"
          message={apiError}
          onRetry={loadFollowups}
        />
      )}

      {/* Main Follow-ups List */}
      {isLoading ? (
        <SkeletonTable rows={6} columns={8} />
      ) : !apiError && followups.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<CalendarClock className="w-5 h-5" />}
            title={
              hasActiveFilters
                ? 'No follow-ups match the selected filters'
                : 'No follow-ups scheduled yet'
            }
            description={
              hasActiveFilters
                ? 'Try clearing or widening your search, category, status, or date filters.'
                : 'Schedule your first follow-up or run a reminder scan to generate automated alerts for overdue invoices, upcoming renewals, or pending partner reviews.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                  Clear Filters
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setShowCreateModal(true)}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Schedule Follow-up
                </Button>
              )
            }
          />
        </Card>
      ) : !apiError ? (
        <Card padding="none" className="overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                  <th className="py-3 px-4">Follow-up / Notes</th>
                  <th className="py-3 px-4">Category &amp; Type</th>
                  <th className="py-3 px-4">Related Record</th>
                  <th className="py-3 px-4">Due (SAST)</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assigned Admin</th>
                  <th className="py-3 px-4">Updated / Completed</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--portal-border)]">
                {followups.map((fol) => {
                  const isClosed = fol.status === 'completed' || fol.status === 'cancelled';
                  const isUrgent = fol.priority === 'urgent' && !isClosed;
                  return (
                    <tr
                      key={fol.id}
                      onClick={() => {
                        setSelectedInitialAction('view');
                        setSelectedFollowupId(fol.id);
                      }}
                      className={cn(
                        'cursor-pointer transition-colors',
                        fol.isOverdue
                          ? 'bg-rose-500/5 hover:bg-rose-500/10'
                          : isUrgent
                          ? 'bg-amber-500/5 hover:bg-amber-500/10'
                          : 'hover:bg-[var(--portal-surface-hover)]/45'
                      )}
                    >
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[var(--portal-text)]">{fol.title}</span>
                          {fol.source === 'automation' && (
                            <Badge tone="accent" size="sm">
                              <Sparkles className="w-2.5 h-2.5" />
                              <span>Auto</span>
                            </Badge>
                          )}
                        </div>
                        {fol.notes && (
                          <p className="text-[11px] text-[var(--portal-text-secondary)] line-clamp-1 mt-0.5">
                            {fol.notes}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-[var(--portal-text)]">
                          {CATEGORY_LABELS[fol.category]}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                          {FOLLOWUP_TYPE_LABELS[fol.followupType]}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[220px]" onClick={(e) => e.stopPropagation()}>
                        <div className="text-[10px] font-mono uppercase text-[var(--portal-text-muted)]">
                          {RECORD_TYPE_LABELS[fol.recordType]}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(fol.navigationPath)}
                          className="font-semibold text-left text-[var(--portal-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer max-w-full"
                        >
                          <span className="truncate">{fol.recordReference}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </button>
                        <div className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                          {fol.contactOrBusinessName}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums">
                        <div
                          className={
                            fol.isOverdue
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'font-medium text-[var(--portal-text)]'
                          }
                        >
                          {formatFollowupDateTime(fol.scheduledAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md border text-[11px] font-mono font-medium uppercase',
                            getPriorityBadgeClass(fol.priority)
                          )}
                        >
                          {PRIORITY_LABELS[fol.priority]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md border text-[11px] font-mono font-medium uppercase',
                            getStatusBadgeClass(fol.status, fol.isOverdue)
                          )}
                        >
                          {STATUS_LABELS[fol.displayStatus]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            fol.assignedAdmin
                              ? 'font-medium text-[var(--portal-text)]'
                              : 'text-[var(--portal-text-muted)] italic'
                          }
                        >
                          {fol.assignedAdmin?.fullName || 'Unassigned'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-[var(--portal-text-muted)]">
                        {fol.completedAt
                          ? `Done ${formatFollowupDateTime(fol.completedAt)}`
                          : formatFollowupDateTime(fol.updatedAt)}
                      </td>

                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {!isClosed && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setSelectedInitialAction('complete');
                                setSelectedFollowupId(fol.id);
                              }}
                              leftIcon={<CheckCircle2 className="w-3 h-3" />}
                            >
                              Complete
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSelectedInitialAction('view');
                              setSelectedFollowupId(fol.id);
                            }}
                          >
                            Manage
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Card List */}
          <div className="lg:hidden divide-y divide-[var(--portal-border)]">
            {followups.map((fol) => {
              const isClosed = fol.status === 'completed' || fol.status === 'cancelled';
              return (
                <div
                  key={fol.id}
                  onClick={() => {
                    setSelectedInitialAction('view');
                    setSelectedFollowupId(fol.id);
                  }}
                  className={cn(
                    'p-4 flex flex-col gap-2.5 cursor-pointer transition-colors',
                    fol.isOverdue
                      ? 'bg-rose-500/5 hover:bg-rose-500/10'
                      : 'hover:bg-[var(--portal-surface-hover)]/40'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--portal-text)]">
                          {fol.title}
                        </span>
                        {fol.source === 'automation' && <Badge tone="accent">Auto</Badge>}
                      </div>
                      <div className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                        {CATEGORY_LABELS[fol.category]} · {FOLLOWUP_TYPE_LABELS[fol.followupType]}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md border text-[11px] font-mono font-medium uppercase shrink-0',
                        getStatusBadgeClass(fol.status, fol.isOverdue)
                      )}
                    >
                      {STATUS_LABELS[fol.displayStatus]}
                    </span>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => navigate(fol.navigationPath)}
                      className="font-medium text-[var(--portal-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        {RECORD_TYPE_LABELS[fol.recordType]}: {fol.recordReference}
                      </span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </button>
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        fol.isOverdue
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : 'text-[var(--portal-text-secondary)]'
                      )}
                    >
                      {formatFollowupDateTime(fol.scheduledAt)}
                    </span>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-[var(--portal-text-muted)]">
                      {fol.assignedAdmin?.fullName || 'Unassigned'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {!isClosed && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSelectedInitialAction('complete');
                            setSelectedFollowupId(fol.id);
                          }}
                          leftIcon={<CheckCircle2 className="w-3 h-3" />}
                        >
                          Complete
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedInitialAction('view');
                          setSelectedFollowupId(fol.id);
                        }}
                      >
                        Manage
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Footer */}
          {pagination.total > 0 && (
            <div className="px-4 py-3 border-t border-[var(--portal-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-mono text-[11px] text-[var(--portal-text-muted)]">
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
                >
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {/* Create Modal */}
      {showCreateModal && (
        <FollowupFormModal
          mode="create"
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            setActionNotice({ type: 'success', message: 'Follow-up scheduled successfully.' });
            loadFollowups();
          }}
        />
      )}

      {/* Detail & Actions Modal */}
      {selectedFollowupId && (
        <FollowupDetailModal
          followupId={selectedFollowupId}
          initialAction={selectedInitialAction}
          onClose={() => setSelectedFollowupId(null)}
          onUpdated={() => {
            loadFollowups();
          }}
        />
      )}
    </div>
  );
}
