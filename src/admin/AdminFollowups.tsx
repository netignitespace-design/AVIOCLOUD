import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import {
  Clock,
  Plus,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Loader2,
  Search,
  Filter,
  RefreshCw,
  ExternalLink,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  CalendarClock,
  AlertTriangle,
  X,
} from 'lucide-react';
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

const VIEW_TABS: { key: FollowupView; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
];

export function AdminFollowups() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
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
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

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

  const cardSurface = isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]';
  const inputCls = `px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark ? 'bg-[#111116] border-[#27272A] text-[#F1F4F8]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#18181B]'
  }`;

  const renderMetricCard = (
    label: string,
    state: FollowupMetrics['dueToday'] | undefined,
    targetView: FollowupView,
    accentClass: string,
    sublabel: string
  ) => {
    const isError = state?.status === 'error';
    const isSelected = activeView === targetView;
    return (
      <button
        type="button"
        onClick={() => {
          setActiveView(targetView);
          setPage(1);
        }}
        className={`text-left p-4 rounded-2xl border flex flex-col gap-1 transition-all cursor-pointer ${cardSurface} ${
          isSelected ? 'ring-2 ring-blue-500/40' : 'hover:border-blue-500/30'
        }`}
      >
        <span className={`text-[10px] font-mono uppercase tracking-wider font-bold ${accentClass}`}>
          {label}
        </span>
        {isLoading && !metrics ? (
          <div className="h-8 flex items-center">
            <Loader2 className="w-4 h-4 animate-spin opacity-50" />
          </div>
        ) : isError ? (
          <div className="py-1 flex items-start gap-1.5 text-red-600 dark:text-red-400">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="text-[11px] font-medium leading-tight">
              Unavailable: {state?.error || 'Query error'}
            </span>
          </div>
        ) : (
          <span className={`text-2xl font-bold font-mono ${accentClass}`}>
            {state?.count ?? 0}
          </span>
        )}
        <span className="text-[10px] opacity-60 font-mono">{sublabel}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs opacity-70">
            Unified operational queue across CRM leads, client accounts, projects, invoices, managed services, and affiliate partners (SAST / UTC+02:00).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleScanReminders}
            disabled={isScanningReminders}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-[#18181B] border-[#27272A] hover:bg-[#222228]'
                : 'bg-white border-[#E4E4E7] hover:bg-[#F8FAFC]'
            }`}
          >
            {isScanningReminders ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Check Reminders</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Follow-up</span>
          </button>
        </div>
      </div>

      {/* Action Feedback Notice */}
      {actionNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4 Live Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {renderMetricCard(
          'Due Today',
          metrics?.dueToday,
          'today',
          'text-amber-600 dark:text-amber-400',
          'Pending / In Progress today'
        )}
        {renderMetricCard(
          'Overdue',
          metrics?.overdue,
          'overdue',
          'text-red-600 dark:text-red-400',
          'Past scheduled deadline'
        )}
        {renderMetricCard(
          'Upcoming',
          metrics?.upcoming,
          'upcoming',
          'text-blue-600 dark:text-blue-400',
          'Scheduled after today'
        )}
        {renderMetricCard(
          'Completed This Month',
          metrics?.completedThisMonth,
          'completed',
          'text-emerald-600 dark:text-emerald-400',
          'Current SAST calendar month'
        )}
      </div>

      {/* View Tabs + Combined Filters Card */}
      <div className={`p-4 rounded-2xl border space-y-4 ${cardSurface}`}>
        {/* 5 View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-inherit pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {VIEW_TABS.map((tab) => {
              const isActive = activeView === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveView(tab.key);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-bold'
                      : 'opacity-70 hover:opacity-100 hover:bg-zinc-500/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {/* Search */}
          <div className="relative sm:col-span-2 xl:col-span-2">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, client, lead, invoice #, domain..."
              className={`${inputCls} w-full pl-8`}
            />
          </div>

          {/* Category */}
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="all">All Categories</option>
            {(Object.keys(CATEGORY_LABELS) as FollowupCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          {/* Priority */}
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="all">All Priorities</option>
            {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          {/* Status */}
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="overdue">Overdue</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          {/* Assigned Admin */}
          <select
            aria-label="Filter by assigned administrator"
            value={assignedToFilter}
            onChange={(e) => {
              setAssignedToFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {admins.map((adm) => (
              <option key={adm.id} value={adm.id}>
                {adm.fullName}
              </option>
            ))}
          </select>

          {/* Related Record Type */}
          <select
            aria-label="Filter by related record type"
            value={recordTypeFilter}
            onChange={(e) => {
              setRecordTypeFilter(e.target.value);
              setPage(1);
            }}
            className={inputCls}
          >
            <option value="all">All Record Types</option>
            {(Object.keys(RECORD_TYPE_LABELS) as PrimaryRecordType[]).map((rt) => (
              <option key={rt} value={rt}>
                {RECORD_TYPE_LABELS[rt]}
              </option>
            ))}
          </select>
        </div>

        {/* Date Range Filter Row */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 flex items-center gap-1">
            <Filter className="w-3 h-3" />
            <span>Due Date Range (SAST):</span>
          </span>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Date from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
            <span className="opacity-50">to</span>
            <input
              type="date"
              aria-label="Date to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* API Error Banner */}
      {apiError && (
        <div className="p-5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Failed to retrieve follow-ups from database</p>
              <p className="opacity-85 mt-0.5">{apiError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadFollowups}
            className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Follow-ups List */}
      <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 opacity-60">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs font-mono uppercase tracking-wider">Loading Follow-ups...</span>
          </div>
        ) : !apiError && followups.length === 0 ? (
          <div className="py-16 px-6 text-center flex flex-col items-center gap-3">
            <CalendarClock className="w-9 h-9 opacity-35" />
            <h3 className="text-sm font-bold">
              {hasActiveFilters
                ? 'No follow-ups match the selected filters'
                : 'No follow-ups scheduled yet'}
            </h3>
            <p className="text-xs opacity-65 max-w-md">
              {hasActiveFilters
                ? 'Try clearing or widening your search, category, status, or date filters.'
                : 'Schedule your first follow-up or run a reminder scan to generate automated alerts for overdue invoices, upcoming renewals, or pending partner reviews.'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-4 py-2 rounded-xl border border-inherit text-xs font-semibold hover:bg-zinc-500/10 cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold cursor-pointer"
                >
                  Schedule Follow-up
                </button>
              )}
            </div>
          </div>
        ) : !apiError ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-inherit font-mono text-[10px] uppercase tracking-wider opacity-65 bg-neutral-500/5">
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
              <tbody className="divide-y divide-inherit">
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
                      className={`cursor-pointer transition-colors ${
                        fol.isOverdue
                          ? 'bg-red-500/5 hover:bg-red-500/10'
                          : isUrgent
                          ? 'bg-amber-500/5 hover:bg-amber-500/10'
                          : isDark
                          ? 'hover:bg-[#1E1E24]'
                          : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {/* Title & Notes preview */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold">{fol.title}</span>
                          {fol.source === 'automation' && (
                            <span className="px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-[9px] font-mono font-bold inline-flex items-center gap-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              Auto
                            </span>
                          )}
                        </div>
                        {fol.notes && (
                          <p className="text-[11px] opacity-65 line-clamp-1 mt-0.5">{fol.notes}</p>
                        )}
                      </td>

                      {/* Category & Type */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold">{CATEGORY_LABELS[fol.category]}</div>
                        <div className="text-[10px] font-mono opacity-65">
                          {FOLLOWUP_TYPE_LABELS[fol.followupType]}
                        </div>
                      </td>

                      {/* Related Record */}
                      <td
                        className="py-3.5 px-4 max-w-[220px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-[10px] font-mono uppercase opacity-60">
                          {RECORD_TYPE_LABELS[fol.recordType]}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(fol.navigationPath)}
                          className="font-bold text-left text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer max-w-full"
                        >
                          <span className="truncate">{fol.recordReference}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </button>
                        <div className="text-[11px] opacity-70 truncate">
                          {fol.contactOrBusinessName}
                        </div>
                      </td>

                      {/* Due Date/Time */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                        <div
                          className={
                            fol.isOverdue
                              ? 'text-red-600 dark:text-red-400 font-bold'
                              : 'font-semibold'
                          }
                        >
                          {formatFollowupDateTime(fol.scheduledAt)}
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${getPriorityBadgeClass(
                            fol.priority
                          )}`}
                        >
                          {PRIORITY_LABELS[fol.priority]}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase ${getStatusBadgeClass(
                            fol.status,
                            fol.isOverdue
                          )}`}
                        >
                          {STATUS_LABELS[fol.displayStatus]}
                        </span>
                      </td>

                      {/* Assigned Admin */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={fol.assignedAdmin ? 'font-medium' : 'opacity-50 italic'}>
                          {fol.assignedAdmin?.fullName || 'Unassigned'}
                        </span>
                      </td>

                      {/* Updated / Completed */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] opacity-70">
                        {fol.completedAt
                          ? `Done ${formatFollowupDateTime(fol.completedAt)}`
                          : formatFollowupDateTime(fol.updatedAt)}
                      </td>

                      {/* Quick Actions */}
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {!isClosed && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInitialAction('complete');
                                setSelectedFollowupId(fol.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Complete</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInitialAction('view');
                              setSelectedFollowupId(fol.id);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-inherit hover:bg-zinc-500/10 text-[11px] font-semibold cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {/* Pagination Footer */}
        {!apiError && pagination.total > 0 && (
          <div className="px-4 py-3 border-t border-inherit flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono text-[11px] opacity-70">
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1.5 rounded-lg border border-inherit disabled:opacity-40 hover:bg-zinc-500/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-2.5 py-1.5 rounded-lg border border-inherit disabled:opacity-40 hover:bg-zinc-500/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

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
