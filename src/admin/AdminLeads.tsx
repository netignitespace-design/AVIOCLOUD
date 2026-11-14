import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import type { AssignableAdminOption, ManagementLead } from '../portal/types';
import {
  CANONICAL_PIPELINE_STAGES,
  CanonicalPipelineStage,
  DEFAULT_PIPELINE_FILTERS,
  PipelineFilterState,
  STANDARD_LEAD_SOURCE_OPTIONS,
  STANDARD_SERVICE_OPTIONS,
  computePipelineMetrics,
  countActivePipelineFilters,
  filterPipelineLeads,
  formatZarFromCents,
  getStageMeta,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
  resolveLeadStage,
} from '../portal/crmPipeline';
import {
  Plus,
  Search,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  LayoutGrid,
  List,
  CalendarClock,
  UserCheck,
  ArrowUpRight,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { LeadDetailView } from './pages/LeadDetailView';
import { LeadFormModal } from './components/LeadFormModal';
import { LostLeadModal } from './components/LostLeadModal';
import { ConvertLeadModal } from './components/ConvertLeadModal';

interface BackendPipelineMetrics {
  totalLeads?: number;
  openPipelineCount?: number;
  newLeads?: number;
  leadsRequiringFollowupCount?: number;
  openPipelineValueCents?: number;
  wonDealValueCents?: number;
  weightedPipelineValueCents?: number;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short' });
}

export function AdminLeads() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { path, getSearchParam, navigate } = useRouter();

  const rawSelectedLeadId = path.startsWith('/admin/crm/leads/')
    ? path.slice('/admin/crm/leads/'.length).split('?')[0].split('#')[0].replace(/\/+$/, '').trim()
    : getSearchParam('leadId')?.trim() || null;
  const selectedLeadId = rawSelectedLeadId || null;

  // Core Data State
  const [leads, setLeads] = useState<ManagementLead[]>([]);
  const [backendMetrics, setBackendMetrics] = useState<BackendPipelineMetrics | null>(null);
  const [admins, setAdmins] = useState<AssignableAdminOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Controls & Filters State
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [showLostLeads, setShowLostLeads] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filters, setFilters] = useState<PipelineFilterState>(DEFAULT_PIPELINE_FILTERS);
  const [mobileStage, setMobileStage] = useState<CanonicalPipelineStage>('new');

  // Interaction & Feedback State
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<CanonicalPipelineStage | null>(null);
  const [updatingLeadId, setUpdatingLeadId] = useState<string | null>(null);
  const [pendingLostLead, setPendingLostLead] = useState<ManagementLead | null>(null);
  const [isSubmittingLost, setIsSubmittingLost] = useState(false);
  const [pendingConvertLead, setPendingConvertLead] = useState<ManagementLead | null>(null);
  const [isSubmittingConvert, setIsSubmittingConvert] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const convertInFlightRef = useRef(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadPipelineData = useCallback(
    async (silent = false) => {
      if (!token) return;
      try {
        if (silent) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }
        setLoadError(null);

        const [leadsRes, adminsRes] = await Promise.all([
          fetch('/api/portal/admin/management-leads?limit=200', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/portal/admin/assignable-admins', {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null),
        ]);

        const leadsJson = await leadsRes.json().catch(() => null);
        if (!leadsRes.ok || !leadsJson?.success) {
          throw new Error(
            leadsJson?.error || `Failed to load pipeline leads (HTTP ${leadsRes.status}).`
          );
        }

        const normalizedLeads: ManagementLead[] = (leadsJson.leads || []).map((l: any) => {
          const canonical = resolveLeadStage(l);
          return {
            ...l,
            status: canonical,
            pipelineStage: canonical,
          };
        });

        setLeads(normalizedLeads);
        setBackendMetrics(leadsJson.metrics || null);

        if (adminsRes && adminsRes.ok) {
          const admJson = await adminsRes.json().catch(() => null);
          if (admJson?.success && Array.isArray(admJson.admins)) {
            setAdmins(admJson.admins);
          }
        }
      } catch (err: any) {
        setLoadError(err.message || 'Unable to load sales pipeline from server.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadPipelineData(false);
  }, [loadPipelineData]);

  // Derived admin name lookup (never falls back to raw UUID)
  const adminNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const adm of admins) {
      map.set(adm.id, adm.fullName);
    }
    return map;
  }, [admins]);

  const resolveAssignedAdminLabel = useCallback(
    (lead: ManagementLead): string => {
      if (lead.assignedAdmin?.fullName) return lead.assignedAdmin.fullName;
      if (lead.assignedAdminName) return lead.assignedAdminName;
      const assignedId = lead.assignedAdminId || lead.assignedTo;
      if (assignedId && adminNameById.has(assignedId)) {
        return adminNameById.get(assignedId)!;
      }
      return 'Unassigned';
    },
    [adminNameById]
  );

  // Filter options derived from standard + observed values
  const availableServices = useMemo(() => {
    const set = new Set<string>([...STANDARD_SERVICE_OPTIONS]);
    for (const l of leads) {
      const svc = (l.serviceInterested || l.requestedService || '').trim();
      if (svc) set.add(svc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const availableSources = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of STANDARD_LEAD_SOURCE_OPTIONS) {
      map.set(opt.value, opt.label);
    }
    for (const l of leads) {
      const src = String(l.leadSource || l.source || '').trim().toLowerCase();
      if (src && !map.has(src)) {
        map.set(src, src.charAt(0).toUpperCase() + src.slice(1));
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [leads]);

  const activeFilterCount = useMemo(() => countActivePipelineFilters(filters), [filters]);

  const filteredLeads = useMemo(() => filterPipelineLeads(leads, filters), [leads, filters]);

  const computedFilteredMetrics = useMemo(
    () => computePipelineMetrics(filteredLeads),
    [filteredLeads]
  );

  // Show backend-wide totals when unfiltered & available, otherwise exact filtered totals
  const displayMetrics = useMemo(() => {
    if (activeFilterCount === 0 && backendMetrics) {
      const fallback = computePipelineMetrics(leads);
      return {
        totalLeads: backendMetrics.totalLeads ?? fallback.totalLeads,
        openOpportunitiesCount:
          backendMetrics.openPipelineCount ?? fallback.openOpportunitiesCount,
        newLeadsCount: backendMetrics.newLeads ?? fallback.newLeadsCount,
        leadsRequiringFollowupCount:
          backendMetrics.leadsRequiringFollowupCount ?? fallback.leadsRequiringFollowupCount,
        openPipelineValueCents:
          backendMetrics.openPipelineValueCents ?? fallback.openPipelineValueCents,
        wonDealValueCents:
          backendMetrics.wonDealValueCents ?? fallback.wonDealValueCents,
        weightedPipelineValueCents:
          backendMetrics.weightedPipelineValueCents ?? fallback.weightedPipelineValueCents,
      };
    }
    return computedFilteredMetrics;
  }, [activeFilterCount, backendMetrics, leads, computedFilteredMetrics]);

  // Visible stages on Kanban board
  const visibleStages = useMemo(() => {
    if (showLostLeads || filters.stage === 'lost') {
      return CANONICAL_PIPELINE_STAGES;
    }
    return CANONICAL_PIPELINE_STAGES.filter((s) => s.value !== 'lost');
  }, [showLostLeads, filters.stage]);

  // Non-conversion stage transition with optimistic UI + automatic rollback on failure.
  // Conversion to 'won' is strictly disallowed here and always routed through ConvertLeadModal.
  const performStageTransition = async (
    lead: ManagementLead,
    nextStage: CanonicalPipelineStage,
    reason?: string
  ) => {
    if (!token) return;
    if (nextStage === 'won') {
      setConvertError(null);
      setPendingConvertLead(lead);
      return;
    }
    const prevStage = resolveLeadStage(lead);
    if (prevStage === nextStage && !reason) return;

    const previousSnapshot = leads;

    // Optimistic update (non-'won' stages only)
    setUpdatingLeadId(lead.id);
    setActionBanner(null);
    setLeads((prev) =>
      prev.map((item) =>
        item.id === lead.id
          ? {
              ...item,
              status: nextStage,
              pipelineStage: nextStage,
              probabilityPercent:
                nextStage === 'lost'
                  ? 0
                  : item.probabilityPercent,
              lostReason: nextStage === 'lost' ? reason || item.lostReason : item.lostReason,
            }
          : item
      )
    );

    try {
      const res = await fetch(`/api/portal/admin/management-leads/${lead.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: nextStage,
          reason: reason || undefined,
          ...(nextStage === 'lost' && reason ? { lostReason: reason } : {}),
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Failed to move lead to ${getStageMeta(nextStage).label}.`);
      }

      setActionBanner({
        type: 'success',
        message: `${lead.businessName || lead.fullName} moved to ${getStageMeta(nextStage).label}.`,
      });
      await loadPipelineData(true);
    } catch (err: any) {
      // Roll back optimistic state immediately
      setLeads(previousSnapshot);
      setActionBanner({
        type: 'error',
        message: err.message || 'Stage update failed. Lead returned to previous stage.',
      });
    } finally {
      setUpdatingLeadId(null);
    }
  };

  const handleRequestStageChange = (
    lead: ManagementLead,
    targetStage: CanonicalPipelineStage
  ) => {
    const currentStage = resolveLeadStage(lead);
    const alreadyConverted = currentStage === 'won' && Boolean(lead.convertedClientId);
    if (targetStage === 'won') {
      if (alreadyConverted) return;
      setConvertError(null);
      setPendingConvertLead(lead);
      return;
    }
    if (currentStage === targetStage) return;
    if (targetStage === 'lost') {
      setPendingLostLead(lead);
      return;
    }
    performStageTransition(lead, targetStage);
  };

  const handleConfirmLost = async (reason: string) => {
    if (!pendingLostLead || isSubmittingLost) return;
    try {
      setIsSubmittingLost(true);
      await performStageTransition(pendingLostLead, 'lost', reason);
      setPendingLostLead(null);
    } finally {
      setIsSubmittingLost(false);
    }
  };

  // Explicit confirmed conversion to 'won' — zero optimistic stage mutation before server confirmation
  const handleConfirmConvert = async () => {
    if (!token || !pendingConvertLead || isSubmittingConvert || convertInFlightRef.current) return;
    const targetLead = pendingConvertLead;
    convertInFlightRef.current = true;
    setIsSubmittingConvert(true);
    setConvertError(null);
    setActionBanner(null);

    try {
      const res = await fetch(`/api/portal/admin/management-leads/${targetLead.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: 'won',
          pipelineStage: 'won',
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.lead) {
        throw new Error(json?.error || 'Failed to convert lead to Won.');
      }

      const updatedCanonical = resolveLeadStage(json.lead);
      setLeads((prev) =>
        prev.map((item) =>
          item.id === targetLead.id
            ? {
                ...item,
                ...json.lead,
                status: updatedCanonical,
                pipelineStage: updatedCanonical,
              }
            : item
        )
      );

      setPendingConvertLead(null);
      setConvertError(null);
      setActionBanner({
        type: 'success',
        message: `${targetLead.businessName || targetLead.fullName} converted to Won and linked to Client Account.`,
      });
      await loadPipelineData(true);
    } catch (err: any) {
      // Original stage remains untouched on failure; display actionable error inside modal
      const msg = err?.message || 'Lead conversion failed. Original stage has been preserved.';
      setConvertError(msg);
      setActionBanner({
        type: 'error',
        message: msg,
      });
    } finally {
      convertInFlightRef.current = false;
      setIsSubmittingConvert(false);
    }
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_PIPELINE_FILTERS);
  };

  // Render Lead Detail Workspace if selected
  if (selectedLeadId) {
    return (
      <LeadDetailView
        leadId={selectedLeadId}
        onBack={() => {
          navigate('/admin/crm');
          loadPipelineData(true);
        }}
      />
    );
  }

  // Shared surface tokens (AVIO CLOUD Navy Mirage + Clean Neutral Light)
  const cardSurface = isDark
    ? 'bg-[#172438] border-[#526984]/40 text-[#F1F4F8]'
    : 'bg-white border-[#DCE3EB] text-[#172438]';
  const mutedText = isDark ? 'text-[#AAB7C7]' : 'text-[#526984]';
  const subtleBg = isDark ? 'bg-[#101827]' : 'bg-[#F4F6F9]';
  const controlCls = `px-3 py-2 rounded-lg border text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 focus:border-[#FF5A1F] ${
    isDark
      ? 'bg-[#101827] border-[#526984]/45 text-[#F1F4F8] placeholder:text-[#7F91A8]'
      : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#172438] placeholder:text-[#7F8DA0]'
  }`;

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* 1. REFINED HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Sales &amp; Onboarding Pipeline
            </h1>
            <span
              className={`text-xs font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                isDark
                  ? 'bg-[#172438] border-[#526984]/40 text-[#AAB7C7]'
                  : 'bg-[#EDF1F5] border-[#DCE3EB] text-[#526984]'
              }`}
            >
              {displayMetrics.totalLeads} {displayMetrics.totalLeads === 1 ? 'lead' : 'leads'}
            </span>
          </div>
          <p className={`text-xs mt-1 ${mutedText}`}>
            Track qualified enquiries from initial contact through proposal, negotiation, and client conversion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Board / List View Toggle */}
          <div
            className={`inline-flex p-0.5 rounded-lg border ${
              isDark ? 'bg-[#101827] border-[#526984]/40' : 'bg-[#EDF1F5] border-[#DCE3EB]'
            }`}
            role="group"
            aria-label="Pipeline view mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'board'
                  ? isDark
                    ? 'bg-[#1B2A40] text-[#F1F4F8] shadow-xs'
                    : 'bg-white text-[#172438] shadow-xs'
                  : `${mutedText} hover:opacity-100`
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? isDark
                    ? 'bg-[#1B2A40] text-[#F1F4F8] shadow-xs'
                    : 'bg-white text-[#172438] shadow-xs'
                  : `${mutedText} hover:opacity-100`
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          {/* Show Lost Toggle */}
          <label
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 cursor-pointer select-none ${
              isDark
                ? 'bg-[#172438] border-[#526984]/40 text-[#AAB7C7] hover:border-[#526984]'
                : 'bg-white border-[#DCE3EB] text-[#526984] hover:border-[#526984]/60'
            }`}
          >
            <input
              type="checkbox"
              checked={showLostLeads}
              onChange={(e) => setShowLostLeads(e.target.checked)}
              className="accent-[#FF5A1F] rounded cursor-pointer"
            />
            <span>Show Lost</span>
          </label>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => loadPipelineData(true)}
            disabled={isRefreshing || isLoading}
            title="Refresh pipeline"
            className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors disabled:opacity-50 ${
              isDark
                ? 'bg-[#172438] border-[#526984]/40 text-[#AAB7C7] hover:text-white'
                : 'bg-white border-[#DCE3EB] text-[#526984] hover:text-[#172438]'
            }`}
            aria-label="Refresh pipeline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* Add Lead Primary Action */}
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* 2. COMPACT KPI SUMMARY ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>Open Opportunities</span>
          <span className="text-xl font-bold tabular-nums">
            {isLoading ? '—' : displayMetrics.openOpportunitiesCount}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Excludes Won &amp; Lost</span>
        </div>

        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>New Leads</span>
          <span className="text-xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
            {isLoading ? '—' : displayMetrics.newLeadsCount}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Awaiting initial outreach</span>
        </div>

        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>Needs Follow-up</span>
          <span className="text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {isLoading ? '—' : displayMetrics.leadsRequiringFollowupCount}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Open leads with tasks</span>
        </div>

        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>Open Pipeline Value</span>
          <span className="text-lg sm:text-xl font-bold font-mono tabular-nums truncate">
            {isLoading ? '—' : formatZarFromCents(displayMetrics.openPipelineValueCents)}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Active deal total</span>
        </div>

        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>Won Deal Value</span>
          <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
            {isLoading ? '—' : formatZarFromCents(displayMetrics.wonDealValueCents)}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Converted revenue</span>
        </div>

        <div className={`p-3.5 rounded-xl border flex flex-col gap-1 ${cardSurface}`}>
          <span className={`text-[11px] font-medium ${mutedText}`}>Weighted Pipeline</span>
          <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#FF5A1F] truncate">
            {isLoading ? '—' : formatZarFromCents(displayMetrics.weightedPipelineValueCents)}
          </span>
          <span className={`text-[10px] ${mutedText}`}>Probability-adjusted</span>
        </div>
      </div>

      {/* 3. SEARCH & MULTI-FILTER BAR */}
      <div className={`p-3.5 rounded-xl border space-y-3 ${cardSurface}`}>
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder="Search business, contact, email, phone, service, notes..."
              aria-label="Search pipeline leads"
              className={`${controlCls} w-full pl-9`}
            />
          </div>

          {/* Primary Quick Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              aria-label="Filter by stage"
              value={filters.stage}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  stage: e.target.value as 'all' | CanonicalPipelineStage,
                }))
              }
              className={controlCls}
            >
              <option value="all">All Stages</option>
              {CANONICAL_PIPELINE_STAGES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by assigned administrator"
              value={filters.assignedAdminId}
              onChange={(e) => setFilters((f) => ({ ...f, assignedAdminId: e.target.value }))}
              className={controlCls}
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned</option>
              {admins.map((adm) => (
                <option key={adm.id} value={adm.id}>
                  {adm.fullName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by lead source"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
              className={controlCls}
            >
              <option value="all">All Sources</option>
              {availableSources.map((src) => (
                <option key={src.value} value={src.value}>
                  {src.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                showAdvancedFilters
                  ? 'border-[#FF5A1F] text-[#FF5A1F] bg-[#FF5A1F]/10'
                  : isDark
                  ? 'border-[#526984]/45 text-[#AAB7C7] hover:text-white'
                  : 'border-[#DCE3EB] text-[#526984] hover:text-[#172438]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>More Filters</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#FF5A1F] text-[#101827] text-[10px] font-bold tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Advanced Multi-Filter Row */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-inherit grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Requested Service
              </label>
              <select
                aria-label="Filter by service"
                value={filters.service}
                onChange={(e) => setFilters((f) => ({ ...f, service: e.target.value }))}
                className={`${controlCls} w-full`}
              >
                <option value="all">All Services</option>
                {availableServices.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Follow-up Status
              </label>
              <select
                aria-label="Filter by follow-up status"
                value={filters.followupStatus}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    followupStatus: e.target.value as PipelineFilterState['followupStatus'],
                  }))
                }
                className={`${controlCls} w-full`}
              >
                <option value="all">Any Follow-up Status</option>
                <option value="needs_followup">Needs Follow-up</option>
                <option value="overdue">Overdue Follow-up</option>
                <option value="none">No Open Follow-ups</option>
              </select>
            </div>

            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Created From
              </label>
              <input
                type="date"
                aria-label="Created from date"
                value={filters.dateFrom}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
                className={`${controlCls} w-full`}
              />
            </div>

            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Created To
              </label>
              <input
                type="date"
                aria-label="Created to date"
                value={filters.dateTo}
                onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
                className={`${controlCls} w-full`}
              />
            </div>

            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Min Deal (ZAR)
              </label>
              <input
                type="number"
                min="0"
                placeholder="0"
                aria-label="Minimum deal value in ZAR"
                value={filters.minDealRands}
                onChange={(e) => setFilters((f) => ({ ...f, minDealRands: e.target.value }))}
                className={`${controlCls} w-full font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={`block text-[10px] font-semibold uppercase mb-1 ${mutedText}`}>
                Max Deal (ZAR)
              </label>
              <input
                type="number"
                min="0"
                placeholder="Any"
                aria-label="Maximum deal value in ZAR"
                value={filters.maxDealRands}
                onChange={(e) => setFilters((f) => ({ ...f, maxDealRands: e.target.value }))}
                className={`${controlCls} w-full font-mono tabular-nums`}
              />
            </div>
          </div>
        )}

        {/* Active Filter Summary */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-inherit text-xs">
            <span className={mutedText}>
              Showing <strong className={isDark ? 'text-[#F1F4F8]' : 'text-[#172438]'}>{filteredLeads.length}</strong> of{' '}
              <span className="tabular-nums">{leads.length}</span> leads ({activeFilterCount}{' '}
              {activeFilterCount === 1 ? 'filter' : 'filters'} active)
            </span>
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear filters</span>
            </button>
          </div>
        )}
      </div>

      {/* 4. ACTION FEEDBACK / ROLLBACK ERROR BANNER */}
      {actionBanner && (
        <div
          role={actionBanner.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 5. API ERROR + RETRY STATE */}
      {loadError && !isLoading && (
        <div
          role="alert"
          className="p-5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Unable to load CRM pipeline</p>
              <p className="opacity-85 mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadPipelineData(false)}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* 6. LOADING SKELETON STATE */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {CANONICAL_PIPELINE_STAGES.slice(0, 6).map((st) => (
            <div
              key={st.value}
              className={`rounded-xl border p-3.5 space-y-3 animate-pulse ${cardSurface}`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-inherit">
                <div className="h-3.5 w-20 rounded bg-slate-400/20" />
                <div className="h-4 w-6 rounded bg-slate-400/20" />
              </div>
              <div className="h-24 rounded-lg bg-slate-400/15" />
              <div className="h-24 rounded-lg bg-slate-400/10" />
            </div>
          ))}
        </div>
      ) : !loadError && leads.length === 0 ? (
        /* 7A. EMPTY PIPELINE STATE */
        <div className={`p-12 rounded-xl border text-center flex flex-col items-center gap-3 ${cardSurface}`}>
          <h3 className="text-base font-bold">No leads in pipeline yet</h3>
          <p className={`text-xs max-w-md ${mutedText}`}>
            Inbound enquiries from the public website and partner referrals appear here automatically, or you can add an opportunity directly.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="mt-1 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Lead</span>
          </button>
        </div>
      ) : !loadError && filteredLeads.length === 0 ? (
        /* 7B. EMPTY FILTERED STATE */
        <div className={`p-10 rounded-xl border text-center flex flex-col items-center gap-3 ${cardSurface}`}>
          <h3 className="text-sm font-bold">No leads match your current filters</h3>
          <p className={`text-xs max-w-md ${mutedText}`}>
            Try clearing or adjusting your search term, stage, assignee, date range, or deal value filters.
          </p>
          <button
            type="button"
            onClick={handleClearFilters}
            className="px-4 py-2 rounded-lg border border-inherit text-xs font-semibold hover:border-[#FF5A1F] cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      ) : !loadError && viewMode === 'board' ? (
        /* 8A. CANONICAL 7-STAGE KANBAN BOARD */
        <div className="flex flex-col gap-3">
          {/* Mobile Stage Switcher (Focused single-column view on small screens) */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1">
            {visibleStages.map((stage) => {
              const count = computedFilteredMetrics.stageCounts[stage.value];
              const isSelected = mobileStage === stage.value;
              return (
                <button
                  key={stage.value}
                  type="button"
                  onClick={() => setMobileStage(stage.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF5A1F] border-[#FF5A1F] text-[#101827] font-bold'
                      : `${cardSurface} ${mutedText}`
                  }`}
                >
                  <span>{stage.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              className="grid gap-3 md:min-w-[1180px]"
              style={{
                gridTemplateColumns: `repeat(${visibleStages.length}, minmax(0, 1fr))`,
              }}
            >
              {visibleStages.map((stage) => {
                const colLeads = filteredLeads.filter(
                  (l) => resolveLeadStage(l) === stage.value
                );
                const colValueCents = computedFilteredMetrics.stageValueCents[stage.value];
                const isDropTarget = dragOverStage === stage.value;

                return (
                  <div
                    key={stage.value}
                    data-stage-column={stage.value}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverStage !== stage.value) {
                        setDragOverStage(stage.value);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverStage === stage.value) {
                        setDragOverStage(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverStage(null);
                      const droppedId =
                        draggedLeadId || e.dataTransfer.getData('text/plain');
                      setDraggedLeadId(null);
                      const targetLead = leads.find((l) => l.id === droppedId);
                      if (targetLead) {
                        handleRequestStageChange(targetLead, stage.value);
                      }
                    }}
                    className={`rounded-xl border border-t-2 ${stage.columnAccentClass} flex flex-col min-h-[380px] transition-colors ${
                      stage.value === mobileStage ? 'flex' : 'hidden md:flex'
                    } ${
                      isDropTarget
                        ? 'border-[#FF5A1F] bg-[#FF5A1F]/5'
                        : isDark
                        ? 'bg-[#141E30]/90 border-[#526984]/40'
                        : 'bg-[#EDF1F5]/75 border-[#DCE3EB]'
                    }`}
                  >
                    {/* Column Header */}
                    <div className="p-3 border-b border-inherit flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${stage.dotClass}`} />
                          <span className="text-xs font-bold truncate">{stage.label}</span>
                        </div>
                        <span
                          className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded ${
                            isDark ? 'bg-[#1B2A40] text-[#AAB7C7]' : 'bg-white text-[#526984]'
                          }`}
                        >
                          {colLeads.length}
                        </span>
                      </div>
                      <div className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                        {formatZarFromCents(colValueCents)}
                      </div>
                    </div>

                    {/* Column Cards */}
                    <div className="p-2.5 flex flex-col gap-2.5 flex-1">
                      {colLeads.length === 0 ? (
                        <div
                          className={`flex-1 min-h-[120px] rounded-lg border border-dashed flex items-center justify-center p-4 text-center text-[11px] ${
                            isDark
                              ? 'border-[#526984]/30 text-[#7F91A8]'
                              : 'border-[#DCE3EB] text-[#7F8DA0]'
                          }`}
                        >
                          Drop lead here to move to {stage.label}
                        </div>
                      ) : (
                        colLeads.map((lead) => {
                          const dealCents = resolveLeadDealValueCents(lead);
                          const probPct = resolveLeadProbabilityPercent(lead);
                          const adminLabel = resolveAssignedAdminLabel(lead);
                          const isUpdating = updatingLeadId === lead.id;
                          const overdueCount = lead.overdueFollowupsCount ?? 0;
                          const openFolCount = lead.openFollowupsCount ?? 0;

                          return (
                            <div
                              key={lead.id}
                              draggable={!isUpdating}
                              onDragStart={(e) => {
                                setDraggedLeadId(lead.id);
                                e.dataTransfer.setData('text/plain', lead.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggedLeadId(null);
                                setDragOverStage(null);
                              }}
                              onClick={() => navigate(`/admin/crm/leads/${lead.id}`)}
                              className={`group p-3 rounded-lg border cursor-pointer transition-all flex flex-col gap-2 ${
                                isDark
                                  ? 'bg-[#1B2A40] border-[#526984]/45 hover:border-[#FF5A1F]'
                                  : 'bg-white border-[#DCE3EB] hover:border-[#FF5A1F] shadow-2xs'
                              } ${isUpdating ? 'opacity-60 pointer-events-none' : ''}`}
                            >
                              {/* Top Row: Business / Contact + Drag Grip */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-xs leading-snug truncate group-hover:text-[#FF5A1F] transition-colors">
                                    {lead.businessName || lead.fullName}
                                  </div>
                                  {lead.businessName &&
                                    lead.fullName &&
                                    lead.businessName.toLowerCase() !== lead.fullName.toLowerCase() && (
                                      <div className={`text-[11px] truncate ${mutedText}`}>
                                        {lead.fullName}
                                      </div>
                                    )}
                                </div>
                                <GripVertical
                                  className={`w-3.5 h-3.5 shrink-0 opacity-35 group-hover:opacity-75 mt-0.5`}
                                  aria-hidden="true"
                                />
                              </div>

                              {/* Service & Source (Clean unboxed typography) */}
                              <div className={`text-[11px] truncate ${mutedText}`}>
                                <span>{lead.serviceInterested || lead.requestedService || 'Managed Cloud'}</span>
                                <span className="mx-1.5 opacity-50">·</span>
                                <span className="capitalize">{lead.leadSource || lead.source || 'Direct'}</span>
                              </div>

                              {/* Deal Value & Probability */}
                              <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                                <span className="font-mono font-bold tabular-nums">
                                  {dealCents > 0
                                    ? formatZarFromCents(dealCents)
                                    : lead.budgetRange || 'R 0'}
                                </span>
                                <span
                                  className={`text-[11px] font-mono tabular-nums ${
                                    stage.value === 'won'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : stage.value === 'lost'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : mutedText
                                  }`}
                                >
                                  {probPct}%
                                </span>
                              </div>

                              {/* Assigned Admin & Next Follow-up / Date */}
                              <div
                                className={`pt-2 border-t flex items-center justify-between gap-2 text-[10px] ${
                                  isDark ? 'border-[#526984]/30' : 'border-[#EDF1F5]'
                                }`}
                              >
                                <span
                                  className={`inline-flex items-center gap-1 truncate ${
                                    adminLabel === 'Unassigned'
                                      ? `${mutedText} opacity-75`
                                      : 'font-medium'
                                  }`}
                                >
                                  <UserCheck className="w-3 h-3 shrink-0 opacity-70" />
                                  <span className="truncate">{adminLabel}</span>
                                </span>

                                {lead.nextFollowupAt ? (
                                  <span
                                    className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
                                      overdueCount > 0
                                        ? 'text-rose-600 dark:text-rose-400 font-bold'
                                        : 'text-amber-600 dark:text-amber-400 font-medium'
                                    }`}
                                    title={
                                      overdueCount > 0
                                        ? `${overdueCount} overdue follow-up(s)`
                                        : `${openFolCount} open follow-up(s)`
                                    }
                                  >
                                    <CalendarClock className="w-3 h-3" />
                                    <span>{formatShortDate(lead.nextFollowupAt)}</span>
                                  </span>
                                ) : (
                                  <span className={`font-mono tabular-nums shrink-0 ${mutedText}`}>
                                    {formatShortDate(lead.createdAt)}
                                  </span>
                                )}
                              </div>

                              {/* Accessible Inline Stage Switcher */}
                              <div
                                className="pt-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <select
                                  aria-label={`Change stage for ${lead.businessName || lead.fullName}`}
                                  value={stage.value}
                                  disabled={isUpdating}
                                  onChange={(e) =>
                                    handleRequestStageChange(
                                      lead,
                                      e.target.value as CanonicalPipelineStage
                                    )
                                  }
                                  className={`w-full px-2 py-1 rounded border text-[11px] font-medium cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#FF5A1F] ${
                                    isDark
                                      ? 'bg-[#101827] border-[#526984]/40 text-[#AAB7C7]'
                                      : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#526984]'
                                  }`}
                                >
                                  {CANONICAL_PIPELINE_STAGES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      Move to: {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : !loadError ? (
        /* 8B. HIGH-DENSITY LIST / TABLE VIEW */
        <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr
                  className={`border-b border-inherit text-[11px] font-semibold uppercase tracking-wider ${subtleBg} ${mutedText}`}
                >
                  <th className="py-3 px-4">Opportunity / Contact</th>
                  <th className="py-3 px-4">Service &amp; Source</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4 text-right">Deal Value</th>
                  <th className="py-3 px-4 text-right">Prob.</th>
                  <th className="py-3 px-4">Assigned To</th>
                  <th className="py-3 px-4">Next Follow-up</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-inherit">
                {filteredLeads
                  .filter((l) => showLostLeads || filters.stage === 'lost' || resolveLeadStage(l) !== 'lost')
                  .map((lead) => {
                    const stage = resolveLeadStage(lead);
                    const stageMeta = getStageMeta(stage);
                    const dealCents = resolveLeadDealValueCents(lead);
                    const probPct = resolveLeadProbabilityPercent(lead);
                    const adminLabel = resolveAssignedAdminLabel(lead);
                    const isUpdating = updatingLeadId === lead.id;

                    return (
                      <tr
                        key={lead.id}
                        onClick={() => navigate(`/admin/crm/leads/${lead.id}`)}
                        className={`cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-[#1B2A40]/70' : 'hover:bg-[#F9FAFC]'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold">{lead.businessName || lead.fullName}</div>
                          <div className={`text-[11px] ${mutedText}`}>
                            {lead.fullName} · <span className="font-mono">{lead.email}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">
                            {lead.serviceInterested || lead.requestedService}
                          </div>
                          <div className={`text-[11px] capitalize ${mutedText}`}>
                            {lead.leadSource || lead.source || 'Direct'}
                          </div>
                        </td>
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          <select
                            aria-label={`Stage for ${lead.businessName || lead.fullName}`}
                            value={stage}
                            disabled={isUpdating}
                            onChange={(e) =>
                              handleRequestStageChange(
                                lead,
                                e.target.value as CanonicalPipelineStage
                              )
                            }
                            className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${stageMeta.badgeClass} bg-transparent`}
                          >
                            {CANONICAL_PIPELINE_STAGES.map((opt) => (
                              <option
                                key={opt.value}
                                value={opt.value}
                                className={isDark ? 'bg-[#172438] text-[#F1F4F8]' : 'bg-white text-[#172438]'}
                              >
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                          {formatZarFromCents(dealCents)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {probPct}%
                        </td>
                        <td className="py-3 px-4">
                          <span className={adminLabel === 'Unassigned' ? `${mutedText} opacity-75` : 'font-medium'}>
                            {adminLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                          {lead.nextFollowupAt ? (
                            <span
                              className={
                                (lead.overdueFollowupsCount ?? 0) > 0
                                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {formatShortDate(lead.nextFollowupAt)}
                            </span>
                          ) : (
                            <span className={mutedText}>None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/crm/leads/${lead.id}`)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isDark
                                ? 'border-[#526984]/45 hover:border-[#FF5A1F]'
                                : 'border-[#DCE3EB] hover:border-[#FF5A1F]'
                            }`}
                          >
                            <span>Open</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* CREATE LEAD MODAL */}
      {showCreateModal && (
        <LeadFormModal
          mode="create"
          admins={admins}
          onClose={() => setShowCreateModal(false)}
          onSuccess={(created) => {
            setShowCreateModal(false);
            setActionBanner({
              type: 'success',
              message: `Created lead "${created.businessName || created.fullName}" in ${getStageMeta(resolveLeadStage(created)).label}.`,
            });
            loadPipelineData(true);
          }}
        />
      )}

      {/* LOST REASON MODAL */}
      {pendingLostLead && (
        <LostLeadModal
          leadName={pendingLostLead.businessName || pendingLostLead.fullName}
          isSubmitting={isSubmittingLost}
          onCancel={() => {
            if (!isSubmittingLost) {
              setPendingLostLead(null);
            }
          }}
          onConfirm={handleConfirmLost}
        />
      )}

      {/* CONVERT LEAD MODAL (Guarantees explicit confirmation for all Kanban & dropdown actions) */}
      {pendingConvertLead && (
        <ConvertLeadModal
          leadName={pendingConvertLead.businessName || pendingConvertLead.fullName}
          email={pendingConvertLead.email}
          dealValueCents={resolveLeadDealValueCents(pendingConvertLead)}
          hasExistingClient={Boolean(pendingConvertLead.convertedClientId)}
          isSubmitting={isSubmittingConvert}
          error={convertError}
          onCancel={() => {
            if (!isSubmittingConvert) {
              setPendingConvertLead(null);
              setConvertError(null);
            }
          }}
          onConfirm={handleConfirmConvert}
        />
      )}
    </div>
  );
}
