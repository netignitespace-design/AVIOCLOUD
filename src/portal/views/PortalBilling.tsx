import React, { useState, useEffect, useCallback } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { ClientInvoice, ClientDocument, PaymentRecord } from '../types';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  MetricCard,
  Badge,
  Button,
  Tabs,
  Modal,
  NoticeBanner,
  ErrorBanner,
  EmptyState,
  SkeletonCard,
  SkeletonTable,
} from '../../components/portal-ui';
import {
  Download,
  Building2,
  Printer,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  FileText,
  Receipt,
} from 'lucide-react';
import { PrintableInvoiceModal } from '../../admin/components/PrintableInvoiceModal';
import { PrintableReceiptModal } from '../../admin/components/PrintableReceiptModal';

export function PortalBilling() {
  const { token } = usePortalAuth();

  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [documents, setDocuments] = useState<ClientDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const [selectedInvoice, setSelectedInvoice] = useState<ClientInvoice | null>(null);
  const [checkoutInvoice, setCheckoutInvoice] = useState<ClientInvoice | null>(null);
  const [autoBillingConsent, setAutoBillingConsent] = useState(false);
  const [autoBillingServices, setAutoBillingServices] = useState<Array<{
    serviceId: string;
    serviceType: string;
    billingInterval: string;
    serviceStatus: string;
    autoBillingStatus: string;
    cardBrand?: string | null;
    cardLast4?: string | null;
    cardExpiry?: string | null;
    authorizedAmountCents: number;
    currency: string;
  }>>([]);
  const [isRevokingAutoBilling, setIsRevokingAutoBilling] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [activeCheckout, setActiveCheckout] = useState<{
    invoice: ClientInvoice;
    reference: string;
    accessCode: string;
    amountCents: number;
  } | null>(null);
  const [checkoutUiState, setCheckoutUiState] = useState<
    'ready' | 'authorizing' | 'verifying' | 'cancelled' | 'failed'
  >('ready');
  const [isVerifyingCheckout, setIsVerifyingCheckout] = useState(false);
  const [activeTab, setActiveTab] = useState<'invoices' | 'receipts' | 'documents'>('invoices');

  const fetchBillingData = useCallback(async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setBillingError(null);
      const [invRes, docRes, payRes, autoRes] = await Promise.all([
        fetch('/api/portal/invoices', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/documents', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/payments', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/billing/auto-billing', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
      ]);

      if (!invRes.ok || !docRes.ok || !payRes.ok) {
        throw new Error('Failed to load billing records');
      }

      const invJson = await invRes.json();
      const docJson = await docRes.json();
      const payJson = await payRes.json();

      if (invJson.success && Array.isArray(invJson.invoices)) {
        setInvoices(invJson.invoices);
      }
      if (docJson.success && Array.isArray(docJson.documents)) {
        setDocuments(docJson.documents);
      }
      if (payJson.success && Array.isArray(payJson.payments)) {
        setPayments(payJson.payments);
      }
      if (autoRes?.ok) {
        const autoJson = await autoRes.json();
        setAutoBillingServices(autoJson.success && Array.isArray(autoJson.autoBilling) ? autoJson.autoBilling : []);
      }
    } catch (err: any) {
      setBillingError(err.message || 'Unable to load your financial statements right now.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchBillingData();

    // Check for Paystack redirect feedback in URL parameters
    const params = new URLSearchParams(window.location.search);
    const paystackStatus = params.get('paystack_checkout');
    const reference = params.get('reference') || params.get('trxref');
    const invoiceId = params.get('invoice_id');

    if (paystackStatus === 'callback' || (reference && !paystackStatus)) {
      if (reference) {
        setCheckoutNotice({
          type: 'success',
          message: `Verifying Paystack transaction (${reference}) and reconciling invoice balance...`,
        });

        // Verify with Paystack server-side; the handler enforces invoice ownership and idempotent settlement.
        if (token) {
          fetch('/api/portal/payments/paystack/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ reference, invoiceId: invoiceId || undefined }),
          })
            .then(async (res) => {
              const data = await res.json();
              if (res.ok && data.success) {
                setCheckoutNotice({
                  type: 'success',
                  message: data.duplicate
                    ? 'Payment verified. Transaction was already reconciled and recorded on your statement.'
                    : 'Payment verified successfully via Paystack. Your financial statement and receipts are updated.',
                });
                fetchBillingData();
              } else {
                setCheckoutNotice({
                  type: 'error',
                  message: data.error || 'Payment verification failed with Paystack gateway.',
                });
              }
            })
            .catch((err) => {
              setCheckoutNotice({
                type: 'error',
                message: err.message || 'Error communicating with Paystack verification endpoint.',
              });
            })
            .finally(() => {
              try {
                window.history.replaceState({}, document.title, window.location.pathname);
              } catch {
                // Ignore history update errors in iframe environments
              }
            });
        }
      } else {
        setCheckoutNotice({
          type: 'success',
          message:
            'Payment completed. Financial statements and official receipts update upon verified gateway confirmation.',
        });
      }
    } else if (paystackStatus === 'test_pending') {
      setCheckoutNotice({
        type: 'success',
        message: `Paystack test transaction initialized (${reference || 'pending'}). Verify transaction in the test environment to complete settlement.`,
      });
    } else if (paystackStatus === 'cancel') {
      setCheckoutNotice({
        type: 'error',
        message: 'Paystack checkout was cancelled. No charges were incurred.',
      });
    } else if (paystackStatus === 'failure') {
      setCheckoutNotice({
        type: 'error',
        message:
          'Payment processing failed or was declined on Paystack. Please try another card or settle via manual EFT.',
      });
    }
  }, [token, fetchBillingData]);

  // Initiate Online Paystack Gateway Payment Checkout
  const handlePayOnline = async (invoice: ClientInvoice, enableAutoBilling: boolean) => {
    if (!token) return;
    try {
      setIsCheckingOut(invoice.id);
      setCheckoutNotice(null);

      // Primary: call dedicated Paystack initialization endpoint
      let res = await fetch('/api/portal/payments/paystack/initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ invoiceId: invoice.id, autoBillingConsent: enableAutoBilling }),
      });

      // The legacy fallback does not support recurring-payment consent.
      if (!enableAutoBilling && !res.ok && res.status === 404) {
        res = await fetch('/api/portal/payments/checkout-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ invoiceId: invoice.id }),
        });
      }

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to initialize Paystack payment gateway.');
      }

      const accessCode = json.session?.accessCode || json.accessCode;
      const ref = json.reference || json.session?.reference || json.session?.sessionId;

      if (accessCode && ref) {
        const amountCents = Number(json.session?.amountCents);
        if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
          throw new Error(
            'Paystack returned an invalid invoice amount. Please refresh your billing page and try again.'
          );
        }
        setActiveCheckout({ invoice, reference: ref, accessCode, amountCents });
        setCheckoutUiState('ready');
        setCheckoutNotice({
          type: 'success',
          message:
            'Your secure checkout is ready. Complete payment in the Paystack window without leaving AVIO CLOUD.',
        });
      } else if (json.testPending) {
        setCheckoutNotice({
          type: 'success',
          message: `Paystack test transaction initialized (${ref || 'pending'}). A live embedded checkout access code is not available in this test configuration.`,
        });
      } else {
        throw new Error('Paystack did not return an embedded checkout access code. Please retry or contact billing support.');
      }
    } catch (err: any) {
      setCheckoutNotice({
        type: 'error',
        message: err.message || 'Error processing online payment checkout via Paystack.',
      });
    } finally {
      setIsCheckingOut(null);
    }
  };

  const openEmbeddedPaystackCheckout = () => {
    if (!activeCheckout) return;
    try {
      setCheckoutUiState('authorizing');
      const PaystackPop = (window as any).PaystackPop;
      if (typeof PaystackPop !== 'function') {
        throw new Error('Secure checkout could not load. Refresh the page and try again.');
      }
      const popup = new PaystackPop();
      popup.resumeTransaction(activeCheckout.accessCode, {
        onSuccess: async (transaction: any) => {
          const reference = transaction?.reference || transaction?.trxref;
          if (!reference) {
            setCheckoutUiState('failed');
            setCheckoutNotice({ type: 'error', message: 'Paystack completed the checkout but did not return a transaction reference. Contact billing support before retrying.' });
            return;
          }
          await verifyEmbeddedPaystackCheckout(reference);
        },
        onCancel: () => {
          setCheckoutUiState('cancelled');
          setCheckoutNotice({ type: 'error', message: 'Payment was cancelled. No invoice payment has been recorded.' });
        },
        onError: (error: any) => {
          setCheckoutUiState('failed');
          setCheckoutNotice({ type: 'error', message: error?.message || 'Paystack could not load the secure checkout. Please try again.' });
        },
      });
      setCheckoutNotice({
        type: 'success',
        message: 'Secure payment is open above this page. Complete it without leaving AVIO CLOUD.',
      });
    } catch (err: any) {
      setCheckoutUiState('failed');
      setCheckoutNotice({
        type: 'error',
        message: err.message || 'Unable to open Paystack secure checkout.',
      });
    }
  };

  const verifyEmbeddedPaystackCheckout = async (transactionReference = activeCheckout?.reference) => {
    if (!token || !activeCheckout || !transactionReference || isVerifyingCheckout) return;
    try {
      setIsVerifyingCheckout(true);
      setCheckoutUiState('verifying');
      const res = await fetch('/api/portal/payments/paystack/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reference: transactionReference,
          invoiceId: activeCheckout.invoice.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.verified) {
        setCheckoutNotice({
          type: 'success',
          message: autoBillingConsent
            ? (data.autoBillingEnabled
              ? 'Payment verified. Your invoice is paid and automatic card billing is enabled for this service.'
              : 'Payment verified and recorded. Automatic billing could not be enabled for this card, so future invoices will remain payable manually.')
            : data.duplicate
              ? 'Payment verified. This transaction was already reconciled and recorded on your statement.'
              : 'Payment verified successfully. Your invoice balance and receipt have been updated.',
        });
        setActiveCheckout(null);
        setCheckoutInvoice(null);
        setAutoBillingConsent(false);
        setCheckoutUiState('ready');
        await fetchBillingData();
      } else if (res.status === 400) {
        setCheckoutUiState('failed');
        setCheckoutNotice({
          type: 'error',
          message:
            'Paystack has not confirmed a successful payment yet. If you just completed payment, wait a moment and check again. Do not start another payment while this one is processing.',
        });
      } else {
        setCheckoutUiState('failed');
        setCheckoutNotice({
          type: 'error',
          message:
            data.error ||
            'We could not verify this payment yet. Please contact billing support before trying another payment.',
        });
      }
    } catch (err: any) {
      setCheckoutUiState('failed');
      setCheckoutNotice({
        type: 'error',
        message:
          err.message ||
          'Unable to check payment status. Your payment has not been marked as complete.',
      });
    } finally {
      setIsVerifyingCheckout(false);
    }
  };

  const handleRevokeAutoBilling = async (serviceId: string) => {
    if (!token || isRevokingAutoBilling) return;
    try {
      setIsRevokingAutoBilling(serviceId);
      const response = await fetch(`/api/portal/billing/auto-billing/${encodeURIComponent(serviceId)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to turn off automatic billing.');
      }
      setCheckoutNotice({
        type: 'success',
        message: result.alreadyInactive
          ? 'Automatic billing was already inactive for this service.'
          : result.providerDeactivationPending
            ? 'Automatic billing is disabled in AVIO CLOUD. Paystack did not confirm provider-side deactivation, so our system will not use this card again; our team has been alerted.'
            : result.providerDeactivated
              ? 'Automatic billing and the saved Paystack authorization have been deactivated. Future invoices will remain payable manually.'
              : 'Automatic billing is disabled in AVIO CLOUD. Future invoices will remain payable manually.',
      });
      await fetchBillingData();
    } catch (error: any) {
      setCheckoutNotice({ type: 'error', message: error.message || 'Unable to turn off automatic billing.' });
    } finally {
      setIsRevokingAutoBilling(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
        <SkeletonTable rows={5} columns={5} />
      </div>
    );
  }

  // Integer cents precision safe calculations
  const outstandingTotalRands = invoices
    .filter(
      (i) =>
        !['Paid', 'Void', 'Refunded', 'Superseded'].includes(i.status) &&
        !i.supersededByInvoiceId
    )
    .reduce((sum, inv) => {
      const remCents =
        inv.remainingBalanceCents ?? Math.round((inv.totalAmount || 0) * 100);
      return sum + remCents / 100;
    }, 0);

  const configuredBank = invoices.find(
    (inv) => inv.bankingDetails?.bankName && inv.bankingDetails?.accountNumber
  )?.bankingDetails;

  const totalPaidRands = invoices
    .filter((i) => i.status === 'Paid' || i.status === 'Partially Paid')
    .reduce((sum, inv) => {
      const paidCents =
        inv.amountPaidCents ??
        (inv.status === 'Paid' ? Math.round((inv.totalAmount || 0) * 100) : 0);
      return sum + paidCents / 100;
    }, 0);

  const invoiceStatusTone = (status: ClientInvoice['status']) => {
    if (status === 'Paid') return 'success' as const;
    if (status === 'Partially Paid') return 'info' as const;
    if (status === 'Overdue') return 'danger' as const;
    if (status === 'Refunded') return 'accent' as const;
    if (status === 'Superseded' || status === 'Void') return 'neutral' as const;
    return 'warning' as const;
  };

  return (
    <div className="flex flex-col gap-6">
      {billingError && (
        <ErrorBanner
          title="Unable to load billing records"
          message={billingError}
          onRetry={fetchBillingData}
        />
      )}

      {checkoutNotice && (
        <NoticeBanner
          tone={checkoutNotice.type === 'success' ? 'success' : 'danger'}
          message={checkoutNotice.message}
          onDismiss={() => setCheckoutNotice(null)}
        />
      )}

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Outstanding Balance"
          value={`R ${outstandingTotalRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          tone={outstandingTotalRands > 0 ? 'warning' : 'success'}
          hint={
            outstandingTotalRands > 0
              ? 'Pay online via Paystack or EFT below'
              : 'All issued invoices are settled'
          }
        />

        <MetricCard
          label="Settled Payments (YTD)"
          value={`R ${totalPaidRands.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`}
          tone="neutral"
          hint={`${payments.length} verified payment receipt${payments.length === 1 ? '' : 's'}`}
        />

        <MetricCard
          label="Settlement Methods"
          value="EFT & Paystack"
          hint="Instant automated Paystack reconciliation"
          icon={<ShieldCheck className="w-4 h-4" />}
        />
      </div>

      {autoBillingServices.some((service) => service.autoBillingStatus !== 'not_enabled') && (
        <Card padding="md" className="flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">Automatic card billing</h3>
            <p className="mt-1 text-xs text-[var(--portal-text-secondary)]">
              Manage recurring card authorisations for your services. Turning this off does not cancel the service; future invoices must be paid manually.
            </p>
          </div>
          <div className="flex flex-col divide-y divide-[var(--portal-border)]">
            {autoBillingServices.filter((service) => service.autoBillingStatus !== 'not_enabled').map((service) => (
              <div key={service.serviceId} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--portal-text)]">{service.serviceType}</div>
                  <div className="mt-1 text-[11px] text-[var(--portal-text-secondary)]">
                    {service.cardBrand ? `${service.cardBrand} •••• ${service.cardLast4 || '••••'}` : 'Card details not available'}
                    {service.cardExpiry ? ` · Expires ${service.cardExpiry}` : ''}
                    {service.authorizedAmountCents > 0 ? ` · R${(service.authorizedAmountCents / 100).toFixed(2)} per period` : ''}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--portal-text-muted)]">
                    {service.billingInterval === 'annual' ? 'Annual' : service.billingInterval === 'quarterly' ? 'Quarterly' : 'Monthly'} · {service.autoBillingStatus === 'active' ? 'Automatic payments active' : service.autoBillingStatus === 'needs_attention' ? 'Needs attention' : service.autoBillingStatus === 'expired' ? 'Saved card expired' : 'Automatic payments off'}
                  </div>
                </div>
                {['active', 'needs_attention', 'expired'].includes(service.autoBillingStatus) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    isLoading={isRevokingAutoBilling === service.serviceId}
                    disabled={Boolean(isRevokingAutoBilling)}
                    onClick={() => handleRevokeAutoBilling(service.serviceId)}
                  >
                    Turn off automatic billing
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Navigation Tabs */}
      <Tabs
        variant="underline"
        ariaLabel="Billing sections"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'invoices',
            label: `Tax Invoices (${invoices.length})`,
            icon: <FileText className="w-3.5 h-3.5" />,
          },
          {
            id: 'receipts',
            label: `Payment Receipts (${payments.length})`,
            icon: <Receipt className="w-3.5 h-3.5" />,
          },
          {
            id: 'documents',
            label: `Contracts & Documents (${documents.length})`,
            icon: <Download className="w-3.5 h-3.5" />,
          },
        ]}
      />

      {/* TAB 1: TAX INVOICES */}
      {activeTab === 'invoices' && (
        <Card padding="none" className="overflow-hidden">
          {invoices.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No tax invoices yet"
              description="Issued project milestone invoices and recurring subscription statements will appear here."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      <th className="py-3 px-5">Invoice #</th>
                      <th className="py-3 px-4">Issue Date</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-right">Remaining</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-border)]">
                    {invoices.map((inv) => {
                      const totalRands = inv.totalAmountCents
                        ? inv.totalAmountCents / 100
                        : inv.totalAmount || 0;
                      const remainingRands =
                        inv.status === 'Paid'
                          ? 0
                          : (inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100;
                      const canPayOnline =
                        remainingRands > 0 &&
                        !['Paid', 'Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                        !inv.supersededByInvoiceId;

                      return (
                        <tr
                          key={inv.id}
                          className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                        >
                          <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                            {inv.invoiceNumber}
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
                            <Badge tone={invoiceStatusTone(inv.status)} size="sm">
                              {inv.status}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setSelectedInvoice(inv)}
                              >
                                View Invoice
                              </Button>

                              {canPayOnline && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => {
                                    setCheckoutInvoice(inv);
                                    setAutoBillingConsent(false);
                                    setActiveCheckout(null);
                                    setCheckoutUiState('ready');
                                    setCheckoutNotice(null);
                                  }}
                                  isLoading={isCheckingOut === inv.id}
                                  leftIcon={<CreditCard className="w-3.5 h-3.5" />}
                                  title="Pay invoice online securely via Paystack"
                                >
                                  Pay Online — Paystack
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
              <div className="md:hidden divide-y divide-[var(--portal-border)]">
                {invoices.map((inv) => {
                  const totalRands = inv.totalAmountCents
                    ? inv.totalAmountCents / 100
                    : inv.totalAmount || 0;
                  const remainingRands =
                        inv.status === 'Paid'
                          ? 0
                          : (inv.remainingBalanceCents ?? inv.totalAmountCents ?? Math.round((inv.totalAmount || 0) * 100)) / 100;
                  const canPayOnline =
                    remainingRands > 0 &&
                    !['Paid', 'Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                    !inv.supersededByInvoiceId;

                  return (
                    <div key={inv.id} className="p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-xs tabular-nums text-[var(--portal-text)]">
                          {inv.invoiceNumber}
                        </span>
                        <Badge tone={invoiceStatusTone(inv.status)} size="sm">
                          {inv.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[11px] text-[var(--portal-text-muted)] block">
                            Due Date
                          </span>
                          <span className="font-mono tabular-nums text-[var(--portal-text)]">
                            {inv.dueDate}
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

                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedInvoice(inv)}
                        >
                          View Invoice
                        </Button>
                        {canPayOnline && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setCheckoutInvoice(inv);
                              setAutoBillingConsent(false);
                              setActiveCheckout(null);
                              setCheckoutUiState('ready');
                              setCheckoutNotice(null);
                            }}
                            isLoading={isCheckingOut === inv.id}
                            leftIcon={<CreditCard className="w-3.5 h-3.5" />}
                          >
                            Pay Online — Paystack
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
      )}

      {/* TAB 2: PAYMENT RECEIPTS */}
      {activeTab === 'receipts' && (
        <Card padding="none" className="overflow-hidden">
          {payments.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-5 h-5" />}
              title="No payment receipts yet"
              description="Receipts appear here after a payment has been verified and recorded."
            />
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                      <th className="py-3 px-5">Receipt #</th>
                      <th className="py-3 px-4">Invoice</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-5 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-border)]">
                    {payments.map((payment) => (
                      <tr
                        key={payment.id}
                        className="hover:bg-[var(--portal-surface-hover)]/45 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                          {payment.receiptNumber}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                          {payment.invoiceNumber || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--portal-text-secondary)]">
                          {payment.recordedAt
                            ? new Date(payment.recordedAt).toLocaleDateString('en-ZA')
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[var(--portal-text)]">
                          R{' '}
                          {(payment.amountCents / 100).toLocaleString('en-ZA', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--portal-text-secondary)]">
                          {payment.paymentMethod}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Printer className="w-3.5 h-3.5" />}
                            onClick={() => setSelectedReceipt(payment)}
                          >
                            View / Print
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-[var(--portal-border)]">
                {payments.map((payment) => (
                  <div key={payment.id} className="p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-xs tabular-nums text-[var(--portal-text)]">
                        {payment.receiptNumber}
                      </span>
                      <span className="font-mono font-semibold text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                        R{' '}
                        {(payment.amountCents / 100).toLocaleString('en-ZA', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[var(--portal-text-secondary)] flex-wrap">
                      <span className="font-mono">{payment.invoiceNumber || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{payment.paymentMethod}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {payment.recordedAt
                          ? new Date(payment.recordedAt).toLocaleDateString('en-ZA')
                          : '—'}
                      </span>
                    </div>
                    <div className="pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Printer className="w-3.5 h-3.5" />}
                        onClick={() => setSelectedReceipt(payment)}
                      >
                        View / Print
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      )}

      {/* TAB 3: CONTRACTS & DOCUMENTS */}
      {activeTab === 'documents' && (
        <Card padding="none" className="overflow-hidden">
          {documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No documents available yet"
              description="Signed agreements, proposals, and official statements uploaded by your account team will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--portal-surface-hover)]/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Badge tone="neutral" size="sm" className="font-mono uppercase shrink-0">
                      {doc.fileFormat}
                    </Badge>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs sm:text-sm font-semibold text-[var(--portal-text)] truncate">
                        {doc.title}
                      </span>
                      <span className="text-xs text-[var(--portal-text-muted)]">
                        {doc.type} · {doc.fileSize} · {doc.uploadDate}
                      </span>
                    </div>
                  </div>

                  {doc.downloadUrl ? (
                    <a
                      href={doc.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] hover:border-[var(--portal-border-strong)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download Document</span>
                    </a>
                  ) : (
                    <span className="text-xs text-[var(--portal-text-muted)] shrink-0">
                      Download unavailable
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Direct EFT Banking Details */}
      <Card surface="subtle" padding="md">
        <div className="flex flex-col gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--portal-text)]">
            <Building2 className="w-4 h-4 text-[var(--portal-text-muted)]" aria-hidden="true" />
            <span>Direct Electronic Funds Transfer (EFT) Settlement</span>
          </div>

          {configuredBank ? (
            <>
              <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                For manual bank transfers, use your exact Tax Invoice number as the payment reference and forward remittance confirmation to{' '}
                <span className="font-mono font-medium text-[var(--portal-text)]">
                  hello@aviocloud.space
                </span>
                .
              </p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[var(--portal-border)]">
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Bank
                  </dt>
                  <dd className="font-semibold text-[var(--portal-text)] mt-0.5">
                    {configuredBank.bankName}
                  </dd>
                </div>
                {configuredBank.accountHolder && (
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Account Holder
                    </dt>
                    <dd className="font-semibold text-[var(--portal-text)] mt-0.5">
                      {configuredBank.accountHolder}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                    Account Number
                  </dt>
                  <dd className="font-mono tabular-nums font-semibold text-[var(--portal-text)] mt-0.5">
                    {configuredBank.accountNumber}
                  </dd>
                </div>
                {configuredBank.branchCode && (
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)]">
                      Branch Code
                    </dt>
                    <dd className="font-mono tabular-nums font-semibold text-[var(--portal-text)] mt-0.5">
                      {configuredBank.branchCode}
                    </dd>
                  </div>
                )}
              </dl>
            </>
          ) : (
            <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
              Settle open invoices instantly online via Paystack above, or request verified EFT banking details from our billing desk via{' '}
              <span className="font-mono font-medium text-[var(--portal-text)]">
                hello@aviocloud.space
              </span>{' '}
              or WhatsApp{' '}
              <span className="font-mono font-medium text-[var(--portal-text)]">
                0692410916
              </span>{' '}
              quoting your invoice number.
            </p>
          )}
        </div>
      </Card>

      {/* Embedded Paystack Checkout Modal */}
      <Modal
        open={Boolean(checkoutInvoice || activeCheckout)}
        onClose={() => {
          setActiveCheckout(null);
          setCheckoutInvoice(null);
          setAutoBillingConsent(false);
          setCheckoutUiState('ready');
        }}
        title={activeCheckout ? "Complete your payment" : "Review your payment"}
        description={activeCheckout ? "Complete the secure Paystack payment to settle your invoice." : "Review the invoice and choose whether to enable automatic card payments for this service."}
        size="sm"
        preventClose={isVerifyingCheckout}
      >
        {checkoutInvoice && (
          <div className="flex flex-col gap-4">
            <Card surface="subtle" padding="sm">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--portal-text-secondary)]">Invoice</span>
                <span className="font-mono font-semibold text-[var(--portal-text)]">
                  {checkoutInvoice.invoiceNumber}
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[var(--portal-text-muted)] block">
                    Amount due
                  </span>
                  <div className="mt-0.5 text-2xl font-bold tabular-nums text-[var(--portal-text)]">
                    R{' '}
                    {((activeCheckout?.amountCents ?? checkoutInvoice.remainingBalanceCents) / 100).toLocaleString('en-ZA', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>
                <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-emerald-600 dark:text-emerald-400">
                  ZAR · Secure
                </span>
              </div>
            </Card>

            {checkoutInvoice.serviceId &&
              ['monthly', 'quarterly', 'annual'].includes(String(checkoutInvoice.serviceBillingInterval || '').toLowerCase()) &&
              Number(checkoutInvoice.amountPaidCents || 0) === 0 && (
                <label className="flex items-start gap-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-3 text-xs leading-relaxed cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--portal-accent)]"
                    checked={autoBillingConsent}
                    disabled={Boolean(activeCheckout) || isVerifyingCheckout}
                    onChange={(event) => setAutoBillingConsent(event.target.checked)}
                  />
                  <span>
                    <span className="block font-semibold text-[var(--portal-text)]">Enable automatic card payments</span>
                    <span className="mt-1 block text-[var(--portal-text-secondary)]">
                      I authorise AVIO CLOUD to retain the reusable card authorisation from this Paystack payment and charge this card R{(checkoutInvoice.totalAmountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {checkoutInvoice.serviceBillingInterval === 'annual' ? 'annually' : checkoutInvoice.serviceBillingInterval === 'quarterly' ? 'every quarter' : 'monthly'} for this service starting on the next scheduled renewal date until I turn it off. If the price or VAT changes, automatic billing will pause until I approve the new amount. AVIO CLOUD stores an encrypted Paystack authorisation, not my card number or CVV.
                    </span>
                  </span>
                </label>
              )}

            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--portal-text-secondary)]">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <div className="font-semibold text-[var(--portal-text)]">
                  Your payment stays protected
                </div>
                <p className="mt-0.5">
                  Card details are entered strictly inside Paystack’s secure checkout. AVIO CLOUD does not collect or store card information.
                </p>
              </div>
            </div>

            {checkoutNotice && (
              <NoticeBanner
                tone={checkoutNotice.type === 'success' ? 'success' : 'danger'}
                message={checkoutNotice.message}
              />
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              {!activeCheckout ? (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  isLoading={isCheckingOut === checkoutInvoice.id}
                  disabled={isVerifyingCheckout}
                  leftIcon={<CreditCard className="h-4 w-4" />}
                  onClick={() => handlePayOnline(checkoutInvoice, autoBillingConsent)}
                >
                  Continue to secure payment
                </Button>
              ) : (
                <>
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    isLoading={checkoutUiState === 'authorizing'}
                    disabled={isVerifyingCheckout}
                    leftIcon={<CreditCard className="h-4 w-4" />}
                    onClick={openEmbeddedPaystackCheckout}
                  >
                    Open Paystack checkout
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    isLoading={isVerifyingCheckout}
                    disabled={checkoutUiState === 'authorizing'}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    onClick={() => verifyEmbeddedPaystackCheckout()}
                  >
                    I've completed payment — check status
                  </Button>
                </>
              )}
            </div>

            {activeCheckout && (
              <div className="text-center space-y-1 pt-1">
                <p className="text-[11px] text-[var(--portal-text-secondary)] leading-relaxed">
                  Keep this page open. Your invoice is only marked as paid after Paystack confirms the transaction with our server.
                </p>
                <div className="text-[10px] font-mono text-[var(--portal-text-muted)]">
                  REFERENCE · {activeCheckout.reference}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Printable Modals */}
      {selectedInvoice && (
        <PrintableInvoiceModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
        />
      )}

      {selectedReceipt && (
        <PrintableReceiptModal
          payment={selectedReceipt}
          invoice={invoices.find((i) => i.invoiceNumber === selectedReceipt.invoiceNumber)}
          client={null}
          onClose={() => setSelectedReceipt(null)}
        />
      )}
    </div>
  );
}
