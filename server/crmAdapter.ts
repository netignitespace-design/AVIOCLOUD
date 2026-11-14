/**
 * AVIO CLOUD — Canonical CRM Bidirectional Adapter
 *
 * Implements a strict, typed bidirectional mapping layer between the canonical
 * Supabase PostgreSQL schema (defined in supabase/migrations/0001_identity_and_crm.sql,
 * 0002_services_and_deliverables.sql, 0005_affiliate_engine_and_governance.sql,
 * and 0008_followups_and_reminders.sql) and the application-facing CRM domain model.
 *
 * Authoritative Canonical Columns on public.management_leads:
 * - id (UUID)
 * - lead_source (TEXT)
 * - business_name (TEXT)
 * - contact_name (TEXT)
 * - email (TEXT)
 * - phone (TEXT)
 * - service_interested (TEXT)
 * - budget_range (TEXT)
 * - pipeline_stage (TEXT CHECK IN ('new','contacted','discovery','proposal','negotiation','won','lost'))
 * - deal_value_cents (BIGINT)
 * - probability_percent (INT CHECK 0-100)
 * - assigned_to (UUID FK admin_users)
 * - converted_client_id (UUID FK client_profiles)
 * - notes (TEXT)
 * - metadata (JSONB)
 * - created_at (TIMESTAMPTZ)
 * - updated_at (TIMESTAMPTZ)
 */

