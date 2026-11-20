import { calculateVatCentsBigInt, parseVatBasisPoints } from '@/shared/financialMath';
import type { ServicePackageBillingInterval } from '../../portal/types';

export interface OnboardingPackageOption {
  id: string;
  name: string;
  category: string;
  description: string;
  subtotalCents: number;
  vatRate: number;
  vatAmountCents: number;
  totalAmountCents: number;
  billingInterval: ServicePackageBillingInterval;
  features: string[];
  isCustomQuote?: boolean;
}

export const CUSTOM_QUOTE_OPTION: OnboardingPackageOption = {
  id: 'custom-quote',
  name: 'Custom Technical Scoping',
  category: 'custom',
  description:
    'Share your platform setup and infrastructure requirements so we can recommend the right management tier.',
  subtotalCents: 0,
  vatRate: 0,
  vatAmountCents: 0,
  totalAmountCents: 0,
  billingInterval: 'monthly',
  features: [
    'Technical architecture review & sizing',
    'Tailored SLA and support scope',
    'Transparent written quotation before commitment',
  ],
  isCustomQuote: true,
};

export function calculateVatCentsFromRate(subtotalCents: number, vatRate: number): number {
  const safeSubtotal = Math.max(0, Math.round(subtotalCents));
  const parsed = parseVatBasisPoints(vatRate, 0);
  return calculateVatCentsBigInt(safeSubtotal, parsed.valid ? parsed.bps : 0);
}

export function formatZar(cents: number, decimals = 2): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  const rands = safe / 100;
  return `R${rands.toLocaleString('en-ZA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatIntervalSuffix(interval: ServicePackageBillingInterval): string {
  if (interval === 'annual') return '/ yr';
  if (interval === 'once_off') return 'once-off';
  return '/ mo';
}

export function formatIntervalLabel(interval: ServicePackageBillingInterval): string {
  if (interval === 'annual') return 'Annual billing';
  if (interval === 'once_off') return 'Once-off engagement';
  return 'Monthly billing';
}

export function resolvePackageIdFromInitial(
  raw: string | undefined | null,
  packages: OnboardingPackageOption[]
): { packageId: string | null; requestedExplicitId: string | null } {
  if (!raw) {
    return { packageId: packages[0]?.id || null, requestedExplicitId: null };
  }

  const clean = raw.toLowerCase().trim();
  if (
    clean.includes('not sure') ||
    clean.includes('choose') ||
    clean.includes('help') ||
    clean === 'custom-quote'
  ) {
    return { packageId: 'custom-quote', requestedExplicitId: 'custom-quote' };
  }

  let mappedId: string | null = null;
  if (
    clean === 'hosting-essential' ||
    clean === 'managed hosting' ||
    clean === 'managed-hosting'
  ) {
    mappedId = 'hosting-essential';
  } else if (
    clean === 'hosting-plus' ||
    clean.includes('care') ||
    clean.includes('upkeep') ||
    clean.includes('plus')
  ) {
    mappedId = 'hosting-plus';
  } else if (
    clean === 'hosting-enterprise' ||
    clean.includes('system') ||
    clean.includes('enterprise') ||
    clean.includes('dashboard') ||
    clean.includes('discuss') ||
    clean.includes('requirement')
  ) {
    mappedId = 'hosting-enterprise';
  }

  const exactMatch = packages.find(
    (p) =>
      p.id.toLowerCase() === clean ||
      (mappedId && p.id === mappedId) ||
      p.name.toLowerCase() === clean
  );

  if (exactMatch) {
    return { packageId: exactMatch.id, requestedExplicitId: mappedId || raw };
  }

  return {
    packageId: packages[0]?.id || null,
    requestedExplicitId: mappedId || (clean !== 'managed hosting' ? raw : null),
  };
}
