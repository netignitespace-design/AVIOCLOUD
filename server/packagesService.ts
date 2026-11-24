/**
 * AVIO CLOUD — Authoritative Service & Package Pricing Service
 *
 * Uses Supabase `public.service_packages` as the single authoritative source of truth
 * for public pricing, onboarding checkout, invoicing, and admin package management,
 * and records every pricing/availability mutation to append-only `public.audit_logs`.
 *
 * Financial arithmetic rules:
 * - All monetary values are stored and computed in integer ZAR cents.
 * - VAT calculations use integer basis points (0..10000) to eliminate floating-point drift.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import {
  ValidationError,
  NotFoundError,
  ConflictError,
  resolveActorAdminRecord,
  isValidUuid,
} from './followupsService.js';
import { CANONICAL_AUDIT_LOG_COLUMNS } from './crmAdapter.js';
import {
  bpsToVatPercent,
  calculateVatCentsBigInt,
  parseVatBasisPoints as parseVatBasisPointsShared,
} from '../shared/financialMath.js';
import {
  EffectiveTaxPolicyDTO,
  getCompanySettingsFromSupabase,
  getEffectiveTaxPolicy,
} from './companySettingsService.js';

export type ServicePackageCategory = 'hosting' | 'care' | 'design' | 'custom';
export type ServicePackageBillingInterval = 'monthly' | 'annual' | 'once_off';

export const VALID_PACKAGE_CATEGORIES: readonly ServicePackageCategory[] = [
  'hosting',
  'care',
  'design',
  'custom',
];

export const VALID_PACKAGE_BILLING_INTERVALS: readonly ServicePackageBillingInterval[] = [
  'monthly',
  'annual',
  'once_off',
];

export const AUTHORIZED_PACKAGE_ADMIN_ROLES = new Set(['super_admin', 'admin', 'operator']);

export const CANONICAL_SERVICE_PACKAGE_COLUMNS =
  'id, name, category, description, subtotal_cents, vat_rate, total_cents, billing_interval, features, is_active, display_order, created_at, updated_at';

/**
 * Maps legacy human-readable service names from older URL params or forms
 * to canonical `public.service_packages.id` slugs.
 */
export const PACKAGE_DISPLAY_ALIAS_MAP: Record<string, string> = {
  'managed hosting': 'hosting-essential',
  'managed hosting essential': 'hosting-essential',
  essential: 'hosting-essential',
  'website care': 'hosting-plus',
  'website care & maintenance': 'hosting-plus',
  'managed hosting plus': 'hosting-plus',
  'managed hosting plus (website care)': 'hosting-plus',
  'systems management': 'hosting-enterprise',
  'systems management & devsecops': 'hosting-enterprise',
  'managed hosting enterprise': 'hosting-enterprise',
  'managed hosting enterprise (systems management)': 'hosting-enterprise',
  'custom build': 'custom-build',
  'custom development': 'custom-build',
  'custom platform development': 'custom-build',
  'custom cloud application & engineering': 'custom-build',
};

export interface PackageAdminActor {
  id?: string | null;
  authUserId?: string | null;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
}

export interface ServicePackageReferenceCounts {
  subscriptions: number;
  orders: number;
  invoices: number;
  checkoutSessions: number;
  totalReferences: number;
}

export interface ServicePackageDTO {
  id: string;
  name: string;
  category: ServicePackageCategory;
  description: string;
  subtotalCents: number;
  vatRate: number;
  vatCents: number;
  totalCents: number;
  billingInterval: ServicePackageBillingInterval;
  features: string[];
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  referenceCounts?: ServicePackageReferenceCounts;
}

export interface CreateServicePackageInput {
  id: string;
  name: string;
  category: ServicePackageCategory;
  description: string;
  subtotalCents: number;
  vatRate?: number;
  billingInterval: ServicePackageBillingInterval;
  features?: string[];
  isActive?: boolean;
  displayOrder?: number;
}

export interface UpdateServicePackageInput {
  id?: string;
  name?: string;
  category?: ServicePackageCategory;
  description?: string;
  subtotalCents?: number;
  vatRate?: number;
  billingInterval?: ServicePackageBillingInterval;
  features?: string[];
  isActive?: boolean;
  displayOrder?: number;
}

/**
 * Validates and converts a VAT percentage (0..100, up to 2 decimal places)
 * into integer basis points (e.g. 15 -> 1500, 15.5 -> 1550) so all VAT math
 * executes in integer space with zero floating-point drift.
 */