export const CANONICAL_STAGES = [
  'new',
  'contacted',
  'discovery',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;

export type CanonicalPipelineStage = typeof CANONICAL_STAGES[number];

/**
 * Authoritative stage default probabilities matching src/portal/crmPipeline.ts.
 */
export const STAGE_DEFAULT_PROBABILITY: Record<CanonicalPipelineStage, number> = {
  new: 15,
  contacted: 25,
  discovery: 40,
  proposal: 65,
  negotiation: 85,
  won: 100,
  lost: 0,
};

/**
 * Normalizes a persisted/read deal value into safe non-negative integer cents.
 * Invalid, NaN, infinite, or negative read values default safely to 0 cents.
 */
export function sanitizeDealValueCents(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
}

/**
 * Resolves win probability percentage [0..100] with strict 0% preservation.
 * Only falls back to the stage default when null, undefined, or non-finite.
 */
export function resolveCanonicalProbabilityPercent(
  raw: unknown,
  stage: CanonicalPipelineStage
): number {
  if (raw === null || raw === undefined || raw === '') {
    return STAGE_DEFAULT_PROBABILITY[stage] ?? 20;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return STAGE_DEFAULT_PROBABILITY[stage] ?? 20;
  }
  return Math.min(100, Math.max(0, Math.round(parsed)));
}

/**
 * Canonical integer-cent weighted deal value formula:
 *   weightedDealCents = Math.round((dealValueCents * probabilityPercent) / 100)
 * Rounded half-up via Math.round to the nearest integer cent in ZAR.
 */
export function calculateWeightedDealCents(
  dealValueCents: unknown,
  probabilityPercent: unknown
): number {
  const safeCents = sanitizeDealValueCents(dealValueCents);
  const rawPct =
    probabilityPercent === null || probabilityPercent === undefined || probabilityPercent === ''
      ? 0
      : Number(probabilityPercent);
  const safePct = !Number.isFinite(rawPct) ? 0 : Math.min(100, Math.max(0, Math.round(rawPct)));
  return Math.round((safeCents * safePct) / 100);
}

/**
 * Canonical pipeline aggregation across leads (integer ZAR cents):
 * - Open Pipeline Value: sum(deal_value_cents) where pipeline_stage NOT IN ('won', 'lost')
 * - Won Deal Value: sum(deal_value_cents) where pipeline_stage === 'won'
 * - Weighted Pipeline Value: sum(Math.round((deal_value_cents * probability_percent) / 100)) over OPEN stages only
 */
export function computeCanonicalPipelineMetrics(
  rows: Array<{
    id?: string;
    pipeline_stage?: string | null;
    status?: string | null;
    deal_value_cents?: unknown;
    dealValueCents?: unknown;
    probability_percent?: unknown;
    probabilityPercent?: unknown;
  }>
) {
  const stageCounts: Record<CanonicalPipelineStage, number> = {
    new: 0,
    contacted: 0,
    discovery: 0,
    proposal: 0,
    negotiation: 0,
    won: 0,
    lost: 0,
  };
  let openPipelineCount = 0;
  let openPipelineValueCents = 0;
  let wonDealValueCents = 0;
  let weightedPipelineValueCents = 0;
  const openLeadIds = new Set<string>();

  for (const r of rows || []) {
    const rawStage = r.pipeline_stage ?? r.status ?? 'new';
    const stageCheck = normalizeToCanonicalStage(rawStage);
    const st: CanonicalPipelineStage = stageCheck.valid ? stageCheck.canonicalStage : 'new';
    stageCounts[st]++;

    const dealCents = sanitizeDealValueCents(r.deal_value_cents ?? r.dealValueCents);
    const probPct = resolveCanonicalProbabilityPercent(
      r.probability_percent !== undefined ? r.probability_percent : r.probabilityPercent,
      st
    );

    if (st === 'won') {
      wonDealValueCents += dealCents;
    } else if (st !== 'lost') {
      openPipelineCount++;
      openPipelineValueCents += dealCents;
      weightedPipelineValueCents += calculateWeightedDealCents(dealCents, probPct);
      if (r.id) openLeadIds.add(String(r.id));
    }
  }

  return {
    totalLeads: (rows || []).length,
    stageCounts,
    openPipelineCount,
    openPipelineValueCents,
    wonDealValueCents,
    weightedPipelineValueCents,
    openLeadIds,
  };
}

export const CANONICAL_LEAD_COLUMNS =
  'id, lead_source, business_name, contact_name, email, phone, service_interested, budget_range, pipeline_stage, deal_value_cents, probability_percent, assigned_to, converted_client_id, notes, metadata, created_at, updated_at';

export const CANONICAL_STAGE_HISTORY_COLUMNS =
  'id, lead_id, from_stage, to_stage, changed_by, reason, created_at';

export const CANONICAL_ADMIN_USER_COLUMNS =
  'id, user_id, email, full_name, role, is_active, last_login_at, created_at, updated_at';

export const CANONICAL_CLIENT_PROFILE_COLUMNS =
  'id, user_id, business_name, contact_name, email, phone, vat_number, billing_address, status, currency, created_at, updated_at';

export const CANONICAL_CLIENT_INVITATION_COLUMNS =
  'id, client_id, email, invitation_token, status, expires_at, accepted_at, created_by, created_at';

export const CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS =
  'id, client_id, email, status, expires_at, accepted_at, created_by, created_at';

export const CANONICAL_MANAGEMENT_SERVICE_COLUMNS =
  'id, client_id, package_id, service_type, service_status, agreed_price_cents, package_price_cents, billing_interval, billing_frequency, domain, start_date, next_renewal_date, metadata, created_at, updated_at';

export const CANONICAL_AUDIT_LOG_COLUMNS =
  'id, actor_id, actor_name, actor_role, category, target_type, target_id, action, description, metadata, ip_address, created_at';

export const CANONICAL_FOLLOWUP_COLUMNS =
  'id, lead_id, client_id, project_id, invoice_id, management_service_id, affiliate_id, assigned_to, created_by, completed_by, title, category, priority, followup_type, status, notes, outcome, scheduled_at, completed_at, automation_key, reminder_sent_at, source, created_at, updated_at';

export interface CanonicalLeadRow {
  id: string;
  lead_source: string;
  business_name: string;
  contact_name: string;
  email: string;
  phone: string | null;
  service_interested: string;
  budget_range: string | null;
  pipeline_stage: CanonicalPipelineStage;
  deal_value_cents: number | string | null;
  probability_percent: number | null;
  assigned_to: string | null;
  converted_client_id: string | null;
  notes: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
  updated_at: string;
}

export interface CanonicalStageHistoryRow {
  id: string;
  lead_id: string;
  from_stage: CanonicalPipelineStage | null;
  to_stage: CanonicalPipelineStage;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
}

export interface CanonicalAuditLogRow {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  category: string;
  target_type: string;
  target_id: string | null;
  action: string;
  description: string;
  metadata: Record<string, any> | null;
  ip_address: string | null;
  created_at: string;
}

export interface ApplicationStageHistoryEntry {
  id: string;
  leadId: string;
  fromStage: CanonicalPipelineStage | null;
  toStage: CanonicalPipelineStage;
  previous_stage: CanonicalPipelineStage | null;
  new_stage: CanonicalPipelineStage;
  changedBy: string | null;
  reason: string | null;
  actorName: string;
  actor_name: string;
  createdAt: string;
  created_at: string;
}

export interface ApplicationLeadActivity {
  id: string;
  timestamp: string;
  createdAt: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  category: string;
  targetType: string;
  targetId: string | null;
  action: string;
  description: string;
  metadata: Record<string, any>;
  type: string;
}

export interface ApplicationLead {
  id: string;
  fullName: string;
  contactName: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  businessName: string;
  requestedService: string;
  serviceInterested: string;
  budgetRange: string;
  dealValueCents: number;
  dealValueRands: number;
  probabilityPercent: number;
  status: CanonicalPipelineStage;
  pipelineStage: CanonicalPipelineStage;
  assignedAdminId?: string | null;
  assignedTo?: string | null;
  assignedAdmin?: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  } | null;
  assignedAdminName?: string | null;
  convertedClientId?: string | null;
  internalNotes: string;
  notes: string;
  metadata: Record<string, any>;
  requirements: string;
  websiteUrl: string;
  preferredContactMethod: string;
  sourcePage: string;
  leadType: string;
  agreementStatus: string;
  paymentStatus: string;
  contactedAt?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  invitationSentAt?: string | null;
  affiliateId?: string | null;
  referralCode?: string | null;
  affiliateName?: string | null;
  attributionLockedAt?: string | null;
  source: string;
  leadSource: string;
  lostReason?: string | null;
  nextFollowupAt?: string | null;
  openFollowupsCount?: number;
  overdueFollowupsCount?: number;
  createdAt: string;
  updatedAt: string;
}

