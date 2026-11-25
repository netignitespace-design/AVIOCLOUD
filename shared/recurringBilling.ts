export const AUTO_BILLING_CONSENT_VERSION = 'avio-auto-billing-v1';
export const MAX_RECURRING_PAYMENT_ATTEMPTS = 3;

export function getRecurringRetryDelayDays(failedAttemptNumber: number): number | null {
  if (failedAttemptNumber === 1) return 1;
  if (failedAttemptNumber === 2) return 3;
  return null;
}

export function calculateRecurringRetryAt(
  failedAttemptNumber: number,
  from: Date = new Date(),
): string | null {
  const delayDays = getRecurringRetryDelayDays(failedAttemptNumber);
  if (delayDays === null) return null;
  const retryAt = new Date(from.getTime());
  retryAt.setUTCDate(retryAt.getUTCDate() + delayDays);
  return retryAt.toISOString();
}

export function isReusableCardAuthorization(value: {
  authorizationCode?: string | null;
  reusable?: boolean;
  channel?: string | null;
} | null | undefined): boolean {
  return Boolean(
    value &&
    value.reusable === true &&
    String(value.channel || '').toLowerCase() === 'card' &&
    String(value.authorizationCode || '').trim(),
  );
}

export function isRecurringAmountAuthorized(
  authorizedAmountCents: number,
  authorizedCurrency: string,
  invoiceAmountCents: number,
  invoiceCurrency: string,
): boolean {
  return Number.isSafeInteger(authorizedAmountCents) &&
    Number.isSafeInteger(invoiceAmountCents) &&
    authorizedAmountCents > 0 &&
    authorizedAmountCents === invoiceAmountCents &&
    String(authorizedCurrency || 'ZAR').toUpperCase() === String(invoiceCurrency || 'ZAR').toUpperCase();
}
