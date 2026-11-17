import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { fetchSessionDashboard, clearSessionDashboardCache } from '../lib/sessionDashboardCache';
import {
  Clock,
  Calendar,
  ArrowRight,
  Loader2,
  AlertCircle,
  Bell,
  Share2,
  TrendingUp,
} from 'lucide-react';

interface WidgetState<T = any> {
  status: 'ok' | 'error';
  data: T | null;
  error: string | null;
}

function formatRandFromCents(cents: number | null | undefined): string {
  const val = Math.round((Number(cents) || 0) / 100);
  return `R ${val.toLocaleString()}`;
}

function formatDateLabel(dateStr: string | null | undefined, fallback = 'Not scheduled'): string {
  if (!dateStr) return fallback;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString();
}

function formatStatusLabel(value: string | null | undefined): string {
  if (!value) return 'unknown';
  return String(value).replace(/_/g, ' ');
}

function WidgetErrorBanner({
  message,
  isDark,
}: {
  message?: string | null;
  isDark: boolean;
}) {
  return (
    <div
      className={`p-4 m-3 rounded-xl border flex items-start gap-2.5 text-xs ${
        isDark
          ? 'bg-red-500/10 border-red-500/20 text-red-400'
          : 'bg-red-50 border-red-200 text-red-700'
      }`}
      role="alert"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="font-semibold">Unable to load this section</p>
        {message && <p className="text-[11px] opacity-80 break-words mt-0.5">{message}</p>}
      </div>
    </div>
  );
}

