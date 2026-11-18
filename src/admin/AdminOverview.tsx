import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { fetchSessionDashboard, clearSessionDashboardCache } from '../lib/sessionDashboardCache';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  MetricCard,
  NoticeBanner,
  SkeletonCard,
  cn,
} from '../components/portal-ui';
import {
  Clock,
  Calendar,
  ArrowRight,
  AlertCircle,
  Bell,
  Share2,
  TrendingUp,
  Users,
  FolderGit2,
  Globe,
  LifeBuoy,
  Receipt,
  Sparkles,
} from 'lucide-react';

interface WidgetState<T = any> {
  status: 'ok' | 'error';
  data: T | null;
  error: string | null;
}

function formatRandFromCents(cents: number | null | undefined): string {
  const val = Math.round((Number(cents) || 0) / 100);
  return `R ${val.toLocaleString('en-ZA')}`;
}

function formatDateLabel(dateStr: string | null | undefined, fallback = 'Not scheduled'): string {
  if (!dateStr) return fallback;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('en-ZA', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function formatStatusLabel(value: string | null | undefined): string {
  if (!value) return 'unknown';
  return String(value).replace(/_/g, ' ');
}

export function AdminOverview() {
  const { token, isLoading: authLoading } = usePortalAuth();
  const { navigate } = useRouter();

  const [overviewData, setOverviewData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const handleRetry = useCallback(() => {
    clearSessionDashboardCache(token || undefined, 'admin-dashboard-overview');
    setReloadNonce((n) => n + 1);
  }, [token]);

  useEffect(() => {
    if (authLoading) return;

    if (!token) {
      setOverviewData(null);
      setError('Administrator session token is missing. Please sign in again.');
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    async function loadAdminOverview() {
      try {
        setIsLoading(true);
        setError(null);
        const json = await fetchSessionDashboard('admin-dashboard-overview', token || '', async () => {
          const res = await fetch('/api/portal/admin/overview', {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });

          let payload: any = null;
          try {
            payload = await res.json();
          } catch {
            payload = null;
          }

          if (!res.ok) {
            throw new Error(
              payload?.error || `Failed to load administrative overview (HTTP ${res.status})`
            );
          }
          if (!payload?.success || !payload?.data) {
            throw new Error(
              payload?.error || 'Unexpected response format from administrative overview endpoint.'
            );
          }
          return payload;
        });

        if (!cancelled) {
          setOverviewData(json.data);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || 'Error loading dashboard');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadAdminOverview();

    return () => {
      cancelled = true;
    };
  }, [token, authLoading, reloadNonce]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <SkeletonCard key={idx} rows={2} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard rows={5} />
          <SkeletonCard rows={5} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard rows={5} />
          <SkeletonCard rows={5} />
        </div>
      </div>
    );
  }

  if (error || !overviewData) {
    return (
      <ErrorBanner
        title="Unable to load administrative overview"
        message={error || 'Failed to load administrative data.'}
        onRetry={handleRetry}
      />
    );
  }

  const widgets: Record<string, WidgetState> = overviewData?.widgets || {};

  const clientsW = widgets.clients;
  const leadsW = widgets.leads;
  const projectsW = widgets.projects;
  const deliverablesW = widgets.deliverables;
  const followupsW = widgets.followups;
  const ticketsW = widgets.tickets;
  const invoicesW = widgets.invoices;
  const paymentsW = widgets.payments;
  const subscriptionsW = widgets.subscriptions;
  const affiliatesW = widgets.affiliates;
  const notificationsW = widgets.notifications;

  const recentProjects = projectsW?.data?.recentProjects || [];
  const projectStageBreakdown: Record<string, number> = projectsW?.data?.stageBreakdown || {};
  const latestTickets = ticketsW?.data?.latestTickets || [];
  const deliverablesList = deliverablesW?.data?.items || [];
  const followupsList = followupsW?.data?.items || [];
  const upcomingRenewals = subscriptionsW?.data?.upcomingRenewals || [];
  const recentLeads = leadsW?.data?.recentLeads || [];
  const pipelineBreakdown: Record<string, number> = leadsW?.data?.pipelineBreakdown || {};
  const adminNotifications = notificationsW?.data?.notifications || [];
  const auditActivity = notificationsW?.data?.auditActivity || [];

  const renderMetricUnavailable = (w?: WidgetState) => (
    <span
      title={w?.error || 'Metric unavailable'}
      className="text-xs font-mono text-rose-600 dark:text-rose-400 inline-flex items-center gap-1"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Unavailable</span>
    </span>
  );

  const stageOrder = ['new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost'];

  const criticalTicketsCount = Number(ticketsW?.data?.criticalTicketsCount ?? 0);
  const newLeadsCount = Number(leadsW?.data?.newLeadsCount ?? 0);
  const outstandingCents = Number(invoicesW?.data?.outstandingInvoiceTotalCents ?? 0);
  const pendingFollowupsCount = followupsList.length;

  const attentionItems: string[] = [];
  if (criticalTicketsCount > 0) {
    attentionItems.push(`${criticalTicketsCount} critical support ${criticalTicketsCount === 1 ? 'request' : 'requests'}`);
  }
  if (newLeadsCount > 0) {
    attentionItems.push(`${newLeadsCount} new ${newLeadsCount === 1 ? 'lead' : 'leads'} awaiting outreach`);
  }
  if (pendingFollowupsCount > 0) {
    attentionItems.push(`${pendingFollowupsCount} scheduled CRM ${pendingFollowupsCount === 1 ? 'follow-up' : 'follow-ups'}`);
  }
  if (outstandingCents > 0) {
    attentionItems.push(`${formatRandFromCents(outstandingCents)} outstanding receivables`);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Priority Operational Summary Strip */}
      {attentionItems.length > 0 && (
        <NoticeBanner
          tone={criticalTicketsCount > 0 ? 'warning' : 'info'}
          title="Operational Priorities"
          message={attentionItems.join(' · ')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {criticalTicketsCount > 0 && (
                <Button variant="secondary" size="sm" onClick={() => navigate('/admin/support')}>
                  Review Support
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => navigate('/admin/crm')}>
                Open Pipeline
              </Button>
            </div>
          }
        />
      )}

      {/* 1. Clickable Executive KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <MetricCard
          label="Active Clients"
          icon={<Users className="w-4 h-4" />}
          value={
            clientsW?.status === 'error'
              ? renderMetricUnavailable(clientsW)
              : clientsW?.data?.activeClientsCount ?? 0
          }
          hint={
            clientsW?.status === 'error'
              ? undefined
              : `${clientsW?.data?.totalClientsCount ?? 0} total accounts`
          }
          onClick={() => navigate('/admin/clients')}
        />

        <MetricCard
          label="New Leads"
          icon={<Sparkles className="w-4 h-4" />}
          tone={newLeadsCount > 0 ? 'accent' : 'neutral'}
          value={
            leadsW?.status === 'error'
              ? renderMetricUnavailable(leadsW)
              : leadsW?.data?.newLeadsCount ?? 0
          }
          hint={
            leadsW?.status === 'error'
              ? undefined
              : `${leadsW?.data?.totalLeadsCount ?? 0} in pipeline`
          }
          onClick={() => navigate('/admin/crm')}
        />

        <MetricCard
          label="Active Projects"
          icon={<FolderGit2 className="w-4 h-4" />}
          value={
            projectsW?.status === 'error'
              ? renderMetricUnavailable(projectsW)
              : projectsW?.data?.activeProjectsCount ?? 0
          }
          hint={
            projectsW?.status === 'error'
              ? undefined
              : `${projectsW?.data?.totalProjectsCount ?? 0} total projects`
          }
          onClick={() => navigate('/admin/projects')}
        />

        <MetricCard
          label="Subscriptions"
          icon={<Globe className="w-4 h-4" />}
          value={
            subscriptionsW?.status === 'error'
              ? renderMetricUnavailable(subscriptionsW)
              : subscriptionsW?.data?.activeSubscriptionsCount ?? 0
          }
          hint="Active services"
          onClick={() => navigate('/admin/services')}
        />

        <MetricCard
          label="Support Queue"
          icon={<LifeBuoy className="w-4 h-4" />}
          tone={criticalTicketsCount > 0 ? 'danger' : 'neutral'}
          value={
            ticketsW?.status === 'error'
              ? renderMetricUnavailable(ticketsW)
              : ticketsW?.data?.pendingTicketsCount ?? 0
          }
          hint={
            criticalTicketsCount > 0 ? `${criticalTicketsCount} critical priority` : 'Open tickets'
          }
          onClick={() => navigate('/admin/support')}
        />

        <MetricCard
          label="Outstanding"
          icon={<Receipt className="w-4 h-4" />}
          tone={outstandingCents > 0 ? 'warning' : 'success'}
          value={
            invoicesW?.status === 'error'
              ? renderMetricUnavailable(invoicesW)
              : formatRandFromCents(invoicesW?.data?.outstandingInvoiceTotalCents)
          }
          hint={
            paymentsW?.status === 'error'
              ? 'Collected: unavailable'
              : `Collected: ${formatRandFromCents(paymentsW?.data?.collectedPaymentsTotalCents)}`
          }
          onClick={() => navigate('/admin/finance')}
        />
      </div>

      {/* 2. CRM Pipeline Breakdown & Affiliate Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CRM Pipeline Breakdown */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
                CRM Pipeline Breakdown
              </h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/crm')}>
              Open pipeline
            </Button>
          </div>

          {leadsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={leadsW.error || 'Failed to load pipeline widget.'} />
            </div>
          ) : (leadsW?.data?.totalLeadsCount ?? 0) === 0 ? (
            <EmptyState
              title="No CRM leads recorded yet"
              description="Inbound enquiries and manually created opportunities will summarize here."
            />
          ) : (
            <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {stageOrder.map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => navigate('/admin/crm')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/crm'); } }}
                  className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 hover:border-[var(--portal-border-strong)] text-left flex flex-col gap-0.5 transition-colors cursor-pointer"
                >
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                    {stage}
                  </span>
                  <span className="text-base font-bold tabular-nums text-[var(--portal-text)]">
                    {pipelineBreakdown[stage] ?? 0}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Affiliate Performance */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
                Affiliate Performance
              </h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/affiliates')}>
              Manage partners
            </Button>
          </div>

          {affiliatesW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={affiliatesW.error || 'Failed to load affiliate metrics.'} />
            </div>
          ) : (affiliatesW?.data?.totalAffiliatesCount ?? 0) === 0 &&
            (affiliatesW?.data?.totalReferralsCount ?? 0) === 0 ? (
            <EmptyState
              title="No affiliate activity recorded"
              description="Approved partners, attributed referrals, and commission payouts will appear here."
            />
          ) : (
            <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-col gap-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Approved
                </span>
                <span className="text-base font-bold tabular-nums text-[var(--portal-text)]">
                  {affiliatesW?.data?.approvedAffiliatesCount ?? 0}
                  <span className="text-[11px] font-mono font-normal text-[var(--portal-text-muted)]">
                    {' '}
                    / {affiliatesW?.data?.totalAffiliatesCount ?? 0}
                  </span>
                </span>
              </div>

              <div className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-col gap-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Referrals
                </span>
                <span className="text-base font-bold tabular-nums text-[var(--portal-text)]">
                  {affiliatesW?.data?.totalReferralsCount ?? 0}
                  <span className="text-[11px] font-mono font-normal text-[var(--portal-text-muted)]">
                    {' '}
                    ({affiliatesW?.data?.activeClientReferralsCount ?? 0} won)
                  </span>
                </span>
              </div>

              <div className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-col gap-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Comm. Due
                </span>
                <span className="text-sm font-bold tabular-nums text-[var(--portal-text)] truncate">
                  {formatRandFromCents(
                    (affiliatesW?.data?.pendingCommissionsCents ?? 0) +
                      (affiliatesW?.data?.approvedCommissionsCents ?? 0)
                  )}
                </span>
              </div>

              <div className="p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-col gap-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Paid Out
                </span>
                <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                  {formatRandFromCents(affiliatesW?.data?.paidCommissionsCents)}
                </span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* 3. Active Projects & Support Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Active Projects */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Active Projects
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/projects')}>
              View all
            </Button>
          </div>

          {projectsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={projectsW.error || 'Failed to load projects.'} />
            </div>
          ) : recentProjects.length === 0 ? (
            <EmptyState title="No active client projects yet" />
          ) : (
            <>
              <div className="divide-y divide-[var(--portal-border)]">
                {recentProjects.map((p: any) => (
                  <div
                    key={p.id}
                    onClick={() => navigate('/admin/projects')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/projects'); } }}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold text-[var(--portal-text)] truncate">
                        {p.title}
                      </span>
                      <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                        {p.clientBusiness} · Target: {formatDateLabel(p.targetDeliveryDate, 'TBD')}
                      </span>
                    </div>
                    <Badge tone={p.stage === 'Completed' ? 'success' : 'neutral'} size="sm">
                      {p.stage}
                    </Badge>
                  </div>
                ))}
              </div>
              {Object.entries(projectStageBreakdown).some(([, count]) => Number(count) > 0) && (
                <div className="px-5 py-3 border-t border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/40 flex flex-wrap gap-2">
                  {Object.entries(projectStageBreakdown)
                    .filter(([, count]) => Number(count) > 0)
                    .map(([stage, count]) => (
                      <Badge key={stage} tone="neutral" size="sm">
                        {stage}: {count}
                      </Badge>
                    ))}
                </div>
              )}
            </>
          )}
        </Card>

        {/* Support Requests Needing Attention */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Support Requests Needing Attention
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/support')}>
              View all
            </Button>
          </div>

          {ticketsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={ticketsW.error || 'Failed to load support queue.'} />
            </div>
          ) : latestTickets.length === 0 ? (
            <EmptyState title="No open support tickets needing attention" />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {latestTickets.map((t: any) => {
                const prio = String(t.priority || '').toLowerCase();
                const st = String(t.status || '').toLowerCase();
                return (
                  <div
                    key={t.id}
                    onClick={() => navigate('/admin/support')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/support'); } }}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[var(--portal-text-muted)]">
                          #{t.shortRef}
                        </span>
                        <span className="font-semibold text-[var(--portal-text)] truncate">
                          {t.subject}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                        {t.clientBusiness} · {t.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge
                        tone={
                          prio === 'critical'
                            ? 'danger'
                            : prio === 'high'
                            ? 'warning'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {t.priority}
                      </Badge>
                      <Badge
                        tone={st === 'resolved' || st === 'closed' ? 'success' : 'info'}
                        size="sm"
                      >
                        {formatStatusLabel(t.status)}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* 4. Recent Inquiries & Inbound Leads */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Recent Inquiries & Inbound Leads
            </h2>
            <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
              Latest submissions received across the commercial pipeline
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            onClick={() => navigate('/admin/crm')}
          >
            Manage leads
          </Button>
        </div>

        {leadsW?.status === 'error' ? (
          <div className="p-4">
            <ErrorBanner message={leadsW.error || 'Failed to load recent inquiries.'} />
          </div>
        ) : recentLeads.length === 0 ? (
          <EmptyState title="No recent inquiries recorded yet" />
        ) : (
          <div className="divide-y divide-[var(--portal-border)]">
            {recentLeads.map((act: any) => (
              <div
                key={act.id}
                onClick={() => navigate('/admin/crm')}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/crm'); } }}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
              >
                <div className="flex flex-col min-w-0 gap-0.5">
                  <span className="font-semibold text-[var(--portal-text)] truncate">
                    {act.description}
                  </span>
                  <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                    {act.actorName} ({act.email}) · Source: {act.leadSource} · Stage:{' '}
                    {act.pipelineStage}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                  {formatDateLabel(act.timestamp, 'Recent')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 5. Project Deliverables & Upcoming CRM Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Deliverables Due Soon */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Project Deliverables Due
            </h2>
            <Clock className="w-4 h-4 text-[var(--portal-text-muted)]" />
          </div>

          {deliverablesW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={deliverablesW.error || 'Failed to load deliverables.'} />
            </div>
          ) : deliverablesList.length === 0 ? (
            <EmptyState title="No pending project deliverables" />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {deliverablesList.map((task: any) => (
                <div
                  key={task.id}
                  onClick={() => navigate('/admin/projects')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/projects'); } }}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-[var(--portal-text)] truncate">
                      {task.milestoneTitle}
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                      {task.projectTitle} · {formatStatusLabel(task.status)}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                    {formatDateLabel(task.dueDate, 'No due date')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Upcoming CRM Follow-ups */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Upcoming CRM Follow-ups
            </h2>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin/followups')}>
              View all
            </Button>
          </div>

          {followupsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={followupsW.error || 'Failed to load CRM follow-ups.'} />
            </div>
          ) : followupsList.length === 0 ? (
            <EmptyState title="No pending CRM follow-ups scheduled" />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {followupsList.map((item: any) => (
                <div
                  key={item.id}
                  onClick={() =>
                    navigate(`/admin/followups?followupId=${encodeURIComponent(item.id)}`)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      navigate(`/admin/followups?followupId=${encodeURIComponent(item.id)}`);
                    }
                  }}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-[var(--portal-text)] truncate">
                      {item.leadName} ({item.followupType})
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                      {item.notes || 'Scheduled follow-up'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                    {formatDateLabel(item.scheduledAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 6. Hosting Renewals & Admin Notifications / Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Renewals */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
              Hosting & Subscription Renewals
            </h2>
            <Calendar className="w-4 h-4 text-[var(--portal-text-muted)]" />
          </div>

          {subscriptionsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={subscriptionsW.error || 'Failed to load renewals.'} />
            </div>
          ) : upcomingRenewals.length === 0 ? (
            <EmptyState title="No active subscriptions or upcoming renewals" />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {upcomingRenewals.map((item: any) => (
                <div
                  key={item.id}
                  onClick={() => navigate('/admin/services')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigate('/admin/services'); } }}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--portal-surface-subtle)]/60 transition-colors cursor-pointer"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-[var(--portal-text)] truncate">
                      {item.domain || item.serviceType}
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                      {item.clientName} · {item.serviceType} ({item.billingInterval})
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                    {formatDateLabel(item.renewalDate, 'Active')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Notifications & Audit Activity */}
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[var(--portal-text)]">
                Notifications & Activity
              </h2>
              {notificationsW?.status === 'ok' &&
                (notificationsW?.data?.unreadNotificationsCount ?? 0) > 0 && (
                  <Badge tone="accent" size="sm">
                    {notificationsW.data.unreadNotificationsCount} unread
                  </Badge>
                )}
            </div>
            <Bell className="w-4 h-4 text-[var(--portal-text-muted)]" />
          </div>

          {notificationsW?.status === 'error' ? (
            <div className="p-4">
              <ErrorBanner message={notificationsW.error || 'Failed to load activity feed.'} />
            </div>
          ) : adminNotifications.length === 0 && auditActivity.length === 0 ? (
            <EmptyState title="No recent notifications or audit activity" />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {adminNotifications.slice(0, 3).map((n: any) => (
                <div
                  key={`notif-${n.id}`}
                  className={cn(
                    'px-5 py-3.5 flex items-center justify-between gap-3 text-xs',
                    !n.read && !n.is_read && 'bg-[var(--portal-surface-subtle)]/40'
                  )}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-[var(--portal-text)] truncate">
                      {n.title}
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                      {n.message}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                    {formatDateLabel(n.created_at)}
                  </span>
                </div>
              ))}
              {auditActivity.slice(0, 3).map((log: any) => (
                <div
                  key={`audit-${log.id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold text-[var(--portal-text)] truncate">
                      {log.action}
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-secondary)] truncate">
                      {log.actor_name} · {log.description}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0">
                    {formatDateLabel(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