const SENSITIVE_METADATA_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'invitetoken',
  'invite_token',
  'invitationtoken',
  'invitation_token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'secret',
  'secretkey',
  'secret_key',
  'apikey',
  'api_key',
  'authorization',
  'creditcard',
  'credit_card',
  'cardnumber',
  'card_number',
  'cvv',
  'cvc',
  'pin',
  'paystacksecret',
  'paystack_secret',
  'servicerolekey',
  'service_role_key',
]);

// Canonical management_leads columns that must NOT be duplicated in JSONB metadata
const REDUNDANT_CANONICAL_METADATA_KEYS = new Set([
  'id',
  'lead_source',
  'leadsource',
  'source',
  'business_name',
  'businessname',
  'contact_name',
  'contactname',
  'full_name',
  'fullname',
  'email',
  'normalizedemail',
  'normalized_email',
  'phone',
  'service_interested',
  'serviceinterested',
  'requested_service',
  'requestedservice',
  'budget_range',
  'budgetrange',
  'pipeline_stage',
  'pipelinestage',
  'status',
  'deal_value_cents',
  'dealvaluecents',
  'probability_percent',
  'probabilitypercent',
  'assigned_to',
  'assignedto',
  'assignedadminid',
  'assigned_admin_id',
  'converted_client_id',
  'convertedclientid',
  'notes',
  'internal_notes',
  'internalnotes',
  'created_at',
  'createdat',
  'updated_at',
  'updatedat',
]);

/**
 * Strips sensitive credentials/tokens AND redundant canonical database fields
 * from lead metadata JSONB.
 */
export function sanitizeLeadMetadata(rawMetadata: Record<string, any> | null | undefined): Record<string, any> {
  if (!rawMetadata || typeof rawMetadata !== 'object' || Array.isArray(rawMetadata)) {
    return {};
  }

  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(rawMetadata)) {
    if (value === undefined) continue;
    const lowered = key.toLowerCase();
    if (SENSITIVE_METADATA_KEYS.has(lowered)) continue;
    if (REDUNDANT_CANONICAL_METADATA_KEYS.has(lowered)) continue;
    clean[key] = value;
  }
  return clean;
}

export function isCanonicalStage(value: any): value is CanonicalPipelineStage {
  return typeof value === 'string' && (CANONICAL_STAGES as readonly string[]).includes(value.toLowerCase().trim());
}

/**
 * Validates a UUID v1-v5 string (or Postgres UUID format).
 */
export function isValidUuid(id: any): id is string {
  if (typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim());
}

export function isValidEmail(email: any): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Normalizes canonical stages and explicitly recognized legacy pipeline values
 * to one of the 7 approved canonical stages:
 *   new, contacted, discovery, proposal, negotiation, won, lost.
 *
 * Rejects invalid/unknown stages instead of silently defaulting to 'new'.
 */
export function normalizeToCanonicalStage(
  inputStage: string | null | undefined
):
  | { valid: true; canonicalStage: CanonicalPipelineStage; legacyStage?: string }
  | { valid: false; canonicalStage?: undefined; error: string } {
  if (inputStage === undefined || inputStage === null) {
    return { valid: true, canonicalStage: 'new' };
  }

  if (typeof inputStage !== 'string') {
    return {
      valid: false,
      error: `Invalid pipeline stage "${String(inputStage)}". Must be one of: ${CANONICAL_STAGES.join(', ')}.`,
    };
  }

  const raw = inputStage.trim().toLowerCase();
  if (!raw) {
    return {
      valid: false,
      error: `Pipeline stage cannot be empty. Must be one of: ${CANONICAL_STAGES.join(', ')}.`,
    };
  }

  switch (raw) {
    case 'new':
      return { valid: true, canonicalStage: 'new' };

    case 'contacted':
      return { valid: true, canonicalStage: 'contacted' };

    case 'in_progress':
    case 'in progress':
      return { valid: true, canonicalStage: 'contacted', legacyStage: 'in_progress' };

    case 'discovery':
      return { valid: true, canonicalStage: 'discovery' };

    case 'discussion':
    case 'qualified':
      return { valid: true, canonicalStage: 'discovery', legacyStage: raw };

    case 'proposal':
      return { valid: true, canonicalStage: 'proposal' };

    case 'quote_sent':
    case 'awaiting_agreement':
    case 'approved':
      return { valid: true, canonicalStage: 'proposal', legacyStage: raw };

    case 'negotiation':
      return { valid: true, canonicalStage: 'negotiation' };

    case 'awaiting_payment':
    case 'invitation_sent':
      return { valid: true, canonicalStage: 'negotiation', legacyStage: raw };

    case 'won':
      return { valid: true, canonicalStage: 'won' };

    case 'active_client':
    case 'converted':
      return { valid: true, canonicalStage: 'won', legacyStage: raw };

    case 'lost':
      return { valid: true, canonicalStage: 'lost' };

    case 'not_proceeding':
    case 'declined':
    case 'rejected':
      return { valid: true, canonicalStage: 'lost', legacyStage: raw };

    default:
      return {
        valid: false,
        error: `Invalid pipeline stage "${inputStage}". Must be one of: ${CANONICAL_STAGES.join(', ')}.`,
      };
  }
}

