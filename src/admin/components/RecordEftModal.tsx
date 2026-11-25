import React, { useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { ClientInvoice, PaymentRecord } from '../../portal/types';
import { parseRandsToCentsStrict } from '@/shared/financialMath';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import {
  Modal,
  Button,
  Field,
  Input,
  Textarea,
  ErrorBanner,
  Card,
  cn,
} from '../../components/portal-ui';

interface RecordEftModalProps {
  invoice: ClientInvoice;
  onClose: () => void;
  onSuccess: (payment: PaymentRecord, updatedInvoice: ClientInvoice) => void;
}

export function RecordEftModal({ invoice, onClose, onSuccess }: RecordEftModalProps) {
  const { token, user } = usePortalAuth();

  const maxRemainingCents = invoice.remainingBalanceCents ?? Math.round(invoice.totalAmount * 100);
  const maxRemainingRands = maxRemainingCents / 100;

  const [paymentType, setPaymentType] = useState<'full' | 'partial'>('full');
  const [amountRandsInput, setAmountRandsInput] = useState<string>(maxRemainingRands.toFixed(2));
  const [bankReference, setBankReference] = useState('');
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('Direct EFT payment reconciled.');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedCustomCents = parseRandsToCentsStrict(amountRandsInput || '0');
  const parsedAmountCents = paymentType === 'full' ? maxRemainingCents : (parsedCustomCents ?? 0);
  const parsedAmountRands = parsedAmountCents / 100;
  const resultingBalanceCents = Math.max(0, maxRemainingCents - parsedAmountCents);
  const resultingBalanceRands = resultingBalanceCents / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedAmountCents <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }

    if (parsedAmountCents > maxRemainingCents) {
      setError(
        `Payment amount (R ${parsedAmountRands.toFixed(2)}) cannot exceed remaining balance (R ${maxRemainingRands.toFixed(2)}).`
      );
      return;
    }

    if (!bankReference.trim()) {
      setError('Bank statement transaction reference is required for audit reconciliation.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/portal/admin/invoices/${invoice.id}/payments/eft`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountCents: parsedAmountCents,
          bankReference: bankReference.trim(),
          receivedDate,
          notes: notes.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to record payment');
      }

      onSuccess(json.payment, json.invoice);
    } catch (err: any) {
      setError(err.message || 'Error reconciling payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      preventClose={isSubmitting}
      size="md"
      title="Record Manual EFT Payment"
      description={`Reconcile direct bank transfer for invoice #${invoice.invoiceNumber}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="record-eft-modal-form"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting}
            leftIcon={!isSubmitting ? <CheckCircle2 className="w-3.5 h-3.5" /> : undefined}
          >
            {isSubmitting ? 'Reconciling...' : 'Confirm & Issue Receipt'}
          </Button>
        </>
      }
    >
      <form id="record-eft-modal-form" onSubmit={handleSubmit} className="flex flex-col gap-5 text-xs">
        {error && <ErrorBanner message={error} />}

        {/* Invoice Summary */}
        <Card padding="sm" surface="subtle" className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[var(--portal-text-muted)]">Client</span>
            <span className="font-semibold text-[var(--portal-text)]">
              {invoice.clientBusiness}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-[var(--portal-text-muted)]">Total Invoice Amount</span>
            <span className="font-mono font-semibold tabular-nums text-[var(--portal-text)]">
              R{' '}
              {(invoice.totalAmountCents
                ? invoice.totalAmountCents / 100
                : invoice.totalAmount
              ).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex justify-between items-center text-amber-600 dark:text-amber-400 font-semibold border-t border-[var(--portal-border)] pt-2">
            <span>Outstanding Balance</span>
            <span className="font-mono text-sm tabular-nums">
              R {maxRemainingRands.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </Card>

        {/* Payment Type Selection */}
        <Field label="Reconciliation Type">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setPaymentType('full');
                setAmountRandsInput(maxRemainingRands.toFixed(2));
              }}
              className={cn(
                'p-3 rounded-lg border text-left flex flex-col gap-0.5 transition-colors cursor-pointer',
                paymentType === 'full'
                  ? 'border-[var(--portal-accent)] bg-[var(--portal-accent-soft)] text-[var(--portal-text)] font-semibold'
                  : 'border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)] hover:border-[var(--portal-border-strong)]'
              )}
            >
              <span>Full Settlement</span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-muted)]">
                R {maxRemainingRands.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPaymentType('partial')}
              className={cn(
                'p-3 rounded-lg border text-left flex flex-col gap-0.5 transition-colors cursor-pointer',
                paymentType === 'partial'
                  ? 'border-[var(--portal-accent)] bg-[var(--portal-accent-soft)] text-[var(--portal-text)] font-semibold'
                  : 'border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-secondary)] hover:border-[var(--portal-border-strong)]'
              )}
            >
              <span>Partial Payment</span>
              <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                Custom installment
              </span>
            </button>
          </div>
        </Field>

        {/* Payment Amount */}
        <Field label="Payment Amount (ZAR)" htmlFor="eft-amount" required>
          <Input
            id="eft-amount"
            type="number"
            step="0.01"
            min="0.01"
            max={maxRemainingRands}
            disabled={paymentType === 'full'}
            value={amountRandsInput}
            onChange={(e) => setAmountRandsInput(e.target.value)}
            required
            leftIcon={<span className="font-mono font-semibold text-xs">R</span>}
            className="font-mono tabular-nums"
          />
        </Field>

        {/* Balance Preview */}
        <div className="p-3 rounded-lg border border-dashed border-[var(--portal-border-strong)] bg-[var(--portal-surface-subtle)]/50 flex items-center justify-between text-xs font-mono tabular-nums">
          <div>
            <span className="text-[var(--portal-text-muted)] block text-[10px]">Previous Balance</span>
            <span className="font-semibold text-[var(--portal-text)]">
              R {maxRemainingRands.toFixed(2)}
            </span>
          </div>
          <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)]" />
          <div>
            <span className="text-[var(--portal-text-muted)] block text-[10px]">Settlement</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              - R {parsedAmountRands.toFixed(2)}
            </span>
          </div>
          <ArrowRight className="w-4 h-4 text-[var(--portal-text-muted)]" />
          <div>
            <span className="text-[var(--portal-text-muted)] block text-[10px]">New Balance</span>
            <span className="font-bold text-amber-600 dark:text-amber-400">
              R {resultingBalanceRands.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Bank Reference */}
        <Field
          label="Bank Statement Reference"
          htmlFor="eft-bank-ref"
          required
          hint="Transaction identifier appearing on the AVIO CLOUD bank statement for reconciliation audit."
        >
          <Input
            id="eft-bank-ref"
            type="text"
            placeholder="e.g. EFT-202611-001"
            value={bankReference}
            onChange={(e) => setBankReference(e.target.value)}
            required
            className="font-mono"
          />
        </Field>

        {/* Date & Recorded By */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Payment Date" htmlFor="eft-received-date" required>
            <Input
              id="eft-received-date"
              type="date"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              required
            />
          </Field>

          <Field label="Recorded By" htmlFor="eft-recorded-by">
            <Input
              id="eft-recorded-by"
              type="text"
              disabled
              value={user?.fullName || 'AVIO CLOUD Finance'}
            />
          </Field>
        </div>

        <Field label="Reconciliation Notes" htmlFor="eft-notes">
          <Textarea
            id="eft-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