export function parseVatBasisPoints(vatRate: unknown, fallbackBps = 0): number {
  const result = parseVatBasisPointsShared(vatRate, fallbackBps);
  if (!result.valid) {
    throw new ValidationError(result.error || 'VAT rate must be a valid percentage between 0 and 100.');
  }
  return result.bps;
}

/**
 * Calculates integer VAT cents from integer subtotal cents and VAT rate using BigInt half-up math.
 */
export function calculateVatCents(subtotalCents: number, vatRate: unknown, fallbackBps = 0): number {
  if (!Number.isSafeInteger(subtotalCents) || subtotalCents < 0) {
    throw new ValidationError('Subtotal must be a non-negative integer in cents.');
  }
  const vatBps = parseVatBasisPoints(vatRate, fallbackBps);
  return calculateVatCentsBigInt(subtotalCents, vatBps);
}

/**
 * Authoritative package financial breakdown computed exclusively in integer ZAR cents
 * using deterministic BigInt half-up rounding. Defaults to 0% when VAT rate is unspecified.
 */
export function calculatePackageFinancials(
  subtotalCentsInput: unknown,
  vatRateInput: unknown = 0,
  fallbackBps = 0,
): {
  subtotalCents: number;
  vatRate: number;
  vatCents: number;
  totalCents: number;
} {
  const numSubtotal = Number(subtotalCentsInput);
  if (!Number.isSafeInteger(numSubtotal) || numSubtotal < 0) {
    throw new ValidationError('Package price (subtotalCents) must be a non-negative integer in cents.');
  }
  if (numSubtotal > 1_000_000_000) {
    throw new ValidationError('Package price exceeds maximum supported integer bounds.');
  }

  const vatBps = parseVatBasisPoints(vatRateInput, fallbackBps);
  const vatCents = calculateVatCentsBigInt(numSubtotal, vatBps);
  const totalCents = numSubtotal + vatCents;

  return {
    subtotalCents: numSubtotal,
    vatRate: bpsToVatPercent(vatBps),
    vatCents,
    totalCents,
  };
}

export function validatePackageSlug(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new ValidationError('Package ID slug is required.');
  }
  const slug = rawId.trim().toLowerCase();
  if (slug.length < 2 || slug.length > 64) {
    throw new ValidationError('Package ID must be between 2 and 64 characters.');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ValidationError(
      'Package ID may only contain lowercase letters, numbers, and single hyphens (e.g. hosting-pro).'
    );
  }
  return slug;
}

function validateCategory(raw: unknown): ServicePackageCategory {
  if (typeof raw !== 'string') {
    throw new ValidationError(`Category must be one of: ${VALID_PACKAGE_CATEGORIES.join(', ')}.`);
  }
  const clean = raw.trim().toLowerCase() as ServicePackageCategory;
  if (!VALID_PACKAGE_CATEGORIES.includes(clean)) {
    throw new ValidationError(`Invalid category "${raw}". Allowed: ${VALID_PACKAGE_CATEGORIES.join(', ')}.`);
  }
  return clean;
}

function validateBillingInterval(raw: unknown): ServicePackageBillingInterval {
  if (typeof raw !== 'string') {
    throw new ValidationError(
      `Billing interval must be one of: ${VALID_PACKAGE_BILLING_INTERVALS.join(', ')}.`
    );
  }
  const clean = raw.trim().toLowerCase() as ServicePackageBillingInterval;
  if (!VALID_PACKAGE_BILLING_INTERVALS.includes(clean)) {
    throw new ValidationError(
      `Invalid billing interval "${raw}". Allowed: ${VALID_PACKAGE_BILLING_INTERVALS.join(', ')}.`
    );
  }
  return clean;
}

function validateFeatures(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new ValidationError('Features must be a list of strings.');
  }
  if (raw.length > 30) {
    throw new ValidationError('Packages may include at most 30 feature items.');
  }
  const cleaned: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      throw new ValidationError('Each feature entry must be a string.');
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > 240) {
      throw new ValidationError('Each feature description must be 240 characters or fewer.');
    }
    cleaned.push(trimmed);
  }
  return cleaned;
}

function validateDisplayOrder(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return 0;
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num < 0 || num > 10000) {
    throw new ValidationError('Display order must be a non-negative integer.');
  }
  return num;
}

