import React, { useState, useEffect } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { OverviewDashboardData, ClientProject, ClientManagementService } from '../types';
import { ProjectPipeline } from '../../components/ProjectPipeline';
import {
  Globe,
  LifeBuoy,
  Receipt,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Calendar,
  Clock,
  Server,
  CheckCircle2
} from 'lucide-react';

export function PortalOverview() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [data, setData] = useState<OverviewDashboardData | null>(null);
  const [activeProject, setActiveProject] = useState<ClientProject | null>(null);
  const [managementServices, setManagementServices] = useState<ClientManagementService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function fetchOverviewAndProjects() {
      try {
        setIsLoading(true);
        const [overviewRes, projectsRes, servicesRes] = await Promise.all([
          fetch('/api/portal/overview', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/portal/projects', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/portal/services', { headers: { Authorization: `Bearer ${token}` } }),
        ]);

        if (!overviewRes.ok) throw new Error('Failed to load overview data');
        const overviewJson = await overviewRes.json();
        if (overviewJson.success && overviewJson.data) {
          setData(overviewJson.data);
        }

        if (projectsRes.ok) {
          const projectsJson = await projectsRes.json();
          if (projectsJson.success && Array.isArray(projectsJson.projects) && projectsJson.projects.length > 0) {
            // Pick active project
            const active = projectsJson.projects.find((p: ClientProject) => p.stage !== 'Completed') || projectsJson.projects[0];
            setActiveProject(active);
          }
        }

        if (servicesRes.ok) {
          const servicesJson = await servicesRes.json();
          if (servicesJson.success && Array.isArray(servicesJson.services)) {
            setManagementServices(servicesJson.services);
          }
        }
      } catch (err: any) {
        setError(err.message || 'Error loading dashboard');
      } finally {
        setIsLoading(false);
      }
    }

    fetchOverviewAndProjects();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading dashboard...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className={`p-6 rounded-2xl border text-center max-w-md mx-auto ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <AlertCircle className="w-6 h-6 text-[#EF4444] mx-auto mb-2" />
        <h3 className="text-sm font-bold mb-1">Unable to load dashboard</h3>
        <p className={`text-xs mb-4 ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-3.5 py-1.5 rounded-lg bg-inherit border text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const metrics = data?.metrics || ({} as any);
  const pendingDeliverables = data?.pendingDeliverables || [];
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Pending Action Alert (if any require client action) */}
      {pendingDeliverables.length > 0 && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
            isDark
              ? 'bg-[#1F1B13] border-[#382E18]'
              : 'bg-[#FFFBEB] border-[#FDE68A]'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider font-mono">
                Action required
              </span>
              <p
                className={`text-xs font-semibold ${
                  isDark ? 'text-[#F4F4F5]' : 'text-[#18181B]'
                }`}
              >
                {pendingDeliverables[0].deliverableTitle} is waiting for your review.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/portal/projects')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shrink-0 shadow-xs ${
              isDark
                ? 'bg-[#FFFFFF] hover:bg-[#E4E4E7] text-[#0A0A0A]'
                : 'bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF]'
            }`}
          >
            <span>Review & approve</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Focused Status Bar (Website status, Open tickets, Invoices) */}
      <div
        className={`p-4 sm:p-5 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 items-center transition-colors shadow-xs ${
          isDark
            ? 'bg-gradient-to-br from-[#14141A] to-[#0E0E13] border-white/[0.08]'
            : 'bg-gradient-to-br from-[#FFFFFF] to-[#F8FAFC] border-[#E2E8F0]'
        }`}
      >
        {/* Website Status */}
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDark ? 'bg-[#1F1F23]' : 'bg-[#F4F4F5]'
            }`}
          >
            <Globe className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="flex flex-col min-w-0">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider ${
                isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
              }`}
            >
              Website
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold truncate">
                {metrics.primaryDomain || 'Active Environment'}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
            </div>
          </div>
        </div>

        {/* Support Requests */}
        <div className="flex items-center justify-between sm:justify-start gap-3 sm:border-l sm:border-inherit sm:pl-6">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDark ? 'bg-[#1F1F23]' : 'bg-[#F4F4F5]'
            }`}
          >
            <LifeBuoy className="w-4 h-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider ${
                isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
              }`}
            >
              Support
            </span>
            <span className="text-xs font-semibold">
              {metrics.openTicketCount === 0
                ? 'All requests resolved'
                : `${metrics.openTicketCount} request${
                    metrics.openTicketCount === 1 ? '' : 's'
                  } open`}
            </span>
          </div>
        </div>

        {/* Upcoming Renewals / Billing */}
        <div className="flex items-center justify-between sm:justify-start gap-3 sm:border-l sm:border-inherit sm:pl-6">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDark ? 'bg-[#1F1F23]' : 'bg-[#F4F4F5]'
            }`}
          >
            {metrics.outstandingInvoiceTotal > 0 ? (
              <Receipt className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Calendar className="w-4 h-4" />
            )}
          </div>
          <div className="flex flex-col min-w-0">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider ${
                isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
              }`}
            >
              {metrics.outstandingInvoiceTotal > 0 ? 'Invoice due' : 'Service renewal'}
            </span>
            <span className="text-xs font-semibold truncate">
              {metrics.outstandingInvoiceTotal > 0
                ? `R ${metrics.outstandingInvoiceTotal.toLocaleString()} pending`
                : metrics.nextRenewalDate || 'Managed Hosting active'}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Active Project Visual Pipeline & Active Management Services */}
      {activeProject && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span
              className={`text-xs font-mono uppercase tracking-wider font-semibold ${
                isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
              }`}
            >
              Active Project Pipeline
            </span>
            <button
              type="button"
              onClick={() => navigate('/portal/projects')}
              className={`text-xs font-medium hover:underline ${
                isDark ? 'text-[#A1A1AA] hover:text-[#FFFFFF]' : 'text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              All projects ({metrics.activeProjectCount})
            </button>
          </div>

          <ProjectPipeline
            currentStage={activeProject.stage}
            projectName={activeProject.title}
            description={activeProject.description}
            estimatedCompletion={activeProject.estimatedCompletion}
            onViewProject={() => navigate('/portal/projects')}
          />
        </div>
      )}

      {/* Active Management Services Card */}
      {managementServices.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span
              className={`text-xs font-mono uppercase tracking-wider font-semibold ${
                isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
              }`}
            >
              Active Management & Systems Contracts
            </span>
            <button
              type="button"
              onClick={() => navigate('/portal/website')}
              className={`text-xs font-medium hover:underline flex items-center gap-1 ${
                isDark ? 'text-[#A1A1AA] hover:text-[#FFFFFF]' : 'text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              <span>View infrastructure</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {managementServices.map((svc) => (
              <div
                key={svc.id}
                className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 transition-colors ${
                  isDark
                    ? 'bg-gradient-to-br from-[#14141A] to-[#0E0E13] border-white/[0.08]'
                    : 'bg-gradient-to-br from-[#FFFFFF] to-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <h4 className="text-sm font-bold">{svc.serviceType}</h4>
                    </div>
                    {svc.domain && (
                      <p className={`text-xs font-mono ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                        {svc.domain}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-semibold uppercase">
                    {svc.serviceStatus}
                  </span>
                </div>

                <div className="pt-3 border-t border-inherit flex items-center justify-between">
                  <span className="text-xs font-extrabold">
                    R{(svc.agreedPriceCents / 100).toLocaleString()}{' '}
                    <span className={`text-[10px] font-normal ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                      /{svc.billingInterval}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/portal/support')}
                    className="text-[11px] font-semibold hover:underline"
                  >
                    Request update
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!activeProject && managementServices.length === 0 && (
        <div
          className={`p-6 rounded-2xl border text-center ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <p className="text-xs opacity-70">No active development project or management contract in progress.</p>
        </div>
      )}

      {/* 4. Recent Activity (Clean lightweight list, no oversized cards) */}
      <div
        className={`rounded-2xl border overflow-hidden transition-colors shadow-xs ${
          isDark
            ? 'bg-gradient-to-br from-[#14141A] to-[#0E0E13] border-white/[0.08]'
            : 'bg-gradient-to-br from-[#FFFFFF] to-[#F8FAFC] border-[#E2E8F0]'
        }`}
      >
        <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-tight">Recent activity</h3>
          <span
            className={`text-[11px] font-mono ${
              isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
            }`}
          >
            Account log
          </span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="p-6 text-center text-xs opacity-60">
            No activity recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-inherit">
            {recentActivity.slice(0, 5).map((act) => (
              <div
                key={act.id}
                className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs transition-colors ${
                  isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                      isDark ? 'bg-[#27272A]' : 'bg-[#F4F4F5]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 opacity-60" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{act.action}</span>
                    <span
                      className={`text-[11px] truncate ${
                        isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'
                      }`}
                    >
                      {act.description}
                    </span>
                  </div>
                </div>

                <span
                  className={`text-[11px] font-mono shrink-0 whitespace-nowrap ${
                    isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'
                  }`}
                >
                  {new Date(act.timestamp).toLocaleDateString('en-ZA', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
