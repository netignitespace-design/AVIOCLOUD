import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  ServicePackage,
  ServicePackageAuditLog,
  ServicePackageBillingInterval,
  ServicePackageCategory,
  EffectiveTaxPolicy,
} from '../portal/types';
import {
  calculateVatCentsBigInt,
  parseRandsToCentsStrict,
  parseVatBasisPoints,
} from '@/shared/financialMath';
import { PackageActionConfirmModal } from './components/PackageActionConfirmModal';
import {
  PackagePendingAction,
  PackageActionNotice,
  createDeletePendingAction,
  createTogglePendingAction,
  canDismissPendingAction,
  executePackagePendingAction,
} from './packagePricingActions';
import {
  Plus,
  Edit3,
  Power,
  Trash2,
  RefreshCw,
  History,
  Tags,
} from 'lucide-react';
import {
  Card,
  MetricCard,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  Select,
  Textarea,
  SearchInput,
  Modal,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonTable,
} from '../components/portal-ui';

function formatZarFromCents(cents: number): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  return `R ${(safeCents / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBillingIntervalLabel(interval: ServicePackageBillingInterval | string): string {
  if (interval === 'annual') return 'Annual';
  if (interval === 'once_off') return 'Once-off';
  return 'Monthly';
}

function formatCategoryLabel(category: ServicePackageCategory | string): string {
  if (category === 'hosting') return 'Hosting';
  if (category === 'care') return 'Website Care';
  if (category === 'design') return 'Design';
  return 'Custom';
}

function parseRandsInputToCents(raw: string): number | null {
  const cents = parseRandsToCentsStrict(raw);
  if (cents === null || cents > 1_000_000_000) return null;
  return cents;
}

function computePreviewFinancials(subtotalRandsStr: string, vatRateStr: string) {
  const subtotalCents = parseRandsInputToCents(subtotalRandsStr);
  const parsedVat = parseVatBasisPoints(vatRateStr, 0);

  if (subtotalCents === null || !parsedVat.valid) {
    return { valid: false, subtotalCents: 0, vatRate: 0, vatCents: 0, totalCents: 0 };
  }

  const vatCents = calculateVatCentsBigInt(subtotalCents, parsedVat.bps);
  return {
    valid: true,
    subtotalCents,
    vatRate: parsedVat.percent,
    vatCents,
    totalCents: subtotalCents + vatCents,
  };
}

interface PackageFormState {
  id: string;
  name: string;
  category: ServicePackageCategory;
  billingInterval: ServicePackageBillingInterval;
  description: string;
  subtotalRands: string;
  vatRate: string;
  displayOrder: string;
  isActive: boolean;
  features: string[];
}

const EMPTY_FORM: PackageFormState = {
  id: '',
  name: '',
  category: 'hosting',
  billingInterval: 'monthly',
  description: '',
  subtotalRands: '0.00',
  vatRate: '0',
  displayOrder: '10',
  isActive: true,
  features: [''],
};

export function AdminServicePricing() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [auditLogs, setAuditLogs] = useState<ServicePackageAuditLog[]>([]);
  const [taxPolicy, setTaxPolicy] = useState<EffectiveTaxPolicy | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [auditLogError, setAuditLogError] = useState<string | null>(null);
  const [taxPolicyError, setTaxPolicyError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<PackageActionNotice | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<'all' | ServicePackageCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [auditPackageFilter, setAuditPackageFilter] = useState<string>('all');

  // Modal State (Create / Edit)
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [formState, setFormState] = useState<PackageFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Confirm Deactivate / Delete Dialog
  const [pendingAction, setPendingAction] = useState<PackagePendingAction | null>(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);
  const [pendingActionError, setPendingActionError] = useState<string | null>(null);
  const actionLockRef = useRef(false);

  const loadPackagesAndLogs = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setIsLoadingLogs(true);
    setLoadError(null);
    setAuditLogError(null);
    setTaxPolicyError(null);
    setTaxPolicy(null);

    try {
      const [pkgRes, logRes, taxRes] = await Promise.all([
        fetch('/api/portal/admin/packages', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/admin/packages/audit-logs?limit=40', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/admin/company-settings', {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);

      const pkgJson = await pkgRes.json().catch(() => ({}));
      if (!pkgRes.ok || !pkgJson.success) {
        throw new Error(pkgJson.error || 'Unable to load authoritative service packages from Supabase.');
      }

      setPackages(Array.isArray(pkgJson.packages) ? pkgJson.packages : []);

      const logJson = await logRes.json().catch(() => ({}));
      if (logRes.ok && logJson.success && Array.isArray(logJson.logs)) {
        setAuditLogs(logJson.logs);
      } else {
        setAuditLogs([]);
        setAuditLogError(logJson.error || 'Pricing audit history could not be loaded. Package data is available, but audit visibility is incomplete.');
      }

      if (taxRes && taxRes.ok) {
        const taxJson = await taxRes.json().catch(() => ({}));
        if (taxJson.success && taxJson.taxPolicy) {
          setTaxPolicy(taxJson.taxPolicy);
        } else {
          setTaxPolicyError(taxJson.error || 'Company tax policy is unavailable. Package changes are disabled until it can be verified.');
        }
      } else {
        setTaxPolicyError('Company tax policy could not be reached. Package changes are disabled until it can be verified.');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Failed to connect to authoritative pricing catalogue.');
      setPackages([]);
    } finally {
      setIsLoading(false);
      setIsLoadingLogs(false);
    }
  }, [token]);

  useEffect(() => {
    loadPackagesAndLogs();
  }, [loadPackagesAndLogs]);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (categoryFilter !== 'all' && pkg.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !pkg.isActive) return false;
      if (statusFilter === 'inactive' && pkg.isActive) return false;
      if (q) {
        const matches =
          pkg.name.toLowerCase().includes(q) ||
          pkg.id.toLowerCase().includes(q) ||
          pkg.description.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [packages, categoryFilter, statusFilter, searchQuery]);

  const filteredAuditLogs = useMemo(() => {
    if (auditPackageFilter === 'all') return auditLogs;
    return auditLogs.filter((l) => l.targetId === auditPackageFilter);
  }, [auditLogs, auditPackageFilter]);

  const metrics = useMemo(() => {
    const active = packages.filter((p) => p.isActive).length;
    const inactive = packages.length - active;
    return {
      total: packages.length,
      active,
      inactive,
      auditCount: auditLogs.length,
    };
  }, [packages, auditLogs]);

  const previewFinancials = useMemo(
    () => computePreviewFinancials(formState.subtotalRands, formState.vatRate),
    [formState.subtotalRands, formState.vatRate]
  );

  const openCreateModal = () => {
    if (!taxPolicy) {
      setActionNotice({
        type: 'error',
        text: taxPolicyError || 'Company tax policy is unavailable. Refresh the pricing page before creating a package.',
      });
      return;
    }
    const maxOrder = packages.reduce((max, p) => Math.max(max, p.displayOrder || 0), 0);
    const defaultVat = taxPolicy?.vatActive ? String(taxPolicy.effectiveVatRatePercent) : '0';
    setModalMode('create');
    setEditingPackageId(null);
    setFormState({
      ...EMPTY_FORM,
      vatRate: defaultVat,
      displayOrder: String(maxOrder + 1),
      features: [''],
    });
    setFormError(null);
  };

  const openEditModal = (pkg: ServicePackage) => {
    setModalMode('edit');
    setEditingPackageId(pkg.id);
    setFormState({
      id: pkg.id,
      name: pkg.name,
      category: pkg.category,
      billingInterval: pkg.billingInterval,
      description: pkg.description,
      subtotalRands: (pkg.subtotalCents / 100).toFixed(2),
      vatRate: String(pkg.vatRate),
      displayOrder: String(pkg.displayOrder ?? 0),
      isActive: pkg.isActive,
      features: pkg.features.length > 0 ? [...pkg.features] : [''],
    });
    setFormError(null);
  };

  const handleFeatureChange = (idx: number, val: string) => {
    setFormState((prev) => ({
      ...prev,
      features: prev.features.map((f, i) => (i === idx ? val : f)),
    }));
  };

  const handleAddFeatureRow = () => {
    setFormState((prev) => {
      if (prev.features.length >= 30) return prev;
      return { ...prev, features: [...prev.features, ''] };
    });
  };

  const handleRemoveFeatureRow = (idx: number) => {
    setFormState((prev) => {
      const next = prev.features.filter((_, i) => i !== idx);
      return { ...prev, features: next.length > 0 ? next : [''] };
    });
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !modalMode) return;
    setFormError(null);

    if (!taxPolicy) {
      setFormError(taxPolicyError || 'Company tax policy is unavailable. Refresh the pricing page before saving package changes.');
      return;
    }

    const slug = formState.id.trim().toLowerCase();
    if (modalMode === 'create' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setFormError(
        'Package ID slug may only contain lowercase letters, numbers, and single hyphens (e.g. hosting-pro).'
      );
      return;
    }

    if (formState.name.trim().length < 2) {
      setFormError('Package name must be at least 2 characters.');
      return;
    }

    if (formState.description.trim().length < 4) {
      setFormError('Package description must be at least 4 characters.');
      return;
    }

    const subtotalCents = parseRandsInputToCents(formState.subtotalRands);
    if (subtotalCents === null) {
      setFormError('Enter a valid non-negative price excluding VAT in Rands.');
      return;
    }

    const parsedVat = parseVatBasisPoints(formState.vatRate, 0);
    if (!parsedVat.valid) {
      setFormError(
        parsedVat.error || 'VAT rate must be between 0% and 100% with at most 2 decimal places.'
      );
      return;
    }

    const displayOrder = parseInt(formState.displayOrder || '0', 10);
    if (!Number.isSafeInteger(displayOrder) || displayOrder < 0) {
      setFormError('Display order must be a non-negative integer.');
      return;
    }

    const cleanFeatures = formState.features.map((f) => f.trim()).filter(Boolean);

    try {
      setIsSaving(true);
      const url =
        modalMode === 'create'
          ? '/api/portal/admin/packages'
          : `/api/portal/admin/packages/${encodeURIComponent(editingPackageId!)}`;
      const method = modalMode === 'create' ? 'POST' : 'PATCH';

      const payload: Record<string, any> = {
        name: formState.name.trim(),
        category: formState.category,
        billingInterval: formState.billingInterval,
        description: formState.description.trim(),
        subtotalCents,
        vatRate: parsedVat.percent,
        displayOrder,
        isActive: formState.isActive,
        features: cleanFeatures,
      };
      if (modalMode === 'create') {
        payload.id = slug;
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save service package.');
      }

      setModalMode(null);
      setActionNotice({
        type: 'success',
        text:
          modalMode === 'create'
            ? `Created package "${json.package.name}" (${json.package.id}).`
            : `Updated package "${json.package.name}". New pricing applies immediately to future orders and invoices.`,
      });
      await loadPackagesAndLogs();
    } catch (err: any) {
      setFormError(err?.message || 'Error saving package.');
    } finally {
      setIsSaving(false);
    }
  };

  const openToggleModal = (pkg: ServicePackage) => {
    setPendingActionError(null);
    setPendingAction(createTogglePendingAction(pkg));
  };

  const openDeleteModal = (pkg: ServicePackage) => {
    setPendingActionError(null);
    setPendingAction(createDeletePendingAction(pkg));
  };

  const handleClosePendingModal = () => {
    if (!canDismissPendingAction(isExecutingAction)) return;
    setPendingAction(null);
    setPendingActionError(null);
  };

  const handleConfirmPendingAction = async () => {
    await executePackagePendingAction({
      action: pendingAction,
      token,
      lockRef: actionLockRef,
      onSetExecuting: setIsExecutingAction,
      onSetPendingError: setPendingActionError,
      onCloseModal: () => {
        setPendingAction(null);
        setPendingActionError(null);
      },
      onSetNotice: setActionNotice,
      onPackageRemoved: (removedId) => {
        setPackages((prev) => prev.filter((p) => p.id !== removedId));
      },
      onPackageUpdated: (updatedPkg) => {
        setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      },
      onRefreshCatalogue: loadPackagesAndLogs,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--portal-text)]">
            Service & Package Pricing Manager
          </h2>
          <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5 max-w-3xl leading-relaxed">
            Single authoritative catalogue in Supabase. Updates take effect immediately on public plans, checkout, and new invoices without altering existing subscriptions or past invoices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={loadPackagesAndLogs}
            disabled={isLoading}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={openCreateModal}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Create Package
          </Button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricCard label="Catalogue Packages" value={metrics.total} />
        <MetricCard label="Active Offerings" value={metrics.active} tone="success" />
        <MetricCard label="Inactive / Archived" value={metrics.inactive} tone="warning" />
        <MetricCard label="Audit Entries Loaded" value={metrics.auditCount} />
      </div>

      {actionNotice && (
        <NoticeBanner
          tone={actionNotice.type === 'success' ? 'success' : 'danger'}
          message={actionNotice.text}
          onDismiss={() => setActionNotice(null)}
        />
      )}
      {taxPolicyError && <ErrorBanner title="Tax policy unavailable" message={taxPolicyError} />}
      {auditLogError && <NoticeBanner tone="danger" message={auditLogError} />}

      {loadError && (
        <ErrorBanner
          title="Authoritative Pricing Database Error"
          message={loadError}
          onRetry={loadPackagesAndLogs}
          retryLabel="Retry Connection"
        />
      )}

      {/* Search & Filter Toolbar */}
      <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            variant="segmented"
            ariaLabel="Package category filter"
            value={categoryFilter}
            onChange={setCategoryFilter}
            items={[
              { id: 'all', label: 'All Categories' },
              { id: 'hosting', label: 'Hosting' },
              { id: 'care', label: 'Website Care' },
              { id: 'design', label: 'Design' },
              { id: 'custom', label: 'Custom' },
            ]}
          />

          <Tabs
            variant="segmented"
            ariaLabel="Package status filter"
            value={statusFilter}
            onChange={setStatusFilter}
            items={[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
            ]}
          />
        </div>

        <div className="w-full lg:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search package name or ID slug..."
          />
        </div>
      </Card>

      {/* Packages Table */}
      {isLoading && packages.length === 0 ? (
        <SkeletonTable rows={5} columns={7} />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[var(--portal-text)]">
                Configured Service Packages
              </h3>
              <Badge tone="neutral" size="sm">
                {filteredPackages.length}
              </Badge>
            </div>
            <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
              All monetary amounts in ZAR
            </span>
          </div>

          {filteredPackages.length === 0 ? (
            <EmptyState
              icon={<Tags className="w-5 h-5" />}
              title="No service packages match your filters"
              description="Adjust category/status filters or create a new package to manage pricing in Supabase."
              action={
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={openCreateModal}
                >
                  Create First Package
                </Button>
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      <th className="py-3 px-5">Package & Slug</th>
                      <th className="py-3 px-4">Category / Cycle</th>
                      <th className="py-3 px-4 text-right">Excl. VAT</th>
                      <th className="py-3 px-4 text-right">VAT</th>
                      <th className="py-3 px-4 text-right">Incl. VAT</th>
                      <th className="py-3 px-4 text-right">References</th>
                      <th className="py-3 px-4">Availability</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-border)]">
                    {filteredPackages.map((pkg) => {
                      const refs = pkg.referenceCounts;
                      const refTotal = refs?.totalReferences ?? 0;
                      return (
                        <tr
                          key={pkg.id}
                          className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                        >
                          <td className="py-3.5 px-5 max-w-xs">
                            <div className="font-semibold text-sm text-[var(--portal-text)]">
                              {pkg.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--portal-text-muted)] mt-0.5">
                              <span>{pkg.id}</span>
                              <span aria-hidden="true">·</span>
                              <span>#{pkg.displayOrder}</span>
                            </div>
                            <p className="text-[11px] text-[var(--portal-text-secondary)] mt-1 line-clamp-1">
                              {pkg.description}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-[var(--portal-text)]">
                              {formatCategoryLabel(pkg.category)}
                            </div>
                            <div className="text-[11px] text-[var(--portal-text-muted)] mt-0.5">
                              {formatBillingIntervalLabel(pkg.billingInterval)}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[var(--portal-text)]">
                            {formatZarFromCents(pkg.subtotalCents)}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[var(--portal-text-secondary)]">
                            <div>{formatZarFromCents(pkg.vatCents)}</div>
                            <div className="text-[10px] text-[var(--portal-text-muted)]">
                              {pkg.vatRate}%
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap text-[var(--portal-text)]">
                            {formatZarFromCents(pkg.totalCents)}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[11px] text-[var(--portal-text)]">
                            <div>{refTotal} total</div>
                            <div className="text-[var(--portal-text-muted)]">
                              {refs?.subscriptions ?? 0}s · {refs?.orders ?? 0}o · {refs?.invoices ?? 0}i · {refs?.checkoutSessions ?? 0}c
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge tone={pkg.isActive ? 'success' : 'warning'} size="sm" dot>
                              {pkg.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>

                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                                onClick={() => openEditModal(pkg)}
                                title="Edit package pricing and details"
                              >
                                Edit
                              </Button>

                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<Power className="w-3.5 h-3.5" />}
                                onClick={() => openToggleModal(pkg)}
                                title={pkg.isActive ? 'Deactivate package' : 'Activate package'}
                              >
                                {pkg.isActive ? 'Deactivate' : 'Activate'}
                              </Button>

                              <Button
                                variant="danger"
                                size="icon"
                                onClick={() => openDeleteModal(pkg)}
                                title={
                                  refTotal > 0
                                    ? 'View deletion rules or delete package (referenced packages are protected)'
                                    : 'Delete unreferenced package'
                                }
                                aria-label={`Delete ${pkg.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Tablet Stacked Cards */}
              <div className="lg:hidden divide-y divide-[var(--portal-border)]">
                {filteredPackages.map((pkg) => {
                  const refs = pkg.referenceCounts;
                  const refTotal = refs?.totalReferences ?? 0;
                  return (
                    <div key={pkg.id} className="p-4 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--portal-text)]">
                            {pkg.name}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--portal-text-muted)] mt-0.5">
                            {pkg.id} · {formatCategoryLabel(pkg.category)} ·{' '}
                            {formatBillingIntervalLabel(pkg.billingInterval)}
                          </div>
                        </div>
                        <Badge tone={pkg.isActive ? 'success' : 'warning'} size="sm" dot>
                          {pkg.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>

                      <p className="text-xs text-[var(--portal-text-secondary)]">
                        {pkg.description}
                      </p>

                      <div className="grid grid-cols-3 gap-2 text-xs p-3 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                            Excl. VAT
                          </span>
                          <span className="font-mono tabular-nums text-[var(--portal-text)]">
                            {formatZarFromCents(pkg.subtotalCents)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                            Incl. VAT
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                            {formatZarFromCents(pkg.totalCents)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                            Refs
                          </span>
                          <span className="font-mono tabular-nums text-[var(--portal-text)]">
                            {refTotal}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                          onClick={() => openEditModal(pkg)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Power className="w-3.5 h-3.5" />}
                          onClick={() => openToggleModal(pkg)}
                        >
                          {pkg.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          onClick={() => openDeleteModal(pkg)}
                          aria-label={`Delete ${pkg.name}`}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      )}

      {/* Append-Only Package Audit Log Section */}
      <Card padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--portal-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-[var(--portal-text-muted)] shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--portal-text)]">
                Pricing & Availability Audit Log
              </h3>
              <p className="text-[11px] text-[var(--portal-text-secondary)]">
                Append-only operational ledger recording every package price, tax rate, and availability change.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64">
            <Select
              aria-label="Filter audit log by package"
              value={auditPackageFilter}
              onChange={(e) => setAuditPackageFilter(e.target.value)}
            >
              <option value="all">All Packages</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </Select>
          </div>
        </div>

        {isLoadingLogs ? (
          <SkeletonTable rows={3} columns={5} className="border-0 rounded-none" />
        ) : auditLogError ? (
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="Pricing audit history unavailable"
            description="The package catalogue is available, but audit events could not be verified. Refresh to retry."
            action={
              <Button variant="secondary" size="md" onClick={loadPackagesAndLogs}>
                Retry Audit History
              </Button>
            }
          />
        ) : filteredAuditLogs.length === 0 ? (
          <EmptyState
            icon={<History className="w-5 h-5" />}
            title="No package pricing audit events recorded yet"
            description="Changes to package pricing, VAT rates, and catalogue availability appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-4">Administrator</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Package</th>
                  <th className="py-3 px-5">Change Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--portal-border)]">
                {filteredAuditLogs.map((log) => {
                  const prev = log.metadata?.previousValues;
                  const next = log.metadata?.newValues;
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                    >
                      <td className="py-3 px-5 font-mono tabular-nums whitespace-nowrap text-[var(--portal-text-secondary)]">
                        {new Date(log.createdAt).toLocaleString('en-ZA')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[var(--portal-text)]">{log.actorName}</div>
                        {log.metadata?.actorEmail && (
                          <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                            {log.metadata.actorEmail}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge tone="neutral" size="sm" className="font-mono">
                          {log.action}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap text-[var(--portal-text)]">
                        {log.targetId}
                      </td>
                      <td className="py-3 px-5">
                        <div className="text-xs text-[var(--portal-text)]">{log.description}</div>
                        {prev && next && prev.subtotalCents !== next.subtotalCents && (
                          <div className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)] mt-0.5">
                            Ex VAT: {formatZarFromCents(prev.subtotalCents)} →{' '}
                            {formatZarFromCents(next.subtotalCents)} · Incl VAT:{' '}
                            {formatZarFromCents(prev.totalCents)} →{' '}
                            {formatZarFromCents(next.totalCents)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Package Modal */}
      <Modal
        open={Boolean(modalMode)}
        onClose={() => {
          if (!isSaving) setModalMode(null);
        }}
        preventClose={isSaving}
        size="lg"
        title={
          modalMode === 'create' ? 'Create Service Package' : `Edit Package: ${formState.name}`
        }
        description="Configure authoritative ZAR pricing, VAT calculation, billing cycle, and included features."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModalMode(null)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="package-editor-form"
              variant="primary"
              isLoading={isSaving}
              disabled={isSaving || !previewFinancials.valid || !taxPolicy}
            >
              {modalMode === 'create' ? 'Create Package' : 'Save Changes'}
            </Button>
          </>
        }
      >
        <form id="package-editor-form" onSubmit={handleSavePackage} className="flex flex-col gap-4">
          {formError && <ErrorBanner message={formError} />}

          {modalMode === 'edit' && (
            <NoticeBanner
              tone="info"
              message="Historical protection active: price changes apply only to new checkouts, onboarding orders, and new invoices. Existing active subscriptions and past invoices retain their agreed pricing."
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Package ID Slug"
              required
              hint={
                modalMode === 'edit'
                  ? 'Identifier slug cannot be modified after creation.'
                  : 'Lowercase letters, numbers, and hyphens only.'
              }
            >
              <Input
                type="text"
                required
                disabled={modalMode === 'edit'}
                value={formState.id}
                onChange={(e) => setFormState((p) => ({ ...p, id: e.target.value.toLowerCase() }))}
                placeholder="e.g. hosting-pro"
                className="font-mono"
              />
            </Field>

            <Field label="Display Name" required>
              <Input
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Managed Hosting Pro"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Category" required>
              <Select
                value={formState.category}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    category: e.target.value as ServicePackageCategory,
                  }))
                }
              >
                <option value="hosting">Hosting</option>
                <option value="care">Website Care</option>
                <option value="design">Design & Build</option>
                <option value="custom">Custom / Systems</option>
              </Select>
            </Field>

            <Field label="Billing Interval" required>
              <Select
                value={formState.billingInterval}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    billingInterval: e.target.value as ServicePackageBillingInterval,
                  }))
                }
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
                <option value="once_off">Once-off</option>
              </Select>
            </Field>

            <Field label="Display Order">
              <Input
                type="number"
                min="0"
                value={formState.displayOrder}
                onChange={(e) => setFormState((p) => ({ ...p, displayOrder: e.target.value }))}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Price Excl. VAT (ZAR)" required>
              <Input
                type="number"
                step="0.01"
                min="0"
                required
                value={formState.subtotalRands}
                onChange={(e) => setFormState((p) => ({ ...p, subtotalRands: e.target.value }))}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field
              label="VAT Rate (%)"
              hint={
                taxPolicy && !taxPolicy.vatActive && Number(formState.vatRate) > 0
                  ? `Central VAT registration is inactive (${taxPolicy.reason}); checkout and renewal invoices apply 0% VAT until active.`
                  : undefined
              }
            >
              <Input
                type="number"
                step="0.01"
                min="0"
                max="100"
                required
                value={formState.vatRate}
                onChange={(e) => setFormState((p) => ({ ...p, vatRate: e.target.value }))}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>

          {/* Authoritative Cents Tax Breakdown Preview */}
          <Card
            surface="subtle"
            padding="sm"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="text-[11px] text-[var(--portal-text-secondary)]">
              Computed Authoritative Totals (Integer Cents Precision)
            </div>
            {previewFinancials.valid ? (
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-xs text-[var(--portal-text)]">
                <span>Sub: {formatZarFromCents(previewFinancials.subtotalCents)}</span>
                <span>
                  VAT ({previewFinancials.vatRate}%):{' '}
                  {formatZarFromCents(previewFinancials.vatCents)}
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  Total: {formatZarFromCents(previewFinancials.totalCents)}
                </span>
              </div>
            ) : (
              <span className="text-rose-600 dark:text-rose-400 text-xs">
                Enter valid price and VAT rate to preview totals.
              </span>
            )}
          </Card>

          <Field label="Package Description" required>
            <Textarea
              rows={2}
              required
              value={formState.description}
              onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
              placeholder="Describe what this package covers and who it is suited for..."
              className="resize-none"
            />
          </Field>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--portal-text)]">
                Included Features & Deliverables
              </label>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddFeatureRow}
              >
                Add Feature
              </Button>
            </div>
            <div className="space-y-2">
              {formState.features.map((feat, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    type="text"
                    value={feat}
                    onChange={(e) => handleFeatureChange(idx, e.target.value)}
                    placeholder={`Feature #${idx + 1} (e.g. Daily automated offsite backups)`}
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveFeatureRow(idx)}
                    aria-label="Remove feature row"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none text-xs text-[var(--portal-text)]">
            <input
              type="checkbox"
              checked={formState.isActive}
              onChange={(e) => setFormState((p) => ({ ...p, isActive: e.target.checked }))}
              className="w-4 h-4 cursor-pointer accent-[var(--portal-accent)]"
            />
            <span className="font-medium">
              Active — make this package selectable on public pages, onboarding checkout, and invoice builders
            </span>
          </label>
        </form>
      </Modal>

      {/* Confirmation Dialog for Deactivate / Activate / Delete */}
      {pendingAction && (
        <PackageActionConfirmModal
          pendingAction={pendingAction}
          isDark={isDark}
          isExecuting={isExecutingAction}
          errorMessage={pendingActionError}
          onCancel={handleClosePendingModal}
          onConfirm={handleConfirmPendingAction}
        />
      )}
    </div>
  );
}
