import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientInvoice, ClientDocument, PaymentRecord } from '../types';
import {
  Download,
  Building2,
  Printer,
  X,
  Loader2,
  CheckCircle2,
  Clock,
  AlertCircle,
  CreditCard,
  ShieldCheck,
  FileText,
  Receipt
} from 'lucide-react';
import { PrintableInvoiceModal } from '../../admin/components/PrintableInvoiceModal';
import { PrintableReceiptModal } from '../../admin/components/PrintableReceiptModal';

export function PortalBilling() {
  const { user, token } = usePortalAuth();
  const { isDark } = useTheme();

  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [documents, setDocuments] = useState<ClientDocument[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const [selectedInvoice, setSelectedInvoice] = useState<ClientInvoice | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentRecord | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isCheckingOut, setIsCheckingOut] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [activeCheckout, setActiveCheckout] = useState<{ invoice: ClientInvoice; reference: string; accessCode: string; amountCents: number } | null>(null);
  const [isVerifyingCheckout, setIsVerifyingCheckout] = useState(false);
  const [activeTab, setActiveTab] = useState<'invoices' | 'receipts' | 'documents'>('invoices');

  const fetchBillingData = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const [invRes, docRes, payRes] = await Promise.all([
        fetch('/api/portal/invoices', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/documents', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/portal/payments', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (!invRes.ok || !docRes.ok || !payRes.ok) throw new Error('Failed to load billing records');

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
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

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
          message: 'Payment completed. Financial statements and official receipts update upon verified gateway confirmation.',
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
        message: 'Payment processing failed or was declined on Paystack. Please try another card or settle via manual EFT.',
      });
    }
  }, [token]);

  // Initiate Online Paystack Gateway Payment Checkout
  const handlePayOnline = async (invoice: ClientInvoice) => {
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
        body: JSON.stringify({ invoiceId: invoice.id }),
      });

      // Backward-compatible fallback if needed
      if (!res.ok && res.status === 404) {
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

      const checkoutUrl = json.checkoutUrl || json.session?.checkoutUrl;
      const accessCode = json.session?.accessCode || json.accessCode;
      const ref = json.reference || json.session?.reference || json.session?.sessionId;

      if (accessCode && ref) {
        const amountCents = Number(json.session?.amountCents);
        if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
          throw new Error('Paystack returned an invalid invoice amount. Please refresh your billing page and try again.');
        }
        setActiveCheckout({ invoice, reference: ref, accessCode, amountCents });
        setCheckoutNotice({
          type: 'success',
          message: 'Your secure checkout is ready. Complete payment in the Paystack window without leaving AVIO CLOUD.',
        });
      } else if (checkoutUrl) {
        const fallbackUrl = new URL(checkoutUrl, window.location.origin);
        if (
          fallbackUrl.origin === window.location.origin &&
          fallbackUrl.pathname === '/portal/billing' &&
          fallbackUrl.searchParams.get('paystack_checkout') === 'test_pending'
        ) {
          setCheckoutNotice({
            type: 'success',
            message: `Paystack test transaction initialized (${ref || 'pending'}). A live Paystack access code is not available in this test configuration.`,
          });
        } else {
          throw new Error('Paystack did not return an in-site checkout access code. Please retry or contact billing support.');
        }
      } else {
        throw new Error('Paystack did not return a valid secure checkout session.');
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
      const PaystackPop = (window as any).PaystackPop;
      if (typeof PaystackPop !== 'function') {
        throw new Error('Secure checkout could not load. Refresh the page and try again.');
      }
      const popup = new PaystackPop();
      popup.resumeTransaction(activeCheckout.accessCode);
      setCheckoutNotice({
        type: 'success',
        message: 'Paystack checkout opened. Complete the payment in the secure window, then return here to confirm the result.',
      });
    } catch (err: any) {
      setCheckoutNotice({
        type: 'error',
        message: err.message || 'Unable to open Paystack secure checkout.',
      });
    }
  };

  const verifyEmbeddedPaystackCheckout = async () => {
    if (!token || !activeCheckout || isVerifyingCheckout) return;
    try {
      setIsVerifyingCheckout(true);
      const res = await fetch('/api/portal/payments/paystack/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reference: activeCheckout.reference,
          invoiceId: activeCheckout.invoice.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.verified) {
        setCheckoutNotice({
          type: 'success',
          message: data.duplicate
            ? 'Payment verified. This transaction was already reconciled and recorded on your statement.'
            : 'Payment verified successfully. Your invoice balance and receipt have been updated.',
        });
        setActiveCheckout(null);
        await fetchBillingData();
      } else if (res.status === 400) {
        setCheckoutNotice({
          type: 'error',
          message: 'Paystack has not confirmed a successful payment yet. If you just completed payment, wait a moment and check again. Do not start another payment while this one is processing.',
        });
      } else {
        setCheckoutNotice({
          type: 'error',
          message: data.error || 'We could not verify this payment yet. Please contact billing support before trying another payment.',
        });
      }
    } catch (err: any) {
      setCheckoutNotice({
        type: 'error',
        message: err.message || 'Unable to check payment status. Your payment has not been marked as complete.',
      });
    } finally {
      setIsVerifyingCheckout(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading financial statements...</span>
      </div>
    );
  }

  // Integer cents precision safe calculations
  const outstandingTotalRands = invoices
    .filter(
      (i) =>
        !['Paid', 'Void', 'Refunded', 'Superseded'].includes(i.status) && !i.supersededByInvoiceId
    )
    .reduce((sum, inv) => {
      const remCents = inv.remainingBalanceCents ?? Math.round((inv.totalAmount || 0) * 100);
      return sum + remCents / 100;
    }, 0);

  const configuredBank = invoices.find(
    (inv) => inv.bankingDetails?.bankName && inv.bankingDetails?.accountNumber
  )?.bankingDetails;

  const totalPaidRands = invoices
    .filter((i) => i.status === 'Paid' || i.status === 'Partially Paid')
    .reduce((sum, inv) => {
      const paidCents = inv.amountPaidCents ?? (inv.status === 'Paid' ? Math.round((inv.totalAmount || 0) * 100) : 0);
      return sum + paidCents / 100;
    }, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Notice Banner */}
      {checkoutNotice && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center justify-between ${
            checkoutNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
          }`}
        >
          <div className="flex items-center gap-2 font-mono">
            {checkoutNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{checkoutNotice.message}</span>
          </div>
          <button
            onClick={() => setCheckoutNotice(null)}
            className="text-[10px] font-mono uppercase font-bold opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Outstanding Balance
          </span>
          <span className={`text-xl sm:text-2xl font-bold font-mono ${outstandingTotalRands > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
            R {outstandingTotalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Settled Payments (YTD)
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            R {totalPaidRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        <div
          className={`p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Payment Methods
          </span>
          <span className="text-xs font-semibold">Direct EFT & Paystack Online Gateway</span>
          <span className="text-[10px] font-mono opacity-60">Instant automated Paystack reconciliation</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-inherit pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'invoices'
              ? isDark
                ? 'bg-[#27272A] text-[#FFFFFF]'
                : 'bg-[#F4F4F5] text-[#18181B]'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Tax Invoices ({invoices.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('receipts')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'receipts'
              ? isDark
                ? 'bg-[#27272A] text-[#FFFFFF]'
                : 'bg-[#F4F4F5] text-[#18181B]'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Payment Receipts ({payments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('documents')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'documents'
              ? isDark
                ? 'bg-[#27272A] text-[#FFFFFF]'
                : 'bg-[#F4F4F5] text-[#18181B]'
              : 'opacity-70 hover:opacity-100'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Contracts & Documents ({documents.length})</span>
        </button>
      </div>

      {/* TAB 1: INVOICES TABLE */}
      {activeTab === 'invoices' && (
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
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Total Amount</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-inherit">
                {invoices.map((inv) => {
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
                        {inv.invoiceNumber}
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
                              : inv.status === 'Superseded' || inv.status === 'Void'
                              ? 'bg-neutral-500/15 text-neutral-500 dark:text-neutral-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                              isDark
                                ? 'bg-[#1F1F23] border-[#2E2E33] hover:text-[#FFFFFF]'
                                : 'bg-[#F4F4F5] border-[#E4E4E7] hover:text-[#18181B]'
                            }`}
                          >
                            View Invoice
                          </button>

                          {remainingRands > 0 &&
                            !['Void', 'Refunded', 'Superseded'].includes(inv.status) &&
                            !inv.supersededByInvoiceId && (
                              <button
                                type="button"
                                onClick={() => handlePayOnline(inv)}
                                disabled={isCheckingOut === inv.id}
                                className="px-3 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-xs"
                                title="Pay invoice online securely via Paystack"
                              >
                                {isCheckingOut === inv.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CreditCard className="w-3.5 h-3.5" />
                                )}
                                <span>Pay Online — Paystack</span>
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENT RECEIPTS */}
      {activeTab === 'receipts' && (
        <div className={`rounded-2xl border overflow-hidden ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}>
          {payments.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-2">
              <Receipt className="w-8 h-8 opacity-40" />
              <h3 className="text-sm font-semibold">No payment receipts yet</h3>
              <p className="text-xs opacity-60">Receipts appear here after a payment has been verified and recorded.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70 bg-neutral-500/5">
                    <th className="py-3 px-4">Receipt #</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {payments.map((payment) => (
                    <tr key={payment.id} className={isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'}>
                      <td className="py-3.5 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{payment.receiptNumber}</td>
                      <td className="py-3.5 px-4 font-mono">{payment.invoiceNumber || '—'}</td>
                      <td className="py-3.5 px-4 font-mono">{payment.recordedAt ? new Date(payment.recordedAt).toLocaleDateString('en-ZA') : '—'}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold">R {(payment.amountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="py-3.5 px-4">{payment.paymentMethod}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button type="button" onClick={() => setSelectedReceipt(payment)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold hover:opacity-80">
                          <Printer className="w-3.5 h-3.5" /> View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DOCUMENTS */}
      {activeTab === 'documents' && (
        <div
          className={`rounded-2xl border divide-y divide-inherit overflow-hidden ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          {documents.map((doc) => (
            <div
              key={doc.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-inherit border flex items-center justify-center font-mono text-[10px] font-bold">
                  {doc.fileFormat}
                </span>
                <div className="flex flex-col">
                  <span className="font-semibold">{doc.title}</span>
                  <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {doc.type} · {doc.fileSize} · {doc.uploadDate}
                  </span>
                </div>
              </div>

              {doc.downloadUrl ? (
                <a
                  href={doc.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    isDark
                      ? 'bg-[#1F1F23] border-[#2E2E33] hover:border-[#404046]'
                      : 'bg-[#F4F4F5] border-[#E4E4E7] hover:border-[#D4D4D8]'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Document</span>
                </a>
              ) : (
                <span className="text-[10px] opacity-50">Download unavailable</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* EFT Banking Settlement Card */}
      <div
        className={`p-5 rounded-2xl border flex flex-col gap-3 text-xs ${
          isDark ? 'bg-[#141417] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          <Building2 className="w-4 h-4 text-emerald-500" />
          <span>Direct Electronic Funds Transfer (EFT) Settlement</span>
        </div>
        {configuredBank ? (
          <>
            <p className="text-[11px] opacity-70 leading-relaxed">
              For manual bank transfers, please use your exact Tax Invoice number as the mandatory payment reference and forward remittance confirmation to <span className="font-mono font-semibold">hello@aviocloud.space</span>.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pt-1 border-t border-inherit">
              <div>
                <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>BANK</span>
                <span className="font-semibold">{configuredBank.bankName}</span>
              </div>
              {configuredBank.accountHolder && (
                <div>
                  <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>ACCOUNT HOLDER</span>
                  <span className="font-semibold">{configuredBank.accountHolder}</span>
                </div>
              )}
              <div>
                <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>ACCOUNT NUMBER</span>
                <span className="font-mono font-bold">{configuredBank.accountNumber}</span>
              </div>
              {configuredBank.branchCode && (
                <div>
                  <span className={`block text-[10px] font-mono ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>BRANCH CODE</span>
                  <span className="font-mono font-bold">{configuredBank.branchCode}</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-[11px] opacity-75 leading-relaxed">
            Settle open invoices instantly online via Paystack above, or request verified EFT banking details from our billing desk via <span className="font-mono font-semibold">hello@aviocloud.space</span> or WhatsApp <span className="font-mono font-semibold">0692410916</span> quoting your invoice number.
          </p>
        )}
      </div>

      {/* AVIO CLOUD branded embedded Paystack checkout */}
      {activeCheckout && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="avio-checkout-title"
            className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl ${
              isDark ? 'bg-[#151518] border-[#303036] text-white' : 'bg-white border-[#E4E4E7] text-[#18181B]'
            }`}
          >
            <div className={`p-6 border-b ${isDark ? 'border-[#303036]' : 'border-[#E4E4E7]'}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[10px] font-mono font-bold tracking-[0.22em] text-[#0BA4DB] uppercase">AVIO CLOUD · SECURE CHECKOUT</div>
                  <h2 id="avio-checkout-title" className="mt-2 text-xl font-bold tracking-tight">Complete your payment</h2>
                  <p className="mt-1 text-xs opacity-60">Review your invoice, then continue using Paystack’s secure payment window.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCheckout(null)}
                  aria-label="Close checkout"
                  className="rounded-full p-2 opacity-60 hover:opacity-100 hover:bg-neutral-500/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className={`rounded-2xl border p-4 ${isDark ? 'border-[#303036] bg-[#1D1D22]' : 'border-[#E4E4E7] bg-[#F8F9FA]'}`}>
                <div className="flex items-center justify-between text-xs">
                  <span className="opacity-60">Invoice</span>
                  <span className="font-mono font-semibold">{activeCheckout.invoice.invoiceNumber}</span>
                </div>
                <div className="mt-4 flex items-end justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider opacity-50">Amount due</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums">
                      R {(activeCheckout.amountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">ZAR · Secure</span>
                </div>
              </div>

              <div className="flex items-start gap-3 text-xs leading-relaxed">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                <div>
                  <div className="font-semibold">Your payment stays protected</div>
                  <p className="mt-1 opacity-60">Card and payment details are entered in Paystack’s secure checkout. AVIO CLOUD does not collect or store your card details.</p>
                </div>
              </div>

              {checkoutNotice && (
                <div
                  role="status"
                  className={`rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                    checkoutNotice.type === 'success'
                      ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-300'
                  }`}
                >
                  {checkoutNotice.message}
                </div>
              )}

              <button
                type="button"
                onClick={openEmbeddedPaystackCheckout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0BA4DB] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#078FC0]"
              >
                <CreditCard className="h-4 w-4" />
                Continue to secure payment
              </button>

              <button
                type="button"
                onClick={verifyEmbeddedPaystackCheckout}
                disabled={isVerifyingCheckout}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  isDark ? 'border-[#303036] hover:bg-white/5' : 'border-[#E4E4E7] hover:bg-black/5'
                }`}
              >
                {isVerifyingCheckout ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                I've completed payment — check status
              </button>

              <p className="text-center text-[10px] leading-relaxed opacity-50">
                Keep this page open. Your invoice is only marked as paid after Paystack confirms the transaction with our server.
              </p>
              <div className="text-center text-[10px] font-mono opacity-40">REFERENCE · {activeCheckout.reference}</div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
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

