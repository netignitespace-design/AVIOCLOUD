import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import { ClientInvoice, PaymentRecord, ClientRecord } from '../portal/types';
import {
  Receipt,
  Plus,
  Clock,
  FileText,
  CreditCard,
  Sparkles,
  CalendarClock,
  RotateCcw,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { InvoiceBuilderModal } from './components/InvoiceBuilderModal';
import { RecordEftModal } from './components/RecordEftModal';
import { PrintableInvoiceModal } from './components/PrintableInvoiceModal';
import { PrintableReceiptModal } from './components/PrintableReceiptModal';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  Card,
  CardTitle,
  CardDescription,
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
  SkeletonCard,
  SkeletonTable,
} from '../components/portal-ui';

export function AdminBilling() {
  const { token } = usePortalAuth();
  const { getSearchParam } = useRouter();

  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Tab & Filters
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'gateway_simulator'>(
    'invoices'
  );
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [selectedInvoiceForEft, setSelectedInvoiceForEft] = useState<ClientInvoice | null>(null);
  const [selectedInvoiceForView, setSelectedInvoiceForView] = useState<ClientInvoice | null>(null);
  const [selectedPaymentForReceipt, setSelectedPaymentForReceipt] =
    useState<PaymentRecord | null>(null);
  const [selectedInvoiceForFollowups, setSelectedInvoiceForFollowups] =
    useState<ClientInvoice | null>(null);

  // Simulator state
  const [simInvoiceId, setSimInvoiceId] = useState<string>('');
  const [simAmountRands, setSimAmountRands] = useState<string>('');
  const [simGatewayRef, setSimGatewayRef] = useState<string>(
    `PAY-${Date.now().toString().slice(-6)}`
  );
  const [isSimulating, setIsSimulating] = useState(false);
  const [simMessage, setSimMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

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

  const [billingNotice, setBillingNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isRunningRenewals, setIsRunningRenewals] = useState(false);
  const [renewalNotice, setRenewalNotice] = useState<string | null>(null);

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
        ? sum + ((inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100)
        : sum,
    0
  );

  const totalOverdueRands = invoices.reduce(
    (sum, inv) =>
      inv.status === 'Overdue'
        ? sum + ((inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100)
        : sum,
    0
  );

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

  const handleEftSuccess = (_newPayment: PaymentRecord, _updatedInvoice: ClientInvoice) => {
    setSelectedInvoiceForEft(null);
    fetchData();
  };

  const handleInvoiceCreated = (_newInvoice: ClientInvoice) => {
    setShowBuilderModal(false);
    fetchData();
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInvoiceId) {
      setSimMessage({ type: 'error', text: 'Please select an invoice to simulate payment for.' });
      return;
    }

    const matchedInvoice = invoices.find((i) => i.id === simInvoiceId);
    if (!matchedInvoice) return;

    const remainingRands =
      (matchedInvoice.remainingBalanceCents ?? Math.round(matchedInvoice.totalAmount * 100)) / 100;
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

      const nextNum =
        json.replacementInvoice?.invoiceNumber || json.invoice?.invoiceNumber || 'new invoice';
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

  const invoiceTone = (status: string) => {
    if (status === 'Paid') return 'success' as const;
    if (status === 'Partially Paid') return 'info' as const;
    if (status === 'Overdue') return 'danger' as const;
    if (status === 'Refunded') return 'accent' as const;
    if (status === 'Sent') return 'warning' as const;
    return 'neutral' as const;
  };

  const paymentTone = (status: string) => {
    if (status === 'Refunded') return 'accent' as const;
    if (status === 'Disputed') return 'danger' as const;
    return 'success' as const;
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <SkeletonTable rows={6} columns={6} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {renewalNotice && (
        <NoticeBanner
          tone={renewalNotice.startsWith('Error:') ? 'danger' : 'info'}
          message={renewalNotice}
          onDismiss={() => setRenewalNotice(null)}
        />
      )}

      {billingNotice && (
        <NoticeBanner
          tone={billingNotice.type === 'success' ? 'success' : 'danger'}
          message={billingNotice.text}
          onDismiss={() => setBillingNotice(null)}
        />
      )}

      {/* Financial Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Invoiced"
          value={`R ${totalInvoicedRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          hint={`${invoices.length} Tax Invoices Issued`}
        />
        <MetricCard
          label="Total Reconciled"
          value={`R ${totalCollectedRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          tone="success"
          hint={`${payments.length} Reconciled Receipts`}
        />
        <MetricCard
          label="Total Outstanding"
          value={`R ${totalOutstandingRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          tone="warning"
          hint="Pending Client Settlement"
        />
        <MetricCard
          label="Overdue Balance"
          value={`R ${totalOverdueRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          tone="danger"
          hint="Past Due Terms"
        />
      </div>

      {/* Main Bar: Tabs & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <Tabs
          variant="underline"
          ariaLabel="Billing sections"
          value={activeTab}
          onChange={setActiveTab}
          className="flex-1"
          items={[
            {
              id: 'invoices',
              label: 'Tax Invoices',
              count: invoices.length,
              icon: <FileText className="w-3.5 h-3.5" />,
            },
            {
              id: 'payments',
              label: 'Reconciliation Log',
              count: payments.length,
              icon: <Receipt className="w-3.5 h-3.5" />,
            },
            {
              id: 'gateway_simulator',
              label: 'Gateway Sandbox Simulator',
              icon: <Sparkles className="w-3.5 h-3.5" />,
            },
          ]}
        />

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={handleProcessRenewals}
            isLoading={isRunningRenewals}
            leftIcon={<Clock className="w-3.5 h-3.5" />}
          >
            Process Monthly Renewals
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowBuilderModal(true)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            New Tax Invoice
          </Button>
        </div>
      </div>

      {/* TAB 1: INVOICES LIST */}
      {activeTab === 'invoices' && (
        <div className="flex flex-col gap-4">
          <Card padding="sm" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Select
                aria-label="Filter invoices by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-52"
              >
                {[
                  { value: 'all', label: 'All Invoice Statuses' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Sent', label: 'Sent' },
                  { value: 'Outstanding', label: 'Outstanding' },
                  { value: 'Partially Paid', label: 'Partially Paid' },
                  { value: 'Paid', label: 'Paid' },
                  { value: 'Overdue', label: 'Overdue' },
                  { value: 'Refunded', label: 'Refunded' },
                  { value: 'Superseded', label: 'Superseded' },
                  { value: 'Void', label: 'Void' },
                ].map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-full lg:w-72">
              <SearchInput
                placeholder="Search invoices, client, email..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>
          </Card>

          <Card padding="none" className="overflow-hidden">
            {filteredInvoices.length === 0 ? (
              <EmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No invoices found matching criteria"
                description="Adjust your status filter or search query, or create a new Tax Invoice."
              />
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                        <th className="py-3 px-5">Invoice #</th>
                        <th className="py-3 px-4">Client Business</th>
                        <th className="py-3 px-4">Issue Date</th>
                        <th className="py-3 px-4">Due Date</th>
                        <th className="py-3 px-4 text-right">Total Amount</th>
                        <th className="py-3 px-4 text-right">Remaining</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--portal-border)]">
                      {filteredInvoices.map((inv) => {
                        const totalRands = inv.totalAmountCents
                          ? inv.totalAmountCents / 100
                          : inv.totalAmount || 0;
                        const remainingRands =
                          inv.status === 'Paid'
                            ? 0
                            : (inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100;

                        return (
                          <tr
                            key={inv.id}
                            className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                          >
                            <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                              <div>{inv.invoiceNumber}</div>
                              <div className="flex items-center gap-1 mt-1 flex-wrap">
                                {inv.supersedesInvoiceId && (
                                  <Badge tone="info" size="sm">
                                    Replacement
                                  </Badge>
                                )}
                                {inv.supersededByInvoiceId && (
                                  <Badge tone="neutral" size="sm">
                                    Superseded
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[var(--portal-text)]">
                                {inv.clientBusiness}
                              </div>
                              <div className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                                {inv.recipientEmail}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                              {inv.issueDate}
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                              {inv.dueDate}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-[var(--portal-text)]">
                              R{' '}
                              {totalRands.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                              <span
                                className={
                                  remainingRands > 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }
                              >
                                R{' '}
                                {remainingRands.toLocaleString(undefined, {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <Badge tone={invoiceTone(inv.status)} size="sm">
                                {inv.status}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  leftIcon={<CalendarClock className="w-3 h-3" />}
                                  onClick={() => setSelectedInvoiceForFollowups(inv)}
                                >
                                  Follow-ups
                                </Button>

                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setSelectedInvoiceForView(inv)}
                                >
                                  View / Print
                                </Button>

                                {remainingRands > 0 &&
                                  !['Paid', 'Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                                  !inv.supersededByInvoiceId && (
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      onClick={() => setSelectedInvoiceForEft(inv)}
                                    >
                                      Record EFT
                                    </Button>
                                  )}

                                {['Refunded', 'Void'].includes(inv.status) &&
                                  !inv.supersededByInvoiceId && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      leftIcon={<RefreshCw className="w-3 h-3" />}
                                      onClick={() => {
                                        const fallbackDue = new Date(Date.now() + 7 * 86400000)
                                          .toISOString()
                                          .slice(0, 10);
                                        setReissueTargetInvoice(inv);
                                        setReissueDueDate(fallbackDue);
                                        setReissueReason('');
                                        setReissueError(null);
                                      }}
                                    >
                                      Reissue
                                    </Button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="lg:hidden divide-y divide-[var(--portal-border)]">
                  {filteredInvoices.map((inv) => {
                    const totalRands = inv.totalAmountCents
                      ? inv.totalAmountCents / 100
                      : inv.totalAmount || 0;
                    const remainingRands =
                          inv.status === 'Paid'
                            ? 0
                            : (inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100;

                    return (
                      <div key={inv.id} className="p-4 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-xs text-[var(--portal-text)] flex items-center gap-1.5 flex-wrap">
                              <span>{inv.invoiceNumber}</span>
                              {inv.supersedesInvoiceId && (
                                <Badge tone="info" size="sm">
                                  Replacement
                                </Badge>
                              )}
                              {inv.supersededByInvoiceId && (
                                <Badge tone="neutral" size="sm">
                                  Superseded
                                </Badge>
                              )}
                            </div>
                            <div className="text-sm font-semibold text-[var(--portal-text)] truncate mt-0.5">
                              {inv.clientBusiness}
                            </div>
                          </div>
                          <Badge tone={invoiceTone(inv.status)} size="sm">
                            {inv.status}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-[11px] text-[var(--portal-text-muted)] block">
                              Total / Due {inv.dueDate}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--portal-text)]">
                              R{' '}
                              {totalRands.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] text-[var(--portal-text-muted)] block">
                              Remaining
                            </span>
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                remainingRands > 0
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              R{' '}
                              {remainingRands.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<CalendarClock className="w-3 h-3" />}
                            onClick={() => setSelectedInvoiceForFollowups(inv)}
                          >
                            Follow-ups
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedInvoiceForView(inv)}
                          >
                            View / Print
                          </Button>
                          {remainingRands > 0 &&
                            !['Paid', 'Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                            !inv.supersededByInvoiceId && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => setSelectedInvoiceForEft(inv)}
                              >
                                Record EFT
                              </Button>
                            )}
                          {['Refunded', 'Void'].includes(inv.status) &&
                            !inv.supersededByInvoiceId && (
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<RefreshCw className="w-3 h-3" />}
                                onClick={() => {
                                  const fallbackDue = new Date(Date.now() + 7 * 86400000)
                                    .toISOString()
                                    .slice(0, 10);
                                  setReissueTargetInvoice(inv);
                                  setReissueDueDate(fallbackDue);
                                  setReissueReason('');
                                  setReissueError(null);
                                }}
                              >
                                Reissue
                              </Button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: PAYMENTS & RECONCILIATION LOG */}
      {activeTab === 'payments' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
              Reconciled Bank Statements & Online Gateway Transactions
            </h3>
            <div className="w-full sm:w-72">
              <SearchInput
                placeholder="Search receipts or references..."
                value={searchQuery}
                onChange={setSearchQuery}
              />
            </div>
          </div>

          <Card padding="none" className="overflow-hidden">
            {filteredPayments.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title="No payment reconciliation logs found"
                description="Verified Paystack settlements and recorded manual EFT payments will appear here."
              />
            ) : (
              <>
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                        <th className="py-3 px-5">Receipt #</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Invoice #</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Reference / TxID</th>
                        <th className="py-3 px-4 text-right">Amount Paid</th>
                        <th className="py-3 px-4 text-right">VAT Included</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Recorded Date</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--portal-border)]">
                      {filteredPayments.map((p) => {
                        const amountRands = p.amountCents / 100;
                        const vatCents = p.allocatedVatCents;
                        const pStatus = p.status || 'Completed';
                        return (
                          <tr
                            key={p.id}
                            className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                          >
                            <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                              {p.receiptNumber}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-[var(--portal-text)]">
                              {p.clientBusiness}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                              {p.invoiceNumber}
                            </td>
                            <td className="py-3.5 px-4">
                              <Badge tone="neutral" size="sm" className="font-mono">
                                {p.paymentMethod}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                              {p.bankReference || p.gatewayTransactionId || '-'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                              R{' '}
                              {amountRands.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[var(--portal-text-secondary)]">
                              {typeof vatCents === 'number'
                                ? `R ${(vatCents / 100).toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}`
                                : '—'}
                            </td>
                            <td className="py-3.5 px-4">
                              <Badge tone={paymentTone(pStatus)} size="sm">
                                {pStatus}
                              </Badge>
                            </td>
                            <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-[var(--portal-text-muted)]">
                              {new Date(p.recordedAt).toLocaleDateString('en-ZA', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setSelectedPaymentForReceipt(p)}
                                >
                                  Official Receipt
                                </Button>
                                {pStatus === 'Completed' && (
                                  <>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      leftIcon={<RotateCcw className="w-3 h-3" />}
                                      onClick={() => {
                                        setReversalTarget({ payment: p, action: 'refund' });
                                        setReversalReason('');
                                        setReversalReopenInvoice(false);
                                        setReversalError(null);
                                      }}
                                    >
                                      Refund
                                    </Button>
                                    <Button
                                      variant="danger"
                                      size="sm"
                                      leftIcon={<ShieldAlert className="w-3 h-3" />}
                                      onClick={() => {
                                        setReversalTarget({ payment: p, action: 'dispute' });
                                        setReversalReason('');
                                        setReversalReopenInvoice(false);
                                        setReversalError(null);
                                      }}
                                    >
                                      Dispute
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="lg:hidden divide-y divide-[var(--portal-border)]">
                  {filteredPayments.map((p) => {
                    const amountRands = p.amountCents / 100;
                    const pStatus = p.status || 'Completed';
                    return (
                      <div key={p.id} className="p-4 flex flex-col gap-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono font-semibold text-xs text-[var(--portal-text)]">
                              {p.receiptNumber} · {p.invoiceNumber}
                            </div>
                            <div className="text-sm font-semibold text-[var(--portal-text)]">
                              {p.clientBusiness}
                            </div>
                          </div>
                          <Badge tone={paymentTone(pStatus)} size="sm">
                            {pStatus}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[var(--portal-text-muted)]">
                            {p.paymentMethod} · {p.bankReference || p.gatewayTransactionId || '-'}
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            R{' '}
                            {amountRands.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedPaymentForReceipt(p)}
                          >
                            Official Receipt
                          </Button>
                          {pStatus === 'Completed' && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<RotateCcw className="w-3 h-3" />}
                                onClick={() => {
                                  setReversalTarget({ payment: p, action: 'refund' });
                                  setReversalReason('');
                                  setReversalReopenInvoice(false);
                                  setReversalError(null);
                                }}
                              >
                                Refund
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                leftIcon={<ShieldAlert className="w-3 h-3" />}
                                onClick={() => {
                                  setReversalTarget({ payment: p, action: 'dispute' });
                                  setReversalReason('');
                                  setReversalReopenInvoice(false);
                                  setReversalError(null);
                                }}
                              >
                                Dispute
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: PAYSTACK PAYMENT GATEWAY SANDBOX SIMULATOR */}
      {activeTab === 'gateway_simulator' && (
        <Card padding="lg" className="flex flex-col gap-6">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <CardTitle>Paystack Webhook Sandbox Simulator</CardTitle>
            </div>
            <CardDescription className="mt-1 max-w-2xl">
              Test automated Paystack online card payment reconciliation via signed{' '}
              <code>charge.success</code> webhook callbacks. Simulates real-time status transitions, balance recalculation, idempotency checks, and official receipt generation.
            </CardDescription>
          </div>

          {simMessage && (
            <NoticeBanner
              tone={simMessage.type === 'success' ? 'success' : 'danger'}
              message={simMessage.text}
            />
          )}

          <form onSubmit={handleRunSimulation} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Select Target Invoice">
              <Select
                value={simInvoiceId}
                onChange={(e) => {
                  setSimInvoiceId(e.target.value);
                  const matched = invoices.find((i) => i.id === e.target.value);
                  if (matched) {
                    const rem =
                      (matched.remainingBalanceCents ?? Math.round(matched.totalAmount * 100)) /
                      100;
                    setSimAmountRands(rem.toString());
                  }
                }}
              >
                <option value="">-- Choose open invoice --</option>
                {invoices
                  .filter(
                    (i) =>
                      !['Paid', 'Void', 'Refunded', 'Superseded'].includes(i.status) &&
                      !i.supersededByInvoiceId
                  )
                  .map((inv) => {
                    const rem =
                      (inv.remainingBalanceCents ?? Math.round(inv.totalAmount * 100)) / 100;
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} - {inv.clientBusiness} (Bal: R {rem.toFixed(2)})
                      </option>
                    );
                  })}
              </Select>
            </Field>

            <Field label="Simulated Payment Amount (ZAR)">
              <Input
                type="number"
                step="0.01"
                value={simAmountRands}
                onChange={(e) => setSimAmountRands(e.target.value)}
                placeholder="0.00"
                leftIcon={<span className="text-xs font-mono">R</span>}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field label="Gateway Reference ID">
              <Input
                type="text"
                value={simGatewayRef}
                onChange={(e) => setSimGatewayRef(e.target.value)}
                className="font-mono"
              />
            </Field>

            <div className="sm:col-span-3 flex justify-end pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isSimulating}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                {isSimulating ? 'Processing Webhook...' : 'Simulate Paystack Webhook Event'}
              </Button>
            </div>
          </form>
        </Card>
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

      <Modal
        open={Boolean(selectedInvoiceForFollowups)}
        onClose={() => setSelectedInvoiceForFollowups(null)}
        size="lg"
        title={
          selectedInvoiceForFollowups
            ? `${selectedInvoiceForFollowups.invoiceNumber} — ${selectedInvoiceForFollowups.clientBusiness}`
            : ''
        }
        description="Invoice & Payment Follow-ups"
      >
        {selectedInvoiceForFollowups && (
          <RecordFollowupsPanel
            recordType="invoice"
            recordId={selectedInvoiceForFollowups.id}
            recordLabel={`${selectedInvoiceForFollowups.invoiceNumber} (${selectedInvoiceForFollowups.clientBusiness})`}
            defaultCategory="client"
            title="Invoice & Payment Follow-ups"
          />
        )}
      </Modal>

      {/* Reversal Modal */}
      <Modal
        open={Boolean(reversalTarget)}
        onClose={() => {
          if (!isSubmittingReversal) setReversalTarget(null);
        }}
        preventClose={isSubmittingReversal}
        size="sm"
        title={
          reversalTarget?.action === 'refund'
            ? 'Record Payment Refund'
            : 'Mark Payment Disputed'
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setReversalTarget(null)}
              disabled={isSubmittingReversal}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="payment-reversal-form"
              variant={reversalTarget?.action === 'dispute' ? 'danger' : 'primary'}
              isLoading={isSubmittingReversal}
            >
              {reversalTarget?.action === 'refund' ? 'Confirm Refund' : 'Confirm Dispute'}
            </Button>
          </>
        }
      >
        {reversalTarget && (
          <div className="flex flex-col gap-4">
            <div className="text-xs text-[var(--portal-text-secondary)] space-y-1 leading-relaxed">
              <p>
                Receipt{' '}
                <strong className="font-mono text-[var(--portal-text)]">
                  {reversalTarget.payment.receiptNumber}
                </strong>{' '}
                for{' '}
                <strong className="text-[var(--portal-text)]">
                  {reversalTarget.payment.clientBusiness}
                </strong>{' '}
                (R {(reversalTarget.payment.amountCents / 100).toFixed(2)}).
              </p>
              <p className="text-[11px] text-[var(--portal-text-muted)]">
                Historical receipt & allocated VAT remain preserved in the ledger. Qualifying affiliate commissions are reversed/clawed back automatically.
              </p>
            </div>

            {reversalError && <ErrorBanner message={reversalError} />}

            <form
              id="payment-reversal-form"
              onSubmit={handleConfirmReversal}
              className="space-y-3"
            >
              <Field label="Audit Reason" required>
                <Textarea
                  rows={3}
                  required
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="Document exact reason for refund or dispute..."
                  className="resize-none"
                />
              </Field>

              <label className="flex items-start gap-2 cursor-pointer select-none text-xs text-[var(--portal-text-secondary)]">
                <input
                  type="checkbox"
                  checked={reversalReopenInvoice}
                  onChange={(e) => setReversalReopenInvoice(e.target.checked)}
                  className="mt-0.5 accent-[var(--portal-accent)]"
                />
                <span className="text-[11px] leading-relaxed">
                  Reopen invoice balance for a replacement payment instead of closing invoice as Refunded (recommended: leave unchecked and use Reissue Replacement Invoice for a clean audit trail).
                </span>
              </label>
            </form>
          </div>
        )}
      </Modal>

      {/* Reissue Modal */}
      <Modal
        open={Boolean(reissueTargetInvoice)}
        onClose={() => {
          if (!isSubmittingReissue) setReissueTargetInvoice(null);
        }}
        preventClose={isSubmittingReissue}
        size="sm"
        title="Reissue Replacement Invoice"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setReissueTargetInvoice(null)}
              disabled={isSubmittingReissue}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="reissue-invoice-form"
              variant="primary"
              isLoading={isSubmittingReissue}
            >
              Issue Replacement Invoice
            </Button>
          </>
        }
      >
        {reissueTargetInvoice && (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
              Supersede{' '}
              <strong className="font-mono text-[var(--portal-text)]">
                {reissueTargetInvoice.invoiceNumber}
              </strong>{' '}
              for{' '}
              <strong className="text-[var(--portal-text)]">
                {reissueTargetInvoice.clientBusiness}
              </strong>{' '}
              with a fresh replacement Tax Invoice calculated under the active central VAT policy while preserving historical lineage.
            </p>

            {reissueError && <ErrorBanner message={reissueError} />}

            <form
              id="reissue-invoice-form"
              onSubmit={handleConfirmReissue}
              className="space-y-3"
            >
              <Field label="New Due Date" required>
                <Input
                  type="date"
                  required
                  value={reissueDueDate}
                  onChange={(e) => setReissueDueDate(e.target.value)}
                  className="font-mono"
                />
              </Field>

              <Field label="Reissue Reason / Note">
                <Input
                  type="text"
                  value={reissueReason}
                  onChange={(e) => setReissueReason(e.target.value)}
                  placeholder="e.g. Replacement invoice issued after refund"
                />
              </Field>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
