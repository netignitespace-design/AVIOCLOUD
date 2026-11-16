/**
 * AVIO CLOUD — Authoritative Company & Central VAT Configuration Service
 *
 * Manages singleton `public.company_settings` (id = 1) and computes deterministic
 * effective tax policy across public pricing, invoicing, checkout, renewals,
 * printable receipts, and admin settings.
 *
 * Hard integrity rules:
 * - Only verified business contact channels are seeded by default:
 *   companyName = 'AVIO CLOUD', supportPhone = '0692410916', supportEmail = 'hello@aviocloud.space'.
 * - Unverified fields (legal entity, CIPC reg, VAT reg, billing email, physical/postal
 *   addresses, banking fields) MUST default to null/blank until explicitly configured by an admin.
 * - VAT remains INACTIVE (effectiveVatRateBps = 0, vatActive = false) unless:
 *   vatEnabled === true AND vatRegistrationNumber is non-blank AND vatEffectiveDate is set
 *   AND evalDate >= vatEffectiveDate.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { ValidationError, resolveActorAdminRecord } from './followupsService.js';
import { CANONICAL_AUDIT_LOG_COLUMNS } from './crmAdapter.js';
import { bpsToVatPercent, parseVatBasisPoints } from '../shared/financialMath.js';

export const AUTHORIZED_SETTINGS_ADMIN_ROLES = new Set(['super_admin', 'admin', 'operator']);

export const CANONICAL_COMPANY_SETTINGS_COLUMNS =
  'id, company_name, legal_entity_name, company_registration_number, vat_enabled, vat_registration_number, vat_effective_date, default_vat_rate_bps, default_currency, support_phone, support_email, billing_email, website_url, physical_address, postal_address, bank_name, bank_account_holder, bank_account_number, bank_branch_code, bank_account_type, invoice_prefix, default_payment_terms, default_invoice_notes, updated_at, updated_by';

export interface CompanySettingsDTO {
  id: number;
  companyName: string;
  legalEntityName: string | null;
  companyRegistrationNumber: string | null;
  vatEnabled: boolean;
  vatRegistrationNumber: string | null;
  vatEffectiveDate: string | null;
  defaultVatRateBps: number;
  defaultVatRatePercent: number;
  defaultCurrency: 'ZAR';
  supportPhone: string;
  supportEmail: string;
  billingEmail: string | null;
  websiteUrl: string | null;
  physicalAddress: string | null;
  postalAddress: string | null;
  bankName: string | null;
  bankAccountHolder: string | null;
  bankAccountNumber: string | null;
  bankBranchCode: string | null;
  bankAccountType: string | null;
  invoicePrefix: string;
  defaultPaymentTerms: string;
  defaultInvoiceNotes: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface EffectiveTaxPolicyDTO {
  vatActive: boolean;
  vatEnabled: boolean;
  effectiveVatRateBps: number;
  effectiveVatRatePercent: number;
  configuredVatRateBps: number;
  configuredVatRatePercent: number;
  vatRegistrationNumber: string | null;
  vatEffectiveDate: string | null;
  currency: 'ZAR';
  evaluationDate: string;
  reason:
    | 'ACTIVE'
    | 'VAT_DISABLED'
    | 'MISSING_VAT_REGISTRATION'
    | 'MISSING_EFFECTIVE_DATE'
    | 'BEFORE_EFFECTIVE_DATE';
}

export interface PublicTaxSettingsDTO {
  companyName: string;
  supportEmail: string;
  supportPhone: string;
  defaultCurrency: 'ZAR';
  vatActive: boolean;
  effectiveVatRateBps: number;
  effectiveVatRatePercent: number;
  vatEffectiveDate: string | null;
  vatRegistrationNumber: string | null;
}

export interface CompanySettingsActor {
  id?: string | null;
  authUserId?: string | null;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
}

export interface UpdateCompanySettingsInput {
  companyName?: string;
  legalEntityName?: string | null;
  companyRegistrationNumber?: string | null;
  vatEnabled?: boolean;
  vatRegistrationNumber?: string | null;
  vatEffectiveDate?: string | null;
  defaultVatRatePercent?: number | string;
  defaultVatRateBps?: number;
  supportPhone?: string;
  supportEmail?: string;
  billingEmail?: string | null;
  websiteUrl?: string | null;
  physicalAddress?: string | null;
  postalAddress?: string | null;
  bankName?: string | null;
  bankAccountHolder?: string | null;
  bankAccountNumber?: string | null;
  bankBranchCode?: string | null;
  bankAccountType?: string | null;
  invoicePrefix?: string;
  defaultPaymentTerms?: string;
  defaultInvoiceNotes?: string | null;
}

export function createVerifiedDefaultCompanySettings(): CompanySettingsDTO {
  return {
    id: 1,
    companyName: 'AVIO CLOUD',
    legalEntityName: null,
    companyRegistrationNumber: null,
    vatEnabled: false,
    vatRegistrationNumber: null,
    vatEffectiveDate: null,
    defaultVatRateBps: 1500,
    defaultVatRatePercent: 15,
    defaultCurrency: 'ZAR',
    supportPhone: '0692410916',
    supportEmail: 'hello@aviocloud.space',
    billingEmail: null,
    websiteUrl: null,
    physicalAddress: null,
    postalAddress: null,
    bankName: null,
    bankAccountHolder: null,
    bankAccountNumber: null,
    bankBranchCode: null,
    bankAccountType: null,
    invoicePrefix: 'INV',
    defaultPaymentTerms: 'Due on Receipt',
    defaultInvoiceNotes: null,
    updatedAt: new Date(0).toISOString(),
    updatedBy: null,
  };
}

function cleanOptionalText(value: unknown, maxLen = 500): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function cleanDateIso(value: unknown): string | null {
  const cleaned = cleanOptionalText(value, 20);
  if (!cleaned) return null;
  const datePart = cleaned.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    throw new ValidationError('VAT effective date must use YYYY-MM-DD format.');
  }
  const parsed = new Date(`${datePart}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== datePart) {
    throw new ValidationError('VAT effective date is not a valid calendar date.');
  }
  return datePart;
}

export function mapCompanySettingsRow(row: Record<string, any> | null | undefined): CompanySettingsDTO {
  const defaults = createVerifiedDefaultCompanySettings();
  if (!row) return defaults;

  const bps =
    typeof row.default_vat_rate_bps === 'number' &&
    Number.isInteger(row.default_vat_rate_bps) &&
    row.default_vat_rate_bps >= 0 &&
    row.default_vat_rate_bps <= 10000
      ? row.default_vat_rate_bps
      : defaults.defaultVatRateBps;

  return {
    id: 1,
    companyName: cleanOptionalText(row.company_name, 160) || defaults.companyName,
    legalEntityName: cleanOptionalText(row.legal_entity_name, 200),
    companyRegistrationNumber: cleanOptionalText(row.company_registration_number, 100),
    vatEnabled: Boolean(row.vat_enabled),
    vatRegistrationNumber: cleanOptionalText(row.vat_registration_number, 100),
    vatEffectiveDate: row.vat_effective_date ? String(row.vat_effective_date).slice(0, 10) : null,
    defaultVatRateBps: bps,
    defaultVatRatePercent: bpsToVatPercent(bps),
    defaultCurrency: 'ZAR',
    supportPhone: cleanOptionalText(row.support_phone, 60) || defaults.supportPhone,
    supportEmail: cleanOptionalText(row.support_email, 160) || defaults.supportEmail,
    billingEmail: cleanOptionalText(row.billing_email, 160),
    websiteUrl: cleanOptionalText(row.website_url, 250),
    physicalAddress: cleanOptionalText(row.physical_address, 500),
    postalAddress: cleanOptionalText(row.postal_address, 500),
    bankName: cleanOptionalText(row.bank_name, 160),
    bankAccountHolder: cleanOptionalText(row.bank_account_holder, 160),
    bankAccountNumber: cleanOptionalText(row.bank_account_number, 80),
    bankBranchCode: cleanOptionalText(row.bank_branch_code, 40),
    bankAccountType: cleanOptionalText(row.bank_account_type, 80),
    invoicePrefix: cleanOptionalText(row.invoice_prefix, 16) || defaults.invoicePrefix,
    defaultPaymentTerms: cleanOptionalText(row.default_payment_terms, 80) || defaults.defaultPaymentTerms,
    defaultInvoiceNotes: cleanOptionalText(row.default_invoice_notes, 2000),
    updatedAt: row.updated_at ? String(row.updated_at) : defaults.updatedAt,
    updatedBy: row.updated_by ? String(row.updated_by) : null,
  };
}

export function getEffectiveTaxPolicy(
  settings: CompanySettingsDTO,
  asOfDate?: string | Date | null,
): EffectiveTaxPolicyDTO {
  const evaluationDate =
    asOfDate instanceof Date
      ? asOfDate.toISOString().slice(0, 10)
      : typeof asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(asOfDate.trim())
        ? asOfDate.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

  const regNumber = cleanOptionalText(settings.vatRegistrationNumber, 100);
  const effectiveDate = settings.vatEffectiveDate ? settings.vatEffectiveDate.slice(0, 10) : null;
  const configuredBps = Math.max(0, Math.min(10000, Math.trunc(settings.defaultVatRateBps ?? 1500)));

  let vatActive = false;
  let reason: EffectiveTaxPolicyDTO['reason'] = 'VAT_DISABLED';

  if (!settings.vatEnabled) {
    reason = 'VAT_DISABLED';
  } else if (!regNumber) {
    reason = 'MISSING_VAT_REGISTRATION';
  } else if (!effectiveDate) {
    reason = 'MISSING_EFFECTIVE_DATE';
  } else if (evaluationDate < effectiveDate) {
    reason = 'BEFORE_EFFECTIVE_DATE';
  } else {
    vatActive = true;
    reason = 'ACTIVE';
  }

  const effectiveVatRateBps = vatActive ? configuredBps : 0;

  return {
    vatActive,
    vatEnabled: Boolean(settings.vatEnabled),
    effectiveVatRateBps,
    effectiveVatRatePercent: bpsToVatPercent(effectiveVatRateBps),
    configuredVatRateBps: configuredBps,
    configuredVatRatePercent: bpsToVatPercent(configuredBps),
    vatRegistrationNumber: vatActive ? regNumber : null,
    vatEffectiveDate: effectiveDate,
    currency: 'ZAR',
    evaluationDate,
    reason,
  };
}

export function toPublicTaxSettingsDTO(
  settings: CompanySettingsDTO,
  asOfDate?: string | Date | null,
): PublicTaxSettingsDTO {
  const policy = getEffectiveTaxPolicy(settings, asOfDate);
  return {
    companyName: settings.companyName,
    supportEmail: settings.supportEmail,
    supportPhone: settings.supportPhone,
    defaultCurrency: settings.defaultCurrency,
    vatActive: policy.vatActive,
    effectiveVatRateBps: policy.effectiveVatRateBps,
    effectiveVatRatePercent: policy.effectiveVatRatePercent,
    vatEffectiveDate: policy.vatEffectiveDate,
    vatRegistrationNumber: policy.vatRegistrationNumber,
  };
}

/**
 * Returns configured banking details only when at least a bank name and account number exist.
 * Never invents placeholder banking details.
 */
