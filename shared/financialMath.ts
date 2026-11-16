/**
 * AVIO CLOUD — Shared Deterministic Financial & Tax Math (Integer Cents + BigInt)
 *
 * Mirrors PostgreSQL public.round_mul_div_half_up_bigint() and Migration 0013
 * cumulative VAT allocation / affiliate commission calculation rules cleanly
 * for both Node/Express backend and Vite/React frontend previews.
 *
 * ZERO floating-point Math.round() for financial totals or VAT allocations.
 */

export const MAX_SAFE_SQL_BIGINT = 9223372036854775807n;

export function roundMulDivHalfUpBigInt(
  numeratorA: bigint | number,
  numeratorB: bigint | number,
  divisor: bigint | number,
): number {
  const a = typeof numeratorA === 'bigint' ? numeratorA : BigInt(Math.trunc(numeratorA));
  const b = typeof numeratorB === 'bigint' ? numeratorB : BigInt(Math.trunc(numeratorB));
  const d = typeof divisor === 'bigint' ? divisor : BigInt(Math.trunc(divisor));

  if (typeof numeratorA === 'number' && !Number.isFinite(numeratorA)) {
    throw new Error('Non-finite numeratorA in roundMulDivHalfUpBigInt.');
  }
  if (typeof numeratorB === 'number' && !Number.isFinite(numeratorB)) {
    throw new Error('Non-finite numeratorB in roundMulDivHalfUpBigInt.');
  }
  if (typeof divisor === 'number' && !Number.isFinite(divisor)) {
    throw new Error('Non-finite divisor in roundMulDivHalfUpBigInt.');
  }
  if (d <= 0n) {
    throw new Error(`Divisor must be strictly positive in roundMulDivHalfUpBigInt (got ${d.toString()}).`);
  }
  if (a < 0n || b < 0n) {
    throw new Error(`Negative operand not permitted in roundMulDivHalfUpBigInt (got ${a.toString()}, ${b.toString()}).`);
  }

  const product = a * b;
  if (product === 0n) return 0;

  const quot = product / d;
  const rem = product % d;
  const result = rem * 2n >= d ? quot + 1n : quot;

  if (result > MAX_SAFE_SQL_BIGINT || result > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Integer overflow in roundMulDivHalfUpBigInt: ${result.toString()}`);
  }

  return Number(result);
}

/**
 * Parses a percentage VAT rate (e.g. 15, "15", 0, 15.5) into basis points (0..10000).
 * Accepts an explicit fallbackBps (defaults to 0, NEVER hardcoded 15%).
 */
export function parseVatBasisPoints(
  vatRate: unknown,
  fallbackBps = 0,
): { valid: boolean; bps: number; percent: number; error?: string } {
  const safeFallback = Number.isInteger(fallbackBps) && fallbackBps >= 0 && fallbackBps <= 10000 ? fallbackBps : 0;

  if (vatRate === undefined || vatRate === null || vatRate === '') {
    return {
      valid: true,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
    };
  }

  if (typeof vatRate === 'boolean' || (typeof vatRate !== 'number' && typeof vatRate !== 'string')) {
    return {
      valid: false,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
      error: 'VAT rate must be a valid non-negative number.',
    };
  }

  const trimmed = typeof vatRate === 'string' ? vatRate.trim() : String(vatRate);
  if (!trimmed || !/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
      error: 'VAT rate must be a valid non-negative number.',
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return {
      valid: false,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
      error: 'VAT rate must be between 0% and 100%.',
    };
  }

  // Exact string decimal shift by 2 digits to basis points (supports up to 2 decimal places cleanly)
  const negative = trimmed.startsWith('-');
  if (negative) {
    return {
      valid: false,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
      error: 'VAT rate cannot be negative.',
    };
  }

  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const paddedFrac = (fracPart + '000').slice(0, 3);
  const baseBps = BigInt(wholePart) * 100n + BigInt(paddedFrac.slice(0, 2));
  const roundDigit = Number(paddedFrac[2] || '0');
  const bps = Number(roundDigit >= 5 ? baseBps + 1n : baseBps);

  if (!Number.isInteger(bps) || bps < 0 || bps > 10000) {
    return {
      valid: false,
      bps: safeFallback,
      percent: Number((safeFallback / 100).toFixed(2)),
      error: 'VAT rate must be between 0% and 100%.',
    };
  }

  return {
    valid: true,
    bps,
    percent: Number((bps / 100).toFixed(2)),
  };
}

export function bpsToVatPercent(vatRateBps: number): number {
  const safe = Number.isFinite(vatRateBps) ? Math.max(0, Math.min(10000, Math.trunc(vatRateBps))) : 0;
  return Number((safe / 100).toFixed(2));
}

export function calculateVatCentsBigInt(subtotalCents: number, vatRateBps: number): number {
  const safeSubtotal = Math.trunc(subtotalCents);
  const safeBps = Math.trunc(vatRateBps);
  if (!Number.isFinite(subtotalCents) || safeSubtotal < 0) {
    throw new Error('Subtotal cents must be a non-negative integer.');
  }
  if (!Number.isFinite(vatRateBps) || safeBps < 0 || safeBps > 10000) {
    throw new Error('VAT basis points must be between 0 and 10000.');
  }
  if (safeSubtotal === 0 || safeBps === 0) return 0;
  return roundMulDivHalfUpBigInt(BigInt(safeSubtotal), BigInt(safeBps), 10000n);
}

export function calculatePackageFinancialsBigInt(
  subtotalCents: number,
  vatRate: unknown,
  defaultVatBps = 0,
): {
  subtotalCents: number;
  vatRate: number;
  vatRateBps: number;
  vatCents: number;
  totalCents: number;
} {
  if (typeof subtotalCents !== 'number' || !Number.isInteger(subtotalCents) || subtotalCents < 0) {
    throw new Error('subtotalCents must be a non-negative integer in ZAR cents.');
  }

  const parsedVat = parseVatBasisPoints(vatRate, defaultVatBps);
  if (!parsedVat.valid) {
    throw new Error(parsedVat.error || 'Invalid VAT rate.');
  }

  const vatCents = calculateVatCentsBigInt(subtotalCents, parsedVat.bps);
  return {
    subtotalCents,
    vatRate: parsedVat.percent,
    vatRateBps: parsedVat.bps,
    vatCents,
    totalCents: subtotalCents + vatCents,
  };
}

/**
 * Deterministic cumulative VAT allocator across chronological successful payments
 * on an invoice, matching SQL public.allocate_or_get_payment_vat_cents().
 */
export interface VatInstallmentInput {
  id: string;
  amountCents: number;
  paymentStatus: 'success' | 'pending' | 'failed' | 'refunded' | 'disputed' | string;
  persistedAllocatedVatCents?: number | null;
}

export interface VatAllocationResult {
  allocatedVatByPaymentId: Record<string, number>;
  totalAllocatedVatCents: number;
  totalSuccessfulGrossCents: number;
}

export function allocateVatAcrossInstallments(
  invoiceTotalCents: number,
  invoiceVatCents: number,
  payments: VatInstallmentInput[],
): VatAllocationResult {
  if (!Number.isInteger(invoiceTotalCents) || invoiceTotalCents < 0) {
    throw new Error('Invoice total cents must be a non-negative integer.');
  }
  if (!Number.isInteger(invoiceVatCents) || invoiceVatCents < 0 || invoiceVatCents > invoiceTotalCents) {
    throw new Error('Invoice VAT cents must be between 0 and invoice total cents.');
  }

  const allocatedVatByPaymentId: Record<string, number> = {};
  let prevSuccessGross = 0;
  let prevSuccessVat = 0;

  for (const p of payments) {
    if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) {
      throw new Error(`Payment ${p.id} amountCents must be a positive integer.`);
    }

    if (p.paymentStatus !== 'success') {
      if (p.persistedAllocatedVatCents !== undefined && p.persistedAllocatedVatCents !== null) {
        if (p.persistedAllocatedVatCents < 0 || p.persistedAllocatedVatCents > p.amountCents) {
          throw new Error(`Historical VAT allocation out of bounds on non-success payment ${p.id}.`);
        }
        allocatedVatByPaymentId[p.id] = p.persistedAllocatedVatCents;
      } else {
        allocatedVatByPaymentId[p.id] = 0;
      }
      continue;
    }

    const cumSuccessGross = prevSuccessGross + p.amountCents;
    if (cumSuccessGross > invoiceTotalCents) {
      throw new Error(
        `Cumulative successful payment gross (${cumSuccessGross}) exceeds invoice total (${invoiceTotalCents}).`,
      );
    }

    let expectedVat: number;
    if (invoiceVatCents === 0 || invoiceTotalCents === 0) {
      expectedVat = 0;
    } else if (cumSuccessGross === invoiceTotalCents) {
      expectedVat = invoiceVatCents - prevSuccessVat;
      if (expectedVat < 0 || expectedVat > p.amountCents) {
        throw new Error(
          `Inconsistent final VAT residual (${expectedVat}) vs payment amount (${p.amountCents}) on payment ${p.id}.`,
        );
      }
    } else {
      const cumTargetVat = roundMulDivHalfUpBigInt(
        BigInt(cumSuccessGross),
        BigInt(invoiceVatCents),
        BigInt(invoiceTotalCents),
      );
      expectedVat = cumTargetVat - prevSuccessVat;
      if (expectedVat < 0 || expectedVat > p.amountCents) {
        throw new Error(
          `Inconsistent cumulative VAT delta (${expectedVat}) vs payment amount (${p.amountCents}) on payment ${p.id}.`,
        );
      }
    }

    if (p.persistedAllocatedVatCents !== undefined && p.persistedAllocatedVatCents !== null) {
      if (
        p.persistedAllocatedVatCents < 0 ||
        p.persistedAllocatedVatCents > p.amountCents ||
        prevSuccessVat + p.persistedAllocatedVatCents > invoiceVatCents
      ) {
        throw new Error(`Persisted VAT allocation on payment ${p.id} violates accounting invariants.`);
      }
      if (Math.abs(p.persistedAllocatedVatCents - expectedVat) > 1) {
        throw new Error(
          `Persisted VAT allocation (${p.persistedAllocatedVatCents}) diverges from expected deterministic VAT (${expectedVat}) on payment ${p.id}.`,
        );
      }
      allocatedVatByPaymentId[p.id] = p.persistedAllocatedVatCents;
      prevSuccessVat += p.persistedAllocatedVatCents;
    } else {
      allocatedVatByPaymentId[p.id] = expectedVat;
      prevSuccessVat += expectedVat;
    }

    prevSuccessGross = cumSuccessGross;
  }

  return {
    allocatedVatByPaymentId,
    totalAllocatedVatCents: prevSuccessVat,
    totalSuccessfulGrossCents: prevSuccessGross,
  };
}

/**
 * Calculates net ex-VAT qualifying amount for affiliate commission:
 * Prefers exact payment.allocatedVatCents subtraction when provided, falling back to
 * BigInt half-up extraction only when invoice basis points are supplied.
 */
export function calculateCommissionBaseFromPayment(params: {
  grossPaymentCents: number;
  allocatedVatCents?: number | null;
  vatRateBps?: number | null;
}): { netAmountCents: number; deductedVatCents: number; method: 'allocated_vat_cents' | 'bps_extract' | 'zero_vat' } {
  const gross = Math.trunc(params.grossPaymentCents);
  if (!Number.isInteger(gross) || gross <= 0) {
    throw new Error('Qualifying gross payment cents must be a positive integer.');
  }

  if (
    params.allocatedVatCents !== undefined &&
    params.allocatedVatCents !== null &&
    Number.isInteger(params.allocatedVatCents)
  ) {
    if (params.allocatedVatCents < 0 || params.allocatedVatCents > gross) {
      throw new Error('allocatedVatCents must be between 0 and grossPaymentCents.');
    }
    return {
      netAmountCents: gross - params.allocatedVatCents,
      deductedVatCents: params.allocatedVatCents,
      method: 'allocated_vat_cents',
    };
  }

  const bps = Number.isFinite(params.vatRateBps ?? 0)
    ? Math.max(0, Math.min(10000, Math.trunc(params.vatRateBps ?? 0)))
    : 0;
  if (bps === 0) {
    return { netAmountCents: gross, deductedVatCents: 0, method: 'zero_vat' };
  }

  const netAmountCents = roundMulDivHalfUpBigInt(BigInt(gross), 10000n, BigInt(10000 + bps));
  return {
    netAmountCents,
    deductedVatCents: gross - netAmountCents,
    method: 'bps_extract',
  };
}

/**
 * Computes affiliate commission in cents from a fractional commission rate (e.g. 0.2000 for 20%)
 * using deterministic BigInt half-up arithmetic (rate converted to basis points of 10000).
 */
export function calculateCommissionAmountBigInt(netAmountCents: number, commissionRateFraction: number): number {
  if (!Number.isInteger(netAmountCents) || netAmountCents < 0) {
    throw new Error('netAmountCents must be a non-negative integer.');
  }
  if (!Number.isFinite(commissionRateFraction) || commissionRateFraction < 0 || commissionRateFraction > 1) {
    throw new Error('commissionRateFraction must be between 0 and 1.');
  }
  const rateBps = Math.round(commissionRateFraction * 10000);
  if (netAmountCents === 0 || rateBps === 0) return 0;
  return roundMulDivHalfUpBigInt(BigInt(netAmountCents), BigInt(rateBps), 10000n);
}

/**
 * Strictly parses a ZAR Rand string or number (up to 2 decimals) into integer cents
 * WITHOUT float multiplication inaccuracy (e.g. 19.99 -> 1999 cleanly).
 */
export function parseRandsToCentsStrict(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    input = input.toFixed(2);
  }
  const sanitized = String(input ?? '')
    .trim()
    .replace(/^[Rr]\$?\s*/, '')
    .replace(/,/g, '')
    .trim();
  if (!sanitized || !/^\d+(?:\.\d{1,2})?$/.test(sanitized)) return null;
  const [whole = '0', frac = ''] = sanitized.split('.');
  const fracPadded = (frac + '00').slice(0, 2);
  const cents = BigInt(whole) * 100n + BigInt(fracPadded);
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(cents);
}

export function formatZarFromCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const rands = Math.floor(abs / 100);
  const remCents = abs % 100;
  const formattedWhole = rands.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${negative ? '-' : ''}R ${formattedWhole}.${remCents.toString().padStart(2, '0')}`;
}