export function resolvePackageLookupId(rawIdOrAlias: string): string {
  const trimmed = String(rawIdOrAlias || '').trim();
  if (!trimmed) return '';
  const alias = PACKAGE_DISPLAY_ALIAS_MAP[trimmed.toLowerCase()];
  return alias || trimmed.toLowerCase();
}

export function toServicePackageDTO(
  row: any,
  referenceCounts?: ServicePackageReferenceCounts,
  effectiveTaxPolicy?: EffectiveTaxPolicyDTO,
): ServicePackageDTO {
  const subtotalCents = Math.max(0, Math.trunc(Number(row.subtotal_cents ?? 0)));

  let effectiveBps = 0;
  let vatCents = 0;
  let totalCents = subtotalCents;

  if (effectiveTaxPolicy) {
    if (effectiveTaxPolicy.vatActive) {
      const parsedRowRate = parseVatBasisPointsShared(
        row.vat_rate ?? effectiveTaxPolicy.effectiveVatRatePercent,
        effectiveTaxPolicy.effectiveVatRateBps,
      );
      effectiveBps = parsedRowRate.valid ? parsedRowRate.bps : effectiveTaxPolicy.effectiveVatRateBps;
      vatCents = calculateVatCentsBigInt(subtotalCents, effectiveBps);
      totalCents = subtotalCents + vatCents;
    } else {
      effectiveBps = 0;
      vatCents = 0;
      totalCents = subtotalCents;
    }
  } else {
    const parsedRowRate = parseVatBasisPointsShared(row.vat_rate ?? 0, 0);
    effectiveBps = parsedRowRate.valid ? parsedRowRate.bps : 0;
    vatCents = calculateVatCentsBigInt(subtotalCents, effectiveBps);
    totalCents =
      row.total_cents !== undefined && row.total_cents !== null
        ? Math.max(0, Math.trunc(Number(row.total_cents)))
        : subtotalCents + vatCents;
  }

  const featuresList = Array.isArray(row.features)
    ? row.features.map((f: any) => String(f || '').trim()).filter(Boolean)
    : [];

  const dto: ServicePackageDTO = {
    id: String(row.id),
    name: String(row.name || '').replace(/\s+/g, ' ').trim(),
    category: (VALID_PACKAGE_CATEGORIES.includes(row.category) ? row.category : 'hosting') as ServicePackageCategory,
    description: String(row.description || ''),
    subtotalCents,
    vatRate: bpsToVatPercent(effectiveBps),
    vatCents: Math.max(0, totalCents - subtotalCents),
    totalCents,
    billingInterval: (VALID_PACKAGE_BILLING_INTERVALS.includes(row.billing_interval)
      ? row.billing_interval
      : 'monthly') as ServicePackageBillingInterval,
    features: featuresList,
    isActive: row.is_active !== false,
    displayOrder: Number(row.display_order ?? 0),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };

  if (referenceCounts) {
    dto.referenceCounts = referenceCounts;
  }

  return dto;
}

function buildAuditSnapshot(row: any) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    subtotalCents: Number(row.subtotal_cents),
    vatRate: Number(row.vat_rate ?? 0),
    totalCents: Number(row.total_cents),
    billingInterval: row.billing_interval,
    features: Array.isArray(row.features) ? row.features : [],
    isActive: row.is_active !== false,
    displayOrder: Number(row.display_order ?? 0),
  };
}

async function resolvePackageAuditActor(
  supabase: SupabaseClient,
  actor?: PackageAdminActor | null
): Promise<{
  actorId: string;
  actorName: string;
  actorEmail: string | null;
  actorRole: string;
}> {
  if (!actor) {
    throw new ValidationError('Authenticated administrator context is required for service package operations.');
  }

  let actorId: string | null = null;
  let actorName = actor.fullName?.trim() || 'Administrator';
  let actorEmail = actor.email?.trim() || null;
  let actorRole = actor.role?.trim() || 'admin';

  try {
    const resolved = await resolveActorAdminRecord(supabase, {
      id: actor.authUserId || actor.id || undefined,
      email: actor.email || undefined,
      fullName: actor.fullName || undefined,
    });

    if (resolved) {
      if (resolved.isActive === false) {
        throw new ValidationError('Inactive administrator account cannot perform service package operations.');
      }
      if (resolved.role && !AUTHORIZED_PACKAGE_ADMIN_ROLES.has(String(resolved.role).trim().toLowerCase())) {
        throw new ValidationError('Unauthorized administrator role for service package operations.');
      }
      // Note: audit_logs.actor_id REFERENCES auth.users(id).
      // We must strictly use resolved.userId (admin_users.user_id), NEVER resolved.id (admin_users.id).
      if (resolved.userId && isValidUuid(resolved.userId)) {
        actorId = resolved.userId;
      }
      if (resolved.fullName) actorName = resolved.fullName;
      if (resolved.email) actorEmail = resolved.email;
      if (resolved.role) actorRole = resolved.role;
    }
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    console.warn('[PackagesService] Notice resolving actor admin_users record:', err);
  }

  // Fallback to verified authUserId from authenticated session context
  if (!actorId && actor.authUserId && isValidUuid(actor.authUserId)) {
    actorId = actor.authUserId;
  }

  // Fail safely if no valid auth.users UUID can be resolved for audit logging
  if (!actorId || !isValidUuid(actorId)) {
    throw new ValidationError(
      'Authenticated administrator auth user ID could not be resolved for audit logging.'
    );
  }

  if (!actorRole || !AUTHORIZED_PACKAGE_ADMIN_ROLES.has(String(actorRole).trim().toLowerCase())) {
    throw new ValidationError('Unauthorized administrator role for service package operations.');
  }

  return {
    actorId,
    actorName,
    actorEmail,
    actorRole,
  };
}

