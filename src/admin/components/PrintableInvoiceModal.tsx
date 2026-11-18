import React from 'react';
import { ClientInvoice } from '../../portal/types';
import { X, Printer } from 'lucide-react';
import { Badge, Button } from '../../components/portal-ui';

interface PrintableInvoiceModalProps {
  invoice: ClientInvoice;
  onClose: () => void;
  onRecordPayment?: (invoice: ClientInvoice) => void;
}

export function PrintableInvoiceModal({
  invoice,
  onClose,
  onRecordPayment,
}: PrintableInvoiceModalProps) {
  const handlePrint = () => {
    window.print();
  };

  const isPaid = invoice.status === 'Paid';
  const isPartiallyPaid = invoice.status === 'Partially Paid';
  const isRefundedOrSuperseded =
    invoice.status === 'Refunded' || invoice.status === 'Superseded';
  const remainingRands =
    invoice.status === 'Paid'
      ? 0
      : (invoice.remainingBalanceCents ?? invoice.totalAmountCents ?? Math.round(invoice.totalAmount * 100)) / 100;
  const paidRands =
    (invoice.amountPaidCents ?? (isPaid ? Math.round(invoice.totalAmount * 100) : 0)) / 100;
  const totalRands = (invoice.totalAmountCents ?? Math.round(invoice.totalAmount * 100)) / 100;
  const subtotalRands = (invoice.subtotalCents ?? Math.round(invoice.subtotal * 100)) / 100;
  const vatRands = (invoice.vatAmountCents ?? Math.round(invoice.vatAmount * 100)) / 100;
  const effectiveVatRatePercent = invoice.vatRatePercent ?? 0;

  const snap = invoice.taxSnapshot || null;
  const companyTitle = snap?.companyName || 'AVIO CLOUD';
  const legalParts = [
    snap?.legalEntityName,
    snap?.companyRegistrationNumber ? `Reg: ${snap.companyRegistrationNumber}` : null,
    snap?.vatEnabled && snap?.vatRegistrationNumber
      ? `VAT: ${snap.vatRegistrationNumber}`
      : null,
  ].filter(Boolean);
  const contactEmail = snap?.billingEmail || snap?.supportEmail || 'hello@aviocloud.space';
  const contactPhone = snap?.supportPhone || '0692410916';
  const hasConfiguredBank = Boolean(
    invoice.bankingDetails?.bankName && invoice.bankingDetails?.accountNumber
  );
  const isTaxInvoice = Boolean(
    invoice.vatEnabled || (snap?.vatEnabled && effectiveVatRatePercent > 0)
  );

  const statusTone = isPaid
    ? 'success'
    : isPartiallyPaid
    ? 'info'
    : isRefundedOrSuperseded
    ? 'neutral'
    : 'warning';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isTaxInvoice ? 'Tax Invoice Preview' : 'Invoice Preview'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xl overflow-hidden my-auto flex flex-col max-h-[92vh]"
      >
        {/* Top Control Bar (Hidden during print) */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold text-[var(--portal-text-secondary)]">
              {isTaxInvoice ? 'Tax Invoice Preview' : 'Invoice Preview'}
            </span>
            <Badge tone={statusTone} size="sm">
              {invoice.status}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            {onRecordPayment &&
              remainingRands > 0 &&
              invoice.status !== 'Paid' &&
              invoice.status !== 'Void' &&
              invoice.status !== 'Refunded' &&
              invoice.status !== 'Superseded' &&
              !invoice.supersededByInvoiceId && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onRecordPayment(invoice);
                  }}
                >
                  Record EFT Payment
                </Button>
              )}
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Printer className="w-3.5 h-3.5" />}
              onClick={handlePrint}
            >
              Print / PDF
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-1.5 rounded-lg text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-hover)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Invoice Printable Body */}
        <div
          id="printable-invoice"
          className="p-6 sm:p-10 flex flex-col gap-8 overflow-y-auto bg-[var(--portal-surface)]"
        >
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b pb-8 border-[var(--portal-border)]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-[var(--portal-text)]">
                  {companyTitle}
                </span>
              </div>
              <p className="text-xs text-[var(--portal-text-secondary)] mt-1 max-w-xs leading-relaxed">
                Cloud Architecture, Web Development &amp; Managed Infrastructure
              </p>
              {legalParts.length > 0 && (
                <p className="text-[11px] font-mono text-[var(--portal-text-muted)] mt-2">
                  {legalParts.join(' • ')}
                </p>
              )}
              {snap?.physicalAddress && (
                <p className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                  {snap.physicalAddress}
                </p>
              )}
              <p className="text-[11px] font-mono text-[var(--portal-text-muted)] mt-1">
                {contactEmail} &bull; {contactPhone}
                {snap?.websiteUrl ? ` • ${snap.websiteUrl.replace(/^https?:\/\//, '')}` : ''}
              </p>
            </div>

            <div className="sm:text-right flex flex-col sm:items-end">
              <span className="text-2xl font-bold tracking-tight text-[var(--portal-text)]">
                {isTaxInvoice ? 'TAX INVOICE' : 'INVOICE'}
              </span>
              <span className="text-sm font-mono font-bold mt-1 text-emerald-600 dark:text-emerald-400">
                {invoice.invoiceNumber}
              </span>
              <div className="mt-3 text-xs flex flex-col gap-0.5 text-[var(--portal-text-secondary)] font-mono">
                <div>
                  <span className="text-[var(--portal-text-muted)]">Issue Date: </span>
                  <span className="font-semibold text-[var(--portal-text)]">
                    {invoice.issueDate}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)]">Due Date: </span>
                  <span className="font-semibold text-[var(--portal-text)]">{invoice.dueDate}</span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)]">Terms: </span>
                  <span>{invoice.paymentTerms || 'Due on Receipt'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Billed To Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="p-4 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70">
              <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[var(--portal-text-muted)]">
                Billed To
              </span>
              <p className="text-sm font-bold mt-1 text-[var(--portal-text)]">
                {invoice.clientBusiness}
              </p>
              <p className="text-[var(--portal-text-secondary)] mt-0.5">
                Attn: {invoice.clientContact || 'Finance Department'}
              </p>
              <p className="text-[var(--portal-text-secondary)] font-mono mt-0.5">
                {invoice.recipientEmail}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 flex flex-col justify-between">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[var(--portal-text-muted)]">
                  Account Status
                </span>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs text-[var(--portal-text-secondary)]">
                    Remaining Balance:
                  </span>
                  <span
                    className={`text-base font-bold font-mono tabular-nums ${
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
              {paidRands > 0 && (
                <div className="text-[11px] font-mono text-[var(--portal-text-secondary)] mt-2 flex justify-between border-t pt-2 border-[var(--portal-border)] tabular-nums">
                  <span>Settled to date:</span>
                  <span>
                    R{' '}
                    {paidRands.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Items Table */}
          <div className="rounded-xl border border-[var(--portal-border)] overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-[10px] uppercase text-[var(--portal-text-muted)]">
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-center w-20">Qty</th>
                  <th className="py-3 px-4 text-right w-32">Unit Price</th>
                  <th className="py-3 px-4 text-right w-32">Total (ZAR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--portal-border)]">
                {invoice.items && invoice.items.length > 0 ? (
                  invoice.items.map((it, idx) => {
                    const unitP =
                      (it.unitPriceCents ?? Math.round((it.unitPrice || 0) * 100)) / 100;
                    const totP = (it.totalCents ?? Math.round((it.total || 0) * 100)) / 100;
                    return (
                      <tr key={it.id || idx}>
                        <td className="py-3 px-4 font-medium text-[var(--portal-text)]">
                          {it.description}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums">
                          {it.quantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          R{' '}
                          {unitP.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          R{' '}
                          {totP.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-4 text-center text-[var(--portal-text-muted)]"
                    >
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
              <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[var(--portal-text-muted)]">
                Banking &amp; Payment Instructions
              </span>
              {hasConfiguredBank ? (
                <div className="p-3.5 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 font-mono text-[11px] flex flex-col gap-1">
                  <div>
                    <span className="text-[var(--portal-text-muted)]">Bank: </span>
                    <span className="font-semibold text-[var(--portal-text)]">
                      {invoice.bankingDetails?.bankName}
                    </span>
                  </div>
                  {invoice.bankingDetails?.accountHolder && (
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Account Holder: </span>
                      <span className="font-semibold text-[var(--portal-text)]">
                        {invoice.bankingDetails.accountHolder}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-[var(--portal-text-muted)]">Account Number: </span>
                    <span className="font-semibold text-[var(--portal-text)]">
                      {invoice.bankingDetails?.accountNumber}
                    </span>
                  </div>
                  {invoice.bankingDetails?.branchCode && (
                    <div>
                      <span className="text-[var(--portal-text-muted)]">Branch Code: </span>
                      <span>{invoice.bankingDetails.branchCode}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-[var(--portal-text-muted)]">Mandatory Reference: </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {invoice.bankingDetails?.paymentReference || invoice.invoiceNumber}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/70 text-[11px] leading-relaxed text-[var(--portal-text-secondary)]">
                  Direct EFT banking details have not been published yet. Please pay online via
                  Paystack or request EFT banking instructions from{' '}
                  <span className="font-mono font-semibold text-[var(--portal-text)]">
                    {contactEmail}
                  </span>{' '}
                  quoting reference{' '}
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {invoice.bankingDetails?.paymentReference || invoice.invoiceNumber}
                  </span>
                  .
                </div>
              )}
              <p className="text-[10px] text-[var(--portal-text-muted)] mt-1">
                Please email proof of payment to{' '}
                <span className="font-mono font-semibold text-[var(--portal-text)]">
                  {contactEmail}
                </span>{' '}
                for reconciliation.
              </p>
            </div>

            <div className="w-full sm:w-64 flex flex-col gap-2 text-xs tabular-nums">
              <div className="flex justify-between py-1 border-b border-[var(--portal-border)]">
                <span className="text-[var(--portal-text-secondary)]">Subtotal</span>
                <span className="font-mono font-medium">
                  R{' '}
                  {subtotalRands.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--portal-border)]">
                <span className="text-[var(--portal-text-secondary)]">
                  VAT ({effectiveVatRatePercent}%)
                </span>
                <span className="font-mono font-medium">
                  R{' '}
                  {vatRands.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b-2 border-[var(--portal-border-strong)] text-sm font-bold">
                <span>Total Due</span>
                <span className="font-mono">
                  R{' '}
                  {totalRands.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>

              {paidRands > 0 && (
                <div className="flex justify-between py-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Payments Received</span>
                  <span className="font-mono">
                    - R{' '}
                    {paidRands.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              )}

              <div className="flex justify-between py-2 rounded-lg px-2.5 bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] text-sm font-bold">
                <span>Balance Remaining</span>
                <span className="font-mono">
                  R{' '}
                  {remainingRands.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Notes */}
          <div className="pt-6 border-t border-[var(--portal-border)] text-[10px] text-[var(--portal-text-muted)] flex flex-col sm:flex-row justify-between gap-2">
            <span>{companyTitle} &bull; Invoicing &amp; Billing Engine</span>
            <span>Generated electronically &bull; Authorized Financial Record</span>
          </div>
        </div>
      </div>
    </div>
  );
}
