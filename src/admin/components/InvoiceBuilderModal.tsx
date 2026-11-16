import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientInvoice, ClientRecord, CompanySettings, EffectiveTaxPolicy, ServicePackage } from '../../portal/types';
import { calculateVatCentsBigInt, parseRandsToCentsStrict } from '@/shared/financialMath';
import { X, Plus, Trash2, Eye, Send, Loader2, AlertCircle, Package } from 'lucide-react';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';

interface InvoiceBuilderModalProps {
  preselectedClientId?: string;
  clients: ClientRecord[];
  onClose: () => void;
  onSuccess: (invoice: ClientInvoice) => void;
}

interface ItemInput {
  id: string;
  packageId?: string;
  description: string;
  quantity: number;
  unitPriceRands: string;
}

export function InvoiceBuilderModal({
  preselectedClientId,
  clients,
  onClose,
  onSuccess,
}: InvoiceBuilderModalProps) {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();

  const [selectedClientId, setSelectedClientId] = useState(preselectedClientId || (clients[0]?.id || ''));
  const [invoiceNumber, setInvoiceNumber] = useState('Loading...');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });
  const [paymentTerms, setPaymentTerms] = useState('Net 15 Days');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [vatRatePercent, setVatRatePercent] = useState<number>(0);
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
  const [taxPolicy, setTaxPolicy] = useState<EffectiveTaxPolicy | null>(null);

  const [items, setItems] = useState<ItemInput[]>([
    {
      id: `item_1`,
      description: 'Cloud Infrastructure & Managed Web Engineering: Milestone 1',
      quantity: 1,
      unitPriceRands: '7500.00',
    },
  ]);

  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [selectedQuickPkgId, setSelectedQuickPkgId] = useState<string>('');
  const [previewInvoice, setPreviewInvoice] = useState<ClientInvoice | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load next invoice number, authoritative service packages, and central tax/company settings
  useEffect(() => {
    if (!token) return;
    async function fetchBuilderBootstrap() {
      try {
        const [numRes, pkgRes, settingsRes] = await Promise.all([
          fetch('/api/portal/admin/invoices/next-number', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/portal/admin/packages', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/portal/admin/company-settings', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const json = await numRes.json().catch(() => ({}));
        if (json.success && json.nextInvoiceNumber) {
          setInvoiceNumber(json.nextInvoiceNumber);
        }
        const pkgJson = await pkgRes.json().catch(() => ({}));
        if (pkgRes.ok && pkgJson.success && Array.isArray(pkgJson.packages)) {
          const active: ServicePackage[] = pkgJson.packages.filter((p: ServicePackage) => p.isActive);
          setPackages(active);
          if (active.length > 0) {
            setSelectedQuickPkgId(active[0].id);
          }
        }
        const settingsJson = await settingsRes.json().catch(() => ({}));
        if (settingsRes.ok && settingsJson.success && settingsJson.settings) {
          setCompanySettings(settingsJson.settings);
          if (settingsJson.taxPolicy) {
            setTaxPolicy(settingsJson.taxPolicy);
            setVatRatePercent(settingsJson.taxPolicy.vatActive ? settingsJson.taxPolicy.effectiveVatRatePercent : 0);
          }
          if (settingsJson.settings.defaultPaymentTerms) {
            setPaymentTerms(settingsJson.settings.defaultPaymentTerms);
          }
          if (settingsJson.settings.defaultInvoiceNotes) {
            setNotes(settingsJson.settings.defaultInvoiceNotes);
          }
        }
      } catch {
        setInvoiceNumber(`INV-${new Date().getFullYear()}-001`);
      }
    }
    fetchBuilderBootstrap();
  }, [token]);

  // Update recipient email when client changes
  useEffect(() => {
    const matched = clients.find((c) => c.id === selectedClientId || c.userId === selectedClientId);
    if (matched) {
      setRecipientEmail(matched.billingEmail || matched.email);
    }
  }, [selectedClientId, clients]);

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item_${Date.now()}`,
        description: '',
        quantity: 1,
        unitPriceRands: '0.00',
      },
    ]);
  };

  const handleAddPackageItem = () => {
    const pkg = packages.find((p) => p.id === selectedQuickPkgId);
    if (!pkg) return;
    const cycleSuffix =
      pkg.billingInterval === 'annual'
        ? 'Annual Service'
        : pkg.billingInterval === 'once_off'
          ? 'Once-off Service'
          : 'Monthly Service';
    setVatRatePercent(taxPolicy?.vatActive ? pkg.vatRate : 0);
    setItems((prev) => [
      ...prev,
      {
        id: `item_${Date.now()}_${pkg.id}`,
        packageId: pkg.id,
        description: `${pkg.name} (${cycleSuffix})`,
        quantity: 1,
        unitPriceRands: (pkg.subtotalCents / 100).toFixed(2),
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleItemChange = (id: string, field: keyof ItemInput, value: any) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        if (field === 'unitPriceRands' && it.packageId) {
          // Editing unit price converts a package-linked item into a custom line item
          return { ...it, packageId: undefined, unitPriceRands: value };
        }
        return { ...it, [field]: value };
      })
    );
  };

  // Preset terms handler
  const handleTermsPreset = (days: number, label: string) => {
    setPaymentTerms(label);
    const d = new Date(issueDate);
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().split('T')[0]);
  };

  const parseLineUnitCents = (raw: string): number => {
    const parsed = parseRandsToCentsStrict(raw || '0');
    return parsed ?? 0;
  };

  // Exact integer-cents & BigInt VAT calculations
  const vatActive = Boolean(taxPolicy?.vatActive);
  const effectiveVatRatePercent = vatActive ? vatRatePercent : 0;
  const effectiveVatRateBps = Math.round(effectiveVatRatePercent * 100);

  const subtotalCents = items.reduce((sum, it) => {
    const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
    const unitCents = parseLineUnitCents(it.unitPriceRands);
    return sum + qty * unitCents;
  }, 0);

  const vatAmountCents = vatActive ? calculateVatCentsBigInt(subtotalCents, effectiveVatRateBps) : 0;
  const totalAmountCents = subtotalCents + vatAmountCents;

  const subtotalRands = subtotalCents / 100;
  const vatRands = vatAmountCents / 100;
  const totalRands = totalAmountCents / 100;

  const buildInvoicePayload = (status: 'Draft' | 'Sent') => {
    const selectedClient = clients.find((c) => c.id === selectedClientId || c.userId === selectedClientId);
    return {
      clientId: selectedClientId,
      clientBusiness: selectedClient?.businessName || 'Client',
      clientContact: selectedClient?.contactName || '',
      invoiceNumber,
      issueDate,
      dueDate,
      paymentTerms,
      recipientEmail: recipientEmail || selectedClient?.email || '',
      vatRatePercent: effectiveVatRatePercent,
      notes,
      internalNotes,
      status,
      items: items.map((it) => ({
        ...(it.packageId ? { packageId: it.packageId } : {}),
        description: it.description || 'Professional Services',
        quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
        unitPriceCents: parseLineUnitCents(it.unitPriceRands),
      })),
    };
  };

  const handlePreview = () => {
    const payload = buildInvoicePayload('Draft');
    const hasConfiguredBank = Boolean(companySettings?.bankName && companySettings?.bankAccountNumber);
    const invoiceForPreview: any = {
      ...payload,
      id: `preview_${Date.now()}`,
      currency: 'ZAR',
      vatEnabled: vatActive,
      vatRateBps: effectiveVatRateBps,
      subtotalCents,
      vatAmountCents,
      totalAmountCents,
      amountPaidCents: 0,
      remainingBalanceCents: totalAmountCents,
      subtotal: subtotalRands,
      vatAmount: vatRands,
      totalAmount: totalRands,
      taxSnapshot: companySettings
        ? {
            vatEnabled: vatActive,
            effectiveVatRateBps,
            effectiveVatRatePercent,
            vatRegistrationNumber: vatActive ? taxPolicy?.vatRegistrationNumber || companySettings.vatRegistrationNumber : null,
            companyName: companySettings.companyName,
            legalEntityName: companySettings.legalEntityName,
            companyRegistrationNumber: companySettings.companyRegistrationNumber,
            physicalAddress: companySettings.physicalAddress,
            billingEmail: companySettings.billingEmail || companySettings.supportEmail,
            supportEmail: companySettings.supportEmail,
            supportPhone: companySettings.supportPhone,
            websiteUrl: companySettings.websiteUrl,
          }
        : undefined,
      items: payload.items.map((it, idx) => ({
        id: `prev_${idx}`,
        ...it,
        totalCents: it.quantity * it.unitPriceCents,
        unitPrice: it.unitPriceCents / 100,
        total: (it.quantity * it.unitPriceCents) / 100,
      })),
      bankingDetails: hasConfiguredBank
        ? {
            bankName: companySettings!.bankName,
            accountHolder: companySettings!.bankAccountHolder || companySettings!.companyName,
            accountNumber: companySettings!.bankAccountNumber,
            branchCode: companySettings!.bankBranchCode || '',
            accountType: companySettings!.bankAccountType || '',
            paymentReference: invoiceNumber,
          }
        : {
            paymentReference: invoiceNumber,
          },
    };
    setPreviewInvoice(invoiceForPreview);
  };

  const handleSubmit = async (targetStatus: 'Draft' | 'Sent') => {
    setError(null);

    if (!selectedClientId) {
      setError('Please select a client.');
      return;
    }

    if (items.some((it) => !it.description.trim())) {
      setError('All invoice line items must have a clear description.');
      return;
    }

    if (totalAmountCents <= 0) {
      setError('Invoice total must be greater than zero.');
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = buildInvoicePayload(targetStatus);
      const res = await fetch('/api/portal/admin/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to create invoice');
      }

      onSuccess(json.invoice);
    } catch (err: any) {
      setError(err.message || 'Error creating invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
        <div
          className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${
            isDark ? 'bg-[#18181B] border-[#27272A] text-[#FAFAFA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
          }`}
        >
          {/* Header */}
          <div
            className={`px-6 py-4 border-b flex items-center justify-between ${
              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
            }`}
          >
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <span>Create Client Invoice</span>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-neutral-500/10 text-emerald-600 dark:text-emerald-400">
                  {invoiceNumber}
                </span>
              </h3>
              <p className="text-[11px] opacity-70 mt-0.5">
                Issue tax invoice with line items, VAT calculations, and banking details
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-neutral-500/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 flex flex-col gap-6 text-xs overflow-y-auto max-h-[80vh]">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Client & Metadata Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Select Client <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.businessName} ({c.contactName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Recipient Dispatch Email
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="accounts@client.co.za"
                  className={`w-full px-3 py-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>
            </div>

            {/* Dates & Payment Terms */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Payment Terms
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleTermsPreset(0, 'Due on Receipt')}
                    className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                      paymentTerms === 'Due on Receipt'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                        : 'border-inherit opacity-70'
                    }`}
                  >
                    Immediate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTermsPreset(15, 'Net 15 Days')}
                    className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                      paymentTerms === 'Net 15 Days'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                        : 'border-inherit opacity-70'
                    }`}
                  >
                    Net 15
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTermsPreset(30, 'Net 30 Days')}
                    className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                      paymentTerms === 'Net 30 Days'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                        : 'border-inherit opacity-70'
                    }`}
                  >
                    Net 30
                  </button>
                </div>
              </div>
            </div>

            {/* Line Items Builder */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Invoice Line Items
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {packages.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedQuickPkgId}
                        onChange={(e) => setSelectedQuickPkgId(e.target.value)}
                        className={`px-2.5 py-1 rounded-lg border text-xs focus:outline-hidden ${
                          isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                        }`}
                      >
                        {packages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (R {(p.subtotalCents / 100).toFixed(2)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddPackageItem}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>Insert Package</span>
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-inherit hover:bg-neutral-500/10 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line Item</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                {items.map((it, idx) => {
                  const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
                  const lineTotal = (qty * parseLineUnitCents(it.unitPriceRands)) / 100;
                  return (
                    <div
                      key={it.id}
                      className="p-3 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
                    >
                      <div className="flex-1 w-full">
                        <input
                          type="text"
                          placeholder="Line item description..."
                          value={it.description}
                          onChange={(e) => handleItemChange(it.id, 'description', e.target.value)}
                          className={`w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-hidden ${
                            isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                          }`}
                        />
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="w-20">
                          <input
                            type="number"
                            min="1"
                            placeholder="Qty"
                            value={it.quantity}
                            onChange={(e) => handleItemChange(it.id, 'quantity', e.target.value)}
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono text-center focus:outline-hidden ${
                              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                            }`}
                          />
                        </div>

                        <div className="relative w-32">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60 font-mono text-[11px]">
                            R
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={it.unitPriceRands}
                            onChange={(e) => handleItemChange(it.id, 'unitPriceRands', e.target.value)}
                            className={`w-full pl-6 pr-2.5 py-1.5 rounded-lg border text-xs font-mono text-right focus:outline-hidden ${
                              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                            }`}
                          />
                        </div>

                        <div className="w-28 text-right font-mono font-semibold text-xs">
                          R {lineTotal.toFixed(2)}
                        </div>

                        <button
                          type="button"
                          disabled={items.length <= 1}
                          onClick={() => handleRemoveItem(it.id)}
                          className="p-1.5 rounded-lg opacity-40 hover:opacity-100 hover:text-red-500 transition-colors disabled:opacity-10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Calculations Breakdown */}
            <div className="p-4 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col sm:flex-row justify-between gap-4">
              <div className="flex flex-col gap-2 max-w-sm">
                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold opacity-60">
                  Tax Configuration (Central Policy)
                </span>
                <div className="flex items-center gap-2">
                  <span className="opacity-70">South African VAT Rate:</span>
                  <select
                    value={effectiveVatRatePercent}
                    disabled={!vatActive}
                    onChange={(e) => setVatRatePercent(Number(e.target.value))}
                    className={`px-2 py-1 rounded border font-mono text-xs ${
                      isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
                    } ${!vatActive ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {vatActive && (
                      <option value={taxPolicy?.effectiveVatRatePercent || 15}>
                        {taxPolicy?.effectiveVatRatePercent || 15}% Standard VAT
                      </option>
                    )}
                    <option value={0}>0% (VAT Not Charged)</option>
                  </select>
                </div>
                {!vatActive && (
                  <span className="text-[11px] opacity-65">
                    Central VAT engine is inactive. Enable VAT with a registered VAT number in Company Settings to apply VAT.
                  </span>
                )}
              </div>

              <div className="w-full sm:w-64 flex flex-col gap-1.5 font-mono text-xs">
                <div className="flex justify-between py-1 border-b border-inherit">
                  <span className="opacity-60">Subtotal:</span>
                  <span>R {subtotalRands.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-inherit">
                  <span className="opacity-60">VAT ({effectiveVatRatePercent}%):</span>
                  <span>R {vatRands.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-2 text-sm font-bold border-b border-inherit">
                  <span>Total Amount:</span>
                  <span className="text-emerald-600 dark:text-emerald-400">R {totalRands.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Notes & Internal Staff Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                  Client Facing Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono text-amber-500">
                  Internal Staff Notes (Hidden from Client)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Deposit for phase 2. Verified by partner."
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div
            className={`p-4 sm:p-5 border-t flex flex-wrap items-center justify-between gap-3 ${
              isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
            }`}
          >
            <button
              type="button"
              onClick={handlePreview}
              className="px-3.5 py-2 rounded-xl border border-inherit font-semibold hover:bg-neutral-500/10 flex items-center gap-1.5 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Tax Invoice</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-inherit font-semibold hover:bg-neutral-500/10 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSubmit('Draft')}
                disabled={isSubmitting}
                className={`px-4 py-2 rounded-xl font-semibold border transition-colors ${
                  isDark ? 'border-[#27272A] hover:bg-[#222226]' : 'border-[#E4E4E7] hover:bg-neutral-100'
                }`}
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => handleSubmit('Sent')}
                disabled={isSubmitting}
                className="px-5 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Save & Send to Client</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Embedded Live Preview Modal */}
      {previewInvoice && (
        <PrintableInvoiceModal
          invoice={previewInvoice}
          onClose={() => setPreviewInvoice(null)}
        />
      )}
    </>
  );
}
