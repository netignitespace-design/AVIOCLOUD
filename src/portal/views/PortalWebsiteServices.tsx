import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { ClientWebsite, ClientManagementService } from '../types';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  Badge,
  Button,
  Select,
  Field,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
} from '../../components/portal-ui';
import { Server, ExternalLink, LifeBuoy } from 'lucide-react';

export function PortalWebsiteServices() {
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [websites, setWebsites] = useState<ClientWebsite[]>([]);
  const [services, setServices] = useState<ClientManagementService[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const loadData = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
      const [websitesRes, servicesRes] = await Promise.all([
        fetch('/api/portal/websites', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/services', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (!websitesRes.ok && !servicesRes.ok) {
        throw new Error('Failed to load infrastructure and management services.');
      }

      if (websitesRes.ok) {
        const wJson = await websitesRes.json();
        if (wJson.success && Array.isArray(wJson.websites)) {
          setWebsites(wJson.websites);
        }
      }

      if (servicesRes.ok) {
        const sJson = await servicesRes.json();
        if (sJson.success && Array.isArray(sJson.services)) {
          setServices(sJson.services);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error loading infrastructure & management data');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData, reloadKey]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={5} />
        <SkeletonCard rows={5} />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorBanner
        title="Unable to load website & management data"
        message={error}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  const hasAnyData = websites.length > 0 || services.length > 0;

  if (!hasAnyData) {
    return (
      <div className="flex flex-col gap-6">
        <WebsitePlatformBetaCard />
        <Card padding="none">
          <EmptyState
            icon={<Server className="w-5 h-5" />}
            title="No active management services yet"
            description="When your website or custom systems management contract is activated, monitoring, security updates, and SLAs will appear here."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/portal/support')}
              >
                Contact Engineering
              </Button>
            }
          />
        </Card>
        <ServiceRequestPanel />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-7">
      <WebsitePlatformBetaCard />
      {/* Operational Overview Notice */}
      <NoticeBanner
        tone="info"
        message="Active SLAs and managed environments are overseen by AVIO CLOUD engineering."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/portal/support')}
          >
            Request Update
          </Button>
        }
      />

      {/* Managed Web Environments */}
      {websites.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[var(--portal-text)]">
                Managed Web Environments
              </h2>
              <p className="text-xs text-[var(--portal-text-secondary)]">
                Production domains, SSL verification, backups, and runtime specifications
              </p>
            </div>
            <Badge tone="neutral" size="sm">
              {websites.length} domain{websites.length === 1 ? '' : 's'}
            </Badge>
          </div>

          <div className="flex flex-col gap-4">
            {websites.map((site) => (
              <Card key={site.id} padding="none" className="overflow-hidden">
                {/* Header */}
                <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--portal-border)]">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-semibold text-[var(--portal-text)] truncate">
                        {site.domain}
                      </h3>
                      <Badge
                        tone={
                          site.status === 'Active'
                            ? 'success'
                            : site.status === 'Under Maintenance'
                            ? 'warning'
                            : 'info'
                        }
                        size="sm"
                      >
                        {site.status}
                      </Badge>
                    </div>
                    <span className="text-xs text-[var(--portal-text-secondary)]">
                      {site.websiteName}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] hover:border-[var(--portal-border-strong)] transition-colors whitespace-nowrap"
                    >
                      <span>Visit site</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>

                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<LifeBuoy className="w-3.5 h-3.5" />}
                      onClick={() => navigate('/portal/support')}
                    >
                      Request update
                    </Button>
                  </div>
                </div>

                {/* Hairline-divided Specification Strip */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--portal-border)] border-b border-[var(--portal-border)]">
                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Hosting Plan
                    </dt>
                    <dd className="text-xs font-semibold text-[var(--portal-text)]">
                      {site.hostingPlan}
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      SSL Encryption
                    </dt>
                    <dd
                      className={`text-xs font-semibold ${
                        site.sslStatus === 'Active & Verified'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : site.sslStatus === 'Expiring Soon'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[var(--portal-text)]'
                      }`}
                    >
                      {site.sslStatus}
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Backups
                    </dt>
                    <dd className="text-xs font-semibold text-[var(--portal-text)]">
                      {site.backupFrequency}
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Next Renewal
                    </dt>
                    <dd className="text-xs font-semibold font-mono tabular-nums text-[var(--portal-text)]">
                      {site.nextRenewalDate}
                    </dd>
                  </div>
                </dl>

                {/* Maintenance Notes Footer */}
                <div className="px-5 sm:px-6 py-4 bg-[var(--portal-surface-subtle)]/50 flex flex-col gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-[var(--portal-text)]">
                      Maintenance status
                    </span>
                    <span className="font-mono text-[11px] text-[var(--portal-text-muted)]">
                      Runtime: {site.phpOrRuntimeVersion}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                    {site.maintenanceNotes}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Active Management & Systems Contracts */}
      {services.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[var(--portal-text)]">
                Active Management & Systems Contracts
              </h2>
              <p className="text-xs text-[var(--portal-text-secondary)]">
                Retainer subscriptions and technical stewardship agreements
              </p>
            </div>
            <Badge tone="neutral" size="sm">
              {services.length} active service{services.length === 1 ? '' : 's'}
            </Badge>
          </div>

          <div className="flex flex-col gap-4">
            {services.map((service) => (
              <Card key={service.id} padding="none" className="overflow-hidden">
                <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--portal-border)]">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-base font-semibold text-[var(--portal-text)]">
                        {service.serviceType}
                      </h3>
                      <Badge
                        tone={service.serviceStatus === 'active' ? 'success' : 'warning'}
                        size="sm"
                      >
                        {service.serviceStatus.replace('_', ' ')}
                      </Badge>
                    </div>
                    {service.domain && (
                      <span className="text-xs text-[var(--portal-text-secondary)]">
                        Target domain:{' '}
                        <span className="font-mono font-medium text-[var(--portal-text)]">
                          {service.domain}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0 flex-wrap">
                    <div className="sm:text-right">
                      <span className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                        Agreed Rate
                      </span>
                      <span className="text-sm sm:text-base font-semibold font-mono tabular-nums text-[var(--portal-text)]">
                        R {(service.agreedPriceCents / 100).toLocaleString('en-ZA')}{' '}
                        <span className="text-xs font-sans font-normal text-[var(--portal-text-muted)]">
                          /{service.billingInterval}
                        </span>
                      </span>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/portal/support')}
                    >
                      Request Support
                    </Button>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--portal-border)]">
                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Billing Cycle
                    </dt>
                    <dd className="text-xs font-semibold capitalize text-[var(--portal-text)]">
                      {service.billingInterval}
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Start Date
                    </dt>
                    <dd className="text-xs font-semibold font-mono tabular-nums text-[var(--portal-text)]">
                      {service.startDate
                        ? new Date(service.startDate).toLocaleDateString('en-ZA')
                        : 'Active'}
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Coverage SLA
                    </dt>
                    <dd className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Standard AVIO SLA
                    </dd>
                  </div>

                  <div className="px-5 py-3.5 flex flex-col gap-1">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Engineering Tier
                    </dt>
                    <dd className="text-xs font-semibold text-[var(--portal-text)]">
                      Dedicated
                    </dd>
                  </div>
                </dl>

                {service.scopeNotes && (
                  <div className="px-5 sm:px-6 py-4 border-t border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/50 text-xs">
                    <span className="font-semibold text-[var(--portal-text)] block mb-1">
                      Agreed Service Scope
                    </span>
                    <p className="text-[var(--portal-text-secondary)] leading-relaxed">
                      {service.scopeNotes}
                    </p>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Request Another Service */}
      <ServiceRequestPanel />
    </div>
  );
}

function WebsitePlatformBetaCard() {
  const { navigate } = useRouter();

  return (
    <Card padding="md" className="border-[var(--portal-accent)]/30">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--portal-text)]">AVIO Website Platform</h2>
            <Badge tone="info" size="sm">Beta preview</Badge>
          </div>
          <p className="text-xs text-[var(--portal-text-secondary)]">
            Explore the planned domain store, hosting overview and visual website builder.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => navigate('/portal/website/platform')}>
          Explore platform
        </Button>
      </div>
    </Card>
  );
}

function ServiceRequestPanel() {
  const { navigate } = useRouter();
  const [service, setService] = useState('Website Design');
  const options = [
    'Website Design',
    'Custom Development',
    'Internal Platform / Dashboard',
    'Website & Systems Management',
    'Website Updates & Maintenance',
    'Website Migration',
  ];

  return (
    <Card surface="subtle" padding="md">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0 flex-1 flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--portal-text)]">
              Need another service?
            </h2>
            <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
              Choose what you need and open a prefilled request inside your client portal.
            </p>
          </div>

          <Field label="Select a service" htmlFor="portal-service-request" className="sm:max-w-md">
            <Select
              id="portal-service-request"
              value={service}
              onChange={(event) => setService(event.target.value)}
            >
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => navigate(`/portal/support?service=${encodeURIComponent(service)}`)}
          className="w-full sm:w-auto shrink-0"
        >
          Request this service
        </Button>
      </div>
    </Card>
  );
}
