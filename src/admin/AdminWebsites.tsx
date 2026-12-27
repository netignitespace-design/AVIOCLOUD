import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import {
  Plus,
  Server,
  Clock,
  CalendarClock,
  Tags,
  Layers,
  Inbox,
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

  const [services, setServices] = useState<ClientManagementService[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Attach Service Form
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [priceRands, setPriceRands] = useState('0');
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual' | 'quarterly'>('monthly');
  const [domain, setDomain] = useState('');
  const [scopeNotes, setScopeNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  // Filter Tab
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'hosting' | 'care' | 'systems'>('all');
  const [selectedServiceForFollowups, setSelectedServiceForFollowups] =
    useState<ClientManagementService | null>(null);
  const [selectedServiceForStatus, setSelectedServiceForStatus] =
    useState<ClientManagementService | null>(null);
  const [pendingServiceStatus, setPendingServiceStatus] =
    useState<'active' | 'pending' | 'suspended' | 'cancelled'>('active');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const loadData = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setLoadError(null);
      setPackagesError(null);

      const headers = { Authorization: `Bearer ${token}` };
      const [srvRes, cliRes, pkgRes] = await Promise.all([
        fetch('/api/portal/admin/services', { headers }),
        fetch('/api/portal/admin/clients', { headers }),
        fetch('/api/portal/admin/packages', { headers }).catch(() => null),
      ]);

      const [srvJson, cliJson] = await Promise.all([
        srvRes.json().catch(() => ({})),
        cliRes.json().catch(() => ({})),
      ]);

      if (!srvRes.ok || !srvJson.success || !Array.isArray(srvJson.services)) {
        throw new Error(srvJson.error || 'Unable to load client services from Supabase.');
      }
      if (!cliRes.ok || !cliJson.success || !Array.isArray(cliJson.clients)) {
        throw new Error(cliJson.error || 'Unable to load client records from Supabase.');
      }

      setServices(srvJson.services);
      setClients(cliJson.clients);

      if (!pkgRes) {
        setPackages([]);
        setPackagesError('The service catalogue could not be reached. You can still review existing services, but provisioning from a package is unavailable.');
      } else {
        const pkgJson = await pkgRes.json().catch(() => ({}));
        if (!pkgRes.ok || !pkgJson.success || !Array.isArray(pkgJson.packages)) {
          setPackages([]);
          setPackagesError(pkgJson.error || 'Unable to load authoritative service packages.');
        } else {
          // Once-off packages belong to project/order billing, not recurring subscriptions.
          const activePkgs: ServicePackage[] = pkgJson.packages.filter(
            (p: ServicePackage) => p.isActive && p.billingInterval !== 'once_off'
          );
          setPackages(activePkgs);
          const selected = activePkgs.find((p) => p.id === selectedPackageId) || activePkgs[0];
          if (selected) {
            setSelectedPackageId(selected.id);
            setServiceType(selected.name);
            setPriceRands((selected.subtotalCents / 100).toFixed(2));
            setBillingInterval(selected.billingInterval === 'annual' ? 'annual' : 'monthly');
          } else {
            setSelectedPackageId('');
            setServiceType('Custom Service');
          }
        }
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load services and client records.');
      console.warn('Notice loading admin services data:', err);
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

  const openServiceStatusModal = (service: ClientManagementService) => {
    const currentStatus = service.serviceStatus === 'pending_activation'
      ? 'pending'
      : service.serviceStatus;
    setPendingServiceStatus(
      ['active', 'pending', 'suspended', 'cancelled'].includes(currentStatus)
        ? currentStatus as 'active' | 'pending' | 'suspended' | 'cancelled'
        : 'pending'
    );
    setSelectedServiceForStatus(service);
  };

  const handleUpdateServiceStatus = async () => {
    if (!token || !selectedServiceForStatus || isUpdatingStatus) return;
    try {
      setIsUpdatingStatus(true);
      const res = await fetch(
        `/api/portal/admin/services/${encodeURIComponent(selectedServiceForStatus.id)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ serviceStatus: pendingServiceStatus }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Unable to update service status.');
      }

      setServices((current) =>
        current.map((service) =>
          service.id === selectedServiceForStatus.id
            ? { ...service, ...data.service }
            : service
        )
      );
      setNotice({
        tone: 'success',
        text: `Updated ${selectedServiceForStatus.serviceType} to ${pendingServiceStatus.replace('_', ' ')}.`,
      });
      setSelectedServiceForStatus(null);
      await loadData();
    } catch (err: any) {
      setNotice({
        tone: 'danger',
        text: err?.message || 'Unable to update service status.',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const totalMrrCents = services.reduce((sum, s) => {
    if (s.serviceStatus !== 'active') return sum;
    if (s.billingInterval === 'once_off') return sum;
    const divisor =
      s.billingInterval === 'annual' ? 12 :
      s.billingInterval === 'quarterly' ? 3 : 1;
    return sum + Math.round(s.agreedPriceCents / divisor);
  }, 0);

  const getClientLabel = (service: ClientManagementService) => {
    const client = clients.find((item) => item.id === service.clientId);
    return service.clientBusiness || client?.businessName || service.clientContact ||
      client?.contactName || service.clientEmail || client?.email || 'Unknown client';
  };

  const filteredServices = services.filter((s) => {
    if (categoryFilter === 'all') return true;
    return s.serviceType.toLowerCase().includes(categoryFilter.toLowerCase());
  });

  const serviceStatusTone = (status: string) => {
    if (status === 'active') return 'success' as const;
    if (status === 'suspended' || status === 'cancelled') return 'danger' as const;
    return 'warning' as const;
  };

  const autoBillingStatusTone = (status?: string) => {
    if (status === 'active') return 'success' as const;
    if (status === 'needs_attention' || status === 'expired') return 'warning' as const;
    return 'neutral' as const;
  };

  const autoBillingStatusLabel = (status?: string) => {
    if (status === 'active') return 'Auto billing active';
    if (status === 'needs_attention') return 'Needs attention';
    if (status === 'expired') return 'Card expired';
    if (status === 'revoked') return 'Auto billing off';
    return 'Manual billing';
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <SkeletonTable rows={5} columns={8} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Metrics Header */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Active Subscriptions"
          value={services.filter((s) => s.serviceStatus === 'active').length}
          icon={<Server className="w-4 h-4" />}
        />
        <MetricCard
          label="Estimated Monthly Revenue"
          value={`R ${(totalMrrCents / 100).toLocaleString('en-ZA')}`}
          tone="success"
        />
        <MetricCard
          label="Pending Activation"
          value={services.filter((s) => s.serviceStatus === 'pending' || s.serviceStatus === 'pending_activation').length}
          tone="warning"
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      {loadError && <NoticeBanner tone="danger" message={loadError} />}
      {packagesError && <NoticeBanner tone="danger" message={packagesError} />}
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
            leftIcon={<Layers className="w-3.5 h-3.5" />}
            onClick={() => navigate('/admin/website-studio')}
          >
            Website Studio
          </Button>
          <Button
            variant="secondary"
            size="md"
            leftIcon={<Inbox className="w-3.5 h-3.5" />}
            onClick={() => navigate('/admin/website-inquiries')}
          >
            Website enquiries
          </Button>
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
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Domain</th>
                    <th className="py-3 px-4">Billing</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Start Date</th>
                    <th className="py-3 px-4">Next Renewal</th>
                    <th className="py-3 px-5 text-right">Actions</th>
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
                      <td className="py-3.5 px-4 text-[var(--portal-text)]">
                        {getClientLabel(s)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[var(--portal-text)]">
                        {s.domain || 'N/A'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text)]">
                        R {(s.agreedPriceCents / 100).toLocaleString()} / {s.billingInterval}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge tone={serviceStatusTone(s.serviceStatus)} size="sm" dot>
                            {s.serviceStatus}
                          </Badge>
                          <Badge tone={autoBillingStatusTone(s.autoBillingStatus)} size="sm">
                            {autoBillingStatusLabel(s.autoBillingStatus)}
                          </Badge>
                          {s.autoBillingStatus === 'active' && s.autoBillingCardLast4 && (
                            <span className="text-[10px] text-[var(--portal-text-muted)]">
                              {s.autoBillingCardBrand || 'Card'} ···· {s.autoBillingCardLast4}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {s.startDate ? new Date(s.startDate).toLocaleDateString('en-ZA') : '—'}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                        {s.nextRenewalDate ? new Date(`${s.nextRenewalDate}T00:00:00`).toLocaleDateString('en-ZA') : 'Not scheduled'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openServiceStatusModal(s)}
                          >
                            Status
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                            onClick={() => setSelectedServiceForFollowups(s)}
                          >
                            Follow-ups
                          </Button>
                        </div>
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
                        {s.domain || 'No domain'} · {getClientLabel(s)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge tone={serviceStatusTone(s.serviceStatus)} size="sm" dot>
                        {s.serviceStatus}
                      </Badge>
                      <Badge tone={autoBillingStatusTone(s.autoBillingStatus)} size="sm">
                        {autoBillingStatusLabel(s.autoBillingStatus)}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--portal-text-secondary)]">
                      R {(s.agreedPriceCents / 100).toLocaleString()} / {s.billingInterval}
                    </span>
                    <span className="text-[11px] text-[var(--portal-text-muted)]">
                      Next renewal: {s.nextRenewalDate ? new Date(`${s.nextRenewalDate}T00:00:00`).toLocaleDateString('en-ZA') : 'Not scheduled'}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openServiceStatusModal(s)}
                      >
                        Status
                      </Button>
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
                onChange={(e) => setBillingInterval(e.target.value as 'monthly' | 'annual' | 'quarterly')}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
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

      {/* Modal: Managed Service Status */}
      <Modal
        open={Boolean(selectedServiceForStatus)}
        onClose={() => {
          if (!isUpdatingStatus) setSelectedServiceForStatus(null);
        }}
        preventClose={isUpdatingStatus}
        size="sm"
        title="Manage Service Status"
        description={selectedServiceForStatus?.serviceType || 'Update the client service lifecycle.'}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setSelectedServiceForStatus(null)}
              disabled={isUpdatingStatus}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleUpdateServiceStatus}
              isLoading={isUpdatingStatus}
              disabled={isUpdatingStatus || !selectedServiceForStatus || pendingServiceStatus === selectedServiceForStatus.serviceStatus}
            >
              {pendingServiceStatus === 'cancelled' ? 'Cancel Service' : 'Update Status'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Service Status" required>
            <Select
              value={pendingServiceStatus}
              onChange={(e) => setPendingServiceStatus(e.target.value as 'active' | 'pending' | 'suspended' | 'cancelled')}
            >
              <option value="active">Active</option>
              <option value="pending">Pending Activation</option>
              <option value="suspended">Suspended</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </Field>
          {pendingServiceStatus === 'suspended' || pendingServiceStatus === 'cancelled' ? (
            <NoticeBanner
              tone="warning"
              message="Suspended or cancelled services are excluded from automatic renewal invoicing. Existing invoices and payment records are not changed."
            />
          ) : (
            <NoticeBanner
              tone="info"
              message="Only active services are included in automatic renewal invoicing. Pending services remain outside recurring billing until activated."
            />
          )}
          <p className="text-xs text-[var(--portal-text-secondary)]">
            Every status change is recorded in the administrative audit log.
          </p>
        </div>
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
