import React, { useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientInvoice, PaymentRecord } from '../../portal/types';
import { parseRandsToCentsStrict } from '@/shared/financialMath';
import { X, CheckCircle2, AlertCircle, Loader2, ArrowRight } from 'lucide-react';

interface RecordEftModalProps {
  invoice: ClientInvoice;
  onClose: () => void;
  onSuccess: (payment: PaymentRecord, updatedInvoice: ClientInvoice) => void;
}

export function RecordEftModal({ invoice, onClose, onSuccess }: RecordEftModalProps) {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${
          isDark ? 'bg-[#18181B] border-[#27272A] text-[#FAFAFA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
          }`}
        >
          <div>
            <h3 className="text-sm font-bold">Record Manual EFT Payment</h3>
            <p className="text-[11px] opacity-70 mt-0.5">
              Reconcile direct bank transfer for invoice #{invoice.invoiceNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-neutral-500/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Invoice Summary Box */}
          <div className="p-4 rounded-xl border border-inherit bg-neutral-500/5 flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <span className="opacity-70">Client:</span>
              <span className="font-bold">{invoice.clientBusiness}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="opacity-70">Total Invoice Amount:</span>
              <span className="font-mono font-semibold">
                R {(invoice.totalAmountCents ? invoice.totalAmountCents / 100 : invoice.totalAmount).toLocaleString(
                  undefined,
                  { minimumFractionDigits: 2 }
                )}
              </span>
            </div>
            <div className="flex justify-between items-center text-amber-600 dark:text-amber-400 font-bold border-t border-inherit pt-2">
              <span>Outstanding Balance:</span>
              <span className="font-mono text-sm">
                R {maxRemainingRands.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Payment Type Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
              Reconciliation Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPaymentType('full');
                  setAmountRandsInput(maxRemainingRands.toString());
                }}
                className={`p-3 rounded-xl border text-left flex flex-col transition-all ${
                  paymentType === 'full'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'border-inherit bg-neutral-500/5 opacity-70 hover:opacity-100'
                }`}
              >
                <span>Full Settlement</span>
                <span className="text-[11px] font-mono mt-0.5 opacity-80">
                  R {maxRemainingRands.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentType('partial')}
                className={`p-3 rounded-xl border text-left flex flex-col transition-all ${
                  paymentType === 'partial'
                    ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-inherit bg-neutral-500/5 opacity-70 hover:opacity-100'
                }`}
              >
                <span>Partial Payment</span>
                <span className="text-[11px] font-mono mt-0.5 opacity-80">Custom installment</span>
              </button>
            </div>
          </div>

          {/* Payment Amount Input */}
          <div className="flex flex-col gap-1.5">
            <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
              Payment Amount (ZAR)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono font-bold opacity-60">R</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={maxRemainingRands}
                disabled={paymentType === 'full'}
                value={amountRandsInput}
                onChange={(e) => setAmountRandsInput(e.target.value)}
                required
                className={`w-full pl-8 pr-3 py-2.5 rounded-xl border font-mono text-sm focus:outline-hidden transition-colors ${
                  isDark
                    ? 'bg-[#141416] border-[#27272A] focus:border-emerald-500'
                    : 'bg-[#F8F9FA] border-[#E4E4E7] focus:border-emerald-600'
                } ${paymentType === 'full' ? 'opacity-80 cursor-not-allowed' : ''}`}
              />
            </div>
          </div>

          {/* Balance Preview Indicator */}
          <div className="p-3 rounded-xl border border-dashed border-inherit flex items-center justify-between text-xs font-mono">
            <div>
              <span className="opacity-60 block text-[10px]">Previous Balance</span>
              <span className="font-semibold">R {maxRemainingRands.toFixed(2)}</span>
            </div>
            <ArrowRight className="w-4 h-4 opacity-40" />
            <div>
              <span className="opacity-60 block text-[10px]">Settlement</span>
              <span className="font-semibold text-emerald-500">- R {parsedAmountRands.toFixed(2)}</span>
            </div>
            <ArrowRight className="w-4 h-4 opacity-40" />
            <div>
              <span className="opacity-60 block text-[10px]">New Balance</span>
              <span className="font-bold text-amber-500">R {resultingBalanceRands.toFixed(2)}</span>
            </div>
          </div>

          {/* Bank Reference */}
          <div className="flex flex-col gap-1.5">
            <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
              Bank Statement Reference <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. EFT-202611-001"
              value={bankReference}
              onChange={(e) => setBankReference(e.target.value)}
              required
              className={`w-full px-3 py-2.5 rounded-xl border font-mono text-xs focus:outline-hidden transition-colors ${
                isDark
                  ? 'bg-[#141416] border-[#27272A] focus:border-emerald-500'
                  : 'bg-[#F8F9FA] border-[#E4E4E7] focus:border-emerald-600'
              }`}
            />
            <span className="text-[10px] opacity-60">
              Transaction identifier appearing on the AVIO CLOUD bank statement for reconciliation audit.
            </span>
          </div>

          {/* Date & Notes Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Payment Date
              </label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                required
                className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Recorded By
              </label>
              <input
                type="text"
                disabled
                value={user?.fullName || 'AVIO CLOUD Finance'}
                className="w-full px-3 py-2 rounded-xl border text-xs opacity-60 cursor-not-allowed bg-inherit border-inherit"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
              Reconciliation Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`w-full p-3 rounded-xl border text-xs focus:outline-hidden ${
                isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
              }`}
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-inherit flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-inherit font-semibold hover:bg-neutral-500/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Reconciling...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Confirm & Issue Receipt</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
