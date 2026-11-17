import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { PaymentRecord, ClientInvoice, ClientRecord } from '../../portal/types';
import { X, Printer, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface PrintableReceiptModalProps {
  payment: PaymentRecord;
  invoice?: ClientInvoice | null;
  client?: ClientRecord | null;
  onClose: () => void;
}

export function PrintableReceiptModal({ payment, invoice, client, onClose }: PrintableReceiptModalProps) {
  const { isDark } = useTheme();

  const handlePrint = () => {
    window.print();
  };

  const amountRands = payment.amountCents / 100;
  const prevBalRands = typeof payment.previousBalanceCents === 'number' ? payment.previousBalanceCents / 100 : null;
  const newBalRands = typeof payment.newBalanceCents === 'number' ? payment.newBalanceCents / 100 : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${
          isDark ? 'bg-[#18181B] border-[#27272A] text-[#FAFAFA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
        }`}
      >
        {/* Top Control Bar */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between print:hidden ${
            isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-mono uppercase tracking-wider font-semibold">
              Official Payment Receipt
            </span>
          </div>

          <div className="flex items-center gap-2">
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
              <span>Print Receipt</span>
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

        {/* Receipt Printable Body */}
        <div className="p-6 sm:p-8 flex flex-col gap-6 bg-inherit">
          {/* Header */}
          <div className="flex justify-between items-start border-b pb-6 border-neutral-200 dark:border-neutral-800">
            <div>
              <span className="text-lg font-bold tracking-tight">
                {invoice?.taxSnapshot?.companyName || 'AVIO CLOUD'}
              </span>
              <p className="text-[11px] opacity-70">Payment Confirmation &amp; Reconciliation</p>
              {(invoice?.taxSnapshot?.vatEnabled && invoice?.taxSnapshot?.vatRegistrationNumber) ||
              invoice?.taxSnapshot?.companyRegistrationNumber ? (
                <p className="text-[10px] font-mono opacity-50 mt-1">
                  {[
                    invoice?.taxSnapshot?.vatEnabled && invoice?.taxSnapshot?.vatRegistrationNumber
                      ? `VAT Reg: ${invoice.taxSnapshot.vatRegistrationNumber}`
                      : null,
                    invoice?.taxSnapshot?.companyRegistrationNumber
                      ? `Reg: ${invoice.taxSnapshot.companyRegistrationNumber}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              ) : (
                <p className="text-[10px] font-mono opacity-50 mt-1">
                  {invoice?.taxSnapshot?.supportEmail || 'hello@aviocloud.space'} &bull;{' '}
                  {invoice?.taxSnapshot?.supportPhone || '0692410916'}
                </p>
              )}
            </div>
            <div className="text-right">
              <span className="text-xs font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400 block">
                {payment.receiptNumber}
              </span>
              <span className="text-[11px] font-mono opacity-70 block mt-0.5">
                {new Date(payment.recordedAt).toLocaleDateString('en-ZA', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>

          {/* Amount Box */}
          <div className="p-5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
              Amount Received
            </span>
            <span className="text-3xl font-bold font-mono mt-1 text-emerald-600 dark:text-emerald-400">
              R {amountRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 mt-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Settlement Verified & Reconciled</span>
            </div>
          </div>

          {/* Details Breakdown */}
          <div className="grid grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5">
              <span className="text-[10px] uppercase opacity-60 block">Received From</span>
              <span className="font-bold text-sm block mt-0.5">{payment.clientBusiness}</span>
              {client?.email && <span className="opacity-70 text-[11px]">{client.email}</span>}
            </div>

            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-500/5">
              <span className="text-[10px] uppercase opacity-60 block">Applied To Invoice</span>
              <span className="font-bold text-sm block mt-0.5">{payment.invoiceNumber}</span>
              <span className="opacity-70 text-[11px]">Method: {payment.paymentMethod}</span>
            </div>
          </div>

          {/* Verification Table */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden text-xs">
            <table className="w-full text-left">
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                <tr>
                  <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Payment Method</td>
                  <td className="py-2.5 px-4 font-semibold">{payment.paymentMethod}</td>
                </tr>
                {payment.bankReference && (
                  <tr>
                    <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Bank Statement Reference</td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{payment.bankReference}</td>
                  </tr>
                )}
                {payment.allocatedVatCents !== undefined && payment.allocatedVatCents !== null && (
                  <tr>
                    <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Allocated VAT Included</td>
                    <td className="py-2.5 px-4 font-mono font-semibold">
                      R {(payment.allocatedVatCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                )}
                {payment.gatewayTransactionId && (
                  <tr>
                    <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Gateway Transaction ID</td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{payment.gatewayTransactionId}</td>
                  </tr>
                )}
                <tr>
                  <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Previous Invoice Balance</td>
                  <td className="py-2.5 px-4 font-mono">
                    {prevBalRands === null ? 'Not recorded' : `R ${prevBalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Remaining Invoice Balance</td>
                  <td className="py-2.5 px-4 font-mono font-bold">
                    {newBalRands === null ? 'Not recorded' : `R ${newBalRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Reconciled By</td>
                  <td className="py-2.5 px-4">{payment.recordedBy}</td>
                </tr>
                {payment.notes && (
                  <tr>
                    <td className="py-2.5 px-4 opacity-60 font-mono text-[11px]">Notes</td>
                    <td className="py-2.5 px-4 opacity-80">{payment.notes}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Security & Audit Footer */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex justify-between items-center text-[10px] opacity-60">
            <span>Transaction ID: {payment.id}</span>
            <span>AVIO CLOUD Automated Accounting Ledger</span>
          </div>
        </div>
      </div>
    </div>
  );
}