/**
 * Maps a canonical Supabase database row to the rich application model.
 */
export function toApplicationLead(
  row: CanonicalLeadRow,
  options?: {
    affiliate?: { id: string; full_name?: string; referral_code?: string } | null;
    assignedAdmin?: { id: string; full_name?: string; email?: string; role?: string } | null;
  }
): ApplicationLead {
  const meta = sanitizeLeadMetadata(row.metadata);

  let stage: CanonicalPipelineStage = 'new';
  if (isCanonicalStage(row.pipeline_stage)) {
    stage = row.pipeline_stage.toLowerCase().trim() as CanonicalPipelineStage;
  } else {
    const normalized = normalizeToCanonicalStage(row.pipeline_stage);
    if (normalized.valid) {
      stage = normalized.canonicalStage;
      if (normalized.legacyStage && !meta.legacy_stage) {
        meta.legacy_stage = normalized.legacyStage;
      }
    }
  }

  const dealValueCents = sanitizeDealValueCents(row.deal_value_cents);
  const probabilityPercent = resolveCanonicalProbabilityPercent(row.probability_percent, stage);

  const affiliateId = meta.affiliateId || options?.affiliate?.id || null;
  const referralCode = meta.referralCode || options?.affiliate?.referral_code || null;
  const affiliateName = meta.affiliateName || options?.affiliate?.full_name || null;

  const assignedAdminObj = options?.assignedAdmin
    ? {
        id: options.assignedAdmin.id,
        fullName: options.assignedAdmin.full_name || 'Administrator',
        email: options.assignedAdmin.email || '',
        role: options.assignedAdmin.role || 'admin',
      }
    : null;

  return {
    id: row.id,
    fullName: row.contact_name || row.business_name || row.email || 'Lead',
    contactName: row.contact_name || row.business_name || 'Lead',
    email: row.email,
    normalizedEmail: (row.email || '').toLowerCase().trim(),
    phone: row.phone || '',
    businessName: row.business_name || '',
    requestedService: row.service_interested || 'General Inquiry',
    serviceInterested: row.service_interested || 'General Inquiry',
    budgetRange: row.budget_range || '',
    dealValueCents,
    dealValueRands: Math.round(dealValueCents / 100),
    probabilityPercent,
    status: stage,
    pipelineStage: stage,
    assignedTo: row.assigned_to || null,
    assignedAdminId: row.assigned_to || null,
    assignedAdmin: assignedAdminObj,
    assignedAdminName: assignedAdminObj?.fullName || null,
    convertedClientId: row.converted_client_id || null,
    internalNotes: row.notes || '',
    notes: row.notes || '',
    metadata: meta,
    requirements: meta.requirements || '',
    websiteUrl: meta.websiteUrl || '',
    preferredContactMethod: meta.preferredContactMethod || 'Email',
    sourcePage: meta.sourcePage || '/managed-hosting',
    leadType: meta.leadType || 'management',
    agreementStatus: meta.agreementStatus || 'none',
    paymentStatus: meta.paymentStatus || 'none',
    contactedAt: meta.contactedAt || null,
    approvedAt: meta.approvedAt || null,
    approvedBy: meta.approvedBy || null,
    invitationSentAt: meta.invitationSentAt || null,
    affiliateId,
    referralCode,
    affiliateName,
    attributionLockedAt: meta.attributionLockedAt || null,
    source: row.lead_source || 'website',
    leadSource: row.lead_source || 'website',
    lostReason: meta.lostReason || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Transforms an application-level creation payload into the canonical database insert payload.
 * Stores appropriate auxiliary non-canonical fields in metadata JSONB.
 * Never stores sensitive secrets, auth tokens, or invitation tokens in metadata.
 */
export function toCanonicalInsertPayload(
  input: Record<string, any>
): {
  payload: {
    lead_source: string;
    business_name: string;
    contact_name: string;
    email: string;
    phone: string | null;
    service_interested: string;
    budget_range: string | null;
    pipeline_stage: CanonicalPipelineStage;
    deal_value_cents: number;
    probability_percent: number;
    assigned_to: string | null;
    converted_client_id: string | null;
    notes: string | null;
    metadata: Record<string, any>;
  };
  error?: string;
} {
  const contactName = String(input.contactName ?? input.fullName ?? input.contact_name ?? input.full_name ?? '').trim();
  const email = String(input.email ?? '').toLowerCase().trim();
  const businessName = String(input.businessName ?? input.business_name ?? contactName ?? '').trim() || 'Individual';
  const serviceInterested =
    String(
      input.serviceInterested ??
        input.requestedService ??
        input.service_interested ??
        input.requested_service ??
        ''
    ).trim() || 'General Inquiry';

  if (!isValidEmail(email)) {
    return { payload: {} as any, error: 'A valid email address is required.' };
  }
  if (!contactName && !String(input.businessName ?? input.business_name ?? '').trim()) {
    return { payload: {} as any, error: 'Contact name or business name is required.' };
  }

  const rawStage = input.pipelineStage ?? input.pipeline_stage ?? input.status;
  const stageCheck = normalizeToCanonicalStage(rawStage);
  if (!stageCheck.valid) {
    return { payload: {} as any, error: stageCheck.error };
  }

  const rawDeal = input.dealValueCents ?? input.deal_value_cents;
  let dealValueCents = 0;
  if (rawDeal !== undefined && rawDeal !== null && rawDeal !== '') {
    const parsedDeal = Number(rawDeal);
    if (!Number.isFinite(parsedDeal) || parsedDeal < 0) {
      return { payload: {} as any, error: 'Deal value must be a non-negative integer in cents.' };
    }
    dealValueCents = Math.round(parsedDeal);
  }

  const rawProb = input.probabilityPercent ?? input.probability_percent;
  let probabilityPercent = STAGE_DEFAULT_PROBABILITY[stageCheck.canonicalStage];
  if (rawProb !== undefined && rawProb !== null && rawProb !== '') {
    const parsedProb = Number(rawProb);
    if (!Number.isFinite(parsedProb) || parsedProb < 0 || parsedProb > 100) {
      return { payload: {} as any, error: 'Probability percent must be between 0 and 100.' };
    }
    probabilityPercent = Math.round(parsedProb);
  }

  const rawAssigned = input.assignedTo ?? input.assigned_to ?? input.assignedAdminId ?? input.assigned_admin_id;
  let assignedTo: string | null = null;
  if (rawAssigned !== undefined && rawAssigned !== null && rawAssigned !== '' && rawAssigned !== 'unassigned') {
    if (!isValidUuid(rawAssigned)) {
      return {
        payload: {} as any,
        error: `Invalid administrator assignment UUID: "${rawAssigned}". Must be a valid UUID.`,
      };
    }
    assignedTo = String(rawAssigned).trim();
  }

  const rawConverted = input.convertedClientId ?? input.converted_client_id;
  let convertedClientId: string | null = null;
  if (rawConverted !== undefined && rawConverted !== null && rawConverted !== '') {
    if (!isValidUuid(rawConverted)) {
      return {
        payload: {} as any,
        error: `Invalid converted client UUID: "${rawConverted}". Must be a valid UUID.`,
      };
    }
    convertedClientId = String(rawConverted).trim();
  }

  const leadSource =
    String(input.leadSource ?? input.source ?? input.lead_source ?? 'website').trim().toLowerCase() || 'website';

  const metadata: Record<string, any> =
    input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)
      ? { ...input.metadata }
      : {};

  if (input.requirements !== undefined && input.requirements !== null && String(input.requirements).trim()) {
    metadata.requirements = String(input.requirements).trim();
  }
  const websiteUrl = input.websiteUrl ?? input.website_url;
  if (websiteUrl !== undefined && websiteUrl !== null && String(websiteUrl).trim()) {
    metadata.websiteUrl = String(websiteUrl).trim();
  }
  const preferredContactMethod = input.preferredContactMethod ?? input.preferred_contact_method;
  if (preferredContactMethod !== undefined && preferredContactMethod !== null && String(preferredContactMethod).trim()) {
    metadata.preferredContactMethod = String(preferredContactMethod).trim();
  }
  const sourcePage = input.sourcePage ?? input.source_page;
  if (sourcePage !== undefined && sourcePage !== null && String(sourcePage).trim()) {
    metadata.sourcePage = String(sourcePage).trim();
  }
  const leadType = input.leadType ?? input.lead_type;
  if (leadType !== undefined && leadType !== null && String(leadType).trim()) {
    metadata.leadType = String(leadType).trim();
  }
  const agreementStatus = input.agreementStatus ?? input.agreement_status;
  if (agreementStatus !== undefined && agreementStatus !== null) {
    metadata.agreementStatus = agreementStatus;
  }
  const paymentStatus = input.paymentStatus ?? input.payment_status;
  if (paymentStatus !== undefined && paymentStatus !== null) {
    metadata.paymentStatus = paymentStatus;
  }
  const referralCode = input.referralCode ?? input.referral_code;
  if (referralCode !== undefined && referralCode !== null && String(referralCode).trim()) {
    metadata.referralCode = String(referralCode).trim();
  }
  const affiliateId = input.affiliateId ?? input.affiliate_id;
  if (affiliateId !== undefined && affiliateId !== null && String(affiliateId).trim()) {
    metadata.affiliateId = String(affiliateId).trim();
  }
  const affiliateName = input.affiliateName ?? input.affiliate_name;
  if (affiliateName !== undefined && affiliateName !== null && String(affiliateName).trim()) {
    metadata.affiliateName = String(affiliateName).trim();
  }
  const attributionLockedAt = input.attributionLockedAt ?? input.attribution_locked_at;
  if (attributionLockedAt !== undefined && attributionLockedAt !== null) {
    metadata.attributionLockedAt = attributionLockedAt;
  }
  const lostReason = input.lostReason ?? input.lost_reason ?? input.reason;
  if (lostReason !== undefined && lostReason !== null && String(lostReason).trim()) {
    metadata.lostReason = String(lostReason).trim();
  }
  if (stageCheck.legacyStage) {
    metadata.legacy_stage = stageCheck.legacyStage;
  }

  const sanitizedMetadata = sanitizeLeadMetadata(metadata);

  const notesRaw = input.notes ?? input.internalNotes ?? input.internal_notes;
  const budgetRaw = input.budgetRange ?? input.budget_range;

  const payload = {
    lead_source: leadSource,
    business_name: businessName,
    contact_name: contactName || businessName,
    email,
    phone: input.phone !== undefined && input.phone !== null && String(input.phone).trim() ? String(input.phone).trim() : null,
    service_interested: serviceInterested,
    budget_range: budgetRaw !== undefined && budgetRaw !== null && String(budgetRaw).trim() ? String(budgetRaw).trim() : null,
    pipeline_stage: stageCheck.canonicalStage,
    deal_value_cents: dealValueCents,
    probability_percent: probabilityPercent,
    assigned_to: assignedTo,
    converted_client_id: convertedClientId,
    notes: notesRaw !== undefined && notesRaw !== null ? String(notesRaw) : null,
    metadata: sanitizedMetadata,
  };

  return { payload };
}

/**
 * Transforms an update request payload into canonical database update fields.
 * Validates stage transitions, UUIDs, and merges metadata safely without overwriting or leaking secrets.
 */
export function toCanonicalUpdatePayload(
  updates: Record<string, any>,
  existingLead?: CanonicalLeadRow | null
): {
  payload: Record<string, any>;
  stageTransition?: {
    fromStage: CanonicalPipelineStage;
    toStage: CanonicalPipelineStage;
    reason?: string | null;
  };
  error?: string;
} {
  const payload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };

  const existingMeta = sanitizeLeadMetadata(existingLead?.metadata);
  let metadataChanged = false;
  const newMeta: Record<string, any> = { ...existingMeta };

  // 1. Canonical Contact / Business / Financial Info
  if (updates.leadSource !== undefined || updates.source !== undefined || updates.lead_source !== undefined) {
    const val = String(updates.leadSource ?? updates.source ?? updates.lead_source ?? '').trim().toLowerCase();
    if (!val) {
      return { payload: {}, error: 'Lead source cannot be empty.' };
    }
    payload.lead_source = val;
  }

  if (
    updates.contactName !== undefined ||
    updates.fullName !== undefined ||
    updates.contact_name !== undefined ||
    updates.full_name !== undefined
  ) {
    const val = String(
      updates.contactName ?? updates.fullName ?? updates.contact_name ?? updates.full_name ?? ''
    ).trim();
    if (!val) {
      return { payload: {}, error: 'Contact name cannot be empty.' };
    }
    payload.contact_name = val;
  }

  if (updates.businessName !== undefined || updates.business_name !== undefined) {
    const val = String(updates.businessName ?? updates.business_name ?? '').trim();
    if (!val) {
      return { payload: {}, error: 'Business name cannot be empty.' };
    }
    payload.business_name = val;
  }

  if (updates.email !== undefined) {
    if (!isValidEmail(updates.email)) {
      return { payload: {}, error: 'A valid email address is required.' };
    }
    payload.email = String(updates.email).trim().toLowerCase();
  }

  if (updates.phone !== undefined) {
    payload.phone = updates.phone !== null && String(updates.phone).trim() ? String(updates.phone).trim() : null;
  }

  if (
    updates.serviceInterested !== undefined ||
    updates.requestedService !== undefined ||
    updates.service_interested !== undefined ||
    updates.requested_service !== undefined
  ) {
    const val = String(
      updates.serviceInterested ??
        updates.requestedService ??
        updates.service_interested ??
        updates.requested_service ??
        ''
    ).trim();
    if (!val) {
      return { payload: {}, error: 'Service interested cannot be empty.' };
    }
    payload.service_interested = val;
  }

  if (updates.budgetRange !== undefined || updates.budget_range !== undefined) {
    const val = updates.budgetRange ?? updates.budget_range;
    payload.budget_range = val !== null && String(val).trim() ? String(val).trim() : null;
  }

  if (updates.dealValueCents !== undefined || updates.deal_value_cents !== undefined) {
    const rawCents = updates.dealValueCents ?? updates.deal_value_cents;
    if (rawCents === null) {
      payload.deal_value_cents = 0;
    } else {
      const cents = Number(rawCents);
      if (!Number.isFinite(cents) || cents < 0) {
        return { payload: {}, error: 'Deal value must be a non-negative number in cents.' };
      }
      payload.deal_value_cents = Math.round(cents);
    }
  }

  const explicitProbabilityProvided =
    updates.probabilityPercent !== undefined || updates.probability_percent !== undefined;
  if (explicitProbabilityProvided) {
    const rawPct = updates.probabilityPercent ?? updates.probability_percent;
    if (rawPct === null) {
      const currentCheck = normalizeToCanonicalStage(
        updates.pipelineStage ?? updates.pipeline_stage ?? updates.status ?? existingLead?.pipeline_stage ?? 'new'
      );
      const fallbackStage: CanonicalPipelineStage = currentCheck.valid ? currentCheck.canonicalStage : 'new';
      payload.probability_percent = STAGE_DEFAULT_PROBABILITY[fallbackStage];
    } else {
      const pct = Number(rawPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return { payload: {}, error: 'Probability percent must be a number between 0 and 100.' };
      }
      payload.probability_percent = Math.round(pct);
    }
  }

  // 2. Notes
  if (updates.notes !== undefined || updates.internalNotes !== undefined || updates.internal_notes !== undefined) {
    const noteVal = updates.notes ?? updates.internalNotes ?? updates.internal_notes;
    payload.notes = noteVal !== undefined && noteVal !== null ? String(noteVal) : null;
  }

  // 3. Admin Assignment
  if (
    updates.assignedTo !== undefined ||
    updates.assigned_to !== undefined ||
    updates.assignedAdminId !== undefined ||
    updates.assigned_admin_id !== undefined
  ) {
    const assignedVal =
      updates.assignedTo ?? updates.assigned_to ?? updates.assignedAdminId ?? updates.assigned_admin_id;
    if (assignedVal === null || assignedVal === '' || assignedVal === 'unassigned') {
      payload.assigned_to = null;
    } else if (isValidUuid(assignedVal)) {
      payload.assigned_to = String(assignedVal).trim();
    } else {
      return { payload: {}, error: `Invalid administrator assignment UUID: "${assignedVal}". Must be a valid UUID.` };
    }
  }

  // 4. Converted Client ID — managed exclusively by convert_lead_to_client_atomic
  if (updates.convertedClientId !== undefined || updates.converted_client_id !== undefined) {
    const rawConverted = updates.convertedClientId ?? updates.converted_client_id;
    const normalizedRequested =
      rawConverted === null || rawConverted === '' ? null : String(rawConverted).trim();
    const existingConverted = existingLead?.converted_client_id ?? null;
    if (normalizedRequested !== existingConverted) {
      return {
        payload: {},
        error:
          'converted_client_id is managed exclusively by atomic lead conversion and cannot be set or modified via generic lead updates.',
      };
    }
  }

  // 5. Stage Transition
  let stageTransition:
    | { fromStage: CanonicalPipelineStage; toStage: CanonicalPipelineStage; reason?: string | null }
    | undefined;
  const stageInput = updates.pipelineStage ?? updates.pipeline_stage ?? updates.status;
  if (stageInput !== undefined) {
    if (stageInput === null) {
      return {
        payload: {},
        error: `Pipeline stage cannot be null. Must be one of: ${CANONICAL_STAGES.join(', ')}.`,
      };
    }

    const stageCheck = normalizeToCanonicalStage(stageInput);
    if (!stageCheck.valid) {
      return { payload: {}, error: stageCheck.error };
    }

    payload.pipeline_stage = stageCheck.canonicalStage;

    if (!explicitProbabilityProvided) {
      if (stageCheck.canonicalStage === 'won') {
        payload.probability_percent = 100;
      } else if (stageCheck.canonicalStage === 'lost') {
        payload.probability_percent = 0;
      }
    }

    if (stageCheck.legacyStage) {
      newMeta.legacy_stage = stageCheck.legacyStage;
      metadataChanged = true;
    }

    let currentCanonicalStage: CanonicalPipelineStage = 'new';
    if (existingLead?.pipeline_stage) {
      const existingCheck = normalizeToCanonicalStage(existingLead.pipeline_stage);
      currentCanonicalStage = existingCheck.valid ? existingCheck.canonicalStage : 'new';
    }

    if (currentCanonicalStage !== stageCheck.canonicalStage) {
      stageTransition = {
        fromStage: currentCanonicalStage,
        toStage: stageCheck.canonicalStage,
        reason: updates.reason ?? updates.lostReason ?? updates.lost_reason ?? null,
      };
    }
  }

  // 6. Auxiliary Metadata Fields (camelCase and snake_case parity)
  if (updates.requirements !== undefined) {
    newMeta.requirements = updates.requirements;
    metadataChanged = true;
  }
  if (updates.websiteUrl !== undefined || updates.website_url !== undefined) {
    newMeta.websiteUrl = updates.websiteUrl ?? updates.website_url;
    metadataChanged = true;
  }
  if (updates.preferredContactMethod !== undefined || updates.preferred_contact_method !== undefined) {
    newMeta.preferredContactMethod = updates.preferredContactMethod ?? updates.preferred_contact_method;
    metadataChanged = true;
  }
  if (updates.sourcePage !== undefined || updates.source_page !== undefined) {
    newMeta.sourcePage = updates.sourcePage ?? updates.source_page;
    metadataChanged = true;
  }
  if (updates.leadType !== undefined || updates.lead_type !== undefined) {
    newMeta.leadType = updates.leadType ?? updates.lead_type;
    metadataChanged = true;
  }
  if (updates.agreementStatus !== undefined || updates.agreement_status !== undefined) {
    newMeta.agreementStatus = updates.agreementStatus ?? updates.agreement_status;
    metadataChanged = true;
  }
  if (updates.paymentStatus !== undefined || updates.payment_status !== undefined) {
    newMeta.paymentStatus = updates.paymentStatus ?? updates.payment_status;
    metadataChanged = true;
  }
  if (updates.lostReason !== undefined || updates.lost_reason !== undefined || updates.reason !== undefined) {
    newMeta.lostReason = updates.lostReason ?? updates.lost_reason ?? updates.reason;
    metadataChanged = true;
  }
  if (updates.contactedAt !== undefined || updates.contacted_at !== undefined) {
    newMeta.contactedAt = updates.contactedAt ?? updates.contacted_at;
    metadataChanged = true;
  }
  if (updates.approvedAt !== undefined || updates.approved_at !== undefined) {
    newMeta.approvedAt = updates.approvedAt ?? updates.approved_at;
    metadataChanged = true;
  }
  if (updates.approvedBy !== undefined || updates.approved_by !== undefined) {
    newMeta.approvedBy = updates.approvedBy ?? updates.approved_by;
    metadataChanged = true;
  }
  if (updates.invitationSentAt !== undefined || updates.invitation_sent_at !== undefined) {
    newMeta.invitationSentAt = updates.invitationSentAt ?? updates.invitation_sent_at;
    metadataChanged = true;
  }
  if (updates.affiliateId !== undefined || updates.affiliate_id !== undefined) {
    newMeta.affiliateId = updates.affiliateId ?? updates.affiliate_id;
    metadataChanged = true;
  }
  if (updates.referralCode !== undefined || updates.referral_code !== undefined) {
    newMeta.referralCode = updates.referralCode ?? updates.referral_code;
    metadataChanged = true;
  }
  if (updates.affiliateName !== undefined || updates.affiliate_name !== undefined) {
    newMeta.affiliateName = updates.affiliateName ?? updates.affiliate_name;
    metadataChanged = true;
  }
  if (updates.attributionLockedAt !== undefined || updates.attribution_locked_at !== undefined) {
    newMeta.attributionLockedAt = updates.attributionLockedAt ?? updates.attribution_locked_at;
    metadataChanged = true;
  }
  if (updates.metadata && typeof updates.metadata === 'object' && !Array.isArray(updates.metadata)) {
    Object.assign(newMeta, updates.metadata);
    metadataChanged = true;
  }

  if (metadataChanged) {
    payload.metadata = sanitizeLeadMetadata(newMeta);
  }

  return { payload, stageTransition };
}

