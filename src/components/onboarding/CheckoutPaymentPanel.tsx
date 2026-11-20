import React from 'react';
import {
  CreditCard,
  Building2,
  Lock,
  Loader2,
  CheckCircle2,
  Copy,
  RefreshCw,
} from 'lucide-react';
import { formatZar } from './pricing';

export type PaymentUiState =
  | 'idle'
  | 'authorizing'
  | 'verifying'
  | 'cancelled'
  | 'failed';

export interface BankingDetailsInfo {
  bankName?: string;
  accountHolder?: string;
  accountNumber?: string;
  branchCode?: string;
}

interface CheckoutPaymentPanelProps {
  paymentMethod: 'card' | 'eft';
  onChangePaymentMethod: (method: 'card' | 'eft') => void;
  totalCents: number;
  invoiceNumber?: string | null;
  customerEmail: string;
  paymentState: PaymentUiState;
  gatewayEnv: 'test' | 'live';
  bankingDetails?: BankingDetailsInfo | null;
  copiedBankRef: boolean;
  onCopyBankRef: () => void;
  onPayWithCard: () => void;
  onCheckStatusManual?: () => void;
  onConfirmEftOrder: () => void;
  onSimulateTestCard?: () => void;
  onRequestCustomQuote?: () => void;
  canCheckStatus?: boolean;
  isBusy?: boolean;
}

