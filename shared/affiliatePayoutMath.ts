export interface AffiliatePayoutPreview {
  grossCommissionCents: number;
  clawbackOffsetCents: number;
  netPayoutCents: number;
  minimumPayoutCents: number;
  meetsMinimum: boolean;
}

function safeNonNegativeCents(value: number): number {
  return Number.isSafeInteger(value) ? Math.max(0, value) : 0;
}

export function calculateAffiliatePayoutPreview(
  grossCommissionCents: number,
  clawbackOffsetCents: number,
  minimumPayoutCents: number,
): AffiliatePayoutPreview {
  const gross = safeNonNegativeCents(grossCommissionCents);
  const clawback = safeNonNegativeCents(clawbackOffsetCents);
  const minimum = safeNonNegativeCents(minimumPayoutCents);
  const net = gross - clawback;

  return {
    grossCommissionCents: gross,
    clawbackOffsetCents: clawback,
    netPayoutCents: net,
    minimumPayoutCents: minimum,
    meetsMinimum: net > 0 && net >= minimum,
  };
}
