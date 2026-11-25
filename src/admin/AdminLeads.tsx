import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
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
  SlidersHorizontal,
  RefreshCw,
  LayoutGrid,
  List,
  CalendarClock,
  UserCheck,
  ArrowUpRight,
  GripVertical,
  RotateCcw,
  Briefcase,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  MetricCard,
  NoticeBanner,
  SearchInput,
  Select,
  SkeletonCard,
  Tabs,
  cn,
} from '../components/portal-ui';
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

    setUpdatingLeadId(lead.id);
    setActionBanner(null);
    setLeads((prev) =>
      prev.map((item) =>
        item.id === lead.id
          ? {
              ...item,
              status: nextStage,
              pipelineStage: nextStage,
              probabilityPercent: nextStage === 'lost' ? 0 : item.probabilityPercent,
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

  const listLeads = filteredLeads.filter(
    (l) => showLostLeads || filters.stage === 'lost' || resolveLeadStage(l) !== 'lost'
  );

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--portal-text)]">
              Sales &amp; Onboarding Pipeline
            </h2>
            <Badge tone="neutral" className="font-mono">
              {displayMetrics.totalLeads} {displayMetrics.totalLeads === 1 ? 'lead' : 'leads'}
            </Badge>
          </div>
          <p className="text-xs text-[var(--portal-text-secondary)]">
            Track qualified enquiries from initial contact through proposal, negotiation, and client conversion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Tabs
            variant="segmented"
            ariaLabel="Pipeline view mode"
            value={viewMode}
            onChange={(val) => setViewMode(val)}
            items={[
              { id: 'board', label: 'Board', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
              { id: 'list', label: 'List', icon: <List className="w-3.5 h-3.5" /> },
            ]}
          />

          <label className="min-h-[34px] px-3 py-1.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)] text-xs font-medium text-[var(--portal-text-secondary)] inline-flex items-center gap-2 cursor-pointer select-none transition-colors">
            <input
              type="checkbox"
              checked={showLostLeads}
              onChange={(e) => setShowLostLeads(e.target.checked)}
              className="accent-[var(--portal-accent)] rounded cursor-pointer"
            />
            <span>Show Lost</span>
          </label>

          <Button
            variant="secondary"
            size="icon"
            onClick={() => loadPipelineData(true)}
            disabled={isRefreshing || isLoading}
            title="Refresh pipeline"
            aria-label="Refresh pipeline"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isRefreshing && 'animate-spin')} />
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreateModal(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add Lead
          </Button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <MetricCard
          label="Open Opportunities"
          value={isLoading ? '—' : displayMetrics.openOpportunitiesCount}
          hint="Excludes Won & Lost"
        />
        <MetricCard
          label="New Leads"
          value={isLoading ? '—' : displayMetrics.newLeadsCount}
          tone="info"
          hint="Awaiting outreach"
        />
        <MetricCard
          label="Needs Follow-up"
          value={isLoading ? '—' : displayMetrics.leadsRequiringFollowupCount}
          tone="warning"
          hint="Open leads with tasks"
        />
        <MetricCard
          label="Open Pipeline"
          value={
            isLoading
              ? '—'
              : formatZarFromCents(displayMetrics.openPipelineValueCents, { compact: true })
          }
          hint="Active deal total"
        />
        <MetricCard
          label="Won Deal Value"
          value={
            isLoading
              ? '—'
              : formatZarFromCents(displayMetrics.wonDealValueCents, { compact: true })
          }
          tone="success"
          hint="Converted revenue"
        />
        <MetricCard
          label="Weighted Pipeline"
          value={
            isLoading
              ? '—'
              : formatZarFromCents(displayMetrics.weightedPipelineValueCents, { compact: true })
          }
          tone="accent"
          hint="Probability-adjusted"
        />
      </div>

      {/* Search & Multi-Filter Bar */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="flex-1 min-w-[220px]">
            <SearchInput
              value={filters.search}
              onChange={(val) => setFilters((f) => ({ ...f, search: val }))}
              placeholder="Search business, contact, email, phone, service, notes..."
              aria-label="Search pipeline leads"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Select
              aria-label="Filter by stage"
              value={filters.stage}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  stage: e.target.value as 'all' | CanonicalPipelineStage,
                }))
              }
            >
              <option value="all">All Stages</option>
              {CANONICAL_PIPELINE_STAGES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by assigned administrator"
              value={filters.assignedAdminId}
              onChange={(e) => setFilters((f) => ({ ...f, assignedAdminId: e.target.value }))}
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
              aria-label="Filter by lead source"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
            >
              <option value="all">All Sources</option>
              {availableSources.map((src) => (
                <option key={src.value} value={src.value}>
                  {src.label}
                </option>
              ))}
            </Select>

            <Button
              variant={showAdvancedFilters ? 'primary' : 'secondary'}
              size="md"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            >
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-sm bg-[var(--portal-accent)] text-white text-[10px] font-mono font-bold tabular-nums leading-none">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Advanced Multi-Filter Row */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-[var(--portal-border)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <Field label="Requested Service">
              <Select
                aria-label="Filter by service"
                value={filters.service}
                onChange={(e) => setFilters((f) => ({ ...f, service: e.target.value }))}
              >
                <option value="all">All Services</option>
                {availableServices.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Follow-up Status">
              <Select
                aria-label="Filter by follow-up status"
                value={filters.followupStatus}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    followupStatus: e.target.value as PipelineFilterState['followupStatus'],
                  }))
                }
              >
                <option value="all">Any Follow-up Status</option>
                <option value="needs_followup">Needs Follow-up</option>
                <option value="overdue">Overdue Follow-up</option>
                <option value="none">No Open Follow-ups</option>
              </Select>
            </Field>

            <Field label="Created From">
              <Input
                type="date"
                aria-label="Created from date"
                value={filters.dateFrom}
                onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
              />
            </Field>

            <Field label="Created To">
              <Input
                type="date"
                aria-label="Created to date"
                value={filters.dateTo}
                onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
              />
            </Field>

            <Field label="Min Deal (ZAR)">
              <Input
                type="number"
                min="0"
                placeholder="0"
                aria-label="Minimum deal value in ZAR"
                value={filters.minDealRands}
                onChange={(e) => setFilters((f) => ({ ...f, minDealRands: e.target.value }))}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field label="Max Deal (ZAR)">
              <Input
                type="number"
                min="0"
                placeholder="Any"
                aria-label="Maximum deal value in ZAR"
                value={filters.maxDealRands}
                onChange={(e) => setFilters((f) => ({ ...f, maxDealRands: e.target.value }))}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>
        )}

        {/* Active Filter Summary */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--portal-border)] text-xs">
            <span className="text-[var(--portal-text-secondary)]">
              Showing <strong className="text-[var(--portal-text)]">{filteredLeads.length}</strong> of{' '}
              <span className="tabular-nums">{leads.length}</span> leads ({activeFilterCount}{' '}
              {activeFilterCount === 1 ? 'filter' : 'filters'} active)
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              leftIcon={<RotateCcw className="w-3 h-3" />}
            >
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {/* Action Feedback / Rollback Banner */}
      {actionBanner && (
        <NoticeBanner
          tone={actionBanner.type === 'success' ? 'success' : 'danger'}
          message={actionBanner.message}
          onDismiss={() => setActionBanner(null)}
        />
      )}

      {/* API Error + Retry State */}
      {loadError && !isLoading && (
        <ErrorBanner
          title="Unable to load CRM pipeline"
          message={loadError}
          onRetry={() => loadPipelineData(false)}
        />
      )}

      {/* Loading Skeleton State */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {CANONICAL_PIPELINE_STAGES.slice(0, 6).map((st) => (
            <SkeletonCard key={st.value} rows={4} />
          ))}
        </div>
      ) : !loadError && leads.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<Briefcase className="w-5 h-5" />}
            title="No leads in pipeline yet"
            description="Inbound enquiries from the public website and partner referrals appear here automatically, or you can add an opportunity directly."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowCreateModal(true)}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Add First Lead
              </Button>
            }
          />
        </Card>
      ) : !loadError && filteredLeads.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<SlidersHorizontal className="w-5 h-5" />}
            title="No leads match your current filters"
            description="Try clearing or adjusting your search term, stage, assignee, date range, or deal value filters."
            action={
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear All Filters
              </Button>
            }
          />
        </Card>
      ) : !loadError && viewMode === 'board' ? (
        /* CANONICAL 7-STAGE KANBAN BOARD */
        <div className="flex flex-col gap-3">
          {/* Mobile Stage Switcher */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1">
            {visibleStages.map((stage) => {
              const count = computedFilteredMetrics.stageCounts[stage.value];
              const isSelected = mobileStage === stage.value;
              return (
                <button
                  key={stage.value}
                  type="button"
                  onClick={() => setMobileStage(stage.value)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-[var(--portal-btn-primary-bg)] border-transparent text-[var(--portal-btn-primary-text)] font-semibold'
                      : 'bg-[var(--portal-surface)] border-[var(--portal-border)] text-[var(--portal-text-secondary)]'
                  )}
                >
                  <span>{stage.label}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">({count})</span>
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
                      const droppedId = draggedLeadId || e.dataTransfer.getData('text/plain');
                      setDraggedLeadId(null);
                      const targetLead = leads.find((l) => l.id === droppedId);
                      if (targetLead) {
                        handleRequestStageChange(targetLead, stage.value);
                      }
                    }}
                    className={cn(
                      'rounded-xl border border-t-2 flex flex-col min-h-[380px] transition-colors',
                      stage.columnAccentClass,
                      stage.value === mobileStage ? 'flex' : 'hidden md:flex',
                      isDropTarget
                        ? 'border-[var(--portal-accent)] bg-[var(--portal-accent-soft)]'
                        : 'bg-[var(--portal-surface-subtle)] border-[var(--portal-border)]'
                    )}
                  >
                    {/* Column Header */}
                    <div className="p-3 border-b border-[var(--portal-border)] flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={cn('w-2 h-2 rounded-xs shrink-0', stage.dotClass)} />
                          <span className="text-xs font-semibold text-[var(--portal-text)] truncate">
                            {stage.label}
                          </span>
                        </div>
                        <Badge tone="neutral" size="sm" className="font-mono">
                          {colLeads.length}
                        </Badge>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)]">
                        {formatZarFromCents(colValueCents)}
                      </div>
                    </div>

                    {/* Column Cards */}
                    <div className="p-2.5 flex flex-col gap-2.5 flex-1">
                      {colLeads.length === 0 ? (
                        <div className="flex-1 min-h-[120px] rounded-lg border border-dashed border-[var(--portal-border)] flex items-center justify-center p-4 text-center text-[11px] text-[var(--portal-text-muted)]">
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
                              className={cn(
                                'group p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] cursor-pointer transition-colors flex flex-col gap-2',
                                'hover:border-[var(--portal-border-strong)]',
                                isUpdating && 'opacity-60 pointer-events-none'
                              )}
                            >
                              {/* Top Row */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-xs text-[var(--portal-text)] leading-snug truncate group-hover:text-[var(--portal-accent-text)] transition-colors">
                                    {lead.businessName || lead.fullName}
                                  </div>
                                  {lead.businessName &&
                                    lead.fullName &&
                                    lead.businessName.toLowerCase() !== lead.fullName.toLowerCase() && (
                                      <div className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                                        {lead.fullName}
                                      </div>
                                    )}
                                </div>
                                <GripVertical
                                  className="w-3.5 h-3.5 shrink-0 text-[var(--portal-text-muted)] opacity-40 group-hover:opacity-80 mt-0.5"
                                  aria-hidden="true"
                                />
                              </div>

                              {/* Service & Source */}
                              <div className="text-[11px] text-[var(--portal-text-muted)] truncate">
                                <span>{lead.serviceInterested || lead.requestedService || 'Managed Cloud'}</span>
                                <span className="mx-1.5 opacity-50">·</span>
                                <span className="capitalize">{lead.leadSource || lead.source || 'Direct'}</span>
                              </div>

                              {/* Deal Value & Probability */}
                              <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                                <span className="font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                                  {dealCents > 0
                                    ? formatZarFromCents(dealCents)
                                    : lead.budgetRange || 'R 0'}
                                </span>
                                <span
                                  className={cn(
                                    'text-[11px] font-mono tabular-nums',
                                    stage.value === 'won'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : stage.value === 'lost'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[var(--portal-text-muted)]'
                                  )}
                                >
                                  {probPct}%
                                </span>
                              </div>

                              {/* Assigned Admin & Next Follow-up */}
                              <div className="pt-2 border-t border-[var(--portal-border)] flex items-center justify-between gap-2 text-[11px]">
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1 truncate',
                                    adminLabel === 'Unassigned'
                                      ? 'text-[var(--portal-text-muted)]'
                                      : 'font-medium text-[var(--portal-text-secondary)]'
                                  )}
                                >
                                  <UserCheck className="w-3 h-3 shrink-0 opacity-70" />
                                  <span className="truncate">{adminLabel}</span>
                                </span>

                                {lead.nextFollowupAt ? (
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1 font-mono tabular-nums shrink-0',
                                      overdueCount > 0
                                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                        : 'text-amber-600 dark:text-amber-400 font-medium'
                                    )}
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
                                  <span className="font-mono tabular-nums shrink-0 text-[var(--portal-text-muted)]">
                                    {formatShortDate(lead.createdAt)}
                                  </span>
                                )}
                              </div>

                              {/* Accessible Inline Stage Switcher */}
                              <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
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
                                  className="w-full px-2 py-1 rounded-md border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)] text-[11px] font-medium cursor-pointer focus:outline-none focus:border-[var(--portal-accent)]"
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
        /* HIGH-DENSITY LIST VIEW */
        <Card padding="none" className="overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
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
              <tbody className="divide-y divide-[var(--portal-border)]">
                {listLeads.map((lead) => {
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
                      className="cursor-pointer transition-colors hover:bg-[var(--portal-surface-hover)]/45"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--portal-text)]">
                          {lead.businessName || lead.fullName}
                        </div>
                        <div className="text-[11px] text-[var(--portal-text-secondary)]">
                          {lead.fullName} · <span className="font-mono">{lead.email}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--portal-text)]">
                          {lead.serviceInterested || lead.requestedService}
                        </div>
                        <div className="text-[11px] capitalize text-[var(--portal-text-muted)]">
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
                          className={cn(
                            'px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer',
                            stageMeta.badgeClass
                          )}
                        >
                          {CANONICAL_PIPELINE_STAGES.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              className="bg-[var(--portal-surface)] text-[var(--portal-text)]"
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                        {formatZarFromCents(dealCents)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {probPct}%
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={
                            adminLabel === 'Unassigned'
                              ? 'text-[var(--portal-text-muted)]'
                              : 'font-medium text-[var(--portal-text)]'
                          }
                        >
                          {adminLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                        {lead.nextFollowupAt ? (
                          <span
                            className={
                              (lead.overdueFollowupsCount ?? 0) > 0
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {formatShortDate(lead.nextFollowupAt)}
                          </span>
                        ) : (
                          <span className="text-[var(--portal-text-muted)]">None</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate(`/admin/crm/leads/${lead.id}`)}
                          rightIcon={<ArrowUpRight className="w-3 h-3" />}
                        >
                          Open
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[var(--portal-border)]">
            {listLeads.map((lead) => {
              const stage = resolveLeadStage(lead);
              const stageMeta = getStageMeta(stage);
              const dealCents = resolveLeadDealValueCents(lead);
              const probPct = resolveLeadProbabilityPercent(lead);
              const adminLabel = resolveAssignedAdminLabel(lead);
              const isUpdating = updatingLeadId === lead.id;

              return (
                <div
                  key={lead.id}
                  onClick={() => navigate(`/admin/crm/leads/${lead.id}`)}
                  className="p-4 flex flex-col gap-2.5 cursor-pointer hover:bg-[var(--portal-surface-hover)]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--portal-text)] truncate">
                        {lead.businessName || lead.fullName}
                      </div>
                      <div className="text-xs text-[var(--portal-text-secondary)] truncate">
                        {lead.fullName} · {lead.email}
                      </div>
                    </div>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[var(--portal-text)] shrink-0">
                      {formatZarFromCents(dealCents)} ({probPct}%)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--portal-text-muted)]">
                      {lead.serviceInterested || lead.requestedService} · {adminLabel}
                    </span>
                    <div onClick={(e) => e.stopPropagation()}>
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
                        className={cn(
                          'px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer',
                          stageMeta.badgeClass
                        )}
                      >
                        {CANONICAL_PIPELINE_STAGES.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-[var(--portal-surface)] text-[var(--portal-text)]"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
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

      {/* CONVERT LEAD MODAL */}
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
