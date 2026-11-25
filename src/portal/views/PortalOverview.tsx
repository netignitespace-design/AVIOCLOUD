import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { OverviewDashboardData, ClientProject, ClientManagementService } from '../types';
import { ProjectPipeline } from '../../components/ProjectPipeline';
import { fetchSessionDashboard, clearSessionDashboardCache } from '../../lib/sessionDashboardCache';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  MetricCard,
  Badge,
  Button,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
} from '../../components/portal-ui';
import {
  Globe,
  LifeBuoy,
  Receipt,
  ArrowRight,
  FolderGit2,
  Clock,
  Server,
} from 'lucide-react';

export function PortalOverview() {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [data, setData] = useState<OverviewDashboardData | null>(null);
  const [activeProject, setActiveProject] = useState<ClientProject | null>(null);
  const [managementServices, setManagementServices] = useState<ClientManagementService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [orientationDismissed, setOrientationDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' &&
        window.localStorage.getItem('avio_portal_orientation_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleDismissOrientation = () => {
    setOrientationDismissed(true);
    try {
      window.localStorage.setItem('avio_portal_orientation_dismissed', '1');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const payload = await fetchSessionDashboard('client-dashboard-bootstrap', token || '', async () => {
        const response = await fetch('/api/portal/dashboard/bootstrap', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = await response.json();
        if (!response.ok || !json.success) {
          throw new Error(json.error || 'Failed to load dashboard data');
        }
        return json;
      });

      if (payload.data) setData(payload.data);
      if (Array.isArray(payload.projects) && payload.projects.length > 0) {
        const active =
          payload.projects.find((project: ClientProject) => project.stage !== 'Completed') ||
          payload.projects[0];
        setActiveProject(active);
      } else {
        setActiveProject(null);
      }
      setManagementServices(Array.isArray(payload.services) ? payload.services : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load workspace overview');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, reloadKey]);

  const handleRetry = () => {
    clearSessionDashboardCache(token || undefined, 'client-dashboard-bootstrap');
    setReloadKey((k) => k + 1);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard rows={3} />
          <SkeletonCard rows={3} />
          <SkeletonCard rows={3} />
          <SkeletonCard rows={3} />
        </div>
        <SkeletonCard rows={4} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <SkeletonCard rows={4} />
          </div>
          <div className="lg:col-span-5">
            <SkeletonCard rows={4} />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorBanner
        title="Unable to load dashboard"
        message={error || 'Could not retrieve your workspace overview right now.'}
        onRetry={handleRetry}
      />
    );
  }

  const metrics = data.metrics || ({} as OverviewDashboardData['metrics']);
  const pendingDeliverables = data.pendingDeliverables || [];
  const recentActivity = data.recentActivity || [];
  const hasOutstandingBalance = (metrics.outstandingInvoiceTotal || 0) > 0;

  return (
    <div className="flex flex-col gap-7">
      {/* 1. Actionable Notices (Only shown when client action or payment is needed) */}
      {(pendingDeliverables.length > 0 || hasOutstandingBalance) && (
        <div className="flex flex-col gap-3">
          {pendingDeliverables.length > 0 && (
            <NoticeBanner
              tone="warning"
              title="Deliverable waiting for your review"
              message={
                <span>
                  <strong className="font-semibold text-[var(--portal-text)]">
                    {pendingDeliverables[0].deliverableTitle}
                  </strong>
                  {pendingDeliverables[0].projectTitle
                    ? ` (${pendingDeliverables[0].projectTitle})`
                    : ''}
                  {pendingDeliverables.length > 1
                    ? ` and ${pendingDeliverables.length - 1} more deliverable${pendingDeliverables.length - 1 === 1 ? '' : 's'} require sign-off.`
                    : ' is ready for your approval or feedback.'}
                </span>
              }
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/portal/projects')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Review & approve
                </Button>
              }
            />
          )}

          {hasOutstandingBalance && (
            <NoticeBanner
              tone="info"
              title="Outstanding invoice balance"
              message={
                <span className="tabular-nums">
                  You have{' '}
                  <strong className="font-semibold text-[var(--portal-text)]">
                    R {metrics.outstandingInvoiceTotal.toLocaleString('en-ZA')}
                  </strong>{' '}
                  due across {metrics.outstandingInvoiceCount || 1} open invoice
                  {metrics.outstandingInvoiceCount === 1 ? '' : 's'}.
                </span>
              }
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/portal/billing')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  View billing
                </Button>
              }
            />
          )}
        </div>
      )}

      {/* 2. Key Workspace Summary Cards */}
      <section aria-label="Workspace summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Active Projects"
          value={metrics.activeProjectCount ?? 0}
          hint={
            activeProject
              ? `Current stage: ${activeProject.stage}`
              : 'No active builds in progress'
          }
          icon={<FolderGit2 className="w-4 h-4" />}
          onClick={() => navigate('/portal/projects')}
        />

        <MetricCard
          label="Support Requests"
          value={
            metrics.openTicketCount === 0
              ? 'All resolved'
              : `${metrics.openTicketCount} open`
          }
          hint="Direct AVIO CLOUD engineering desk"
          tone={metrics.openTicketCount > 0 ? 'warning' : 'success'}
          icon={<LifeBuoy className="w-4 h-4" />}
          onClick={() => navigate('/portal/support')}
        />

        <MetricCard
          label="Web Environment"
          value={metrics.primaryDomain || metrics.websiteStatus || 'Configured'}
          hint={
            metrics.sslStatus
              ? `SSL: ${metrics.sslStatus}`
              : metrics.nextRenewalDate
              ? `Renewal: ${metrics.nextRenewalDate}`
              : 'Hosting & SLA status'
          }
          icon={<Globe className="w-4 h-4" />}
          onClick={() => navigate('/portal/website')}
        />

        <MetricCard
          label="Billing Balance"
          value={
            hasOutstandingBalance
              ? `R ${metrics.outstandingInvoiceTotal.toLocaleString('en-ZA')}`
              : 'Up to date'
          }
          hint={
            hasOutstandingBalance
              ? `${metrics.outstandingInvoiceCount || 1} invoice${metrics.outstandingInvoiceCount === 1 ? '' : 's'} pending payment`
              : metrics.nextRenewalDate
              ? `Next renewal: ${metrics.nextRenewalDate}`
              : 'No unpaid invoices'
          }
          tone={hasOutstandingBalance ? 'warning' : 'success'}
          icon={<Receipt className="w-4 h-4" />}
          onClick={() => navigate('/portal/billing')}
        />
      </section>

      {/* 2b. First-Visit Workspace Orientation */}
      {!orientationDismissed && (
        <Card surface="subtle" padding="md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--portal-border)]">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[var(--portal-accent)] block">
                Workspace Orientation
              </span>
              <h2 className="text-sm font-semibold text-[var(--portal-text)] mt-0.5">
                Getting started in your portal
              </h2>
            </div>
            <button
              type="button"
              onClick={handleDismissOrientation}
              className="text-xs font-medium text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] transition-colors cursor-pointer self-start sm:self-auto py-1 px-2 rounded-lg"
            >
              Dismiss
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 text-xs">
            <button
              type="button"
              onClick={() => navigate('/portal/projects')}
              className="text-left p-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)] transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                01 · Active Projects
              </span>
              <span className="font-semibold text-[var(--portal-text)] block mt-0.5">
                Track milestones &amp; approvals
              </span>
              <span className="text-[var(--portal-text-secondary)] block mt-1 leading-relaxed">
                Follow project milestones, review updates and send feedback in your project workspace.
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/portal/website')}
              className="text-left p-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)] transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                02 · Hosting &amp; Domain
              </span>
              <span className="font-semibold text-[var(--portal-text)] block mt-0.5">
                Review service environment
              </span>
              <span className="text-[var(--portal-text-secondary)] block mt-1 leading-relaxed">
                Check SSL certificate posture, server region, and your active care agreement.
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/portal/billing')}
              className="text-left p-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] hover:border-[var(--portal-border-strong)] transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                03 · Billing &amp; Support
              </span>
              <span className="font-semibold text-[var(--portal-text)] block mt-0.5">
                Settle invoices &amp; log requests
              </span>
              <span className="text-[var(--portal-text-secondary)] block mt-1 leading-relaxed">
                Pay invoices inline via Paystack, download tax receipts, or open a support ticket.
              </span>
            </button>
          </div>
        </Card>
      )}

      {/* 3. Active Project Delivery Pipeline */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--portal-text)]">
            Active Project Delivery
          </h2>
          <button
            type="button"
            onClick={() => navigate('/portal/projects')}
            className="text-xs font-medium text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>All projects ({metrics.activeProjectCount ?? 0})</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        {activeProject ? (
          <ProjectPipeline
            currentStage={activeProject.stage}
            projectName={activeProject.title}
            description={activeProject.description}
            estimatedCompletion={activeProject.estimatedCompletion}
            onViewProject={() => navigate('/portal/projects')}
          />
        ) : (
          <Card padding="none">
            <EmptyState
              icon={<FolderGit2 className="w-4 h-4" />}
              title="No active development project"
              description="Active project milestones and deliverables will appear here once an engagement begins."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/portal/services')}
                >
                  Explore services
                </Button>
              }
            />
          </Card>
        )}
      </section>

      {/* 4. Services & Recent Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Management & Systems Contracts */}
        <Card padding="none" className="lg:col-span-7 overflow-hidden">
          <CardHeader className="px-5 pt-5 pb-4 mb-0">
            <div>
              <CardTitle>Active Services & Contracts</CardTitle>
              <CardDescription>
                Ongoing hosting, maintenance, and systems retainers
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/portal/website')}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              Manage
            </Button>
          </CardHeader>

          {managementServices.length === 0 ? (
            <EmptyState
              icon={<Server className="w-4 h-4" />}
              title="No active recurring services"
              description="Managed hosting and retainer agreements linked to your account will appear here."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/portal/services')}
                >
                  Browse services
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {managementServices.map((svc) => (
                <div
                  key={svc.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex flex-col gap-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-semibold text-[var(--portal-text)]">
                        {svc.serviceType}
                      </span>
                      <Badge
                        tone={svc.serviceStatus === 'active' ? 'success' : 'warning'}
                        size="sm"
                      >
                        {svc.serviceStatus.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[var(--portal-text-secondary)] flex-wrap">
                      {svc.domain && <span className="font-mono">{svc.domain}</span>}
                      {svc.domain && <span aria-hidden="true">·</span>}
                      <span className="font-mono tabular-nums font-medium text-[var(--portal-text)]">
                        R {(svc.agreedPriceCents / 100).toLocaleString('en-ZA')} /{svc.billingInterval}
                      </span>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('/portal/support')}
                    className="shrink-0 self-start sm:self-auto"
                  >
                    Request update
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Recent Activity Log */}
        <Card padding="none" className="lg:col-span-5 overflow-hidden">
          <CardHeader className="px-5 pt-5 pb-4 mb-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest account, invoice, and ticket updates</CardDescription>
            </div>
          </CardHeader>

          {recentActivity.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-4 h-4" />}
              title="No activity recorded yet"
              description="Project updates, support replies, and billing events will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {recentActivity.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="px-5 py-3.5 flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-xs font-semibold text-[var(--portal-text)] truncate">
                      {act.action}
                    </span>
                    <span className="text-xs text-[var(--portal-text-secondary)] line-clamp-2 leading-snug">
                      {act.description}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] shrink-0 whitespace-nowrap pt-0.5">
                    {new Date(act.timestamp).toLocaleDateString('en-ZA', {
                      month: 'short',
                      day: 'numeric',
                    })}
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