export function toInvoiceBankingSnapshot(settings: CompanySettingsDTO): Record<string, string> {
  const bankName = cleanOptionalText(settings.bankName, 160);
  const accountHolder = cleanOptionalText(settings.bankAccountHolder, 160);
  const accountNumber = cleanOptionalText(settings.bankAccountNumber, 80);
  const branchCode = cleanOptionalText(settings.bankBranchCode, 40);
  const accountType = cleanOptionalText(settings.bankAccountType, 80);

  if (!bankName && !accountNumber && !accountHolder && !branchCode) {
    return {};
  }

  const snapshot: Record<string, string> = {};
  if (bankName) snapshot.bankName = bankName;
  if (accountHolder) snapshot.accountHolder = accountHolder;
  if (accountNumber) snapshot.accountNumber = accountNumber;
  if (branchCode) snapshot.branchCode = branchCode;
  if (accountType) snapshot.accountType = accountType;
  return snapshot;
}

export function hasConfiguredBankingDetails(
  details: CompanySettingsDTO | Record<string, unknown> | null | undefined,
): boolean {
  if (!details || typeof details !== 'object') return false;
  const bankName = String((details as any).bankName || (details as any).bank_name || '').trim();
  const accountNumber = String(
    (details as any).bankAccountNumber ||
      (details as any).accountNumber ||
      (details as any).bank_account_number ||
      (details as any).account_number ||
      '',
  ).trim();
  return Boolean(bankName && accountNumber);
}

