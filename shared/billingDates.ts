export type RecurringBillingInterval = 'monthly' | 'quarterly' | 'annual';

/**
 * Returns the next renewal date while preserving the original day where possible.
 * Month-end dates are clamped (for example, 31 January -> 28/29 February).
 * Once-off packages are deliberately excluded from recurring subscriptions.
 */
export function calculateNextRenewalDate(
  startDate: string,
  interval: string,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDate || '').trim());
  if (!match) {
    throw new Error('A valid YYYY-MM-DD service date is required to schedule renewal.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const source = new Date(Date.UTC(year, month - 1, day));
  if (
    source.getUTCFullYear() !== year ||
    source.getUTCMonth() !== month - 1 ||
    source.getUTCDate() !== day
  ) {
    throw new Error('The service start date is not a valid calendar date.');
  }

  const monthsToAdd =
    interval === 'monthly' ? 1 :
    interval === 'quarterly' ? 3 :
    interval === 'annual' ? 12 :
    0;

  if (monthsToAdd === 0) {
    throw new Error('Once-off services cannot be scheduled as recurring subscriptions.');
  }

  const targetMonthIndex = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(Date.UTC(targetYear, targetMonth, targetDay)).toISOString().slice(0, 10);
}