export function AdminOverview() {
  const { token, isLoading: authLoading } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [overviewData, setOverviewData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
            throw new Error(payload?.error || `Failed to load administrative overview (HTTP ${res.status})`);
          }
          if (!payload?.success || !payload?.data) {
            throw new Error(payload?.error || 'Unexpected response format from administrative overview endpoint.');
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
  }, [token, authLoading]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading operations...</span>
      </div>
    );
  }

  if (error || !overviewData) {
    return (
      <div
        className={`p-6 rounded-2xl border text-center max-w-md mx-auto ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
        role="alert"
      >
        <AlertCircle className="w-6 h-6 text-[#EF4444] mx-auto mb-2" />
        <p className="text-xs">{error || 'Failed to load administrative data.'}</p>
      </div>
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

  const cardSurface = isDark
    ? 'bg-gradient-to-br from-[#14141A] to-[#0E0E13] border-white/[0.08]'
    : 'bg-gradient-to-br from-[#FFFFFF] to-[#F8FAFC] border-[#E2E8F0]';

  const panelSurface = `rounded-2xl border overflow-hidden shadow-xs transition-colors ${cardSurface}`;

  const renderMetricUnavailable = (w?: WidgetState) => (
    <span
      title={w?.error || 'Metric unavailable'}
      className="text-xs font-mono text-red-500 flex items-center gap-1 mt-0.5"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Unavailable</span>
    </span>
  );

  const stageOrder = ['new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost'];

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Compact Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Clients (Active / Total) */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            Active Clients
          </span>
          {clientsW?.status === 'error' ? (
            renderMetricUnavailable(clientsW)
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold">{clientsW?.data?.activeClientsCount ?? 0}</span>
              <span className={`text-[11px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                / {clientsW?.data?.totalClientsCount ?? 0} total
              </span>
            </div>
          )}
        </div>

        {/* New Leads */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            New Leads
          </span>
          {leadsW?.status === 'error' ? (
            renderMetricUnavailable(leadsW)
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold">{leadsW?.data?.newLeadsCount ?? 0}</span>
              <span className={`text-[11px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                / {leadsW?.data?.totalLeadsCount ?? 0} total
              </span>
            </div>
          )}
        </div>

        {/* Active Projects */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            Active Projects
          </span>
          {projectsW?.status === 'error' ? (
            renderMetricUnavailable(projectsW)
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold">{projectsW?.data?.activeProjectsCount ?? 0}</span>
              <span className={`text-[11px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                / {projectsW?.data?.totalProjectsCount ?? 0} total
              </span>
            </div>
          )}
        </div>

        {/* Active Subscriptions (managedWebsitesCount) */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            Subscriptions
          </span>
          {subscriptionsW?.status === 'error' ? (
            renderMetricUnavailable(subscriptionsW)
          ) : (
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold">{subscriptionsW?.data?.activeSubscriptionsCount ?? 0}</span>
              <span className={`text-[11px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                active
              </span>
            </div>
          )}
        </div>

        {/* Support Requests */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            Support Requests
          </span>
          {ticketsW?.status === 'error' ? (
            renderMetricUnavailable(ticketsW)
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-bold">{ticketsW?.data?.pendingTicketsCount ?? 0}</span>
              {(ticketsW?.data?.criticalTicketsCount ?? 0) > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-red-500/20 text-red-500 font-bold">
                  {ticketsW.data.criticalTicketsCount} critical
                </span>
              )}
            </div>
          )}
        </div>

        {/* Outstanding Invoices & Collected Payments */}
        <div className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 shadow-xs transition-colors ${cardSurface}`}>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
            Outstanding
          </span>
          {invoicesW?.status === 'error' ? (
            renderMetricUnavailable(invoicesW)
          ) : (
            <span className="text-lg sm:text-xl font-bold truncate">
              {formatRandFromCents(invoicesW?.data?.outstandingInvoiceTotalCents)}
            </span>
          )}
          {paymentsW?.status === 'error' ? (
            <span className="text-[10px] font-mono text-red-500">Collected: unavailable</span>
          ) : (
            <span className={`text-[10px] font-mono truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
              Collected: {formatRandFromCents(paymentsW?.data?.collectedPaymentsTotalCents)}
            </span>
          )}
        </div>
      </div>

      {/* 2. CRM Pipeline Breakdown & Affiliate Programme Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CRM Pipeline Breakdown */}
        <div className={panelSurface}>
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 opacity-60" />
              <h3 className="text-sm font-bold tracking-tight">CRM Pipeline Breakdown</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/crm')}
              className={`text-xs hover:underline cursor-pointer ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}
            >
              Open pipeline
            </button>
          </div>
          {leadsW?.status === 'error' ? (
            <WidgetErrorBanner message={leadsW.error} isDark={isDark} />
          ) : (leadsW?.data?.totalLeadsCount ?? 0) === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">No CRM leads recorded yet.</div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {stageOrder.map((stage) => (
                <div
                  key={stage}
                  className={`p-2.5 rounded-xl border text-xs flex flex-col gap-0.5 ${
                    isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
                >
                  <span className={`text-[10px] font-mono uppercase ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                    {stage}
                  </span>
                  <span className="text-base font-bold">{pipelineBreakdown[stage] ?? 0}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Affiliate Performance */}
        <div className={panelSurface}>
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 opacity-60" />
              <h3 className="text-sm font-bold tracking-tight">Affiliate Performance</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/affiliates')}
              className={`text-xs hover:underline cursor-pointer ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}
            >
              Manage partners
            </button>
          </div>
          {affiliatesW?.status === 'error' ? (
            <WidgetErrorBanner message={affiliatesW.error} isDark={isDark} />
          ) : (affiliatesW?.data?.totalAffiliatesCount ?? 0) === 0 &&
            (affiliatesW?.data?.totalReferralsCount ?? 0) === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">No affiliate partners or referrals recorded yet.</div>
          ) : (
            <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div
                className={`p-2.5 rounded-xl border text-xs flex flex-col gap-0.5 ${
                  isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                  Approved
                </span>
                <span className="text-base font-bold">
                  {affiliatesW?.data?.approvedAffiliatesCount ?? 0}
                  <span className="text-[10px] font-mono font-normal opacity-60">
                    {' '}
                    / {affiliatesW?.data?.totalAffiliatesCount ?? 0}
                  </span>
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-xs flex flex-col gap-0.5 ${
                  isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                  Referrals
                </span>
                <span className="text-base font-bold">
                  {affiliatesW?.data?.totalReferralsCount ?? 0}
                  <span className="text-[10px] font-mono font-normal opacity-60">
                    {' '}
                    ({affiliatesW?.data?.activeClientReferralsCount ?? 0} won)
                  </span>
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-xs flex flex-col gap-0.5 ${
                  isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                  Comm. Due
                </span>
                <span className="text-sm font-bold truncate">
                  {formatRandFromCents(
                    (affiliatesW?.data?.pendingCommissionsCents ?? 0) +
                      (affiliatesW?.data?.approvedCommissionsCents ?? 0)
                  )}
                </span>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-xs flex flex-col gap-0.5 ${
                  isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                  Paid Out
                </span>
                <span className="text-sm font-bold truncate">
                  {formatRandFromCents(affiliatesW?.data?.paidCommissionsCents)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Active Projects & Support Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Table: Active Projects */}
        <div className={panelSurface}>
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight">Active Projects</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/projects')}
              className={`text-xs hover:underline cursor-pointer ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}
            >
              View all
            </button>
          </div>

          {projectsW?.status === 'error' ? (
            <WidgetErrorBanner message={projectsW.error} isDark={isDark} />
          ) : recentProjects.length === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">No active client projects yet.</div>
          ) : (
            <>
              <div className="divide-y divide-inherit">
                {recentProjects.map((p: any) => (
                  <div
                    key={p.id}
                    className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs transition-colors ${
                      isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-white/80'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-semibold truncate">{p.title}</span>
                      <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                        {p.clientBusiness} · Target: {formatDateLabel(p.targetDeliveryDate, 'TBD')}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                        p.stage === 'Completed'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : isDark
                          ? 'bg-white/10 text-[#D4D4D8]'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {p.stage}
                    </span>
                  </div>
                ))}
              </div>
              <div className="px-4 sm:px-5 py-2.5 border-t border-inherit flex flex-wrap gap-2">
                {Object.entries(projectStageBreakdown)
                  .filter(([, count]) => Number(count) > 0)
                  .map(([stage, count]) => (
                    <span
                      key={stage}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                        isDark ? 'bg-white/[0.06] text-[#A1A1AA]' : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {stage}: {count}
                    </span>
                  ))}
              </div>
            </>
          )}
        </div>

        {/* Table: Latest Support Requests */}
        <div className={panelSurface}>
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight">Support Requests Needing Attention</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/support')}
              className={`text-xs hover:underline cursor-pointer ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}
            >
              View all
            </button>
          </div>

          {ticketsW?.status === 'error' ? (
            <WidgetErrorBanner message={ticketsW.error} isDark={isDark} />
          ) : latestTickets.length === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">No open support tickets needing attention.</div>
          ) : (
            <div className="divide-y divide-inherit">
              {latestTickets.map((t: any) => {
                const prio = String(t.priority || '').toLowerCase();
                const st = String(t.status || '').toLowerCase();
                return (
                  <div
                    key={t.id}
                    onClick={() => navigate('/admin/support')}
                    className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                      isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] opacity-70">#{t.shortRef}</span>
                        <span className="font-semibold truncate">{t.subject}</span>
                      </div>
                      <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                        {t.clientBusiness} · {t.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[9px] font-mono uppercase px-1.5 py-0.2 rounded font-semibold ${
                          prio === 'critical'
                            ? 'bg-red-500/20 text-red-500'
                            : prio === 'high'
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'opacity-60'
                        }`}
                      >
                        {t.priority}
                      </span>
                      <span
                        className={`text-[9px] font-mono uppercase px-1.5 py-0.2 rounded ${
                          st === 'resolved' || st === 'closed'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-blue-500/15 text-blue-500'
                        }`}
                      >
                        {formatStatusLabel(t.status)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 4. Real Inquiries & Lead Inbound Activity */}
      <div className={panelSurface}>
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold tracking-tight">Recent Inquiries & Inbound Leads</h3>
            <p className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
              Latest submissions received in management_leads
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/crm')}
            className={`text-xs hover:underline flex items-center gap-1 font-medium cursor-pointer ${
              isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'
            }`}
          >
            Manage leads <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {leadsW?.status === 'error' ? (
          <WidgetErrorBanner message={leadsW.error} isDark={isDark} />
        ) : recentLeads.length === 0 ? (
          <div className="p-6 text-center text-xs opacity-60">No recent inquiries recorded yet.</div>
        ) : (
          <div className="divide-y divide-inherit">
            {recentLeads.map((act: any) => (
              <div
                key={act.id}
                onClick={() => navigate('/admin/crm')}
                className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                  isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-white/80'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold truncate">{act.description}</span>
                  <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                    {act.actorName} ({act.email}) · Source: {act.leadSource} · Stage: {act.pipelineStage}
                  </span>
                </div>
                <span className="text-[10px] font-mono shrink-0 opacity-70">
                  {formatDateLabel(act.timestamp, 'Recent')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. Project Deliverables & Upcoming CRM Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Deliverables Due Soon */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 shadow-xs transition-colors ${cardSurface}`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <h3 className="text-sm font-bold tracking-tight">Project Deliverables Due</h3>
            <Clock className="w-4 h-4 opacity-50" />
          </div>

          {deliverablesW?.status === 'error' ? (
            <WidgetErrorBanner message={deliverablesW.error} isDark={isDark} />
          ) : deliverablesList.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">No pending project deliverables.</p>
          ) : (
            <div className="space-y-2">
              {deliverablesList.map((task: any) => (
                <div
                  key={task.id}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F1F5F9] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{task.milestoneTitle}</span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                      {task.projectTitle} · {formatStatusLabel(task.status)}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {formatDateLabel(task.dueDate, 'No due date')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming CRM Follow-ups */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 shadow-xs transition-colors ${cardSurface}`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <h3 className="text-sm font-bold tracking-tight">Upcoming CRM Follow-ups</h3>
            <button
              type="button"
              onClick={() => navigate('/admin/followups')}
              className={`text-xs hover:underline cursor-pointer ${isDark ? 'text-[#A1A1AA]' : 'text-[#64748B]'}`}
            >
              View all
            </button>
          </div>

          {followupsW?.status === 'error' ? (
            <WidgetErrorBanner message={followupsW.error} isDark={isDark} />
          ) : followupsList.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">No pending CRM follow-ups scheduled.</p>
          ) : (
            <div className="space-y-2">
              {followupsList.map((item: any) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/admin/followups?followupId=${encodeURIComponent(item.id)}`)}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors cursor-pointer ${
                    isDark ? 'bg-[#181820] border-white/[0.06] hover:border-blue-500/40' : 'bg-[#F1F5F9] border-[#E2E8F0] hover:border-blue-500/40'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">
                      {item.leadName} ({item.followupType})
                    </span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                      {item.notes || 'Scheduled follow-up'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {formatDateLabel(item.scheduledAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6. Hosting Renewals & Admin Notifications / Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Renewals */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 shadow-xs transition-colors ${cardSurface}`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <h3 className="text-sm font-bold tracking-tight">Hosting & Subscription Renewals</h3>
            <Calendar className="w-4 h-4 opacity-50" />
          </div>

          {subscriptionsW?.status === 'error' ? (
            <WidgetErrorBanner message={subscriptionsW.error} isDark={isDark} />
          ) : upcomingRenewals.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">No active subscriptions or upcoming renewals.</p>
          ) : (
            <div className="space-y-2">
              {upcomingRenewals.map((item: any) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F1F5F9] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{item.domain || item.serviceType}</span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                      {item.clientName} · {item.serviceType} ({item.billingInterval})
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {formatDateLabel(item.renewalDate, 'Active')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notifications & Audit Activity */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 shadow-xs transition-colors ${cardSurface}`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight">Notifications & Activity</h3>
              {notificationsW?.status === 'ok' &&
                (notificationsW?.data?.unreadNotificationsCount ?? 0) > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-500 font-bold">
                    {notificationsW.data.unreadNotificationsCount} unread
                  </span>
                )}
            </div>
            <Bell className="w-4 h-4 opacity-50" />
          </div>

          {notificationsW?.status === 'error' ? (
            <WidgetErrorBanner message={notificationsW.error} isDark={isDark} />
          ) : adminNotifications.length === 0 && auditActivity.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">No recent notifications or audit activity.</p>
          ) : (
            <div className="space-y-2">
              {adminNotifications.slice(0, 3).map((n: any) => (
                <div
                  key={`notif-${n.id}`}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F1F5F9] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{n.title}</span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                      {n.message}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {formatDateLabel(n.created_at)}
                  </span>
                </div>
              ))}
              {auditActivity.slice(0, 3).map((log: any) => (
                <div
                  key={`audit-${log.id}`}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                    isDark ? 'bg-[#181820] border-white/[0.06]' : 'bg-[#F1F5F9] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{log.action}</span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#64748B]'}`}>
                      {log.actor_name} · {log.description}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {formatDateLabel(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