export function toCompanyTaxSnapshot(
  settings: CompanySettingsDTO,
  policy: EffectiveTaxPolicyDTO,
  invoiceAmounts?: { subtotalCents: number; vatCents: number; totalCents: number },
): Record<string, unknown> {
  return {
    vat_enabled: policy.vatActive,
    vat_active: policy.vatActive,
    vat_policy_reason: policy.reason,
    vat_rate: policy.effectiveVatRatePercent,
    vat_rate_bps: policy.effectiveVatRateBps,
    configured_vat_rate_bps: policy.configuredVatRateBps,
    vat_registration_number: policy.vatRegistrationNumber,
    vat_effective_date: policy.vatEffectiveDate,
    company_name: settings.companyName,
    legal_entity_name: settings.legalEntityName,
    company_registration_number: settings.companyRegistrationNumber,
    support_email: settings.supportEmail,
    support_phone: settings.supportPhone,
    billing_email: settings.billingEmail,
    physical_address: settings.physicalAddress,
    postal_address: settings.postalAddress,
    ...(invoiceAmounts
      ? {
          subtotal_cents: invoiceAmounts.subtotalCents,
          vat_cents: invoiceAmounts.vatCents,
          total_cents: invoiceAmounts.totalCents,
        }
      : {}),
  };
}

