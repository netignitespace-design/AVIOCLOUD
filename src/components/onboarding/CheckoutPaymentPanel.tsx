import React from 'react';
import { CreditCard, Lock, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatZar } from './pricing';

export type PaymentUiState = 'idle' | 'authorizing' | 'verifying' | 'cancelled' | 'failed';

interface CheckoutPaymentPanelProps {
  totalCents: number;
  customerEmail: string;
  paymentState: PaymentUiState;
  gatewayEnv: 'test' | 'live';
  onPayWithCard: () => void;
  onCheckStatusManual?: () => void;
  onSimulateTestCard?: () => void;
  onRequestCustomQuote?: () => void;
  canCheckStatus?: boolean;
  isBusy?: boolean;
}

export function CheckoutPaymentPanel({
  totalCents, customerEmail, paymentState, gatewayEnv, onPayWithCard,
  onCheckStatusManual, onSimulateTestCard, onRequestCustomQuote,
  canCheckStatus = false, isBusy = false,
}: CheckoutPaymentPanelProps) {
  const isProcessing = paymentState === 'authorizing' || paymentState === 'verifying' || isBusy;

  return (
    <section className="space-y-5" aria-labelledby="checkout-payment-title">
      <div className="rounded-2xl border border-[#DCE3EB] dark:border-[#526984]/40 bg-white dark:bg-[#101B2A] p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.18em] text-[#FF5A1F]">Secure checkout</span>
            <h2 id="checkout-payment-title" className="text-lg sm:text-xl font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8]">Complete your payment</h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[#526984] dark:text-[#AAB7C7] max-w-xl">Pay by credit or debit card. Your payment is securely processed by Paystack.</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#FFF3ED] dark:bg-[#FF5A1F]/10 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 text-[#FF5A1F]" aria-hidden="true" />
          </div>
        </div>

        <div className="rounded-xl border border-[#DCE3EB] dark:border-[#526984]/35 bg-[#F8FAFC] dark:bg-[#0C1421] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[10px] uppercase tracking-wider text-[#7F8DA0] dark:text-[#7F91A8]">Payment amount</span>
            <strong className="block mt-1 text-2xl font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8] tabular-nums">{formatZar(totalCents)}</strong>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#526984] dark:text-[#AAB7C7]">
            <span className="rounded-md border border-[#DCE3EB] dark:border-[#526984]/50 bg-white dark:bg-[#172438] px-2 py-1">VISA</span>
            <span className="rounded-md border border-[#DCE3EB] dark:border-[#526984]/50 bg-white dark:bg-[#172438] px-2 py-1">Mastercard</span>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-[#F3F7F5] dark:bg-emerald-400/5 border border-emerald-600/15 dark:border-emerald-400/15 p-3.5">
          <ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#172438] dark:text-[#F1F4F8]">Your card details stay with Paystack</p>
            <p className="text-[11px] leading-relaxed text-[#526984] dark:text-[#AAB7C7]">Card information is entered in Paystack’s secure payment window. AVIO CLOUD never sees or stores your full card number or security code.</p>
          </div>
        </div>

        {paymentState === 'verifying' && <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5"><Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /><span>Confirming your payment securely with Paystack...</span></div>}
        {paymentState === 'failed' && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">We could not confirm that payment. You can safely try again.</p>}
        {paymentState === 'cancelled' && <p role="status" className="text-xs text-[#526984] dark:text-[#AAB7C7]">Payment was cancelled. Your order is still available — continue when you are ready.</p>}

        <div className="space-y-2.5">
          <button type="button" onClick={onPayWithCard} disabled={isProcessing} className="btn-mirage-primary w-full min-h-[50px] text-xs uppercase tracking-wider gap-2">
            {isProcessing ? <><Loader2 className="w-4 h-4 animate-spin text-current" aria-hidden="true" /><span>{paymentState === 'verifying' ? 'Verifying payment...' : 'Preparing secure payment...'}</span></> : <><Lock className="w-4 h-4 text-current" aria-hidden="true" /><span>{paymentState === 'cancelled' || paymentState === 'failed' ? 'Try payment again' : 'Continue to secure payment'}</span></>}
          </button>
          {canCheckStatus && onCheckStatusManual && <button type="button" onClick={onCheckStatusManual} disabled={isProcessing} className="btn-mirage-outline w-full min-h-[42px] text-xs gap-2"><RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /><span>I've completed payment — check status</span></button>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DCE3EB] dark:border-[#526984]/30 text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">
          <span>Paystack secure processing · Server-verified settlement</span>
          <span className="font-medium">Billing: {customerEmail}</span>
        </div>
        {gatewayEnv === 'test' && onSimulateTestCard && <button type="button" onClick={onSimulateTestCard} disabled={isProcessing} className="text-[11px] text-[#FF5A1F] hover:underline font-semibold cursor-pointer disabled:opacity-50">Simulate test payment</button>}
      </div>
      {onRequestCustomQuote && <p className="text-center text-[11px] text-[#7F8DA0] dark:text-[#7F91A8]">Need a bespoke contract or scoped proposal? <button type="button" onClick={onRequestCustomQuote} disabled={isProcessing} className="text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer">Request custom technical scoping</button></p>}
    </section>
  );
}
