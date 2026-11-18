import React from 'react';
import { PaymentRecord, ClientInvoice, ClientRecord } from '../../portal/types';
import { X, Printer, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/portal-ui';

interface PrintableReceiptModalProps {
  payment: PaymentRecord;
  invoice?: ClientInvoice | null;
  client?: ClientRecord | null;
  onClose: () => void;
}

export function PrintableReceiptModal({
  payment,
  invoice,
  client,
  onClose,
}: PrintableReceiptModalProps) {
  const handlePrint = () => {
    window.print();
  };

  const amountRands = payment.amountCents / 100;
  const prevBalRands = payment.previousBalanceCents / 100;
  const newBalRands = payment.newBalanceCents / 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Official Payment Receipt"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xl overflow-hidden my-auto flex flex-col max-h-[92vh]"
      >
        {/* Top Control Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-mono uppercase tracking-wider font-semibold text-[var(--portal-text)]">
              Official Payment Receipt
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={handlePrint}
            >
              Print Receipt
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="p-1.5 rounded-lg text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Printable Body */}
        <div className="p-6 sm:p-8 flex flex-col gap-6 overflow-y-auto bg-[var(--portal-surface)]">
          {/* Header */}
          <div className="flex justify-between items-start border-b pb-6 border-[var(--portal-border)]">
            <div>
              <span className="text-lg font-bold tracking-tight text-[var(--portal-text)]">
                {invoice?.taxSnapshot?.companyName || 'AVIO CLOUD'}
              </span>
              <p className="text-[11px] text-[var(--portal-text-secondary)]">
                Payment Confirmation &amp; Reconciliation
              </p>
              {(invoice?.taxSnapshot?.vatEnabled && invoice?.taxSnapshot?.vatRegistrationNumber) ||
              invoice?.taxSnapshot?.companyRegistrationNumber ? (
                <p className="text-[10px] font-mono text-[var(--portal-text-muted)] mt-1">
                  {[
                    invoice?.taxSnapshot?.vatEnabled &&
                    invoice?.taxSnapshot?.vatRegistrationNumber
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
                <p className="text-[10px] font-mono text-[var(--portal-text-muted)] mt-1">
                  {invoice?.taxSnapshot?.supportEmail || 'hello@aviocloud.space'} &bull;{' '}
                  {invoice?.taxSnapshot?.supportPhone || '0692410916'}
                </p>
              )}
            </div>
            <div className="text-right">
              <span className="text-xs font-mono uppercase font-bold text-emerald-600 dark:text-emerald-400 block">
                {payment.receiptNumber}
              </span>
              <span className="text-[11px] font-mono text-[var(--portal-text-muted)] block mt-0.5">
                {new Date(payment.recordedAt).toLocaleDateString('en-ZA', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>

          {/* Amount Box */}
          <div className="p-5 rounded-xl border border-emerald-500/25 bg-emerald-500/8 flex flex-col items-center justify-center text-center">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
              Amount Received
            </span>
            <span className="text-3xl font-bold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              R{' '}
              {amountRands.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 mt-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Settlement Verified &amp; Reconciled</span>
            </div>
          </div>

          {/* Details Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70">
              <span className="text-[10px] uppercase text-[var(--portal-text-muted)] block">
                Received From
              </span>
              <span className="font-bold text-sm block mt-0.5 text-[var(--portal-text)]">
                {payment.clientBusiness}
              </span>
              {client?.email && (
                <span className="text-[var(--portal-text-secondary)] text-[11px]">
                  {client.email}
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70">
              <span className="text-[10px] uppercase text-[var(--portal-text-muted)] block">
                Applied To Invoice
              </span>
              <span className="font-bold text-sm block mt-0.5 text-[var(--portal-text)]">
                {payment.invoiceNumber}
              </span>
              <span className="text-[var(--portal-text-secondary)] text-[11px]">
                Method: {payment.paymentMethod}
              </span>
            </div>
          </div>

          {/* Verification Table */}
          <div className="rounded-xl border border-[var(--portal-border)] overflow-hidden text-xs">
            <table className="w-full text-left">
              <tbody className="divide-y divide-[var(--portal-border)]">
                <tr>
                  <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                    Payment Method
                  </td>
                  <td className="py-2.5 px-4 font-semibold">{payment.paymentMethod}</td>
                </tr>
                {payment.bankReference && (
                  <tr>
                    <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                      Bank Statement Reference
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{payment.bankReference}</td>
                  </tr>
                )}
                {payment.allocatedVatCents !== undefined && payment.allocatedVatCents !== null && (
                  <tr>
                    <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                      Allocated VAT Included
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold tabular-nums">
                      R{' '}
                      {(payment.allocatedVatCents / 100).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                )}
                {payment.gatewayTransactionId && (
                  <tr>
                    <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                      Gateway Transaction ID
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold">
                      {payment.gatewayTransactionId}
                    </td>
                  </tr>
                )}
                <tr>
                  <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                    Previous Invoice Balance
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">
                    R{' '}
                    {prevBalRands.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                    Remaining Invoice Balance
                  </td>
                  <td className="py-2.5 px-4 font-mono font-bold tabular-nums">
                    R{' '}
                    {newBalRands.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                    Reconciled By
                  </td>
                  <td className="py-2.5 px-4">{payment.recordedBy}</td>
                </tr>
                {payment.notes && (
                  <tr>
                    <td className="py-2.5 px-4 text-[var(--portal-text-muted)] font-mono text-[11px]">
                      Notes
                    </td>
                    <td className="py-2.5 px-4 text-[var(--portal-text-secondary)]">
                      {payment.notes}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Security & Audit Footer */}
          <div className="pt-4 border-t border-[var(--portal-border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-[10px] text-[var(--portal-text-muted)]">
            <span>Transaction ID: {payment.id}</span>
            <span>AVIO CLOUD Automated Accounting Ledger</span>
          </div>
        </div>
      </div>
    </div>
  );
}