/**
 * Canonical mapper for public.crm_stage_history insert payloads.
 */
export function toCanonicalStageHistoryInsert(params: {
  leadId: string;
  fromStage: CanonicalPipelineStage | null;
  toStage: CanonicalPipelineStage;
  changedBy?: string | null;
  reason?: string | null;
  createdAt?: string;
}): {
  lead_id: string;
  from_stage: CanonicalPipelineStage | null;
  to_stage: CanonicalPipelineStage;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
} {
  return {
    lead_id: params.leadId,
    from_stage: params.fromStage,
    to_stage: params.toStage,
    changed_by: isValidUuid(params.changedBy) ? params.changedBy : null,
    reason: params.reason && String(params.reason).trim() ? String(params.reason).trim() : null,
    created_at: params.createdAt || new Date().toISOString(),
  };
}

/**
 * Canonical mapper from public.crm_stage_history row to application timeline entry.
 */
export function toApplicationStageHistory(
  row: CanonicalStageHistoryRow,
  adminMap?: Map<string, { id: string; full_name?: string; email?: string; role?: string }>
): ApplicationStageHistoryEntry {
  const admin = row.changed_by && adminMap ? adminMap.get(row.changed_by) : null;
  const actorName = admin?.full_name || 'System Administrator';
  return {
    id: row.id,
    leadId: row.lead_id,
    fromStage: row.from_stage,
    toStage: row.to_stage,
    previous_stage: row.from_stage,
    new_stage: row.to_stage,
    changedBy: row.changed_by || null,
    reason: row.reason || null,
    actorName,
    actor_name: actorName,
    createdAt: row.created_at,
    created_at: row.created_at,
  };
}

/**
 * Canonical mapper from public.audit_logs row to non-stage CRM activity item.
 */
export function toApplicationLeadActivity(row: CanonicalAuditLogRow): ApplicationLeadActivity {
  return {
    id: row.id,
    timestamp: row.created_at,
    createdAt: row.created_at,
    actorId: row.actor_id || null,
    actorName: row.actor_name || 'Administrator',
    actorRole: row.actor_role || 'admin',
    category: row.category || 'crm',
    targetType: row.target_type || 'management_lead',
    targetId: row.target_id || null,
    action: row.action,
    description: row.description,
    metadata: sanitizeLeadMetadata(row.metadata),
    type: row.target_type || row.category || 'crm',
  };
}
