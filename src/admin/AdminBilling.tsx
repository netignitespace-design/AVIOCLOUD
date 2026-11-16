import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { ClientInvoice, PaymentRecord, ClientRecord } from '../portal/types';
import {
  Receipt,
  Plus,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  CreditCard,
  Printer,
  ShieldCheck,
  Search,
  Filter,
  DollarSign,
  ArrowUpRight,
  Sparkles,
  CalendarClock,
  RotateCcw,
  ShieldAlert,
  RefreshCw,
  X,
} from 'lucide-react';
import { InvoiceBuilderModal } from './components/InvoiceBuilderModal';
import { RecordEftModal } from './components/RecordEftModal';
import { PrintableInvoiceModal } from './components/PrintableInvoiceModal';
import { PrintableReceiptModal } from './components/PrintableReceiptModal';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';

export function AdminBilling() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { getSearchParam } = useRouter();

  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Tab & Filters
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'gateway_simulator'>('invoices');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [selectedInvoiceForEft, setSelectedInvoiceForEft] = useState<ClientInvoice | null>(null);
  const [selectedInvoiceForView, setSelectedInvoiceForView] = useState<ClientInvoice | null>(null);
  const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] = useState<PaymentRecord | null>(null);
  const [selectedInvoiceForFollowups, setSelectedInvoiceForFollowups] = useState<ClientInvoice | null>(null);

  // Simulator state
  const [simInvoiceId, setSimInvoiceId] = useState<string>('');
  const [simAmountRands, setSimAmountRands] = useState<string>('');
  const [simGatewayRef, setSimGatewayRef] = useState<string>(`PAY-${Date.now().toString().slice(-6)}`);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simMessage, setSimMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Payment reversal (Refund / Dispute) & Replacement Invoice Reissue modal states
  const [reversalTarget, setReversalTarget] = useState<{
    payment: PaymentRecord;
    action: 'refund' | 'dispute';
  } | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalReopenInvoice, setReversalReopenInvoice] = useState(false);
  const [isSubmittingReversal, setIsSubmittingReversal] = useState(false);
  const [reversalError, setReversalError] = useState<string | null>(null);

  const [reissueTargetInvoice, setReissueTargetInvoice] = useState<ClientInvoice | null>(null);
  const [reissueDueDate, setReissueDueDate] = useState('');
  const [reissueReason, setReissueReason] = useState('');
  const [isSubmittingReissue, setIsSubmittingReissue] = useState(false);
  const [reissueError, setReissueError] = useState<string | null>(null);

  const [billingNotice, setBillingNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchData = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const [invRes, payRes, cliRes] = await Promise.all([
        fetch('/api/portal/admin/invoices', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/payments', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/admin/clients', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (invRes.ok) {
        const invJson = await invRes.json();
        if (invJson.success && Array.isArray(invJson.invoices)) {
          setInvoices(invJson.invoices);
        }
      }
      if (payRes.ok) {
        const payJson = await payRes.json();
        if (payJson.success && Array.isArray(payJson.payments)) {
          setPayments(payJson.payments);
        }
      }
      if (cliRes.ok) {
        const cliJson = await cliRes.json();
        if (cliJson.success && Array.isArray(cliJson.clients)) {
          setClients(cliJson.clients);
        }
      }
    } catch (err) {
      console.warn('Notice loading billing data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  // Deep-link ?invoiceId= auto-opens follow-ups modal for that invoice
  const deepLinkedInvoiceId = getSearchParam('invoiceId');
  useEffect(() => {
    if (deepLinkedInvoiceId && invoices.length > 0) {
      const matched = invoices.find((inv) => inv.id === deepLinkedInvoiceId);
      if (matched) {
        setSelectedInvoiceForFollowups(matched);
      }
    }
  }, [deepLinkedInvoiceId, invoices]);

  // Aggregate Metrics Calculations (Decimal safe from cents)
  const totalInvoicedRands = invoices.reduce(
    (sum, inv) => sum + (inv.totalAmountCents ? inv.totalAmountCents / 100 : inv.totalAmount || 0),
    0
  );

  const totalCollectedRands = payments.reduce(
    (sum, p) =>
      p.status === 'Refunded' || p.status === 'Disputed' ? sum : sum + p.amountCents / 100,
    0
  );

  const totalOutstandingRands = invoices.reduce(
    (sum, inv) =>
      !['Void', 'Paid', 'Refunded', 'Superseded'].includes(inv.status) && !inv.supersededByInvoiceId
        ? sum + (inv.remainingBalanceCents ? inv.remainingBalanceCents / 100 : inv.totalAmount || 0)
        : sum,
    0
  );

  const totalOverdueRands = invoices.reduce(
    (sum, inv) =>
      inv.status === 'Overdue'
        ? sum + (inv.remainingBalanceCents ? inv.remainingBalanceCents / 100 : inv.totalAmount || 0)
        : sum,
    0
  );

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'Outstanding'
          ? !['Paid', 'Void', 'Refunded', 'Superseded'].includes(inv.status) &&
            !inv.supersededByInvoiceId &&
            (inv.remainingBalanceCents ?? 0) > 0
          : inv.status.toLowerCase() === statusFilter.toLowerCase();
    const query = searchQuery.toLowerCase();
    const matchesQuery =
      !query ||
      inv.invoiceNumber.toLowerCase().includes(query) ||
      inv.clientBusiness.toLowerCase().includes(query) ||
      inv.recipientEmail.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  // Filtered payments
  const filteredPayments = payments.filter((p) => {
    const query = searchQuery.toLowerCase();
    return (
      !query ||
      p.receiptNumber.toLowerCase().includes(query) ||
      p.clientBusiness.toLowerCase().includes(query) ||
      p.invoiceNumber.toLowerCase().includes(query) ||
      (p.bankReference && p.bankReference.toLowerCase().includes(query))
    );
  });

  // Handler after EFT payment recorded
  const handleEftSuccess = (_newPayment: PaymentRecord, _updatedInvoice: ClientInvoice) => {
    setSelectedInvoiceForEft(null);
    fetchData();
  };

  // Handler after new invoice created
  const handleInvoiceCreated = (_newInvoice: ClientInvoice) => {
    setShowBuilderModal(false);
    fetchData();
  };

  // Run Gateway Webhook Simulation
  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInvoiceId) {
      setSimMessage({ type: 'error', text: 'Please select an invoice to simulate payment for.' });
      return;
    }

    const matchedInvoice = invoices.find((i) => i.id === simInvoiceId);
    if (!matchedInvoice) return;

    const remainingRands = (matchedInvoice.remainingBalanceCents ?? Math.round(matchedInvoice.totalAmount * 100)) / 100;
    const simAmount = parseFloat(simAmountRands) || remainingRands;
    const simCents = Math.round(simAmount * 100);

    try {
      setIsSimulating(true);
      setSimMessage(null);

      const res = await fetch('/api/portal/admin/payments/gateway-webhook-simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          invoiceId: simInvoiceId,
          amountCents: simCents,
          gatewayTransactionId: simGatewayRef.trim() || `SIM-${Date.now()}`,
          clientBusiness: matchedInvoice.clientBusiness,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gateway webhook simulation failed');
      }

      setSimMessage({
        type: 'success',
        text: `Simulated gateway webhook processed successfully! Payment receipt ${json.payment.receiptNumber} generated.`,
      });

      fetchData();
      setSimGatewayRef(`PAY-${Date.now().toString().slice(-6)}`);
    } catch (err: any) {
      setSimMessage({ type: 'error', text: err.message || 'Simulation error' });
    } finally {
      setIsSimulating(false);
    }
  };

  const [isRunningRenewals, setIsRunningRenewals] = useState(false);
  const [renewalNotice, setRenewalNotice] = useState<string | null>(null);

  const handleProcessRenewals = async () => {
    if (!token || isRunningRenewals) return;
    try {
      setIsRunningRenewals(true);
      setRenewalNotice(null);
      const res = await fetch('/api/portal/admin/billing/process-renewals', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRenewalNotice(
          data.processedCount > 0
            ? `Successfully generated ${data.processedCount} monthly renewal invoice(s)!`
            : 'All active Managed Services are up to date. No pending renewals found.'
        );
        fetchData();
      } else {
        setRenewalNotice(`Error: ${data.error || 'Failed to process renewals.'}`);
      }
    } catch (err: any) {
      setRenewalNotice(`Error: ${err.message || 'Connection error processing renewals.'}`);
    } finally {
      setIsRunningRenewals(false);
    }
  };

  const handleConfirmReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !reversalTarget) return;
    const trimmedReason = reversalReason.trim();
    if (trimmedReason.length < 3) {
      setReversalError('Please enter a documented reason (minimum 3 characters).');
      return;
    }

    try {
      setIsSubmittingReversal(true);
      setReversalError(null);
      const endpoint =
        reversalTarget.action === 'refund'
          ? `/api/portal/admin/payments/${encodeURIComponent(reversalTarget.payment.id)}/refund`
          : `/api/portal/admin/payments/${encodeURIComponent(reversalTarget.payment.id)}/dispute`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: trimmedReason,
          reopenInvoice: reversalReopenInvoice,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Failed to ${reversalTarget.action} payment.`);
      }

      setBillingNotice({
        type: 'success',
        text: `Payment ${reversalTarget.payment.receiptNumber} marked as ${
          reversalTarget.action === 'refund' ? 'Refunded' : 'Disputed'
        }. Historical VAT allocation preserved and affiliate clawbacks reconciled.`,
      });
      setReversalTarget(null);
      setReversalReason('');
      setReversalReopenInvoice(false);
      await fetchData();
    } catch (err: any) {
      setReversalError(err?.message || 'Unable to process payment reversal.');
    } finally {
      setIsSubmittingReversal(false);
    }
  };

  const handleConfirmReissue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !reissueTargetInvoice) return;

    try {
      setIsSubmittingReissue(true);
      setReissueError(null);
      const res = await fetch(
        `/api/portal/admin/invoices/${encodeURIComponent(reissueTargetInvoice.id)}/reissue`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            newDueDate: reissueDueDate || undefined,
            reason: reissueReason.trim() || undefined,
            applyCurrentTaxPolicy: true,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to reissue replacement invoice.');
      }

      const nextNum = json.replacementInvoice?.invoiceNumber || json.invoice?.invoiceNumber || 'new invoice';
      setBillingNotice({
        type: 'success',
        text: `Issued replacement invoice ${nextNum} (superseding ${reissueTargetInvoice.invoiceNumber}) under current central tax policy.`,
      });
      setReissueTargetInvoice(null);
      setReissueDueDate('');
      setReissueReason('');
      await fetchData();
    } catch (err: any) {
      setReissueError(err?.message || 'Unable to reissue invoice.');
    } finally {
      setIsSubmittingReissue(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading financial ledgers...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Renewal Execution Notice */}
      {renewalNotice && (
        <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-600 dark:text-blue-400 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{renewalNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRenewalNotice(null)}
            className="text-[11px] font-mono hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {billingNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            billingNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {billingNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{billingNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBillingNotice(null)}
            className="text-[11px] font-mono hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Financial Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 transition-all ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Total Invoiced
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono">
            R {totalInvoicedRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] opacity-60 mt-0.5 font-mono">{invoices.length} Tax Invoices Issued</span>
        </div>

        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 transition-all ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Total Reconciled
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            R {totalCollectedRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] opacity-60 mt-0.5 font-mono">{payments.length} Reconciled Receipts</span>
        </div>

        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 transition-all ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Total Outstanding
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
            R {totalOutstandingRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] opacity-60 mt-0.5 font-mono">Pending Client Settlement</span>
        </div>

        <div
          className={`p-4 rounded-2xl border flex flex-col gap-1 transition-all ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className="text-[10px] font-mono uppercase tracking-wider text-red-600 dark:text-red-400">
            Overdue Balance
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono text-red-600 dark:text-red-400">
            R {totalOverdueRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[10px] opacity-60 mt-0.5 font-mono">Past Due Terms</span>
        </div>
      </div>

      {/* Main Bar: Tabs, Search & Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-inherit">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('invoices')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'invoices'
                ? isDark
                  ? 'bg-[#27272A] text-white'
                  : 'bg-[#F4F4F5] text-black'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tax Invoices ({invoices.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'payments'
                ? isDark
                  ? 'bg-[#27272A] text-white'
                  : 'bg-[#F4F4F5] text-black'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Reconciliation Log ({payments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gateway_simulator')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              activeTab === 'gateway_simulator'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gateway Sandbox Simulator</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleProcessRenewals}
            disabled={isRunningRenewals}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isRunningRenewals ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>Process Monthly Renewals</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBuilderModal(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Tax Invoice</span>
          </button>
        </div>
      </div>

      {/* TAB 1: INVOICES LIST */}
      {activeTab === 'invoices' && (
        <div className="flex flex-col gap-4">
          {/* Status Filters & Search */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {[
                'all',
                'Draft',
                'Sent',
                'Outstanding',
                'Partially Paid',
                'Paid',
                'Overdue',
                'Refunded',
                'Superseded',
                'Void',
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono capitalize transition-colors ${
                    statusFilter === st
                      ? isDark
                        ? 'bg-[#27272A] text-white font-bold'
                        : 'bg-[#E4E4E7] text-black font-bold'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                placeholder="Search invoices..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
                }`}
              />
            </div>
          </div>

          {/* Invoices Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70 bg-neutral-500/5">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Client Business</th>
                    <th className="py-3 px-4">Issue Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Total Amount</th>
                    <th className="py-3 px-4 text-right">Remaining</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {filteredInvoices.length > 0 ? (
                    filteredInvoices.map((inv) => {
                      const totalRands = (inv.totalAmountCents ? inv.totalAmountCents / 100 : inv.totalAmount || 0);
                      const remainingRands = (inv.remainingBalanceCents ? inv.remainingBalanceCents / 100 : totalRands);

                      return (
                        <tr
                          key={inv.id}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            <div>{inv.invoiceNumber}</div>
                            {inv.supersedesInvoiceId && (
                              <span className="inline-block mt-0.5 text-[10px] font-normal px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                Replacement
                              </span>
                            )}
                            {inv.supersededByInvoiceId && (
                              <span className="inline-block mt-0.5 text-[10px] font-normal px-1.5 py-0.5 rounded bg-neutral-500/15 text-neutral-500">
                                Superseded
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold">{inv.clientBusiness}</div>
                            <div className="text-[10px] opacity-60 font-mono">{inv.recipientEmail}</div>
                          </td>
                          <td className="py-3.5 px-4 font-mono opacity-80">{inv.issueDate}</td>
                          <td className="py-3.5 px-4 font-mono opacity-80">{inv.dueDate}</td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold">
                            R {totalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold">
                            <span className={remainingRands > 0 ? 'text-amber-500' : 'text-emerald-500'}>
                              R {remainingRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold ${
                                inv.status === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : inv.status === 'Partially Paid'
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                  : inv.status === 'Overdue'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : inv.status === 'Refunded'
                                  ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                                  : inv.status === 'Superseded'
                                  ? 'bg-neutral-500/15 text-neutral-500 dark:text-neutral-400'
                                  : inv.status === 'Sent'
                                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                  : 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-400'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedInvoiceForFollowups(inv)}
                                className="px-2.5 py-1 rounded text-xs font-semibold border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>Follow-ups</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setSelectedInvoiceForView(inv)}
                                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                                  isDark
                                    ? 'bg-[#1F1F23] border-[#2E2E33] hover:text-[#FFFFFF]'
                                    : 'bg-[#F4F4F5] border-[#E4E4E7] hover:text-[#18181B]'
                                }`}
                              >
                                View / Print
                              </button>

                              {remainingRands > 0 &&
                                !['Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                                !inv.supersededByInvoiceId && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedInvoiceForEft(inv)}
                                    className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
                                  >
                                    Record EFT
                                  </button>
                                )}

                              {['Refunded', 'Void'].includes(inv.status) && !inv.supersededByInvoiceId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const fallbackDue = new Date(Date.now() + 7 * 86400000)
                                      .toISOString()
                                      .slice(0, 10);
                                    setReissueTargetInvoice(inv);
                                    setReissueDueDate(fallbackDue);
                                    setReissueReason('');
                                    setReissueError(null);
                                  }}
                                  className="px-2.5 py-1 rounded text-xs font-semibold border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Reissue</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center opacity-60">
                        No invoices found matching criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENTS & RECONCILIATION LOG */}
      {activeTab === 'payments' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-mono uppercase tracking-wider opacity-70 font-bold">
              Reconciled Bank Statements & Online Gateway Transactions
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                placeholder="Search receipts or references..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E4E4E7]'
                }`}
              />
            </div>
          </div>

          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70 bg-neutral-500/5">
                    <th className="py-3 px-4">Receipt #</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Reference / TxID</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">VAT Included</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Recorded Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {filteredPayments.length > 0 ? (
                    filteredPayments.map((p) => {
                      const amountRands = p.amountCents / 100;
                      const vatCents = p.allocatedVatCents;
                      const pStatus = p.status || 'Completed';
                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {p.receiptNumber}
                          </td>
                          <td className="py-3.5 px-4 font-bold">{p.clientBusiness}</td>
                          <td className="py-3.5 px-4 font-mono opacity-80">{p.invoiceNumber}</td>
                          <td className="py-3.5 px-4 font-mono text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-neutral-500/10">{p.paymentMethod}</span>
                          </td>
                          <td className="py-3.5 px-4 font-mono opacity-80">
                            {p.bankReference || p.gatewayTransactionId || '-'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            R {amountRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono opacity-80">
                            {typeof vatCents === 'number'
                              ? `R ${(vatCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold ${
                                pStatus === 'Refunded'
                                  ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                                  : pStatus === 'Disputed'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {pStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono opacity-70 text-[11px]">
                            {new Date(p.recordedAt).toLocaleDateString('en-ZA', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPaymentForReceipt(p)}
                                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                                  isDark
                                    ? 'bg-[#1F1F23] border-[#2E2E33] hover:text-[#FFFFFF]'
                                    : 'bg-[#F4F4F5] border-[#E4E4E7] hover:text-[#18181B]'
                                }`}
                              >
                                Official Receipt
                              </button>
                              {pStatus === 'Completed' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReversalTarget({ payment: p, action: 'refund' });
                                      setReversalReason('');
                                      setReversalReopenInvoice(false);
                                      setReversalError(null);
                                    }}
                                    className="px-2 py-1 rounded text-xs font-semibold border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Refund</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReversalTarget({ payment: p, action: 'dispute' });
                                      setReversalReason('');
                                      setReversalReopenInvoice(false);
                                      setReversalError(null);
                                    }}
                                    className="px-2 py-1 rounded text-xs font-semibold border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <ShieldAlert className="w-3 h-3" />
                                    <span>Dispute</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={10} className="py-8 text-center opacity-60">
                        No payment reconciliation logs found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PAYSTACK PAYMENT GATEWAY SANDBOX SIMULATOR */}
      {activeTab === 'gateway_simulator' && (
        <div
          className={`p-6 sm:p-8 rounded-2xl border flex flex-col gap-6 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-500" />
              <h3 className="text-base font-bold">Paystack Webhook Sandbox Simulator</h3>
            </div>
            <p className="text-xs opacity-70 mt-1 max-w-2xl leading-relaxed">
              Test automated Paystack online card payment reconciliation via signed <code>charge.success</code> webhook callbacks. Simulates real-time status transitions, balance recalculation, idempotency checks, and official receipt generation.
            </p>
          </div>

          {simMessage && (
            <div
              className={`p-4 rounded-xl border flex items-center gap-3 text-xs ${
                simMessage.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
              }`}
            >
              {simMessage.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0" />
              )}
              <span>{simMessage.text}</span>
            </div>
          )}

          <form onSubmit={handleRunSimulation} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Select Target Invoice
              </label>
              <select
                value={simInvoiceId}
                onChange={(e) => {
                  setSimInvoiceId(e.target.value);
                  const matched = invoices.find((i) => i.id === e.target.value);
                  if (matched) {
                    const rem = (matched.remainingBalanceCents ?? Math.round(matched.totalAmount * 100)) / 100;
                    setSimAmountRands(rem.toString());
                  }
                }}
                className={`w-full px-3 py-2.5 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              >
                <option value="">-- Choose open invoice --</option>
                {invoices
                  .filter(
                    (i) =>
                      !['Paid', 'Void', 'Refunded', 'Superseded'].includes(i.status) &&
                      !i.supersededByInvoiceId
                  )
                  .map((inv) => {
                    const rem = (inv.remainingBalanceCents ?? Math.round(inv.totalAmount * 100)) / 100;
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} - {inv.clientBusiness} (Bal: R {rem.toFixed(2)})
                      </option>
                    );
                  })}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Simulated Payment Amount (ZAR)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 opacity-60 font-mono">R</span>
                <input
                  type="number"
                  step="0.01"
                  value={simAmountRands}
                  onChange={(e) => setSimAmountRands(e.target.value)}
                  placeholder="0.00"
                  className={`w-full pl-8 pr-3 py-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Gateway Reference ID
              </label>
              <input
                type="text"
                value={simGatewayRef}
                onChange={(e) => setSimGatewayRef(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl border font-mono text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="sm:col-span-3 flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSimulating}
                className="px-6 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                {isSimulating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Processing Webhook...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" />
                    <span>Simulate Paystack Webhook Event</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALS */}
      {showBuilderModal && (
        <InvoiceBuilderModal
          clients={clients}
          onClose={() => setShowBuilderModal(false)}
          onSuccess={handleInvoiceCreated}
        />
      )}

      {selectedInvoiceForEft && (
        <RecordEftModal
          invoice={selectedInvoiceForEft}
          onClose={() => setSelectedInvoiceForEft(null)}
          onSuccess={handleEftSuccess}
        />
      )}

      {selectedInvoiceForView && (
        <PrintableInvoiceModal
          invoice={selectedInvoiceForView}
          onClose={() => setSelectedInvoiceForView(null)}
          onRecordPayment={(inv) => setSelectedInvoiceForEft(inv)}
        />
      )}

      {selectedPaymentForReceipt && (
        <PrintableReceiptModal
          payment={selectedPaymentForReceipt}
          invoice={invoices.find((i) => i.invoiceNumber === selectedPaymentForReceipt.invoiceNumber)}
          client={clients.find((c) => c.businessName === selectedPaymentForReceipt.clientBusiness)}
          onClose={() => setSelectedPaymentForReceipt(null)}
        />
      )}

      {selectedInvoiceForFollowups && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div
            className={`w-full max-w-3xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
              isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className="px-6 py-4 border-b border-inherit flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block">
                  Invoice Follow-ups
                </span>
                <h3 className="text-base font-bold">
                  {selectedInvoiceForFollowups.invoiceNumber} — {selectedInvoiceForFollowups.clientBusiness}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoiceForFollowups(null)}
                className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <RecordFollowupsPanel
                recordType="invoice"
                recordId={selectedInvoiceForFollowups.id}
                recordLabel={`${selectedInvoiceForFollowups.invoiceNumber} (${selectedInvoiceForFollowups.clientBusiness})`}
                defaultCategory="client"
                title="Invoice & Payment Follow-ups"
              />
            </div>
          </div>
        </div>
      )}

      {reversalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 ${
              isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                {reversalTarget.action === 'refund' ? (
                  <RotateCcw className="w-4 h-4 text-purple-500" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-red-500" />
                )}
                <span>
                  {reversalTarget.action === 'refund' ? 'Record Payment Refund' : 'Mark Payment Disputed'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setReversalTarget(null)}
                className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close reversal dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs opacity-80 space-y-1">
              <p>
                Receipt <strong className="font-mono">{reversalTarget.payment.receiptNumber}</strong> for{' '}
                <strong>{reversalTarget.payment.clientBusiness}</strong> (R{' '}
                {(reversalTarget.payment.amountCents / 100).toFixed(2)}).
              </p>
              <p className="text-[11px] opacity-75">
                Historical receipt & allocated VAT remain preserved in the ledger. Qualifying affiliate commissions are reversed/clawed back automatically.
              </p>
            </div>

            {reversalError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                {reversalError}
              </div>
            )}

            <form onSubmit={handleConfirmReversal} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Audit Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="Document exact reason for refund or dispute..."
                  className={`w-full p-2.5 rounded-xl border text-xs resize-none focus:outline-hidden ${
                    isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reversalReopenInvoice}
                  onChange={(e) => setReversalReopenInvoice(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-[11px] opacity-80">
                  Reopen invoice balance for a replacement payment instead of closing invoice as Refunded (recommended: leave unchecked and use Reissue Replacement Invoice for a clean audit trail).
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReversalTarget(null)}
                  disabled={isSubmittingReversal}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    isDark ? 'border-[#27272A]' : 'border-[#E4E4E7]'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReversal}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    reversalTarget.action === 'refund'
                      ? 'bg-purple-600 hover:bg-purple-500'
                      : 'bg-red-600 hover:bg-red-500'
                  }`}
                >
                  {isSubmittingReversal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {reversalTarget.action === 'refund' ? 'Confirm Refund' : 'Confirm Dispute'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reissueTargetInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 ${
              isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-indigo-500" />
                <span>Reissue Replacement Invoice</span>
              </h3>
              <button
                type="button"
                onClick={() => setReissueTargetInvoice(null)}
                className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Close reissue dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs opacity-80 leading-relaxed">
              Supersede <strong className="font-mono">{reissueTargetInvoice.invoiceNumber}</strong> for{' '}
              <strong>{reissueTargetInvoice.clientBusiness}</strong> with a fresh replacement Tax Invoice calculated under the active central VAT policy while preserving historical lineage.
            </p>

            {reissueError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                {reissueError}
              </div>
            )}

            <form onSubmit={handleConfirmReissue} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">New Due Date *</label>
                <input
                  type="date"
                  required
                  value={reissueDueDate}
                  onChange={(e) => setReissueDueDate(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border font-mono text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Reissue Reason / Note</label>
                <input
                  type="text"
                  value={reissueReason}
                  onChange={(e) => setReissueReason(e.target.value)}
                  placeholder="e.g. Replacement invoice issued after refund"
                  className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                    isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                  }`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReissueTargetInvoice(null)}
                  disabled={isSubmittingReissue}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    isDark ? 'border-[#27272A]' : 'border-[#E4E4E7]'
                  }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReissue}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingReissue && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Issue Replacement Invoice</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