export function CheckoutPaymentPanel({
  paymentMethod,
  onChangePaymentMethod,
  totalCents,
  invoiceNumber,
  customerEmail,
  paymentState,
  gatewayEnv,
  bankingDetails,
  copiedBankRef,
  onCopyBankRef,
  onPayWithCard,
  onCheckStatusManual,
  onConfirmEftOrder,
  onSimulateTestCard,
  onRequestCustomQuote,
  canCheckStatus = false,
  isBusy = false,
}: CheckoutPaymentPanelProps) {
  const isAuthorizingOrVerifying =
    paymentState === 'authorizing' || paymentState === 'verifying' || isBusy;

  const hasBankConfig = Boolean(bankingDetails?.bankName && bankingDetails?.accountNumber);
  const displayInvoiceRef = invoiceNumber || 'INV-PENDING';

  return (
    <div className="space-y-4">
      {/* Method Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="tablist" aria-label="Payment method">
        <button
          type="button"
          role="tab"
          aria-selected={paymentMethod === 'card'}
          onClick={() => onChangePaymentMethod('card')}
          disabled={isAuthorizingOrVerifying}
          className={`min-h-[48px] p-3.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer disabled:opacity-60 ${
            paymentMethod === 'card'
              ? 'border-[#FF5A1F] bg-[#FFF8F5] dark:bg-[#172438] text-[#172438] dark:text-[#F1F4F8] ring-1 ring-[#FF5A1F]/30'
              : 'border-[#DCE3EB] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#0C1421] text-[#526984] dark:text-[#AAB7C7] hover:border-[#526984]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-4 h-4 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
            <div>
              <div className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8]">
                Card Payment
              </div>
              <div className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
                Instant via Paystack
              </div>
            </div>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={paymentMethod === 'eft'}
          onClick={() => onChangePaymentMethod('eft')}
          disabled={isAuthorizingOrVerifying}
          className={`min-h-[48px] p-3.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all cursor-pointer disabled:opacity-60 ${
            paymentMethod === 'eft'
              ? 'border-[#FF5A1F] bg-[#FFF8F5] dark:bg-[#172438] text-[#172438] dark:text-[#F1F4F8] ring-1 ring-[#FF5A1F]/30'
              : 'border-[#DCE3EB] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#0C1421] text-[#526984] dark:text-[#AAB7C7] hover:border-[#526984]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 shrink-0 text-[#526984] dark:text-[#AAB7C7]" aria-hidden="true" />
            <div>
              <div className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8]">
                Bank EFT Transfer
              </div>
              <div className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
                Manual invoice settlement
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Card Checkout Panel */}
      {paymentMethod === 'card' && (
        <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438]/70 p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#172438] dark:text-[#F1F4F8]">
                Pay securely on AVIO CLOUD
              </h3>
              <p className="text-xs text-[#526984] dark:text-[#AAB7C7] mt-1 leading-relaxed">
                Your card is processed inside Paystack’s encrypted window right on this page. AVIO CLOUD never collects, stores, or transmits your card number.
              </p>
            </div>
            <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          </div>

          {paymentState === 'verifying' && (
            <div
              role="status"
              aria-live="polite"
              className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Confirming transaction status directly with Paystack...</span>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onPayWithCard}
              disabled={isAuthorizingOrVerifying}
              className="btn-mirage-primary w-full min-h-[46px] text-xs uppercase tracking-wider gap-2"
            >
              {paymentState === 'authorizing' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-current" aria-hidden="true" />
                  <span>Opening Paystack Checkout...</span>
                </>
              ) : paymentState === 'verifying' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-current" aria-hidden="true" />
                  <span>Verifying Payment...</span>
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4 text-current" aria-hidden="true" />
                  <span>
                    {paymentState === 'cancelled' || paymentState === 'failed'
                      ? `Retry Card Payment — ${formatZar(totalCents)}`
                      : `Pay ${formatZar(totalCents)} with Card`}
                  </span>
                </>
              )}
            </button>

            {canCheckStatus && onCheckStatusManual && (
              <button
                type="button"
                onClick={onCheckStatusManual}
                disabled={isAuthorizingOrVerifying}
                className="btn-mirage-outline w-full min-h-[42px] text-xs gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>I've completed payment — check status</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE3EB] dark:border-[#526984]/30 text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
            <span>Server-verified settlement · Instant onboarding activation</span>
            {gatewayEnv === 'test' && onSimulateTestCard && (
              <button
                type="button"
                onClick={onSimulateTestCard}
                disabled={isAuthorizingOrVerifying}
                className="text-[#FF5A1F] hover:underline font-semibold cursor-pointer disabled:opacity-50"
              >
                Simulate Instant Test Card
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bank EFT Panel */}
      {paymentMethod === 'eft' && (
        <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438]/70 p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172438] dark:text-[#F1F4F8]">
                Direct EFT Bank Transfer
              </h3>
              <p className="text-[11px] text-[#526984] dark:text-[#AAB7C7] mt-0.5">
                Your order and invoice are reserved. Services activate once payment clears.
              </p>
            </div>
            <button
              type="button"
              onClick={onCopyBankRef}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer shrink-0 py-1 px-2 rounded-lg"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copiedBankRef ? 'Copied' : 'Copy Ref'}</span>
            </button>
          </div>

          {hasBankConfig ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F4F6F9] dark:bg-[#0C1421] border border-[#DCE3EB] dark:border-[#526984]/35">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                  Bank
                </dt>
                <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8] mt-0.5">
                  {bankingDetails?.bankName}
                </dd>
              </div>
              {bankingDetails?.accountHolder && (
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                    Account Holder
                  </dt>
                  <dd className="font-semibold text-[#172438] dark:text-[#F1F4F8] mt-0.5">
                    {bankingDetails.accountHolder}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                  Account Number
                </dt>
                <dd className="font-mono font-bold text-[#172438] dark:text-[#F1F4F8] tabular-nums mt-0.5">
                  {bankingDetails?.accountNumber}
                </dd>
              </div>
              {bankingDetails?.branchCode && (
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">
                    Branch Code
                  </dt>
                  <dd className="font-mono text-[#172438] dark:text-[#F1F4F8] tabular-nums mt-0.5">
                    {bankingDetails.branchCode}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2 pt-2 border-t border-[#DCE3EB] dark:border-[#526984]/30 flex items-center justify-between">
                <dt className="text-[#526984] dark:text-[#AAB7C7]">Required Payment Reference</dt>
                <dd className="font-mono font-bold text-[#FF5A1F] tabular-nums">
                  {displayInvoiceRef}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="p-3.5 rounded-xl bg-[#F4F6F9] dark:bg-[#0C1421] border border-[#DCE3EB] dark:border-[#526984]/35 text-[11px] text-[#526984] dark:text-[#AAB7C7] leading-relaxed space-y-1.5">
              <p>
                Your invoice is reserved under reference{' '}
                <strong className="font-mono text-[#FF5A1F]">{displayInvoiceRef}</strong>.
              </p>
              <p>
                Request verified EFT remittance details from{' '}
                <strong className="font-mono text-[#172438] dark:text-[#F1F4F8]">
                  hello@aviocloud.space
                </strong>{' '}
                or WhatsApp{' '}
                <strong className="font-mono text-[#172438] dark:text-[#F1F4F8]">
                  0692410916
                </strong>{' '}
                quoting your invoice reference, or switch to Card above for instant activation.
              </p>
            </div>
          )}

          <p className="text-[11px] text-[#526984] dark:text-[#AAB7C7] leading-relaxed">
            Your invoice copy and payment instructions will be sent to{' '}
            <strong className="text-[#172438] dark:text-[#F1F4F8]">{customerEmail}</strong>.
          </p>

          <button
            type="button"
            onClick={onConfirmEftOrder}
            disabled={isBusy}
            className="btn-mirage-primary w-full min-h-[46px] text-xs uppercase tracking-wider gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-current" aria-hidden="true" />
            <span>Reserve Order & Pay via EFT</span>
          </button>
        </div>
      )}

      {onRequestCustomQuote && (
        <div className="text-center pt-1">
          <span className="text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
            Need a bespoke contract or scoped proposal instead?{' '}
          </span>
          <button
            type="button"
            onClick={onRequestCustomQuote}
            disabled={isAuthorizingOrVerifying}
            className="text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
          >
            Request custom technical scoping
          </button>
        </div>
      )}
    </div>
  );
}
