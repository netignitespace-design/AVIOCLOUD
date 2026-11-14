/**
 * AVIO CLOUD — Canonical CRM Bidirectional Adapter
 *
 * Implements a strict, typed bidirectional mapping layer between the canonical
 * Supabase PostgreSQL schema (defined in supabase/migrations/0001_identity_and_crm.sql)
 * and the application-facing CRM domain model.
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

export const CANONICAL_LEAD_COLUMNS =
  'id, lead_source, business_name, contact_name, email, phone, service_interested, budget_range, pipeline_stage, deal_value_cents, probability_percent, assigned_to, converted_client_id, notes, metadata, created_at, updated_at';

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
  createdAt: string;
  updatedAt: string;
}

export function isCanonicalStage(value: any): value is CanonicalPipelineStage {
  return typeof value === 'string' && (CANONICAL_STAGES as readonly string[]).includes(value.toLowerCase().trim());
}

/**
 * Validates a UUID v4 string.
 */
export function isValidUuid(id: any): id is string {
  if (typeof id !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id.trim());
}

/**
 * Normalizes any legacy or canonical stage to one of the 7 approved canonical stages.
 * If mapping an ambiguous legacy value, records the original legacy stage name for metadata preservation.
 */
export function normalizeToCanonicalStage(
  inputStage: string | null | undefined,
  existingMetadata?: Record<string, any> | null
): { canonicalStage: CanonicalPipelineStage; legacyStage?: string } {
  if (!inputStage) {
    return { canonicalStage: 'new' };
  }

  const raw = String(inputStage).trim().toLowerCase();

  switch (raw) {
    case 'new':
      return { canonicalStage: 'new' };

    case 'contacted':
      return { canonicalStage: 'contacted' };

    case 'in_progress':
    case 'in progress':
      // Ambiguous legacy stage: preserve original in metadata
      return { canonicalStage: 'contacted', legacyStage: 'in_progress' };

    case 'discussion':
    case 'discovery':
    case 'qualified':
      return {
        canonicalStage: 'discovery',
        legacyStage: raw === 'discussion' ? 'discussion' : undefined,
      };

    case 'proposal':
    case 'quote_sent':
    case 'awaiting_agreement':
    case 'approved':
      return {
        canonicalStage: 'proposal',
        legacyStage: raw !== 'proposal' ? raw : undefined,
      };

    case 'negotiation':
    case 'awaiting_payment':
    case 'invitation_sent':
      return {
        canonicalStage: 'negotiation',
        legacyStage: raw !== 'negotiation' ? raw : undefined,
      };

    case 'won':
    case 'active_client':
    case 'converted':
      return {
        canonicalStage: 'won',
        legacyStage: raw !== 'won' ? raw : undefined,
      };

    case 'lost':
    case 'not_proceeding':
    case 'declined':
    case 'rejected':
      return {
        canonicalStage: 'lost',
        legacyStage: raw !== 'lost' ? raw : undefined,
      };

    default:
      // Fallback closed: default to 'new' and record unknown string in legacy metadata
      return { canonicalStage: 'new', legacyStage: raw };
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
  const meta: Record<string, any> = (row.metadata && typeof row.metadata === 'object') ? { ...row.metadata } : {};
  const stage = isCanonicalStage(row.pipeline_stage) ? row.pipeline_stage : 'new';
  const dealValueCents = Number(row.deal_value_cents) || 0;
  const probabilityPercent = Number(row.probability_percent) || 20;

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
 * Never stores sensitive secrets, auth tokens, or passwords in metadata.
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
  const contactName = (input.contactName || input.fullName || input.contact_name || '').trim();
  const email = (input.email || '').toLowerCase().trim();
  const businessName = (input.businessName || input.business_name || contactName || 'Individual').trim();
  const serviceInterested = (input.serviceInterested || input.requestedService || input.service_interested || 'General Inquiry').trim();

  if (!email || !email.includes('@')) {
    return { payload: {} as any, error: 'A valid email address is required.' };
  }
  if (!contactName && !businessName) {
    return { payload: {} as any, error: 'Contact name or business name is required.' };
  }

  const { canonicalStage, legacyStage } = normalizeToCanonicalStage(input.pipelineStage || input.pipeline_stage || input.status || 'new');

  const dealValueCents = Number(input.dealValueCents ?? input.deal_value_cents ?? 0) || 0;
  const probabilityPercent = Math.min(100, Math.max(0, Number(input.probabilityPercent ?? input.probability_percent ?? 20) || 20));

  const assignedTo = isValidUuid(input.assignedTo || input.assigned_to || input.assignedAdminId)
    ? (input.assignedTo || input.assigned_to || input.assignedAdminId)
    : null;

  const convertedClientId = isValidUuid(input.convertedClientId || input.converted_client_id)
    ? (input.convertedClientId || input.converted_client_id)
    : null;

  const leadSource = (input.leadSource || input.source || input.lead_source || 'website').trim().toLowerCase();

  // Auxiliary fields preserved in metadata JSONB
  const metadata: Record<string, any> = {
    ...(input.metadata && typeof input.metadata === 'object' ? input.metadata : {}),
  };

  if (input.requirements) metadata.requirements = String(input.requirements).trim();
  if (input.websiteUrl || input.website_url) metadata.websiteUrl = String(input.websiteUrl || input.website_url).trim();
  if (input.preferredContactMethod || input.preferred_contact_method) {
    metadata.preferredContactMethod = String(input.preferredContactMethod || input.preferred_contact_method).trim();
  }
  if (input.sourcePage || input.source_page) metadata.sourcePage = String(input.sourcePage || input.source_page).trim();
  if (input.leadType || input.lead_type) metadata.leadType = String(input.leadType || input.lead_type).trim();
  if (input.agreementStatus) metadata.agreementStatus = input.agreementStatus;
  if (input.paymentStatus) metadata.paymentStatus = input.paymentStatus;
  if (input.referralCode || input.referral_code) metadata.referralCode = String(input.referralCode || input.referral_code).trim();
  if (input.affiliateId || input.affiliate_id) metadata.affiliateId = String(input.affiliateId || input.affiliate_id).trim();
  if (input.attributionLockedAt || input.attribution_locked_at) {
    metadata.attributionLockedAt = input.attributionLockedAt || input.attribution_locked_at;
  }
  if (input.lostReason || input.reason) metadata.lostReason = String(input.lostReason || input.reason).trim();
  if (legacyStage) metadata.legacy_stage = legacyStage;

  // Security sanitation: Never store passwords, tokens or client secrets in metadata
  delete metadata.password;
  delete metadata.token;
  delete metadata.invite_token;
  delete metadata.secret;

  const payload = {
    lead_source: leadSource || 'website',
    business_name: businessName,
    contact_name: contactName || businessName,
    email,
    phone: input.phone ? String(input.phone).trim() : null,
    service_interested: serviceInterested,
    budget_range: input.budgetRange || input.budget_range || null,
    pipeline_stage: canonicalStage,
    deal_value_cents: dealValueCents,
    probability_percent: probabilityPercent,
    assigned_to: assignedTo,
    converted_client_id: convertedClientId,
    notes: input.notes || input.internalNotes || input.internal_notes || null,
    metadata,
  };

  return { payload };
}

/**
 * Transforms an update request payload into canonical database update fields.
 * Validates stage transitions and merges metadata safely without overwriting.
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

  const existingMeta = (existingLead?.metadata && typeof existingLead.metadata === 'object') ? { ...existingLead.metadata } : {};
  let metadataChanged = false;
  const newMeta = { ...existingMeta };

  // 1. Contact / Business Info
  if (updates.contactName !== undefined || updates.fullName !== undefined || updates.contact_name !== undefined) {
    const val = (updates.contactName || updates.fullName || updates.contact_name || '').trim();
    if (val) payload.contact_name = val;
  }
  if (updates.businessName !== undefined || updates.business_name !== undefined) {
    const val = (updates.businessName || updates.business_name || '').trim();
    if (val) payload.business_name = val;
  }
  if (updates.email !== undefined) {
    const val = String(updates.email).trim().toLowerCase();
    if (val && val.includes('@')) payload.email = val;
  }
  if (updates.phone !== undefined) {
    payload.phone = updates.phone ? String(updates.phone).trim() : null;
  }
  if (updates.serviceInterested !== undefined || updates.requestedService !== undefined || updates.service_interested !== undefined) {
    const val = (updates.serviceInterested || updates.requestedService || updates.service_interested || '').trim();
    if (val) payload.service_interested = val;
  }
  if (updates.budgetRange !== undefined || updates.budget_range !== undefined) {
    payload.budget_range = updates.budgetRange || updates.budget_range || null;
  }
  if (updates.dealValueCents !== undefined || updates.deal_value_cents !== undefined) {
    const cents = Number(updates.dealValueCents ?? updates.deal_value_cents);
    if (!isNaN(cents) && cents >= 0) payload.deal_value_cents = cents;
  }
  if (updates.probabilityPercent !== undefined || updates.probability_percent !== undefined) {
    const pct = Number(updates.probabilityPercent ?? updates.probability_percent);
    if (!isNaN(pct)) payload.probability_percent = Math.min(100, Math.max(0, pct));
  }

  // 2. Notes
  if (updates.notes !== undefined || updates.internalNotes !== undefined || updates.internal_notes !== undefined) {
    payload.notes = updates.notes ?? updates.internalNotes ?? updates.internal_notes ?? null;
  }

  // 3. Admin Assignment
  if (updates.assignedTo !== undefined || updates.assigned_to !== undefined || updates.assignedAdminId !== undefined) {
    const assignedVal = updates.assignedTo ?? updates.assigned_to ?? updates.assignedAdminId;
    if (assignedVal === null || assignedVal === '' || assignedVal === 'unassigned') {
      payload.assigned_to = null;
    } else if (isValidUuid(assignedVal)) {
      payload.assigned_to = assignedVal;
    } else {
      return { payload: {}, error: `Invalid administrator assignment UUID: "${assignedVal}". Must be a valid UUID.` };
    }
  }

  // 4. Converted Client ID
  if (updates.convertedClientId !== undefined || updates.converted_client_id !== undefined) {
    const cId = updates.convertedClientId ?? updates.converted_client_id;
    if (cId === null || isValidUuid(cId)) {
      payload.converted_client_id = cId;
    }
  }

  // 5. Stage Transition
  let stageTransition: { fromStage: CanonicalPipelineStage; toStage: CanonicalPipelineStage; reason?: string | null } | undefined;
  const stageInput = updates.pipelineStage ?? updates.pipeline_stage ?? updates.status;
  if (stageInput !== undefined && stageInput !== null) {
    const { canonicalStage, legacyStage } = normalizeToCanonicalStage(stageInput, existingMeta);
    payload.pipeline_stage = canonicalStage;

    if (legacyStage) {
      newMeta.legacy_stage = legacyStage;
      metadataChanged = true;
    }

    const currentCanonicalStage: CanonicalPipelineStage = existingLead?.pipeline_stage
      ? (isCanonicalStage(existingLead.pipeline_stage) ? existingLead.pipeline_stage : 'new')
      : 'new';

    if (currentCanonicalStage !== canonicalStage) {
      stageTransition = {
        fromStage: currentCanonicalStage,
        toStage: canonicalStage,
        reason: updates.reason || updates.lostReason || null,
      };
    }
  }

  // 6. Auxiliary Metadata Fields
  if (updates.requirements !== undefined) {
    newMeta.requirements = updates.requirements;
    metadataChanged = true;
  }
  if (updates.websiteUrl !== undefined) {
    newMeta.websiteUrl = updates.websiteUrl;
    metadataChanged = true;
  }
  if (updates.preferredContactMethod !== undefined) {
    newMeta.preferredContactMethod = updates.preferredContactMethod;
    metadataChanged = true;
  }
  if (updates.agreementStatus !== undefined) {
    newMeta.agreementStatus = updates.agreementStatus;
    metadataChanged = true;
  }
  if (updates.paymentStatus !== undefined) {
    newMeta.paymentStatus = updates.paymentStatus;
    metadataChanged = true;
  }
  if (updates.lostReason !== undefined || updates.reason !== undefined) {
    newMeta.lostReason = updates.lostReason || updates.reason;
    metadataChanged = true;
  }
  if (updates.contactedAt !== undefined) {
    newMeta.contactedAt = updates.contactedAt;
    metadataChanged = true;
  }
  if (updates.approvedAt !== undefined) {
    newMeta.approvedAt = updates.approvedAt;
    metadataChanged = true;
  }
  if (updates.approvedBy !== undefined) {
    newMeta.approvedBy = updates.approvedBy;
    metadataChanged = true;
  }
  if (updates.invitationSentAt !== undefined) {
    newMeta.invitationSentAt = updates.invitationSentAt;
    metadataChanged = true;
  }
  if (updates.metadata && typeof updates.metadata === 'object') {
    Object.assign(newMeta, updates.metadata);
    metadataChanged = true;
  }

  if (metadataChanged) {
    delete newMeta.password;
    delete newMeta.token;
    payload.metadata = newMeta;
  }

  return { payload, stageTransition };
}