function isMissingCompanySettingsSchemaError(error: any): boolean {
  const msg = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('company_settings') && (msg.includes('does not exist') || msg.includes('schema cache'))
  );
}

export async function getCompanySettingsFromSupabase(
  supabase: SupabaseClient,
): Promise<CompanySettingsDTO> {
  const { data, error } = await supabase
    .from('company_settings')
    .select(CANONICAL_COMPANY_SETTINGS_COLUMNS)
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    // Allow pre-0013 deployments or mocks without company_settings to fall back safely to unverified VAT-off defaults
    if (isMissingCompanySettingsSchemaError(error)) {
      return createVerifiedDefaultCompanySettings();
    }
    throw error;
  }

  return mapCompanySettingsRow(data);
}

export async function getPublicTaxSettingsFromSupabase(
  supabase: SupabaseClient,
  asOfDate?: string | Date | null,
): Promise<PublicTaxSettingsDTO> {
  const settings = await getCompanySettingsFromSupabase(supabase);
  return toPublicTaxSettingsDTO(settings, asOfDate);
}

export function validateAndBuildCompanySettingsUpdate(
  current: CompanySettingsDTO,
  input: UpdateCompanySettingsInput,
): CompanySettingsDTO {
  const next: CompanySettingsDTO = { ...current };

  if (input.companyName !== undefined) {
    const cleanName = cleanOptionalText(input.companyName, 160);
    if (!cleanName) {
      throw new ValidationError('Company / Trading Name is required.');
    }
    next.companyName = cleanName;
  }

  if (input.legalEntityName !== undefined) {
    next.legalEntityName = cleanOptionalText(input.legalEntityName, 200);
  }
  if (input.companyRegistrationNumber !== undefined) {
    next.companyRegistrationNumber = cleanOptionalText(input.companyRegistrationNumber, 100);
  }
  if (input.vatEnabled !== undefined) {
    if (typeof input.vatEnabled !== 'boolean') {
      throw new ValidationError('vatEnabled must be a boolean.');
    }
    next.vatEnabled = input.vatEnabled;
  }
  if (input.vatRegistrationNumber !== undefined) {
    next.vatRegistrationNumber = cleanOptionalText(input.vatRegistrationNumber, 100);
  }
  if (input.vatEffectiveDate !== undefined) {
    next.vatEffectiveDate = cleanDateIso(input.vatEffectiveDate);
  }

  if (input.defaultVatRateBps !== undefined) {
    const bps = Number(input.defaultVatRateBps);
    if (!Number.isInteger(bps) || bps < 0 || bps > 10000) {
      throw new ValidationError('Default VAT rate must be between 0% and 100%.');
    }
    next.defaultVatRateBps = bps;
    next.defaultVatRatePercent = bpsToVatPercent(bps);
  } else if (input.defaultVatRatePercent !== undefined) {
    const parsed = parseVatBasisPoints(input.defaultVatRatePercent, current.defaultVatRateBps);
    if (!parsed.valid) {
      throw new ValidationError(parsed.error || 'Invalid default VAT rate.');
    }
    next.defaultVatRateBps = parsed.bps;
    next.defaultVatRatePercent = parsed.percent;
  }

  if (input.supportPhone !== undefined) {
    const phone = cleanOptionalText(input.supportPhone, 60);
    if (!phone) {
      throw new ValidationError('Support WhatsApp / Phone number is required.');
    }
    next.supportPhone = phone;
  }

  if (input.supportEmail !== undefined) {
    const email = cleanOptionalText(input.supportEmail, 160);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('Valid support email address is required.');
    }
    next.supportEmail = email;
  }

  if (input.billingEmail !== undefined) {
    const email = cleanOptionalText(input.billingEmail, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('Billing email must be a valid email address.');
    }
    next.billingEmail = email;
  }

  if (input.websiteUrl !== undefined) {
    next.websiteUrl = cleanOptionalText(input.websiteUrl, 250);
  }
  if (input.physicalAddress !== undefined) {
    next.physicalAddress = cleanOptionalText(input.physicalAddress, 500);
  }
  if (input.postalAddress !== undefined) {
    next.postalAddress = cleanOptionalText(input.postalAddress, 500);
  }
  if (input.bankName !== undefined) {
    next.bankName = cleanOptionalText(input.bankName, 160);
  }
  if (input.bankAccountHolder !== undefined) {
    next.bankAccountHolder = cleanOptionalText(input.bankAccountHolder, 160);
  }
  if (input.bankAccountNumber !== undefined) {
    next.bankAccountNumber = cleanOptionalText(input.bankAccountNumber, 80);
  }
  if (input.bankBranchCode !== undefined) {
    next.bankBranchCode = cleanOptionalText(input.bankBranchCode, 40);
  }
  if (input.bankAccountType !== undefined) {
    next.bankAccountType = cleanOptionalText(input.bankAccountType, 80);
  }
  if (input.invoicePrefix !== undefined) {
    const prefix = cleanOptionalText(input.invoicePrefix, 16);
    if (!prefix || !/^[A-Za-z0-9_-]{2,16}$/.test(prefix)) {
      throw new ValidationError('Invoice prefix must be 2–16 alphanumeric, hyphen, or underscore characters.');
    }
    next.invoicePrefix = prefix.toUpperCase();
  }
  if (input.defaultPaymentTerms !== undefined) {
    next.defaultPaymentTerms = cleanOptionalText(input.defaultPaymentTerms, 80) || 'Due on Receipt';
  }
  if (input.defaultInvoiceNotes !== undefined) {
    next.defaultInvoiceNotes = cleanOptionalText(input.defaultInvoiceNotes, 2000);
  }

  // Enforce strict VAT activation gate matching SQL chk_company_settings_vat_activation
  if (next.vatEnabled) {
    if (!next.vatRegistrationNumber) {
      throw new ValidationError('VAT registration number is required before enabling VAT.');
    }
    if (!next.vatEffectiveDate) {
      throw new ValidationError('VAT effective registration date is required before enabling VAT.');
    }
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

export async function updateCompanySettingsInSupabase(
  supabase: SupabaseClient,
  input: UpdateCompanySettingsInput,
  actor: CompanySettingsActor,
): Promise<CompanySettingsDTO> {
  const actorRecord = await resolveActorAdminRecord(supabase, {
    id: actor.id || actor.authUserId || undefined,
    email: actor.email || undefined,
    fullName: actor.fullName || undefined,
  });
  if (!actorRecord || !actorRecord.isActive || !AUTHORIZED_SETTINGS_ADMIN_ROLES.has(actorRecord.role)) {
    throw new ValidationError('Active admin privileges are required to update company settings.');
  }

  const current = await getCompanySettingsFromSupabase(supabase);
  const next = validateAndBuildCompanySettingsUpdate(current, input);

  const upsertPayload = {
    id: 1,
    company_name: next.companyName,
    legal_entity_name: next.legalEntityName,
    company_registration_number: next.companyRegistrationNumber,
    vat_enabled: next.vatEnabled,
    vat_registration_number: next.vatRegistrationNumber,
    vat_effective_date: next.vatEffectiveDate,
    default_vat_rate_bps: next.defaultVatRateBps,
    default_currency: 'ZAR',
    support_phone: next.supportPhone,
    support_email: next.supportEmail,
    billing_email: next.billingEmail,
    website_url: next.websiteUrl,
    physical_address: next.physicalAddress,
    postal_address: next.postalAddress,
    bank_name: next.bankName,
    bank_account_holder: next.bankAccountHolder,
    bank_account_number: next.bankAccountNumber,
    bank_branch_code: next.bankBranchCode,
    bank_account_type: next.bankAccountType,
    invoice_prefix: next.invoicePrefix,
    default_payment_terms: next.defaultPaymentTerms,
    default_invoice_notes: next.defaultInvoiceNotes,
    updated_by: actorRecord.userId || null,
  };

  const { data: savedRow, error: saveError } = await supabase
    .from('company_settings')
    .upsert(upsertPayload, { onConflict: 'id' })
    .select(CANONICAL_COMPANY_SETTINGS_COLUMNS)
    .single();

  if (saveError) throw saveError;

  const savedDto = mapCompanySettingsRow(savedRow);

  const { error: auditError } = await supabase
    .from('audit_logs')
    .insert({
      actor_id: actorRecord.userId || actorRecord.id || null,
      actor_name: actorRecord.fullName || actor.fullName || actorRecord.email || 'Admin User',
      actor_role: actorRecord.role || actor.role || 'admin',
      category: 'system',
      target_type: 'company_settings',
      target_id: '1',
      action: 'UPDATE_COMPANY_SETTINGS',
      description: `Updated company & tax configuration (VAT enabled: ${savedDto.vatEnabled ? 'YES' : 'NO'}, default rate: ${savedDto.defaultVatRatePercent}%).`,
      metadata: {
        vat_enabled_changed: current.vatEnabled !== savedDto.vatEnabled,
        vat_enabled: savedDto.vatEnabled,
        vat_effective_date: savedDto.vatEffectiveDate,
        vat_registration_number: savedDto.vatRegistrationNumber,
        default_vat_rate_bps: savedDto.defaultVatRateBps,
        bank_configured: Boolean(savedDto.bankName && savedDto.bankAccountNumber),
      },
    })
    .select(CANONICAL_AUDIT_LOG_COLUMNS)
    .single();

  if (auditError) {
    console.warn('[CompanySettingsService] Audit log insert warning:', auditError.message);
  }

  return savedDto;
}
