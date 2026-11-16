import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { ClientInvoice } from '../../portal/types';
import { X, Printer, Download, CheckCircle2, Building2, ShieldCheck } from 'lucide-react';

interface PrintableInvoiceModalProps {
  invoice: ClientInvoice;
  onClose: () => void;
  onRecordPayment?: (invoice: ClientInvoice) => void;
}

export function PrintableInvoiceModal({ invoice, onClose, onRecordPayment }: PrintableInvoiceModalProps) {
  const { isDark } = useTheme();

  const handlePrint = () => {
    window.print();
  };

  const isPaid = invoice.status === 'Paid';
  const isPartiallyPaid = invoice.status === 'Partially Paid';
  const isRefundedOrSuperseded = invoice.status === 'Refunded' || invoice.status === 'Superseded';
  const remainingRands = (invoice.remainingBalanceCents ?? Math.round(invoice.totalAmount * 100)) / 100;
  const paidRands = (invoice.amountPaidCents ?? (isPaid ? Math.round(invoice.totalAmount * 100) : 0)) / 100;
  const totalRands = (invoice.totalAmountCents ?? Math.round(invoice.totalAmount * 100)) / 100;
  const subtotalRands = (invoice.subtotalCents ?? Math.round(invoice.subtotal * 100)) / 100;
  const vatRands = (invoice.vatAmountCents ?? Math.round(invoice.vatAmount * 100)) / 100;
  const effectiveVatRatePercent = invoice.vatRatePercent ?? 0;

  const snap = invoice.taxSnapshot || null;
  const companyTitle = snap?.companyName || 'AVIO CLOUD';
  const legalParts = [
    snap?.legalEntityName,
    snap?.companyRegistrationNumber ? `Reg: ${snap.companyRegistrationNumber}` : null,
    snap?.vatEnabled && snap?.vatRegistrationNumber ? `VAT: ${snap.vatRegistrationNumber}` : null,
  ].filter(Boolean);
  const contactEmail = snap?.billingEmail || snap?.supportEmail || 'hello@aviocloud.space';
  const contactPhone = snap?.supportPhone || '0692410916';
  const hasConfiguredBank = Boolean(invoice.bankingDetails?.bankName && invoice.bankingDetails?.accountNumber);
  const isTaxInvoice = Boolean(invoice.vatEnabled || (snap?.vatEnabled && effectiveVatRatePercent > 0));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${
          isDark ? 'bg-[#18181B] border-[#27272A] text-[#FAFAFA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
        }`}
      >
        {/* Top Control Bar (Hidden during print) */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between print:hidden ${
            isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold opacity-70">
              {isTaxInvoice ? 'Tax Invoice Preview' : 'Invoice Preview'}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-semibold ${
                isPaid
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : isPartiallyPaid
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                  : isRefundedOrSuperseded
                  ? 'bg-zinc-500/20 text-zinc-500 dark:text-zinc-300'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {invoice.status}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onRecordPayment &&
              remainingRands > 0 &&
              invoice.status !== 'Void' &&
              invoice.status !== 'Refunded' &&
              invoice.status !== 'Superseded' &&
              !invoice.supersededByInvoiceId && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRecordPayment(invoice);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  Record EFT Payment
                </button>
              )}
            <button
              type="button"
              onClick={handlePrint}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                isDark
                  ? 'border-[#27272A] bg-[#222226] hover:bg-[#2A2A30] text-white'
                  : 'border-[#E4E4E7] bg-white hover:bg-neutral-100 text-neutral-800'
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-neutral-500/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Invoice Printable Body */}
        <div id="printable-invoice" className="p-6 sm:p-10 flex flex-col gap-8 bg-inherit">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b pb-8 border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight">{companyTitle}</span>
              </div>
              <p className="text-xs opacity-70 mt-1 max-w-xs leading-relaxed">
                Cloud Architecture, Web Development &amp; Managed Infrastructure
              </p>
              {legalParts.length > 0 && (
                <p className="text-[11px] font-mono opacity-60 mt-2">{legalParts.join(' • ')}</p>
              )}
              {snap?.physicalAddress && (
                <p className="text-[11px] font-mono opacity-60">{snap.physicalAddress}</p>
              )}
              <p className="text-[11px] font-mono opacity-60 mt-1">
                {contactEmail} &bull; {contactPhone}
                {snap?.websiteUrl ? ` • ${snap.websiteUrl.replace(/^https?:\/\//, '')}` : ''}
              </p>
            </div>

            <div className="sm:text-right flex flex-col sm:items-end">
              <span className="text-2xl font-bold tracking-tight">
                {isTaxInvoice ? 'TAX INVOICE' : 'INVOICE'}
              </span>
              <span className="text-sm font-mono font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                {invoice.invoiceNumber}
              </span>
              <div className="mt-3 text-xs flex flex-col gap-0.5 opacity-80 font-mono">
                <div>
                  <span className="opacity-60">Issue Date: </span>
                  <span className="font-semibold">{invoice.issueDate}</span>
                </div>
                <div>
                  <span className="opacity-60">Due Date: </span>
                  <span className="font-semibold">{invoice.dueDate}</span>
                </div>
                <div>
                  <span className="opacity-60">Terms: </span>
                  <span>{invoice.paymentTerms || 'Due on Receipt'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Billed To Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5">
              <span className="font-mono text-[10px] uppercase tracking-wider font-semibold opacity-60">Billed To</span>
              <p className="text-sm font-bold mt-1">{invoice.clientBusiness}</p>
              <p className="opacity-80 mt-0.5">Attn: {invoice.clientContact || 'Finance Department'}</p>
              <p className="opacity-80 font-mono mt-0.5">{invoice.recipientEmail}</p>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5 flex flex-col justify-between">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold opacity-60">
                  Account Status
                </span>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs opacity-80">Remaining Balance:</span>
                  <span className={`text-base font-bold font-mono ${remainingRands > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                    R {remainingRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
              {paidRands > 0 && (
                <div className="text-[11px] font-mono opacity-70 mt-2 flex justify-between border-t pt-2 border-inherit">
                  <span>Settled to date:</span>
                  <span>R {paidRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              )}
            </div>
          </div>

          {/* Items Table */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-inherit bg-neutral-500/5 font-mono text-[10px] uppercase opacity-70">
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-center w-20">Qty</th>
                  <th className="py-3 px-4 text-right w-32">Unit Price</th>
                  <th className="py-3 px-4 text-right w-32">Total (ZAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {invoice.items && invoice.items.length > 0 ? (
                  invoice.items.map((it, idx) => {
                    const unitP = (it.unitPriceCents ?? Math.round((it.unitPrice || 0) * 100)) / 100;
                    const totP = (it.totalCents ?? Math.round((it.total || 0) * 100)) / 100;
                    return (
                      <tr key={it.id || idx}>
                        <td className="py-3 px-4 font-medium">{it.description}</td>
                        <td className="py-3 px-4 text-center font-mono">{it.quantity}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          R {unitP.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold">
                          R {totP.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4} className="py-4 text-center opacity-60">
                      Standard Professional Web &amp; Infrastructure Services
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Totals Section */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6">
            <div className="text-xs max-w-sm flex flex-col gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider font-semibold opacity-60">
                Banking &amp; Payment Instructions
              </span>
              {hasConfiguredBank ? (
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5 font-mono text-[11px] flex flex-col gap-1">
                  <div>
                    <span className="opacity-60">Bank: </span>
                    <span className="font-semibold">{invoice.bankingDetails?.bankName}</span>
                  </div>
                  {invoice.bankingDetails?.accountHolder && (
                    <div>
                      <span className="opacity-60">Account Holder: </span>
                      <span className="font-semibold">{invoice.bankingDetails.accountHolder}</span>
                    </div>
                  )}
                  <div>
                    <span className="opacity-60">Account Number: </span>
                    <span className="font-semibold">{invoice.bankingDetails?.accountNumber}</span>
                  </div>
                  {invoice.bankingDetails?.branchCode && (
                    <div>
                      <span className="opacity-60">Branch Code: </span>
                      <span>{invoice.bankingDetails.branchCode}</span>
                    </div>
                  )}
                  <div>
                    <span className="opacity-60">Mandatory Reference: </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {invoice.bankingDetails?.paymentReference || invoice.invoiceNumber}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5 text-[11px] leading-relaxed">
                  Direct EFT banking details have not been published yet. Please pay online via Paystack or request EFT banking instructions from{' '}
                  <span className="font-mono font-semibold">{contactEmail}</span> quoting reference{' '}
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {invoice.bankingDetails?.paymentReference || invoice.invoiceNumber}
                  </span>.
                </div>
              )}
              <p className="text-[10px] opacity-60 mt-1">
                Please email proof of payment to <span className="font-mono font-semibold">{contactEmail}</span> for reconciliation.
              </p>
            </div>

            <div className="w-full sm:w-64 flex flex-col gap-2 text-xs">
              <div className="flex justify-between py-1 border-b border-inherit">
                <span className="opacity-70">Subtotal</span>
                <span className="font-mono font-medium">
                  R {subtotalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-inherit">
                <span className="opacity-70">VAT ({effectiveVatRatePercent}%)</span>
                <span className="font-mono font-medium">
                  R {vatRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b-2 border-inherit text-sm font-bold">
                <span>Total Due</span>
                <span className="font-mono">
                  R {totalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {paidRands > 0 && (
                <div className="flex justify-between py-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Payments Received</span>
                  <span className="font-mono">
                    - R {paidRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div className="flex justify-between py-2 rounded-lg px-2 bg-neutral-500/10 text-sm font-bold">
                <span>Balance Remaining</span>
                <span className="font-mono">
                  R {remainingRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Notes */}
          <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800 text-[10px] opacity-60 flex flex-col sm:flex-row justify-between gap-2">
            <span>{companyTitle} &bull; Invoicing &amp; Billing Engine</span>
            <span>Generated electronically &bull; Authorized Financial Record</span>
          </div>
        </div>
      </div>
    </div>
  );
}
