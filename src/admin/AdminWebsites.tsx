import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import {
  Globe,
  ExternalLink,
  Plus,
  Server,
  Clock,
  CalendarClock,
  Tags,
  Layers,
} from 'lucide-react';
import { ClientRecord, ClientManagementService, ServicePackage } from '../portal/types';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  Card,
  CardHeader,
  CardTitle,
  MetricCard,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  Select,
  Textarea,
  Modal,
  NoticeBanner,
  EmptyState,
  SkeletonCard,
  SkeletonTable,
} from '../components/portal-ui';

export function AdminWebsites() {
  const { token } = usePortalAuth();
  const { getSearchParam, navigate } = useRouter();

  const [websites, setWebsites] = useState<any[]>([]);
  const [services, setServices] = useState<ClientManagementService[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Attach Service Form
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [priceRands, setPriceRands] = useState('0');
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('monthly');
  const [domain, setDomain] = useState('');
  const [scopeNotes, setScopeNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  // Filter Tab
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'hosting' | 'care' | 'systems'>('all');
  const [selectedServiceForFollowups, setSelectedServiceForFollowups] =
    useState<ClientManagementService | null>(null);

  const loadData = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setPackagesError(null);
      const [webRes, srvRes, cliRes, pkgRes] = await Promise.all([
        fetch('/api/portal/admin/websites', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/services', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/clients', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/packages', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (webRes.ok) {
        const webJson = await webRes.json();
        if (webJson.success && Array.isArray(webJson.websites)) setWebsites(webJson.websites);
      }
      if (srvRes.ok) {
        const srvJson = await srvRes.json();
        if (srvJson.success && Array.isArray(srvJson.services)) setServices(srvJson.services);
      }
      if (cliRes.ok) {
        const cliJson = await cliRes.json();
        if (cliJson.success && Array.isArray(cliJson.clients)) setClients(cliJson.clients);
      }
      if (pkgRes.ok) {
        const pkgJson = await pkgRes.json();
        if (pkgJson.success && Array.isArray(pkgJson.packages)) {
          const activePkgs: ServicePackage[] = pkgJson.packages.filter((p: ServicePackage) => p.isActive);
          setPackages(activePkgs);
          if (activePkgs.length > 0 && !selectedPackageId) {
            setSelectedPackageId(activePkgs[0].id);
            setServiceType(activePkgs[0].name);
            setPriceRands((activePkgs[0].subtotalCents / 100).toFixed(2));
            setBillingInterval(activePkgs[0].billingInterval === 'annual' ? 'annual' : 'monthly');
          }
        }
      } else {
        const errJson = await pkgRes.json().catch(() => ({}));
        setPackagesError(errJson.error || 'Unable to load authoritative service packages.');
      }
    } catch (err) {
      console.warn('Notice loading websites data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const deepLinkedServiceId = getSearchParam('serviceId');
  useEffect(() => {
    if (deepLinkedServiceId && services.length > 0) {
      const matched = services.find((s) => s.id === deepLinkedServiceId);
      if (matched) {
        setSelectedServiceForFollowups(matched);
      }
    }
  }, [deepLinkedServiceId, services]);

  const handleAttachService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedClientId) return;
    try {
      setIsSubmitting(true);
      const priceCents = Math.round(parseFloat(priceRands || '0') * 100);
      const chosenPkg = packages.find((p) => p.id === selectedPackageId);
      const res = await fetch(`/api/portal/admin/clients/${selectedClientId}/services`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(chosenPkg ? { packageId: chosenPkg.id } : {}),
          serviceType: serviceType.trim() || chosenPkg?.name || 'Custom Service',
          agreedPriceCents: priceCents,
          ...(chosenPkg ? { packagePriceCents: chosenPkg.subtotalCents } : {}),
          billingInterval,
          domain,
          scopeNotes,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to attach service');

      setNotice({
        tone: 'success',
        text: 'Service successfully provisioned and linked to client profile.',
      });
      setShowAttachModal(false);
      setDomain('');
      setScopeNotes('');
      loadData();
    } catch (err: any) {
      setNotice({
        tone: 'danger',
        text: `Error attaching service: ${err.message || 'Unknown error'}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalMrrCents = services.reduce((sum, s) => {
    if (s.serviceStatus === 'cancelled' || s.serviceStatus === 'suspended') return sum;
    const monthlyAmount =
      s.billingInterval === 'annual' ? Math.round(s.agreedPriceCents / 12) : s.agreedPriceCents;
    return sum + monthlyAmount;
  }, 0);

  const filteredServices = services.filter((s) => {
    if (categoryFilter === 'all') return true;
    return s.serviceType.toLowerCase().includes(categoryFilter.toLowerCase());
  });

  const serviceStatusTone = (status: string) => {
    if (status === 'active') return 'success' as const;
    if (status === 'suspended' || status === 'cancelled') return 'danger' as const;
    return 'warning' as const;
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <SkeletonTable rows={5} columns={6} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Metrics Header */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricCard
          label="Active Services"
          value={services.filter((s) => s.serviceStatus === 'active').length}
          icon={<Server className="w-4 h-4" />}
        />
        <MetricCard
          label="Managed Environments"
          value={websites.length}
          tone="info"
          icon={<Globe className="w-4 h-4" />}
        />
        <MetricCard
          label="Est. MRR"
          value={`R ${(totalMrrCents / 100).toLocaleString()}`}
          tone="success"
        />
        <MetricCard
          label="Provisioning Queue"
          value={services.filter((s) => s.serviceStatus === 'pending_activation').length}
          tone="warning"
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      {notice && (
        <NoticeBanner
          tone={notice.tone}
          message={notice.text}
          onDismiss={() => setNotice(null)}
        />
      )}

      {/* Action & Filter Bar */}
      <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          ariaLabel="Service category filter"
          value={categoryFilter}
          onChange={setCategoryFilter}
          items={[
            { id: 'all', label: 'All Services' },
            { id: 'hosting', label: 'Hosting' },
            { id: 'care', label: 'Care' },
            { id: 'systems', label: 'Systems' },
          ]}
        />

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            variant="secondary"
            size="md"
            leftIcon={<Tags className="w-3.5 h-3.5" />}
            onClick={() => navigate('/admin/pricing')}
          >
            Manage Package Pricing
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setShowAttachModal(true)}
          >
            Provision New Service
          </Button>
        </div>
      </Card>

      {/* Services Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">
              Active Subscriptions & Services
            </h3>
            <Badge tone="neutral" size="sm">
              {filteredServices.length}
            </Badge>
          </div>
        </div>

        {filteredServices.length === 0 ? (
          <EmptyState
            icon={<Layers className="w-5 h-5" />}
            title="No services match this category"
            description="Switch category filters above or provision a new managed client service."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    <th className="py-3 px-5">Service Type</th>
                    <th className="py-3 px-4">Client ID</th>
                    <th className="py-3 px-4">Domain</th>
                    <th className="py-3 px-4">Billing</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Start Date</th>
                    <th className="py-3 px-5 text-right">Follow-ups</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-border)]">
                  {filteredServices.map((s) => (
                    <tr
                      key={s.id}
                      className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-[var(--portal-text)]">
                        <div className="flex items-center gap-2">
                          <Server className="w-3.5 h-3.5 text-[var(--portal-text-muted)] shrink-0" />
                          <span>{s.serviceType}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                        {s.clientId}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[var(--portal-text)]">
                        {s.domain || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text)]">
                        R {(s.agreedPriceCents / 100).toLocaleString()} / {s.billingInterval}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge tone={serviceStatusTone(s.serviceStatus)} size="sm" dot>
                          {s.serviceStatus}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {s.startDate ? new Date(s.startDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                          onClick={() => setSelectedServiceForFollowups(s)}
                        >
                          Follow-ups
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[var(--portal-border)]">
              {filteredServices.map((s) => (
                <div key={s.id} className="p-4 flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--portal-text)] truncate">
                        {s.serviceType}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--portal-text-muted)] truncate">
                        {s.domain || 'No domain'} · {s.clientId}
                      </div>
                    </div>
                    <Badge tone={serviceStatusTone(s.serviceStatus)} size="sm" dot>
                      {s.serviceStatus}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--portal-text-secondary)]">
                      R {(s.agreedPriceCents / 100).toLocaleString()} / {s.billingInterval}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                      onClick={() => setSelectedServiceForFollowups(s)}
                    >
                      Follow-ups
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Managed Environments Section */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--portal-text-muted)]" />
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">
              Managed Production Environments
            </h3>
            <Badge tone="neutral" size="sm">
              {websites.length}
            </Badge>
          </div>
        </div>

        {websites.length === 0 ? (
          <EmptyState
            icon={<Globe className="w-5 h-5" />}
            title="No website production environments recorded yet"
            description="Active website hosting deployments and SSL monitoring entries appear here once provisioned."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                    <th className="py-3 px-5">Domain</th>
                    <th className="py-3 px-4">Client Business</th>
                    <th className="py-3 px-4">Hosting Plan</th>
                    <th className="py-3 px-4">SSL Status</th>
                    <th className="py-3 px-4">Backups</th>
                    <th className="py-3 px-5">Next Renewal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-border)]">
                  {websites.map((w) => (
                    <tr
                      key={w.id}
                      className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold">
                        <a
                          href={w.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline text-[var(--portal-text)]"
                        >
                          <span>{w.domain}</span>
                          <ExternalLink className="w-3 h-3 text-[var(--portal-text-muted)]" />
                        </a>
                      </td>
                      <td className="py-3.5 px-4 text-[var(--portal-text)]">{w.clientBusiness}</td>
                      <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                        {w.hostingPlan}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge tone="success" size="sm">
                          {w.sslStatus}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-[var(--portal-text-secondary)]">
                        {w.backupFrequency}
                      </td>
                      <td className="py-3.5 px-5 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {w.nextRenewalDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[var(--portal-border)]">
              {websites.map((w) => (
                <div key={w.id} className="p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={w.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-sm text-[var(--portal-text)] hover:underline truncate"
                    >
                      <span className="truncate">{w.domain}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--portal-text-muted)]" />
                    </a>
                    <Badge tone="success" size="sm">
                      {w.sslStatus}
                    </Badge>
                  </div>
                  <div className="text-xs text-[var(--portal-text-secondary)]">
                    {w.clientBusiness} · <span className="font-mono">{w.hostingPlan}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                    Backups: {w.backupFrequency} · Renewal: {w.nextRenewalDate}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Modal: Attach Service */}
      <Modal
        open={showAttachModal}
        onClose={() => {
          if (!isSubmitting) setShowAttachModal(false);
        }}
        preventClose={isSubmitting}
        title="Provision New Client Service"
        description="Link a catalogue package or bespoke retainer agreement to a client profile."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setShowAttachModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="provision-service-form"
              variant="primary"
              isLoading={isSubmitting}
            >
              Confirm Provisioning
            </Button>
          </>
        }
      >
        <form id="provision-service-form" onSubmit={handleAttachService} className="flex flex-col gap-4">
          <Field label="Target Client" required>
            <Select
              required
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
            >
              <option value="">Select a client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.contactName || c.businessName || c.email} — {c.businessName || c.email}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Service Package" required error={packagesError || undefined}>
            <Select
              value={selectedPackageId || '__custom__'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') {
                  setSelectedPackageId('');
                  setServiceType('Custom Service');
                  return;
                }
                const found = packages.find((p) => p.id === val);
                if (found) {
                  setSelectedPackageId(found.id);
                  setServiceType(found.name);
                  setPriceRands((found.subtotalCents / 100).toFixed(2));
                  setBillingInterval(found.billingInterval === 'annual' ? 'annual' : 'monthly');
                }
              }}
            >
              {packages.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.name} — R{' '}
                  {(pkg.subtotalCents / 100).toLocaleString('en-ZA', {
                    minimumFractionDigits: 2,
                  })}{' '}
                  ex VAT ({pkg.billingInterval})
                </option>
              ))}
              <option value="__custom__">Custom / Bespoke Agreement</option>
            </Select>
          </Field>

          {!selectedPackageId && (
            <Field label="Custom Service Label" required>
              <Input
                type="text"
                required
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                placeholder="e.g. Custom Platform Retainer"
              />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Agreed Rate Excl. VAT (ZAR)" required>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={priceRands}
                onChange={(e) => setPriceRands(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field label="Billing Frequency">
              <Select
                value={billingInterval}
                onChange={(e) => setBillingInterval(e.target.value as 'monthly' | 'annual')}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </Select>
            </Field>
          </div>

          <Field label="Domain Name (if applicable)">
            <Input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. clientdomain.co.za"
              className="font-mono"
            />
          </Field>

          <Field label="Scope Notes & SLA">
            <Textarea
              rows={2}
              value={scopeNotes}
              onChange={(e) => setScopeNotes(e.target.value)}
              placeholder="Internal notes regarding scope and SLA..."
              className="resize-none"
            />
          </Field>
        </form>
      </Modal>

      {/* Modal: Service Follow-ups & Renewals */}
      <Modal
        open={Boolean(selectedServiceForFollowups)}
        onClose={() => setSelectedServiceForFollowups(null)}
        size="lg"
        title={
          selectedServiceForFollowups
            ? `${selectedServiceForFollowups.serviceType}${
                selectedServiceForFollowups.domain ? ` (${selectedServiceForFollowups.domain})` : ''
              }`
            : ''
        }
        description="Managed Service Follow-ups & Renewals"
      >
        {selectedServiceForFollowups && (
          <RecordFollowupsPanel
            recordType="management_service"
            recordId={selectedServiceForFollowups.id}
            recordLabel={
              selectedServiceForFollowups.domain
                ? `${selectedServiceForFollowups.serviceType} (${selectedServiceForFollowups.domain})`
                : selectedServiceForFollowups.serviceType
            }
            defaultCategory="client"
            title="Service Renewal & Operations Follow-ups"
          />
        )}
      </Modal>
    </div>
  );
}