async function recordPackageAuditLog(
  supabase: SupabaseClient,
  params: {
    actor?: PackageAdminActor | null;
    actorCtx?: {
      actorId: string;
      actorName: string;
      actorEmail: string | null;
      actorRole: string;
    };
    ipAddress?: string | null;
    packageId: string;
    action: 'PACKAGE_CREATED' | 'PACKAGE_UPDATED' | 'PACKAGE_ACTIVATED' | 'PACKAGE_DEACTIVATED' | 'PACKAGE_DELETED';
    description: string;
    previousValues: Record<string, any> | null;
    newValues: Record<string, any> | null;
    changedFields?: string[];
  }
) {
  const actorCtx = params.actorCtx || (await resolvePackageAuditActor(supabase, params.actor));

  const { error } = await supabase.from('audit_logs').insert({
    actor_id: actorCtx.actorId,
    actor_name: actorCtx.actorName,
    actor_role: actorCtx.actorRole,
    category: 'financial',
    target_type: 'service_package',
    target_id: params.packageId,
    action: params.action,
    description: params.description,
    metadata: {
      packageId: params.packageId,
      actorEmail: actorCtx.actorEmail,
      changedFields: params.changedFields || [],
      previousValues: params.previousValues,
      newValues: params.newValues,
    },
    ip_address: params.ipAddress || null,
  });

  if (error) {
    console.error('[PackagesService] Failed to insert audit_logs entry:', {
      packageId: params.packageId,
      action: params.action,
      error: error.message,
    });
    throw error;
  }
}

/**
 * Public active service catalogue query (excludes inactive packages and internal metadata).
 */
