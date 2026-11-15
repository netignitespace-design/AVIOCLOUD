import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  ServicePackage,
  ServicePackageAuditLog,
  ServicePackageBillingInterval,
  ServicePackageCategory,
} from '../portal/types';
import {
  Plus,
  Search,
  Edit3,
  Power,
  Trash2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  History,
  ShieldCheck,
} from 'lucide-react';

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
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  const cents = Math.round(parsed * 100);
  if (!Number.isSafeInteger(cents) || cents > 1_000_000_000) return null;
  return cents;
}

function computePreviewFinancials(subtotalRandsStr: string, vatRateStr: string) {
  const subtotalCents = parseRandsInputToCents(subtotalRandsStr);
  const vatNum = Number(vatRateStr);
  const validVat = Number.isFinite(vatNum) && vatNum >= 0 && vatNum <= 100;
  const vatBps = validVat ? Math.round(vatNum * 100) : 0;

  if (subtotalCents === null || !validVat) {
    return { valid: false, subtotalCents: 0, vatRate: 0, vatCents: 0, totalCents: 0 };
  }

  const vatCents = Math.round((subtotalCents * vatBps) / 10000);
  return {
    valid: true,
    subtotalCents,
    vatRate: Number((vatBps / 100).toFixed(2)),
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
  vatRate: '15',
  displayOrder: '10',
  isActive: true,
  features: [''],
};

export function AdminServicePricing() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [auditLogs, setAuditLogs] = useState<ServicePackageAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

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
  const [pendingAction, setPendingAction] = useState<
    | { type: 'toggle'; pkg: ServicePackage; targetActive: boolean }
    | { type: 'delete'; pkg: ServicePackage }
    | null
  >(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);

  const loadPackagesAndLogs = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setIsLoadingLogs(true);
    setLoadError(null);

    try {
      const [pkgRes, logRes] = await Promise.all([
        fetch('/api/portal/admin/packages', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/portal/admin/packages/audit-logs?limit=40', {
          headers: { Authorization: `Bearer ${token}` },
        }),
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
    const maxOrder = packages.reduce((max, p) => Math.max(max, p.displayOrder || 0), 0);
    setModalMode('create');
    setEditingPackageId(null);
    setFormState({
      ...EMPTY_FORM,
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

    const slug = formState.id.trim().toLowerCase();
    if (modalMode === 'create' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setFormError('Package ID slug may only contain lowercase letters, numbers, and single hyphens (e.g. hosting-pro).');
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

    const vatNum = Number(formState.vatRate);
    const vatBps = Math.round(vatNum * 100);
    if (!Number.isFinite(vatNum) || vatNum < 0 || vatNum > 100 || Math.abs(vatNum * 100 - vatBps) > 1e-6) {
      setFormError('VAT rate must be between 0% and 100% with at most 2 decimal places.');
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
        vatRate: Number((vatBps / 100).toFixed(2)),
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

  const handleConfirmPendingAction = async () => {
    if (!token || !pendingAction) return;
    try {
      setIsExecutingAction(true);

      if (pendingAction.type === 'toggle') {
        const res = await fetch(
          `/api/portal/admin/packages/${encodeURIComponent(pendingAction.pkg.id)}/status`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ isActive: pendingAction.targetActive }),
          }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to update package status.');
        }
        setActionNotice({
          type: 'success',
          text: pendingAction.targetActive
            ? `Activated "${pendingAction.pkg.name}" — now visible in public pricing & checkout.`
            : `Deactivated "${pendingAction.pkg.name}" — hidden from public pricing while preserving historical records.`,
        });
      } else {
        const res = await fetch(
          `/api/portal/admin/packages/${encodeURIComponent(pendingAction.pkg.id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Unable to delete package.');
        }
        setActionNotice({
          type: 'success',
          text: `Deleted unreferenced package "${pendingAction.pkg.name}" (${pendingAction.pkg.id}).`,
        });
      }

      setPendingAction(null);
      await loadPackagesAndLogs();
    } catch (err: any) {
      setActionNotice({
        type: 'error',
        text: err?.message || 'Operation could not be completed.',
      });
      setPendingAction(null);
    } finally {
      setIsExecutingAction(false);
    }
  };

  const surfaceClass = isDark
    ? 'bg-[#18181B] border-[#27272A] text-[#F1F4F8]'
    : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]';
  const inputClass = isDark
    ? 'bg-[#111318] border-[#27272A] text-[#F1F4F8] focus:border-blue-500'
    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] focus:border-zinc-900';

  return (
    <div className="flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Service & Package Pricing Manager</h2>
          <p className="text-xs opacity-70 mt-0.5">
            Single authoritative catalogue in Supabase. Updates take effect immediately on public plans, checkout, and new invoices without altering existing subscriptions or past invoices.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadPackagesAndLogs}
            disabled={isLoading}
            className={`px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isDark ? 'border-[#27272A] hover:bg-white/5' : 'border-[#E4E4E7] hover:bg-zinc-50'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Package</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${surfaceClass}`}>
          <span className="text-[11px] font-medium opacity-65">Catalogue Packages</span>
          <span className="text-2xl font-bold font-mono tabular-nums">{metrics.total}</span>
        </div>
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${surfaceClass}`}>
          <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Active Offerings</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {metrics.active}
          </span>
        </div>
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${surfaceClass}`}>
          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Inactive / Archived</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {metrics.inactive}
          </span>
        </div>
        <div className={`p-4 rounded-xl border flex flex-col gap-1 ${surfaceClass}`}>
          <span className="text-[11px] font-medium opacity-65">Audit Entries Loaded</span>
          <span className="text-2xl font-bold font-mono tabular-nums">{metrics.auditCount}</span>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {actionNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Explicit Error State */}
      {loadError && (
        <div className="p-5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Authoritative Pricing Database Error</p>
              <p className="opacity-90 mt-0.5">{loadError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadPackagesAndLogs}
            className="px-3.5 py-2 rounded-lg border border-red-500/40 bg-red-500/15 text-xs font-semibold hover:bg-red-500/25 transition-colors cursor-pointer shrink-0"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${surfaceClass}`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1 p-1 rounded-lg border ${isDark ? 'bg-[#111318] border-[#27272A]' : 'bg-[#F4F6F9] border-[#E2E8F0]'}`}>
            {(['all', 'hosting', 'care', 'design', 'custom'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === cat
                    ? isDark
                      ? 'bg-[#27272A] text-white'
                      : 'bg-white text-zinc-900 shadow-2xs'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {cat === 'all' ? 'All Categories' : formatCategoryLabel(cat)}
              </button>
            ))}
          </div>

          <div className={`flex items-center gap-1 p-1 rounded-lg border ${isDark ? 'bg-[#111318] border-[#27272A]' : 'bg-[#F4F6F9] border-[#E2E8F0]'}`}>
            {(['all', 'active', 'inactive'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? isDark
                      ? 'bg-[#27272A] text-white'
                      : 'bg-white text-zinc-900 shadow-2xs'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search package name or ID slug..."
            className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs focus:outline-none ${inputClass}`}
          />
        </div>
      </div>

      {/* Packages Table */}
      <div className={`rounded-2xl border overflow-hidden ${surfaceClass}`}>
        <div className="px-5 py-4 border-b border-inherit flex items-center justify-between">
          <h3 className="text-sm font-bold">Configured Service Packages ({filteredPackages.length})</h3>
          <span className="text-[11px] font-mono opacity-60">All monetary amounts in ZAR</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-65">
                <th className="py-3 px-4">Package & Slug</th>
                <th className="py-3 px-4">Category / Cycle</th>
                <th className="py-3 px-4 text-right">Excl. VAT</th>
                <th className="py-3 px-4 text-right">VAT</th>
                <th className="py-3 px-4 text-right">Incl. VAT</th>
                <th className="py-3 px-4 text-right">References</th>
                <th className="py-3 px-4">Availability</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="py-4 px-4">
                      <div className="h-5 rounded bg-zinc-500/10 animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredPackages.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <p className="text-sm font-semibold">No service packages match your filters</p>
                    <p className="text-xs opacity-65 mt-1">
                      Adjust category/status filters or create a new package to manage pricing in Supabase.
                    </p>
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="mt-4 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Package</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredPackages.map((pkg) => {
                  const refs = pkg.referenceCounts;
                  const refTotal = refs?.totalReferences ?? 0;
                  return (
                    <tr
                      key={pkg.id}
                      className={`transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-zinc-50/80'}`}
                    >
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-semibold text-sm">{pkg.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono opacity-65 mt-0.5">
                          <span>{pkg.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>#{pkg.displayOrder}</span>
                        </div>
                        <p className="text-[11px] opacity-70 mt-1 line-clamp-1">{pkg.description}</p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium">{formatCategoryLabel(pkg.category)}</div>
                        <div className="text-[11px] opacity-65 mt-0.5">
                          {formatBillingIntervalLabel(pkg.billingInterval)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatZarFromCents(pkg.subtotalCents)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap opacity-80">
                        <div>{formatZarFromCents(pkg.vatCents)}</div>
                        <div className="text-[10px] opacity-70">{pkg.vatRate}%</div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                        {formatZarFromCents(pkg.totalCents)}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[11px]">
                        <div>{refTotal} total</div>
                        <div className="opacity-60">
                          {refs?.subscriptions ?? 0}s · {refs?.orders ?? 0}o · {refs?.invoices ?? 0}i
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            pkg.isActive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {pkg.isActive ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3.5 h-3.5" />
                              <span>Inactive</span>
                            </>
                          )}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(pkg)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              isDark ? 'border-[#27272A] hover:bg-white/10' : 'border-[#E2E8F0] hover:bg-zinc-100'
                            }`}
                            title="Edit package pricing and details"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                type: 'toggle',
                                pkg,
                                targetActive: !pkg.isActive,
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              pkg.isActive
                                ? 'border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                                : 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                            }`}
                            title={pkg.isActive ? 'Deactivate package' : 'Activate package'}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{pkg.isActive ? 'Deactivate' : 'Activate'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={refTotal > 0}
                            onClick={() => setPendingAction({ type: 'delete', pkg })}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              refTotal > 0
                                ? 'border-transparent opacity-30 cursor-not-allowed'
                                : 'border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer'
                            }`}
                            title={
                              refTotal > 0
                                ? 'Cannot delete referenced package. Deactivate it instead.'
                                : 'Delete unreferenced package'
                            }
                            aria-label={`Delete ${pkg.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Append-Only Package Audit Log Section */}
      <div className={`rounded-2xl border overflow-hidden ${surfaceClass}`}>
        <div className="px-5 py-4 border-b border-inherit flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 opacity-70" />
            <div>
              <h3 className="text-sm font-bold">Pricing & Availability Audit Log</h3>
              <p className="text-[11px] opacity-65">
                Append-only operational ledger recording every package price, tax rate, and availability change.
              </p>
            </div>
          </div>

          <select
            value={auditPackageFilter}
            onChange={(e) => setAuditPackageFilter(e.target.value)}
            className={`px-3 py-1.5 rounded-xl border text-xs focus:outline-none ${inputClass}`}
          >
            <option value="all">All Packages</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.id})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-65">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Administrator</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Package</th>
                <th className="py-3 px-4">Change Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {isLoadingLogs ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center opacity-60">
                    Loading audit log entries...
                  </td>
                </tr>
              ) : filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center opacity-60">
                    No package pricing audit events recorded yet.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.map((log) => {
                  const prev = log.metadata?.previousValues;
                  const next = log.metadata?.newValues;
                  return (
                    <tr key={log.id} className={isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-zinc-50/70'}>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap opacity-75">
                        {new Date(log.createdAt).toLocaleString('en-ZA')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium">{log.actorName}</div>
                        {log.metadata?.actorEmail && (
                          <div className="text-[11px] font-mono opacity-60">{log.metadata.actorEmail}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap font-semibold">
                        {log.action}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap">
                        {log.targetId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs">{log.description}</div>
                        {prev && next && prev.subtotalCents !== next.subtotalCents && (
                          <div className="text-[11px] font-mono tabular-nums opacity-70 mt-0.5">
                            Ex VAT: {formatZarFromCents(prev.subtotalCents)} → {formatZarFromCents(next.subtotalCents)}
                            {' · '}
                            Incl VAT: {formatZarFromCents(prev.totalCents)} → {formatZarFromCents(next.totalCents)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Package Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto">
          <div
            className={`w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${surfaceClass}`}
          >
            <div className="px-6 py-4 border-b border-inherit flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {modalMode === 'create' ? 'Create Service Package' : `Edit Package: ${formState.name}`}
                </h3>
                <p className="text-[11px] opacity-65 mt-0.5">
                  Configure authoritative ZAR pricing, VAT calculation, billing cycle, and included features.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePackage} className="p-6 flex flex-col gap-4 text-xs overflow-y-auto max-h-[82vh]">
              {formError && (
                <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {modalMode === 'edit' && (
                <div className="p-3 rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300 flex items-start gap-2 text-[11px]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Historical protection active: price changes apply only to new checkouts, onboarding orders, and new invoices. Existing active subscriptions and past invoices retain their agreed pricing.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Package ID Slug *</label>
                  <input
                    type="text"
                    required
                    disabled={modalMode === 'edit'}
                    value={formState.id}
                    onChange={(e) => setFormState((p) => ({ ...p, id: e.target.value.toLowerCase() }))}
                    placeholder="e.g. hosting-pro"
                    className={`w-full px-3 py-2 rounded-xl border font-mono text-xs focus:outline-none ${inputClass} ${
                      modalMode === 'edit' ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  />
                  <span className="text-[11px] opacity-60">
                    {modalMode === 'edit'
                      ? 'Identifier slug cannot be modified after creation.'
                      : 'Lowercase letters, numbers, and hyphens only.'}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Display Name *</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Managed Hosting Pro"
                    className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${inputClass}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Category *</label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, category: e.target.value as ServicePackageCategory }))
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${inputClass}`}
                  >
                    <option value="hosting">Hosting</option>
                    <option value="care">Website Care</option>
                    <option value="design">Design & Build</option>
                    <option value="custom">Custom / Systems</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Billing Interval *</label>
                  <select
                    value={formState.billingInterval}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        billingInterval: e.target.value as ServicePackageBillingInterval,
                      }))
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none ${inputClass}`}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                    <option value="once_off">Once-off</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Display Order</label>
                  <input
                    type="number"
                    min="0"
                    value={formState.displayOrder}
                    onChange={(e) => setFormState((p) => ({ ...p, displayOrder: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono tabular-nums text-xs focus:outline-none ${inputClass}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">Price Excl. VAT (ZAR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formState.subtotalRands}
                    onChange={(e) => setFormState((p) => ({ ...p, subtotalRands: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono tabular-nums text-xs focus:outline-none ${inputClass}`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-semibold">VAT Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    required
                    value={formState.vatRate}
                    onChange={(e) => setFormState((p) => ({ ...p, vatRate: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl border font-mono tabular-nums text-xs focus:outline-none ${inputClass}`}
                  />
                </div>
              </div>

              {/* Authoritative Cents Tax Breakdown Preview */}
              <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? 'bg-[#111318] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}`}>
                <div className="text-[11px] opacity-75">
                  Computed Authoritative Totals (Integer Cents Precision)
                </div>
                {previewFinancials.valid ? (
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-xs">
                    <span>Sub: {formatZarFromCents(previewFinancials.subtotalCents)}</span>
                    <span>
                      VAT ({previewFinancials.vatRate}%): {formatZarFromCents(previewFinancials.vatCents)}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      Total: {formatZarFromCents(previewFinancials.totalCents)}
                    </span>
                  </div>
                ) : (
                  <span className="text-red-500 text-xs">Enter valid price and VAT rate to preview totals.</span>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold">Package Description *</label>
                <textarea
                  rows={2}
                  required
                  value={formState.description}
                  onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe what this package covers and who it is suited for..."
                  className={`w-full p-3 rounded-xl border text-xs focus:outline-none resize-none ${inputClass}`}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold">Included Features & Deliverables</label>
                  <button
                    type="button"
                    onClick={handleAddFeatureRow}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Feature</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {formState.features.map((feat, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={feat}
                        onChange={(e) => handleFeatureChange(idx, e.target.value)}
                        placeholder={`Feature #${idx + 1} (e.g. Daily automated offsite backups)`}
                        className={`flex-1 px-3 py-2 rounded-xl border text-xs focus:outline-none ${inputClass}`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFeatureRow(idx)}
                        className="p-2 rounded-lg opacity-50 hover:opacity-100 hover:text-red-500 cursor-pointer"
                        aria-label="Remove feature row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formState.isActive}
                  onChange={(e) => setFormState((p) => ({ ...p, isActive: e.target.checked }))}
                  className="w-4 h-4 cursor-pointer"
                />
                <span className="font-medium">
                  Active — make this package selectable on public pages, onboarding checkout, and invoice builders
                </span>
              </label>

              <div className="pt-4 border-t border-inherit flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={isSaving}
                  className={`px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    isDark ? 'border-[#27272A] hover:bg-white/5' : 'border-[#E2E8F0] hover:bg-zinc-50'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !previewFinancials.valid}
                  className="px-5 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{modalMode === 'create' ? 'Create Package' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deactivate / Activate / Delete */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 ${surfaceClass}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {pendingAction.type === 'delete'
                  ? 'Delete Service Package'
                  : pendingAction.targetActive
                    ? 'Activate Service Package'
                    : 'Deactivate Service Package'}
              </h3>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed opacity-85">
              {pendingAction.type === 'delete' ? (
                <>
                  Are you sure you want to permanently delete <strong>{pendingAction.pkg.name}</strong> ({pendingAction.pkg.id})? This package has zero linked subscriptions, orders, or invoices. This action is recorded in the audit log.
                </>
              ) : pendingAction.targetActive ? (
                <>
                  Make <strong>{pendingAction.pkg.name}</strong> active again? It will immediately become visible and purchasable across public pages, onboarding checkout, and invoicing.
                </>
              ) : (
                <>
                  Deactivate <strong>{pendingAction.pkg.name}</strong>? New checkouts and invoices will no longer accept this package, while all existing client subscriptions and historical invoices remain intact.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={isExecutingAction}
                className={`px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                  isDark ? 'border-[#27272A] hover:bg-white/5' : 'border-[#E2E8F0] hover:bg-zinc-50'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingAction}
                disabled={isExecutingAction}
                className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  pendingAction.type === 'delete'
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : pendingAction.targetActive
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-amber-600 text-white hover:bg-amber-500'
                }`}
              >
                {isExecutingAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {pendingAction.type === 'delete'
                    ? 'Delete Package'
                    : pendingAction.targetActive
                      ? 'Activate'
                      : 'Deactivate'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
