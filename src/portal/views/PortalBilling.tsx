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
      const ref = json.reference || json.session?.reference || json.session?.sessionId;

      if (checkoutUrl) {
        setCheckoutNotice({
          type: 'success',
          message: `Paystack checkout session created (${ref || 'active'}). Redirecting to secure hosted payment page...`,
        });
        setTimeout(() => {
          window.location.href = checkoutUrl;
        }, 600);
      } else {
        throw new Error('Paystack did not return a valid checkout URL.');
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

              <a
                href={doc.downloadUrl || '#'}
                onClick={(e) => {
                  if (!doc.downloadUrl || doc.downloadUrl === '#') {
                    e.preventDefault();
                    // Generate downloadable document metadata text file
                    const blob = new Blob([
                      `AVIO CLOUD LEGAL & SPECIFICATION RECORD\n` +
                      `Title: ${doc.title}\n` +
                      `Type: ${doc.type}\n` +
                      `Date: ${doc.uploadDate}\n` +
                      `File Size: ${doc.fileSize}\n` +
                      `Status: Executed & Verified on File\n`
                    ], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${doc.title.toLowerCase().replace(/\s+/g, '_')}.txt`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }
                }}
                target={doc.downloadUrl && doc.downloadUrl !== '#' ? '_blank' : undefined}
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

