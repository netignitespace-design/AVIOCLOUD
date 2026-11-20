import React from 'react';
import { CheckCircle2, Clock, ArrowRight, Mail, MessageSquare } from 'lucide-react';
import { formatZar } from './pricing';

export type ConfirmationMode = 'paid_verified' | 'eft_pending' | 'proposal_submitted';

interface OnboardingConfirmationViewProps {
  mode: ConfirmationMode;
  packageName: string;
  customerEmail: string;
  invoiceNumber?: string | null;
  receiptNumber?: string | null;
  totalCents?: number;
  vatRate?: number;
  invitationUrl?: string | null;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
  onSecondaryAction?: () => void;
  secondaryActionLabel?: string;
}

export function OnboardingConfirmationView({
  mode,
  packageName,
  customerEmail,
  invoiceNumber,
  receiptNumber,
  totalCents = 0,
  vatRate = 0,
  invitationUrl,
  onPrimaryAction,
  primaryActionLabel,
  onSecondaryAction,
  secondaryActionLabel = 'Return to Home',
}: OnboardingConfirmationViewProps) {
  const isPaid = mode === 'paid_verified';
  const isEft = mode === 'eft_pending';
  const isProposal = mode === 'proposal_submitted';

  const statusEyebrow = isProposal
    ? 'SCOPING REQUEST RECEIVED'
    : isPaid
      ? 'PAYMENT VERIFIED · SERVICE ACTIVE'
      : 'INVOICE ISSUED · AWAITING EFT SETTLEMENT';

  const title = isProposal
    ? 'We have received your request.'
    : isPaid
      ? 'Welcome to AVIO CLOUD. Your service is active.'
      : 'Order reserved. Complete EFT transfer to activate.';

  const subtitle = isProposal
    ? `Our team will review your requirements and contact you at ${customerEmail} within 1 business day.`
    : isPaid
      ? `Your payment has been verified and ${packageName} is now queued for provisioning. A receipt has been dispatched to ${customerEmail}.`
      : `Your invoice has been issued to ${customerEmail}. Your service activates automatically as soon as your EFT payment is verified by our billing desk.`;

  const resolvedPrimaryLabel =
    primaryActionLabel ||
    (isPaid
      ? invitationUrl
        ? 'Set Up Your Client Portal Password'
        : 'Open Client Portal'
      : isEft
        ? 'View Billing & Portal Login'
        : 'Explore Managed Hosting');

  return (
    <div className="checkout-surface-card rounded-3xl p-6 sm:p-10 max-w-2xl mx-auto text-left space-y-6 animate-step-enter">
      {/* Header Status */}
      <div className="flex items-start gap-4">
        <div
          className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
            isPaid || isProposal
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
              : 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
          }`}
        >
          {isEft ? (
            <Clock className="w-6 h-6" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          )}
        </div>

        <div>
          <span
            className={`text-[11px] font-mono font-semibold uppercase tracking-wider block ${
              isPaid || isProposal
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {statusEyebrow}
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] mt-1">
            {title}
          </h2>
          <p className="text-xs sm:text-sm text-[#526984] dark:text-[#AAB7C7] leading-relaxed mt-1.5">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Transaction / Invoice Summary */}
      {!isProposal && (
        <dl className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#F9FAFC] dark:bg-[#0C1421] p-4 sm:p-5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
            <dt className="text-[#526984] dark:text-[#AAB7C7]">Invoice Reference</dt>
            <dd className="font-mono font-bold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
              {invoiceNumber || 'Issued'}
            </dd>
          </div>

          {isPaid && receiptNumber && (
            <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
              <dt className="text-[#526984] dark:text-[#AAB7C7]">Payment Receipt</dt>
              <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {receiptNumber}
              </dd>
            </div>
          )}

          <div className="flex items-center justify-between pb-2.5 border-b border-[#DCE3EB] dark:border-[#526984]/30">
            <dt className="text-[#526984] dark:text-[#AAB7C7]">Selected Service</dt>
            <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8]">{packageName}</dd>
          </div>

          <div className="flex items-center justify-between">
            <dt className="text-[#526984] dark:text-[#AAB7C7]">
              {isPaid ? 'Amount Paid' : 'Amount Due'}{' '}
              ({vatRate > 0 ? `incl. ${vatRate}% VAT` : '0% VAT'})
            </dt>
            <dd className="font-mono font-bold text-sm text-[#172438] dark:text-[#F1F4F8] tabular-nums">
              {formatZar(totalCents)}
            </dd>
          </div>
        </dl>
      )}

      {/* Next Steps */}
      <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#FFFFFF] dark:bg-[#172438]/60 p-4 sm:p-5 space-y-2.5 text-xs">
        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] block">
          What happens next
        </span>
        {isProposal ? (
          <ol className="list-decimal pl-4 space-y-1.5 text-[#526984] dark:text-[#AAB7C7]">
            <li>Our engineering lead reviews your brief and infrastructure goals.</li>
            <li>We contact you within 1 business day to clarify any scope questions.</li>
            <li>You receive a clear written proposal and onboarding timeline before billing starts.</li>
          </ol>
        ) : isPaid ? (
          <ol className="list-decimal pl-4 space-y-1.5 text-[#526984] dark:text-[#AAB7C7]">
            <li>
              {invitationUrl
                ? 'Use the button below to set your password and enter your Client Portal right away.'
                : 'Sign in to your Client Portal using your account email to track provisioning and view receipts.'}
            </li>
            <li>Our technical operations team initiates environment provisioning within 1 business day.</li>
            <li>Your tax invoice and payment receipt are archived in Billing &amp; Documents.</li>
          </ol>
        ) : (
          <ol className="list-decimal pl-4 space-y-1.5 text-[#526984] dark:text-[#AAB7C7]">
            <li>
              Send your EFT transfer referencing <strong>{invoiceNumber || 'your invoice number'}</strong> and forward proof of payment to{' '}
              <span className="font-mono">hello@aviocloud.space</span>.
            </li>
            <li>Once reconciled, your service and Client Portal invitation are activated automatically.</li>
            <li>Need to switch to instant card settlement instead? You can resume checkout from your invoice email.</li>
          </ol>
        )}
      </div>

      {/* Verified Support Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#526984] dark:text-[#AAB7C7]">
        <span>Questions? Reach our team directly:</span>
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
          <a
            href="mailto:hello@aviocloud.space"
            className="inline-flex items-center gap-1.5 text-[#172438] dark:text-[#F1F4F8] hover:text-[#FF5A1F] transition-colors"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            <span>hello@aviocloud.space</span>
          </a>
          <a
            href="https://wa.me/27692410916"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[#172438] dark:text-[#F1F4F8] hover:text-[#FF5A1F] transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>0692410916</span>
          </a>
        </div>
      </div>

      {/* Actions */}
      {(onPrimaryAction || onSecondaryAction) && (
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2 border-t border-[#DCE3EB] dark:border-[#526984]/30">
          {onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="btn-mirage-primary w-full sm:flex-1 min-h-[46px] text-xs uppercase tracking-wider gap-2"
            >
              <span>{resolvedPrimaryLabel}</span>
              <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
            </button>
          )}
          {onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="btn-mirage-secondary w-full sm:w-auto min-h-[46px] text-xs uppercase tracking-wider px-6"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