export async function listPublicServicePackagesFromSupabase(
  supabase: SupabaseClient
): Promise<ServicePackageDTO[]> {
  const [settings, pkgRes] = await Promise.all([
    getCompanySettingsFromSupabase(supabase),
    supabase
      .from('service_packages')
      .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (pkgRes.error) {
    throw pkgRes.error;
  }

  const taxPolicy = getEffectiveTaxPolicy(settings);
  return (pkgRes.data || []).map((row: any) => toServicePackageDTO(row, undefined, taxPolicy));
}

/**
 * Admin catalogue query returning both active and inactive packages plus reference counts.
 */
export async function listAdminServicePackagesFromSupabase(
  supabase: SupabaseClient
): Promise<ServicePackageDTO[]> {
  const [settings, pkgRes] = await Promise.all([
    getCompanySettingsFromSupabase(supabase),
    supabase
      .from('service_packages')
      .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (pkgRes.error) {
    throw pkgRes.error;
  }
  const data = pkgRes.data;
  const taxPolicy = getEffectiveTaxPolicy(settings);

  const refCountsMap = new Map<string, ServicePackageReferenceCounts>();
  const ensureCounts = (pkgId: string) => {
    let entry = refCountsMap.get(pkgId);
    if (!entry) {
      entry = { subscriptions: 0, orders: 0, invoices: 0, checkoutSessions: 0, totalReferences: 0 };
      refCountsMap.set(pkgId, entry);
    }
    return entry;
  };

  const [
    { data: srvRows, error: srvErr },
    { data: ordRows, error: ordErr },
    { data: invRows, error: invErr },
    { data: sessionRows, error: sessionErr },
  ] = await Promise.all([
    supabase.from('management_services').select('package_id'),
    supabase.from('direct_orders').select('package_id'),
    supabase.from('invoices').select('metadata'),
    supabase.from('checkout_sessions').select('metadata'),
  ]);

  if (srvErr) throw srvErr;
  if (ordErr) throw ordErr;
  if (invErr) throw invErr;
  if (sessionErr) throw sessionErr;

  for (const srv of srvRows || []) {
    if (srv?.package_id) {
      const c = ensureCounts(String(srv.package_id));
      c.subscriptions += 1;
      c.totalReferences += 1;
    }
  }
  for (const ord of ordRows || []) {
    if (ord?.package_id) {
      const c = ensureCounts(String(ord.package_id));
      c.orders += 1;
      c.totalReferences += 1;
    }
  }
  const extractMetaPkgIds = (meta: any): string[] => {
    if (!meta || typeof meta !== 'object') return [];
    const ids = new Set<string>();
    const add = (val: unknown) => {
      if (typeof val === 'string' && val.trim()) ids.add(val.trim().toLowerCase());
    };
    add(meta.packageId);
    add(meta.package_id);
    if (Array.isArray(meta.packageIds)) {
      for (const pid of meta.packageIds) add(pid);
    }
    if (Array.isArray(meta.packageSnapshots)) {
      for (const snap of meta.packageSnapshots) add(snap?.packageId || snap?.id);
    }
    return Array.from(ids);
  };

  for (const inv of invRows || []) {
    for (const pid of extractMetaPkgIds(inv?.metadata)) {
      const c = ensureCounts(pid);
      c.invoices += 1;
      c.totalReferences += 1;
    }
  }
  for (const session of sessionRows || []) {
    for (const pid of extractMetaPkgIds(session?.metadata)) {
      const c = ensureCounts(pid);
      c.checkoutSessions += 1;
      c.totalReferences += 1;
    }
  }

  return (data || []).map((row: any) =>
    toServicePackageDTO(
      row,
      refCountsMap.get(String(row.id)) || {
        subscriptions: 0,
        orders: 0,
        invoices: 0,
        checkoutSessions: 0,
        totalReferences: 0,
      },
      taxPolicy,
    )
  );
}

/**
 * Resolves a single authoritative service package by canonical ID slug or display alias.
 */
export async function getServicePackageByIdFromSupabase(
  supabase: SupabaseClient,
  idOrAlias: string,
  options?: { activeOnly?: boolean }
): Promise<ServicePackageDTO | null> {
  const canonicalId = resolvePackageLookupId(idOrAlias);
  if (!canonicalId) return null;

  let query = supabase
    .from('service_packages')
    .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
    .eq('id', canonicalId);

  if (options?.activeOnly) {
    query = query.eq('is_active', true);
  }

  const [settings, pkgRes] = await Promise.all([
    getCompanySettingsFromSupabase(supabase),
    query.maybeSingle(),
  ]);
  if (pkgRes.error) throw pkgRes.error;
  if (!pkgRes.data) return null;

  return toServicePackageDTO(pkgRes.data, undefined, getEffectiveTaxPolicy(settings));
}

/**
 * Creates a new service package in `public.service_packages` and records an immutable audit log.
 */
export async function createServicePackageInSupabase(
  supabase: SupabaseClient,
  input: CreateServicePackageInput,
  actor?: PackageAdminActor | null,
  ipAddress?: string | null
): Promise<ServicePackageDTO> {
  const actorCtx = await resolvePackageAuditActor(supabase, actor);
  const settings = await getCompanySettingsFromSupabase(supabase);
  const taxPolicy = getEffectiveTaxPolicy(settings);

  const id = validatePackageSlug(input?.id);
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    throw new ValidationError('Package name must be between 2 and 120 characters.');
  }

  const description = typeof input?.description === 'string' ? input.description.trim() : '';
  if (description.length < 4 || description.length > 1000) {
    throw new ValidationError('Package description must be between 4 and 1000 characters.');
  }

  const category = validateCategory(input?.category);
  const billingInterval = validateBillingInterval(input?.billingInterval);
  const financials = calculatePackageFinancials(
    input?.subtotalCents,
    input?.vatRate !== undefined ? input.vatRate : taxPolicy.effectiveVatRatePercent,
    taxPolicy.effectiveVatRateBps,
  );
  const features = validateFeatures(input?.features);
  const displayOrder = validateDisplayOrder(input?.displayOrder);
  const isActive = input?.isActive === undefined ? true : Boolean(input.isActive);

  // Check duplicate ID
  const { data: existing, error: dupCheckErr } = await supabase
    .from('service_packages')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (dupCheckErr) throw dupCheckErr;
  if (existing) {
    throw new ConflictError(`A service package with ID "${id}" already exists.`);
  }

  const { data: inserted, error: insertErr } = await supabase
    .from('service_packages')
    .insert({
      id,
      name,
      category,
      description,
      subtotal_cents: financials.subtotalCents,
      vat_rate: financials.vatRate,
      total_cents: financials.totalCents,
      billing_interval: billingInterval,
      features,
      is_active: isActive,
      display_order: displayOrder,
    })
    .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
    .single();

  if (insertErr) {
    if (insertErr.code === '23505') {
      throw new ConflictError(`A service package with ID "${id}" already exists.`);
    }
    throw insertErr;
  }

  await recordPackageAuditLog(supabase, {
    actor,
    actorCtx,
    ipAddress,
    packageId: inserted.id,
    action: 'PACKAGE_CREATED',
    description: `Created service package "${inserted.name}" (${inserted.id}) at R${(financials.subtotalCents / 100).toFixed(2)} ex VAT / R${(financials.totalCents / 100).toFixed(2)} incl ${financials.vatRate}% VAT (${billingInterval}).`,
    previousValues: null,
    newValues: buildAuditSnapshot(inserted),
    changedFields: Object.keys(buildAuditSnapshot(inserted)),
  });

  return toServicePackageDTO(
    inserted,
    {
      subscriptions: 0,
      orders: 0,
      invoices: 0,
      checkoutSessions: 0,
      totalReferences: 0,
    },
    taxPolicy
  );
}

/**
 * Updates an existing service package in `public.service_packages` without mutating
 * historical invoices or existing subscription `agreed_price_cents`.
 */
export async function updateServicePackageInSupabase(
  supabase: SupabaseClient,
  rawId: string,
  patch: UpdateServicePackageInput,
  actor?: PackageAdminActor | null,
  ipAddress?: string | null
): Promise<ServicePackageDTO> {
  const actorCtx = await resolvePackageAuditActor(supabase, actor);
  const id = validatePackageSlug(rawId);

  if (patch?.id !== undefined && String(patch.id).trim().toLowerCase() !== id) {
    throw new ValidationError('Package ID slug cannot be changed after creation.');
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('service_packages')
    .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw new NotFoundError(`Service package "${id}" was not found.`);
  }

  const prevSnapshot = buildAuditSnapshot(existing);

  const nextName =
    patch.name !== undefined ? String(patch.name).trim() : String(existing.name || '').trim();
  if (nextName.length < 2 || nextName.length > 120) {
    throw new ValidationError('Package name must be between 2 and 120 characters.');
  }

  const nextDescription =
    patch.description !== undefined
      ? String(patch.description).trim()
      : String(existing.description || '').trim();
  if (nextDescription.length < 4 || nextDescription.length > 1000) {
    throw new ValidationError('Package description must be between 4 and 1000 characters.');
  }

  const nextCategory =
    patch.category !== undefined ? validateCategory(patch.category) : validateCategory(existing.category);
  const nextInterval =
    patch.billingInterval !== undefined
      ? validateBillingInterval(patch.billingInterval)
      : validateBillingInterval(existing.billing_interval);

  const settings = await getCompanySettingsFromSupabase(supabase);
  const taxPolicy = getEffectiveTaxPolicy(settings);
  const nextSubtotalCents =
    patch.subtotalCents !== undefined ? Number(patch.subtotalCents) : Number(existing.subtotal_cents);
  const nextVatRate =
    patch.vatRate !== undefined
      ? Number(patch.vatRate)
      : existing.vat_rate !== undefined && existing.vat_rate !== null
        ? Number(existing.vat_rate)
        : taxPolicy.effectiveVatRatePercent;
  const financials = calculatePackageFinancials(nextSubtotalCents, nextVatRate, taxPolicy.effectiveVatRateBps);

  const nextFeatures =
    patch.features !== undefined
      ? validateFeatures(patch.features)
      : Array.isArray(existing.features)
        ? existing.features
        : [];
  const nextDisplayOrder =
    patch.displayOrder !== undefined
      ? validateDisplayOrder(patch.displayOrder)
      : Number(existing.display_order ?? 0);
  const nextIsActive =
    patch.isActive !== undefined ? Boolean(patch.isActive) : existing.is_active !== false;

  const { data: updated, error: updateErr } = await supabase
    .from('service_packages')
    .update({
      name: nextName,
      category: nextCategory,
      description: nextDescription,
      subtotal_cents: financials.subtotalCents,
      vat_rate: financials.vatRate,
      total_cents: financials.totalCents,
      billing_interval: nextInterval,
      features: nextFeatures,
      is_active: nextIsActive,
      display_order: nextDisplayOrder,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
    .single();

  if (updateErr) throw updateErr;

  const newSnapshot = buildAuditSnapshot(updated);
  const changedFields = (Object.keys(newSnapshot) as Array<keyof typeof newSnapshot>).filter(
    (key) => JSON.stringify(prevSnapshot[key]) !== JSON.stringify(newSnapshot[key])
  );

  if (changedFields.length > 0) {
    let action: 'PACKAGE_UPDATED' | 'PACKAGE_ACTIVATED' | 'PACKAGE_DEACTIVATED' = 'PACKAGE_UPDATED';
    if (changedFields.length === 1 && changedFields[0] === 'isActive') {
      action = nextIsActive ? 'PACKAGE_ACTIVATED' : 'PACKAGE_DEACTIVATED';
    }

    const changeParts: string[] = [];
    if (prevSnapshot.subtotalCents !== newSnapshot.subtotalCents) {
      changeParts.push(
        `subtotal R${(prevSnapshot.subtotalCents / 100).toFixed(2)} -> R${(newSnapshot.subtotalCents / 100).toFixed(2)}`
      );
    }
    if (prevSnapshot.vatRate !== newSnapshot.vatRate) {
      changeParts.push(`VAT ${prevSnapshot.vatRate}% -> ${newSnapshot.vatRate}%`);
    }
    if (prevSnapshot.billingInterval !== newSnapshot.billingInterval) {
      changeParts.push(`interval ${prevSnapshot.billingInterval} -> ${newSnapshot.billingInterval}`);
    }
    if (prevSnapshot.isActive !== newSnapshot.isActive) {
      changeParts.push(`status ${prevSnapshot.isActive ? 'active' : 'inactive'} -> ${newSnapshot.isActive ? 'active' : 'inactive'}`);
    }
    if (prevSnapshot.name !== newSnapshot.name) {
      changeParts.push(`name "${prevSnapshot.name}" -> "${newSnapshot.name}"`);
    }

    const summaryText =
      changeParts.length > 0
        ? changeParts.join('; ')
        : `updated ${changedFields.join(', ')}`;

    await recordPackageAuditLog(supabase, {
      actor,
      actorCtx,
      ipAddress,
      packageId: id,
      action,
      description: `Updated package "${updated.name}" (${id}): ${summaryText}.`,
      previousValues: prevSnapshot,
      newValues: newSnapshot,
      changedFields: changedFields as string[],
    });
  }

  return toServicePackageDTO(updated, undefined, taxPolicy);
}

/**
 * Safely deletes an unreferenced package, or throws 409 ConflictError if referenced by any
 * existing subscription (`management_services`), order (`direct_orders`), or invoice (`invoices`).
 */
export async function deleteServicePackageInSupabase(
  supabase: SupabaseClient,
  rawId: string,
  actor?: PackageAdminActor | null,
  ipAddress?: string | null
): Promise<{ deleted: true; id: string }> {
  const actorCtx = await resolvePackageAuditActor(supabase, actor);
  const id = validatePackageSlug(rawId);

  const { data: existing, error: fetchErr } = await supabase
    .from('service_packages')
    .select(CANONICAL_SERVICE_PACKAGE_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw new NotFoundError(`Service package "${id}" was not found.`);
  }

  const [
    { data: srvRefs, error: srvErr },
    { data: ordRefs, error: ordErr },
    { data: invRows, error: invErr },
    { data: sessRows, error: sessErr },
  ] = await Promise.all([
    supabase.from('management_services').select('id').eq('package_id', id).limit(1),
    supabase.from('direct_orders').select('id').eq('package_id', id).limit(1),
    supabase.from('invoices').select('id, metadata'),
    supabase.from('checkout_sessions').select('id, metadata'),
  ]);

  if (srvErr) throw srvErr;
  if (ordErr) throw ordErr;
  if (invErr) throw invErr;
  if (sessErr) throw sessErr;

  const metadataReferencesPackage = (meta: any): boolean => {
    if (!meta || typeof meta !== 'object') return false;
    const norm = (val: unknown) => (typeof val === 'string' ? val.trim().toLowerCase() : '');
    if (norm(meta.packageId) === id || norm(meta.package_id) === id) return true;
    if (Array.isArray(meta.packageIds) && meta.packageIds.some((pid: any) => norm(pid) === id)) {
      return true;
    }
    if (
      Array.isArray(meta.packageSnapshots) &&
      meta.packageSnapshots.some((s: any) => norm(s?.packageId || s?.id) === id)
    ) {
      return true;
    }
    return false;
  };

  const hasSrvRef = Boolean(srvRefs && srvRefs.length > 0);
  const hasOrdRef = Boolean(ordRefs && ordRefs.length > 0);
  const hasInvRef = (invRows || []).some((inv: any) => metadataReferencesPackage(inv?.metadata));
  const hasSessRef = (sessRows || []).some((sess: any) => metadataReferencesPackage(sess?.metadata));

  const blockingSources: string[] = [];
  if (hasSrvRef) blockingSources.push('client subscriptions');
  if (hasOrdRef) blockingSources.push('direct orders');
  if (hasInvRef) blockingSources.push('invoices');
  if (hasSessRef) blockingSources.push('checkout sessions');

  if (blockingSources.length > 0) {
    throw new ConflictError(
      `Cannot permanently delete "${existing.name}" (${id}) because it is referenced by existing ${blockingSources.join(', ')}. Deactivate the package instead to preserve historical records.`
    );
  }

  const prevSnapshot = buildAuditSnapshot(existing);

  const { data: deletedRows, error: delErr } = await supabase
    .from('service_packages')
    .delete()
    .eq('id', id)
    .select('id');

  if (delErr) {
    if (delErr.code === '23503') {
      throw new ConflictError(
        `Cannot permanently delete "${existing.name}" (${id}) because it is referenced by existing database records. Deactivate the package instead.`
      );
    }
    throw delErr;
  }

  if (!deletedRows || deletedRows.length === 0) {
    throw new NotFoundError(`Service package "${id}" was not found or was already deleted.`);
  }

  try {
    await recordPackageAuditLog(supabase, {
      actor,
      actorCtx,
      ipAddress,
      packageId: id,
      action: 'PACKAGE_DELETED',
      description: `Deleted unreferenced service package "${existing.name}" (${id}).`,
      previousValues: prevSnapshot,
      newValues: null,
      changedFields: ['deleted'],
    });
  } catch (auditErr) {
    // Compensating rollback to avoid an unaudited deletion when executing outside a single SQL transaction
    try {
      await supabase.from('service_packages').insert({
        id: existing.id,
        name: existing.name,
        category: existing.category,
        description: existing.description,
        subtotal_cents: existing.subtotal_cents,
        vat_rate: existing.vat_rate,
        total_cents: existing.total_cents,
        billing_interval: existing.billing_interval,
        features: existing.features,
        is_active: existing.is_active,
        display_order: existing.display_order,
        created_at: existing.created_at,
        updated_at: existing.updated_at,
      });
    } catch (rollbackErr) {
      console.error('[PackagesService] Failed compensating rollback after audit_logs error:', rollbackErr);
    }
    throw auditErr;
  }

  return { deleted: true, id };
}

/**
 * Queries append-only package pricing audit logs from `public.audit_logs`.
 */
export async function listServicePackageAuditLogsFromSupabase(
  supabase: SupabaseClient,
  options?: { packageId?: string; limit?: number }
) {
  const limit = Math.min(Math.max(Number(options?.limit) || 50, 1), 200);

  let query = supabase
    .from('audit_logs')
    .select(CANONICAL_AUDIT_LOG_COLUMNS)
    .eq('target_type', 'service_package')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (options?.packageId && options.packageId.trim()) {
    query = query.eq('target_id', options.packageId.trim().toLowerCase());
  }

  const { data, error } = await query;
  if (error) throw error;

  return (data || []).map((row: any) => ({
    id: row.id,
    actorId: row.actor_id,
    actorName: row.actor_name || 'Administrator',
    actorRole: row.actor_role || 'admin',
    category: row.category || 'financial',
    targetType: row.target_type,
    targetId: row.target_id,
    action: row.action,
    description: row.description,
    metadata: row.metadata || {},
    ipAddress: row.ip_address || null,
    createdAt: row.created_at,
  }));
}
