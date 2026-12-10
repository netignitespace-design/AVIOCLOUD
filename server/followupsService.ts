/**
 * AVIO CLOUD — Authoritative Follow-ups & Reminders Service
 *
 * Operates exclusively on canonical public.crm_followups (extended via 0008_followups_and_reminders.sql)
 * and related canonical tables:
 *   management_leads, client_profiles, projects, project_deliverables,
 *   invoices, management_services, affiliates, admin_users, notifications, audit_logs
 *
 * Rules enforced:
 *  - Zero mock data fallback
 *  - Strictly ONE primary linked record per follow-up (num_nonnulls = 1)
 *  - Dynamic Overdue calculation (never persisted as a status)
 *  - South Africa timezone (Africa/Johannesburg, UTC+02:00) for day/month boundaries
 *  - Idempotent automated follow-ups via unique automation_key
 *  - Deduplicated admin reminder notifications via reminder_sent_at & notifications check
 *  - Full audit trail in public.audit_logs
 */

import { SupabaseClient } from '@supabase/supabase-js';

export type FollowupCategory = 'sales' | 'client' | 'operations';
export type FollowupType = 'call' | 'email' | 'meeting' | 'task';
export type FollowupPriority = 'low' | 'normal' | 'high' | 'urgent';
export type FollowupStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export type FollowupSource = 'manual' | 'automation';
export type FollowupView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
export type PrimaryRecordType =
  | 'lead'
  | 'client'
  | 'project'
  | 'invoice'
  | 'management_service'
  | 'affiliate';

export const VALID_CATEGORIES: FollowupCategory[] = ['sales', 'client', 'operations'];
export const VALID_FOLLOWUP_TYPES: FollowupType[] = ['call', 'email', 'meeting', 'task'];
export const VALID_PRIORITIES: FollowupPriority[] = ['low', 'normal', 'high', 'urgent'];
export const VALID_STATUSES: FollowupStatus[] = ['pending', 'in_progress', 'completed', 'cancelled'];
export const OPEN_FOLLOWUP_STATUSES: readonly FollowupStatus[] = ['pending', 'in_progress'];

export function isOpenFollowupStatus(status: unknown): boolean {
  return status === 'pending' || status === 'in_progress';
}
export const VALID_RECORD_TYPES: PrimaryRecordType[] = [
  'lead',
  'client',
  'project',
  'invoice',
  'management_service',
  'affiliate',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_ZONE = 'Africa/Johannesburg';

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Returns YYYY-MM-DD in Africa/Johannesburg for any Date.
 */
export function getJohannesburgDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

/**
 * Computes UTC ISO bounds for "Today" and "Current Month" in Africa/Johannesburg (UTC+02:00).
 */
export function getJohannesburgBounds(now: Date = new Date()) {
  const todayStr = getJohannesburgDateString(now);
  const [yearStr, monthStr] = todayStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStr = String(nextMonth).padStart(2, '0');

  const startOfTodayIso = new Date(`${todayStr}T00:00:00+02:00`).toISOString();
  const endOfTodayIso = new Date(`${todayStr}T23:59:59.999+02:00`).toISOString();
  const startOfMonthIso = new Date(`${yearStr}-${monthStr}-01T00:00:00+02:00`).toISOString();
  const startOfNextMonthIso = new Date(`${nextMonthYear}-${nextMonthStr}-01T00:00:00+02:00`).toISOString();

  return {
    todayStr,
    startOfTodayIso,
    endOfTodayIso,
    startOfMonthIso,
    startOfNextMonthIso,
  };
}

/**
 * Converts dueDate (YYYY-MM-DD) + dueTime (HH:MM) in Africa/Johannesburg OR an ISO string into UTC ISO string.
 */
export function parseScheduledAtToUtcIso(input: {
  scheduledAt?: string;
  dueDate?: string;
  dueTime?: string;
}): string | null {
  if (input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate.trim())) {
    const timePart =
      input.dueTime && /^\d{2}:\d{2}(:\d{2})?$/.test(input.dueTime.trim())
        ? input.dueTime.trim().length === 5
          ? `${input.dueTime.trim()}:00`
          : input.dueTime.trim()
        : '09:00:00';
    const d = new Date(`${input.dueDate.trim()}T${timePart}+02:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }

  if (input.scheduledAt && typeof input.scheduledAt === 'string' && input.scheduledAt.trim()) {
    const raw = input.scheduledAt.trim();
    // If datetime-local format without timezone offset, treat as Africa/Johannesburg (+02:00)
    const hasOffset = /([Zz]|[+-]\d{2}:?\d{2})$/.test(raw);
    const d = new Date(hasOffset ? raw : `${raw}${raw.length === 16 ? ':00' : ''}+02:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }

  return null;
}

export function isFollowupOverdue(status: string, scheduledAt: string, now: Date = new Date()): boolean {
  if (status !== 'pending' && status !== 'in_progress') return false;
  const ts = new Date(scheduledAt).getTime();
  if (Number.isNaN(ts)) return false;
  return ts < now.getTime();
}

export interface AdminUserRef {
  id: string; // public.admin_users.id
  userId: string | null; // auth.users.id
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
}

export interface HydratedFollowup {
  id: string;
  title: string;
  notes: string | null;
  category: FollowupCategory;
  followupType: FollowupType;
  priority: FollowupPriority;
  status: FollowupStatus;
  outcome: string | null;
  scheduledAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  source: FollowupSource;
  automationKey: string | null;
  reminderSentAt: string | null;
  isOverdue: boolean;
  displayStatus: FollowupStatus | 'overdue';

  // Primary link details (exactly one populated)
  recordType: PrimaryRecordType;
  recordId: string;
  recordReference: string;
  contactOrBusinessName: string;
  recordSecondaryInfo: string | null;
  navigationPath: string;

  // Raw FK columns (all nullable except the active one)
  leadId: string | null;
  clientId: string | null;
  projectId: string | null;
  invoiceId: string | null;
  managementServiceId: string | null;
  affiliateId: string | null;

  // Ownership
  assignedTo: string | null;
  assignedAdmin: { id: string; fullName: string; email: string; role: string } | null;
  createdBy: string | null;
  createdByAdmin: { id: string; fullName: string } | null;
  completedBy: string | null;
  completedByAdmin: { id: string; fullName: string } | null;
}

export interface MetricCardState {
  status: 'ok' | 'error';
  count: number | null;
  error: string | null;
}

export interface FollowupSearchRecord {
  recordType: PrimaryRecordType;
  id: string;
  label: string;
  secondaryLabel: string;
  navigationPath: string;
}

/**
 * Resolves the acting administrator's admin_users row and auth user_id.
 */
export async function resolveActorAdminRecord(
  supabase: SupabaseClient,
  actor?: { id?: string; email?: string; fullName?: string }
): Promise<AdminUserRef | null> {
  try {
    if (actor?.id && isValidUuid(actor.id)) {
      const { data: byId } = await supabase
        .from('admin_users')
        .select('id, user_id, email, full_name, role, is_active')
        .eq('id', actor.id)
        .maybeSingle();
      if (byId) {
        return {
          id: byId.id,
          userId: byId.user_id || null,
          email: byId.email,
          fullName: byId.full_name,
          role: byId.role,
          isActive: Boolean(byId.is_active),
        };
      }

      const { data: byUserId } = await supabase
        .from('admin_users')
        .select('id, user_id, email, full_name, role, is_active')
        .eq('user_id', actor.id)
        .maybeSingle();
      if (byUserId) {
        return {
          id: byUserId.id,
          userId: byUserId.user_id || null,
          email: byUserId.email,
          fullName: byUserId.full_name,
          role: byUserId.role,
          isActive: Boolean(byUserId.is_active),
        };
      }
    }

    if (actor?.email) {
      const { data: byEmail } = await supabase
        .from('admin_users')
        .select('id, user_id, email, full_name, role, is_active')
        .eq('email', actor.email.toLowerCase().trim())
        .maybeSingle();
      if (byEmail) {
        return {
          id: byEmail.id,
          userId: byEmail.user_id || null,
          email: byEmail.email,
          fullName: byEmail.full_name,
          role: byEmail.role,
          isActive: Boolean(byEmail.is_active),
        };
      }
    }
  } catch (err) {
    console.warn('Notice resolving actor admin_users record:', err);
  }
  return null;
}

export async function listActiveAdministratorsFromSupabase(
  supabase: SupabaseClient
): Promise<AdminUserRef[]> {
  const { data, error } = await supabase
    .from('admin_users')
    .select('id, user_id, email, full_name, role, is_active')
    .eq('is_active', true)
    .order('full_name', { ascending: true });

  if (error) throw error;

  return (data || []).map((a: any) => ({
    id: a.id,
    userId: a.user_id || null,
    email: a.email,
    fullName: a.full_name,
    role: a.role,
    isActive: Boolean(a.is_active),
  }));
}

async function validateAssignedAdmin(
  supabase: SupabaseClient,
  assignedToId: string | null | undefined
): Promise<AdminUserRef | null> {
  if (!assignedToId) return null;
  if (!isValidUuid(assignedToId)) {
    throw new ValidationError('Assigned administrator ID must be a valid UUID.');
  }

  const { data, error } = await supabase
    .from('admin_users')
    .select('id, user_id, email, full_name, role, is_active')
    .eq('id', assignedToId.trim())
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new ValidationError('Selected assigned administrator does not exist.');
  }
  if (data.is_active !== true) {
    throw new ValidationError('Selected administrator is inactive and cannot be assigned follow-ups.');
  }

  return {
    id: data.id,
    userId: data.user_id || null,
    email: data.email,
    fullName: data.full_name,
    role: data.role,
    isActive: true,
  };
}

export class ValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

/**
 * Extracts and validates that strictly ONE primary foreign key is supplied,
 * and confirms the referenced record exists in Supabase.
 */
async function validateAndResolvePrimaryLink(
  supabase: SupabaseClient,
  input: {
    recordType?: PrimaryRecordType;
    recordId?: string;
    leadId?: string | null;
    clientId?: string | null;
    projectId?: string | null;
    invoiceId?: string | null;
    managementServiceId?: string | null;
    affiliateId?: string | null;
  }
): Promise<{
  recordType: PrimaryRecordType;
  recordId: string;
  fkPayload: {
    lead_id: string | null;
    client_id: string | null;
    project_id: string | null;
    invoice_id: string | null;
    management_service_id: string | null;
    affiliate_id: string | null;
  };
  recordReference: string;
}> {
  const fkEntries: Array<{ type: PrimaryRecordType; col: keyof PrimaryFkPayload; val: string | null | undefined }> = [
    { type: 'lead', col: 'lead_id', val: input.leadId },
    { type: 'client', col: 'client_id', val: input.clientId },
    { type: 'project', col: 'project_id', val: input.projectId },
    { type: 'invoice', col: 'invoice_id', val: input.invoiceId },
    { type: 'management_service', col: 'management_service_id', val: input.managementServiceId },
    { type: 'affiliate', col: 'affiliate_id', val: input.affiliateId },
  ];

  const suppliedFks = fkEntries.filter((e) => e.val !== undefined && e.val !== null && String(e.val).trim() !== '');

  let chosenType: PrimaryRecordType;
  let chosenId: string;

  if (input.recordType || input.recordId) {
    if (!input.recordType || !VALID_RECORD_TYPES.includes(input.recordType)) {
      throw new ValidationError('A valid related record type is required.');
    }
    if (!isValidUuid(input.recordId)) {
      throw new ValidationError('A valid related record ID (UUID) is required.');
    }
    if (suppliedFks.length > 0) {
      const mismatch = suppliedFks.some(
        (fk) => fk.type !== input.recordType || fk.val?.trim() !== input.recordId?.trim()
      );
      if (mismatch) {
        throw new ValidationError('A follow-up can only be linked to a single primary record.');
      }
    }
    chosenType = input.recordType;
    chosenId = input.recordId.trim();
  } else {
    if (suppliedFks.length === 0) {
      throw new ValidationError(
        'Every follow-up must be linked to one valid lead, client, project, invoice, management service, or affiliate.'
      );
    }
    if (suppliedFks.length > 1) {
      throw new ValidationError(
        'Multiple primary links supplied. A follow-up must link to strictly ONE primary record.'
      );
    }
    if (!isValidUuid(suppliedFks[0].val)) {
      throw new ValidationError('Related record ID must be a valid UUID.');
    }
    chosenType = suppliedFks[0].type;
    chosenId = suppliedFks[0].val.trim();
  }

  const fkPayload: PrimaryFkPayload = {
    lead_id: chosenType === 'lead' ? chosenId : null,
    client_id: chosenType === 'client' ? chosenId : null,
    project_id: chosenType === 'project' ? chosenId : null,
    invoice_id: chosenType === 'invoice' ? chosenId : null,
    management_service_id: chosenType === 'management_service' ? chosenId : null,
    affiliate_id: chosenType === 'affiliate' ? chosenId : null,
  };

  let recordReference = chosenId;

  switch (chosenType) {
    case 'lead': {
      const { data, error } = await supabase
        .from('management_leads')
        .select('id, business_name, contact_name, email')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected lead does not exist.');
      recordReference = data.business_name || data.contact_name || data.email || chosenId;
      break;
    }
    case 'client': {
      const { data, error } = await supabase
        .from('client_profiles')
        .select('id, business_name, contact_name, email')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected client profile does not exist.');
      recordReference = data.business_name || data.contact_name || data.email || chosenId;
      break;
    }
    case 'project': {
      const { data, error } = await supabase
        .from('projects')
        .select('id, title')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected project does not exist.');
      recordReference = data.title || chosenId;
      break;
    }
    case 'invoice': {
      const { data, error } = await supabase
        .from('invoices')
        .select('id, invoice_number')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected invoice does not exist.');
      recordReference = data.invoice_number || chosenId;
      break;
    }
    case 'management_service': {
      const { data, error } = await supabase
        .from('management_services')
        .select('id, service_type, domain')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected management service does not exist.');
      recordReference = data.domain ? `${data.service_type} (${data.domain})` : data.service_type || chosenId;
      break;
    }
    case 'affiliate': {
      // Never select banking_details
      const { data, error } = await supabase
        .from('affiliates')
        .select('id, full_name, referral_code')
        .eq('id', chosenId)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new ValidationError('Selected affiliate does not exist.');
      recordReference = data.referral_code ? `${data.full_name} (${data.referral_code})` : data.full_name || chosenId;
      break;
    }
  }

  return { recordType: chosenType, recordId: chosenId, fkPayload, recordReference };
}

interface PrimaryFkPayload {
  lead_id: string | null;
  client_id: string | null;
  project_id: string | null;
  invoice_id: string | null;
  management_service_id: string | null;
  affiliate_id: string | null;
}

function getNavigationPathForRecord(type: PrimaryRecordType, id: string): string {
  switch (type) {
    case 'lead':
      return `/admin/crm/leads/${id}`;
    case 'client':
      return `/admin/crm/clients/${id}`;
    case 'project':
      return `/admin/projects?projectId=${encodeURIComponent(id)}`;
    case 'invoice':
      return `/admin/finance?invoiceId=${encodeURIComponent(id)}`;
    case 'management_service':
      return `/admin/services?serviceId=${encodeURIComponent(id)}`;
    case 'affiliate':
      return `/admin/affiliates?affiliateId=${encodeURIComponent(id)}`;
  }
}

/**
 * Batch-hydrates raw crm_followups rows with related record metadata & admin names.
 * Zero banking_details fields are ever queried.
 */
export async function hydrateFollowupRows(
  supabase: SupabaseClient,
  rows: any[],
  now: Date = new Date()
): Promise<HydratedFollowup[]> {
  if (!rows || rows.length === 0) return [];

  const leadIds = Array.from(new Set(rows.map((r) => r.lead_id).filter(Boolean)));
  const directClientIds = Array.from(new Set(rows.map((r) => r.client_id).filter(Boolean)));
  const projectIds = Array.from(new Set(rows.map((r) => r.project_id).filter(Boolean)));
  const invoiceIds = Array.from(new Set(rows.map((r) => r.invoice_id).filter(Boolean)));
  const serviceIds = Array.from(new Set(rows.map((r) => r.management_service_id).filter(Boolean)));
  const affiliateIds = Array.from(new Set(rows.map((r) => r.affiliate_id).filter(Boolean)));

  const adminIds = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.assigned_to, r.created_by, r.completed_by])
        .filter((v): v is string => Boolean(v))
    )
  );

  const [
    leadsRes,
    projectsRes,
    invoicesRes,
    servicesRes,
    affiliatesRes,
    adminsRes,
  ] = await Promise.all([
    leadIds.length > 0
      ? supabase
          .from('management_leads')
          .select('id, business_name, contact_name, email, phone, service_interested, pipeline_stage')
          .in('id', leadIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    projectIds.length > 0
      ? supabase.from('projects').select('id, client_id, title, stage, target_delivery_date').in('id', projectIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    invoiceIds.length > 0
      ? supabase
          .from('invoices')
          .select('id, client_id, invoice_number, total_cents, remaining_balance_cents, status, due_date')
          .in('id', invoiceIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    serviceIds.length > 0
      ? supabase
          .from('management_services')
          .select('id, client_id, service_type, domain, billing_interval, service_status, next_renewal_date')
          .in('id', serviceIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    affiliateIds.length > 0
      ? supabase.from('affiliates').select('id, full_name, email, referral_code, status').in('id', affiliateIds)
      : Promise.resolve({ data: [] as any[], error: null }),
    adminIds.length > 0
      ? supabase.from('admin_users').select('id, full_name, email, role, is_active').in('id', adminIds)
      : Promise.resolve({ data: [] as any[], error: null }),
  ]);

  const leadsMap = new Map((leadsRes.data || []).map((l: any) => [l.id, l]));
  const projectsMap = new Map((projectsRes.data || []).map((p: any) => [p.id, p]));
  const invoicesMap = new Map((invoicesRes.data || []).map((i: any) => [i.id, i]));
  const servicesMap = new Map((servicesRes.data || []).map((s: any) => [s.id, s]));
  const affiliatesMap = new Map((affiliatesRes.data || []).map((a: any) => [a.id, a]));
  const adminsMap = new Map((adminsRes.data || []).map((a: any) => [a.id, a]));

  // Also fetch client_profiles referenced directly OR indirectly via project/invoice/service
  const allClientIds = Array.from(
    new Set([
      ...directClientIds,
      ...(projectsRes.data || []).map((p: any) => p.client_id).filter(Boolean),
      ...(invoicesRes.data || []).map((i: any) => i.client_id).filter(Boolean),
      ...(servicesRes.data || []).map((s: any) => s.client_id).filter(Boolean),
    ])
  );

  const clientsRes =
    allClientIds.length > 0
      ? await supabase
          .from('client_profiles')
          .select('id, business_name, contact_name, email, phone, status')
          .in('id', allClientIds)
      : { data: [] as any[], error: null };
  const clientsMap = new Map((clientsRes.data || []).map((c: any) => [c.id, c]));

  return rows.map((row: any): HydratedFollowup => {
    let recordType: PrimaryRecordType = 'lead';
    let recordId: string = row.lead_id || '';
    let recordReference = 'Unlinked Record';
    let contactOrBusinessName = 'Unknown';
    let recordSecondaryInfo: string | null = null;

    if (row.lead_id) {
      recordType = 'lead';
      recordId = row.lead_id;
      const lead = leadsMap.get(row.lead_id);
      if (lead) {
        recordReference = lead.business_name || lead.contact_name || lead.email || 'Lead';
        contactOrBusinessName = lead.contact_name || lead.business_name || lead.email;
        recordSecondaryInfo = [lead.pipeline_stage, lead.service_interested].filter(Boolean).join(' · ') || null;
      } else {
        recordReference = 'Lead Record';
      }
    } else if (row.client_id) {
      recordType = 'client';
      recordId = row.client_id;
      const client = clientsMap.get(row.client_id);
      if (client) {
        recordReference = client.business_name || client.contact_name || client.email;
        contactOrBusinessName = client.contact_name || client.business_name;
        recordSecondaryInfo = client.email || null;
      } else {
        recordReference = 'Client Account';
      }
    } else if (row.project_id) {
      recordType = 'project';
      recordId = row.project_id;
      const proj = projectsMap.get(row.project_id);
      const client = proj?.client_id ? clientsMap.get(proj.client_id) : null;
      if (proj) {
        recordReference = proj.title;
        contactOrBusinessName = client?.business_name || client?.contact_name || 'Client Project';
        recordSecondaryInfo = [
          proj.stage,
          proj.target_delivery_date ? `Target ${proj.target_delivery_date}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
      } else {
        recordReference = 'Project Record';
      }
    } else if (row.invoice_id) {
      recordType = 'invoice';
      recordId = row.invoice_id;
      const inv = invoicesMap.get(row.invoice_id);
      const client = inv?.client_id ? clientsMap.get(inv.client_id) : null;
      if (inv) {
        recordReference = inv.invoice_number;
        contactOrBusinessName = client?.business_name || client?.contact_name || 'Client Invoice';
        const remRands = ((Number(inv.remaining_balance_cents) || 0) / 100).toFixed(2);
        recordSecondaryInfo = `${String(inv.status || '').toUpperCase()} · R ${remRands} remaining`;
      } else {
        recordReference = 'Invoice Record';
      }
    } else if (row.management_service_id) {
      recordType = 'management_service';
      recordId = row.management_service_id;
      const srv = servicesMap.get(row.management_service_id);
      const client = srv?.client_id ? clientsMap.get(srv.client_id) : null;
      if (srv) {
        recordReference = srv.domain ? `${srv.service_type} (${srv.domain})` : srv.service_type;
        contactOrBusinessName = client?.business_name || client?.contact_name || 'Client Service';
        recordSecondaryInfo = [
          srv.service_status,
          srv.next_renewal_date ? `Renews ${srv.next_renewal_date}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
      } else {
        recordReference = 'Management Service';
      }
    } else if (row.affiliate_id) {
      recordType = 'affiliate';
      recordId = row.affiliate_id;
      const aff = affiliatesMap.get(row.affiliate_id);
      if (aff) {
        recordReference = aff.referral_code ? `${aff.full_name} (${aff.referral_code})` : aff.full_name;
        contactOrBusinessName = aff.full_name;
        recordSecondaryInfo = [aff.status, aff.email].filter(Boolean).join(' · ');
      } else {
        recordReference = 'Affiliate Partner';
      }
    }

    const status = (VALID_STATUSES.includes(row.status) ? row.status : 'pending') as FollowupStatus;
    const overdue = isFollowupOverdue(status, row.scheduled_at, now);

    const assignedRow = row.assigned_to ? adminsMap.get(row.assigned_to) : null;
    const createdByRow = row.created_by ? adminsMap.get(row.created_by) : null;
    const completedByRow = row.completed_by ? adminsMap.get(row.completed_by) : null;

    return {
      id: row.id,
      title: row.title || 'Follow-up',
      notes: row.notes || null,
      category: (VALID_CATEGORIES.includes(row.category) ? row.category : 'sales') as FollowupCategory,
      followupType: (VALID_FOLLOWUP_TYPES.includes(row.followup_type) ? row.followup_type : 'task') as FollowupType,
      priority: (VALID_PRIORITIES.includes(row.priority) ? row.priority : 'normal') as FollowupPriority,
      status,
      outcome: row.outcome || null,
      scheduledAt: row.scheduled_at,
      completedAt: row.completed_at || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at || row.created_at,
      source: (row.source === 'automation' ? 'automation' : 'manual') as FollowupSource,
      automationKey: row.automation_key || null,
      reminderSentAt: row.reminder_sent_at || null,
      isOverdue: overdue,
      displayStatus: overdue ? 'overdue' : status,

      recordType,
      recordId,
      recordReference,
      contactOrBusinessName,
      recordSecondaryInfo,
      navigationPath: recordId ? getNavigationPathForRecord(recordType, recordId) : '/admin/followups',

      leadId: row.lead_id || null,
      clientId: row.client_id || null,
      projectId: row.project_id || null,
      invoiceId: row.invoice_id || null,
      managementServiceId: row.management_service_id || null,
      affiliateId: row.affiliate_id || null,

      assignedTo: row.assigned_to || null,
      assignedAdmin: assignedRow
        ? {
            id: assignedRow.id,
            fullName: assignedRow.full_name,
            email: assignedRow.email,
            role: assignedRow.role,
          }
        : null,
      createdBy: row.created_by || null,
      createdByAdmin: createdByRow ? { id: createdByRow.id, fullName: createdByRow.full_name } : null,
      completedBy: row.completed_by || null,
      completedByAdmin: completedByRow ? { id: completedByRow.id, fullName: completedByRow.full_name } : null,
    };
  });
}

async function runMetricCountQuery(
  label: string,
  fn: () => Promise<number>
): Promise<MetricCardState> {
  try {
    const count = await fn();
    return { status: 'ok', count, error: null };
  } catch (err: any) {
    console.warn(`[FollowupsMetric] "${label}" query failed:`, err?.message || err);
    return { status: 'error', count: null, error: String(err?.message || err || 'Metric unavailable') };
  }
}

export interface FollowupsListQuery {
  view?: FollowupView;
  category?: string;
  priority?: string;
  status?: string;
  assignedTo?: string;
  recordType?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  leadId?: string;
  clientId?: string;
  projectId?: string;
  invoiceId?: string;
  managementServiceId?: string;
  affiliateId?: string;
  page?: number;
  limit?: number;
}

/**
 * Main Follow-ups & Reminders dashboard query:
 *  - 4 independent live metric counts (Due Today, Overdue, Upcoming, Completed This Month)
 *  - Combined SQL filters + pagination (or search filtering when cross-entity search is active)
 */
export async function getFollowupsDashboardFromSupabase(
  supabase: SupabaseClient,
  query: FollowupsListQuery = {},
  now: Date = new Date()
) {
  const bounds = getJohannesburgBounds(now);
  const nowIso = now.toISOString();

  // Optional parent-scoped filter for module views
  const applyEntityFilter = (q: any) => {
    if (query.leadId && isValidUuid(query.leadId)) q = q.eq('lead_id', query.leadId.trim());
    if (query.clientId && isValidUuid(query.clientId)) q = q.eq('client_id', query.clientId.trim());
    if (query.projectId && isValidUuid(query.projectId)) q = q.eq('project_id', query.projectId.trim());
    if (query.invoiceId && isValidUuid(query.invoiceId)) q = q.eq('invoice_id', query.invoiceId.trim());
    if (query.managementServiceId && isValidUuid(query.managementServiceId)) {
      q = q.eq('management_service_id', query.managementServiceId.trim());
    }
    if (query.affiliateId && isValidUuid(query.affiliateId)) q = q.eq('affiliate_id', query.affiliateId.trim());
    return q;
  };

  // 4 independent metric queries (live counts from crm_followups)
  const [dueTodayMetric, overdueMetric, upcomingMetric, completedThisMonthMetric] = await Promise.all([
    runMetricCountQuery('dueToday', async () => {
      let q = supabase
        .from('crm_followups')
        .select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'in_progress'])
        .gte('scheduled_at', bounds.startOfTodayIso)
        .lte('scheduled_at', bounds.endOfTodayIso);
      q = applyEntityFilter(q);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    }),
    runMetricCountQuery('overdue', async () => {
      let q = supabase
        .from('crm_followups')
        .select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'in_progress'])
        .lt('scheduled_at', nowIso);
      q = applyEntityFilter(q);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    }),
    runMetricCountQuery('upcoming', async () => {
      let q = supabase
        .from('crm_followups')
        .select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'in_progress'])
        .gt('scheduled_at', bounds.endOfTodayIso);
      q = applyEntityFilter(q);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    }),
    runMetricCountQuery('completedThisMonth', async () => {
      let q = supabase
        .from('crm_followups')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'completed')
        .gte('completed_at', bounds.startOfMonthIso)
        .lt('completed_at', bounds.startOfNextMonthIso);
      q = applyEntityFilter(q);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    }),
  ]);

  const view: FollowupView =
    query.view && ['all', 'today', 'upcoming', 'overdue', 'completed'].includes(query.view)
      ? query.view
      : 'all';

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const searchTerm = (query.search || '').trim().toLowerCase();

  let listQuery = supabase.from('crm_followups').select('*', { count: 'exact' });
  listQuery = applyEntityFilter(listQuery);

  // View filtering
  if (view === 'today') {
    listQuery = listQuery
      .in('status', ['pending', 'in_progress'])
      .gte('scheduled_at', bounds.startOfTodayIso)
      .lte('scheduled_at', bounds.endOfTodayIso);
  } else if (view === 'upcoming') {
    listQuery = listQuery
      .in('status', ['pending', 'in_progress'])
      .gt('scheduled_at', bounds.endOfTodayIso);
  } else if (view === 'overdue') {
    listQuery = listQuery
      .in('status', ['pending', 'in_progress'])
      .lt('scheduled_at', nowIso);
  } else if (view === 'completed') {
    listQuery = listQuery.eq('status', 'completed');
  }

  // Combined attribute filters
  if (query.category && query.category !== 'all' && VALID_CATEGORIES.includes(query.category as FollowupCategory)) {
    listQuery = listQuery.eq('category', query.category);
  }
  if (query.priority && query.priority !== 'all' && VALID_PRIORITIES.includes(query.priority as FollowupPriority)) {
    listQuery = listQuery.eq('priority', query.priority);
  }
  if (query.status && query.status !== 'all') {
    if (query.status === 'overdue') {
      listQuery = listQuery.in('status', ['pending', 'in_progress']).lt('scheduled_at', nowIso);
    } else if (VALID_STATUSES.includes(query.status as FollowupStatus)) {
      listQuery = listQuery.eq('status', query.status);
    }
  }
  if (query.assignedTo && query.assignedTo !== 'all') {
    if (query.assignedTo === 'unassigned') {
      listQuery = listQuery.is('assigned_to', null);
    } else if (isValidUuid(query.assignedTo)) {
      listQuery = listQuery.eq('assigned_to', query.assignedTo.trim());
    }
  }
  if (query.recordType && query.recordType !== 'all' && VALID_RECORD_TYPES.includes(query.recordType as PrimaryRecordType)) {
    const colMap: Record<PrimaryRecordType, string> = {
      lead: 'lead_id',
      client: 'client_id',
      project: 'project_id',
      invoice: 'invoice_id',
      management_service: 'management_service_id',
      affiliate: 'affiliate_id',
    };
    listQuery = listQuery.not(colMap[query.recordType as PrimaryRecordType], 'is', null);
  }
  if (query.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(query.dateFrom.trim())) {
    listQuery = listQuery.gte('scheduled_at', new Date(`${query.dateFrom.trim()}T00:00:00+02:00`).toISOString());
  }
  if (query.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo.trim())) {
    listQuery = listQuery.lte('scheduled_at', new Date(`${query.dateTo.trim()}T23:59:59.999+02:00`).toISOString());
  }

  // Ordering
  if (view === 'completed') {
    listQuery = listQuery.order('completed_at', { ascending: false, nullsFirst: false });
  } else {
    listQuery = listQuery.order('scheduled_at', { ascending: true });
  }

  let rawRows: any[] = [];
  let totalCount = 0;

  if (searchTerm) {
    // When searching across linked entity names/references + title/notes, fetch filtered slice up to 500
    // then hydrate and filter deterministically before paginating.
    const { data, error } = await listQuery.limit(500);
    if (error) throw error;
    const hydratedAll = await hydrateFollowupRows(supabase, data || [], now);
    const matched = hydratedAll.filter((f) => {
      return (
        f.title.toLowerCase().includes(searchTerm) ||
        (f.notes || '').toLowerCase().includes(searchTerm) ||
        (f.outcome || '').toLowerCase().includes(searchTerm) ||
        f.recordReference.toLowerCase().includes(searchTerm) ||
        f.contactOrBusinessName.toLowerCase().includes(searchTerm) ||
        (f.recordSecondaryInfo || '').toLowerCase().includes(searchTerm) ||
        (f.assignedAdmin?.fullName || '').toLowerCase().includes(searchTerm)
      );
    });
    totalCount = matched.length;
    const from = (page - 1) * limit;
    const paginated = matched.slice(from, from + limit);

    return {
      metrics: {
        dueToday: dueTodayMetric,
        overdue: overdueMetric,
        upcoming: upcomingMetric,
        completedThisMonth: completedThisMonthMetric,
      },
      followups: paginated,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
    };
  } else {
    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const { data, count, error } = await listQuery.range(from, to);
    if (error) throw error;
    rawRows = data || [];
    totalCount = count ?? rawRows.length;
  }

  const hydrated = await hydrateFollowupRows(supabase, rawRows, now);

  return {
    metrics: {
      dueToday: dueTodayMetric,
      overdue: overdueMetric,
      upcoming: upcomingMetric,
      completedThisMonth: completedThisMonthMetric,
    },
    followups: hydrated,
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
  };
}

/**
 * Live record search for the Create Follow-up modal selector.
 * Never returns banking_details or unrelated fields.
 */
export async function searchLinkableRecordsFromSupabase(
  supabase: SupabaseClient,
  recordType: PrimaryRecordType,
  searchQuery: string = ''
): Promise<FollowupSearchRecord[]> {
  if (!VALID_RECORD_TYPES.includes(recordType)) {
    throw new ValidationError('Invalid record type specified for search.');
  }

  const q = searchQuery.trim();
  const limit = 25;

  switch (recordType) {
    case 'lead': {
      let dbQ = supabase
        .from('management_leads')
        .select('id, business_name, contact_name, email, service_interested, pipeline_stage')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(
          `business_name.ilike.%${q}%,contact_name.ilike.%${q}%,email.ilike.%${q}%,service_interested.ilike.%${q}%`
        );
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      return (data || []).map((l: any) => ({
        recordType: 'lead',
        id: l.id,
        label: l.business_name ? `${l.business_name} (${l.contact_name || l.email})` : l.contact_name || l.email,
        secondaryLabel: `${l.pipeline_stage || 'new'} · ${l.email}`,
        navigationPath: `/admin/crm/leads/${l.id}`,
      }));
    }

    case 'client': {
      let dbQ = supabase
        .from('client_profiles')
        .select('id, business_name, contact_name, email, status')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(`business_name.ilike.%${q}%,contact_name.ilike.%${q}%,email.ilike.%${q}%`);
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      return (data || []).map((c: any) => ({
        recordType: 'client',
        id: c.id,
        label: c.business_name || c.contact_name || c.email,
        secondaryLabel: `${c.contact_name || 'Contact'} · ${c.email} · ${c.status || 'active'}`,
        navigationPath: `/admin/crm/clients/${c.id}`,
      }));
    }

    case 'project': {
      let dbQ = supabase
        .from('projects')
        .select('id, client_id, title, stage, target_delivery_date')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(`title.ilike.%${q}%,stage.ilike.%${q}%`);
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      const clientIds = Array.from(new Set((data || []).map((p: any) => p.client_id).filter(Boolean)));
      const { data: clients } =
        clientIds.length > 0
          ? await supabase.from('client_profiles').select('id, business_name').in('id', clientIds)
          : { data: [] as any[] };
      const cMap = new Map((clients || []).map((c: any) => [c.id, c.business_name]));
      return (data || []).map((p: any) => ({
        recordType: 'project',
        id: p.id,
        label: p.title,
        secondaryLabel: `${cMap.get(p.client_id) || 'Client'} · ${p.stage}${p.target_delivery_date ? ` · Due ${p.target_delivery_date}` : ''}`,
        navigationPath: `/admin/projects?projectId=${encodeURIComponent(p.id)}`,
      }));
    }

    case 'invoice': {
      let dbQ = supabase
        .from('invoices')
        .select('id, client_id, invoice_number, total_cents, remaining_balance_cents, status, due_date')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(`invoice_number.ilike.%${q}%,status.ilike.%${q}%`);
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      const clientIds = Array.from(new Set((data || []).map((i: any) => i.client_id).filter(Boolean)));
      const { data: clients } =
        clientIds.length > 0
          ? await supabase.from('client_profiles').select('id, business_name').in('id', clientIds)
          : { data: [] as any[] };
      const cMap = new Map((clients || []).map((c: any) => [c.id, c.business_name]));
      return (data || []).map((inv: any) => ({
        recordType: 'invoice',
        id: inv.id,
        label: `${inv.invoice_number} — ${cMap.get(inv.client_id) || 'Client'}`,
        secondaryLabel: `${inv.status} · R ${((Number(inv.remaining_balance_cents) || 0) / 100).toFixed(2)} rem · Due ${inv.due_date || 'N/A'}`,
        navigationPath: `/admin/finance?invoiceId=${encodeURIComponent(inv.id)}`,
      }));
    }

    case 'management_service': {
      let dbQ = supabase
        .from('management_services')
        .select('id, client_id, service_type, domain, billing_interval, service_status, next_renewal_date')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(`service_type.ilike.%${q}%,domain.ilike.%${q}%,service_status.ilike.%${q}%`);
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      const clientIds = Array.from(new Set((data || []).map((s: any) => s.client_id).filter(Boolean)));
      const { data: clients } =
        clientIds.length > 0
          ? await supabase.from('client_profiles').select('id, business_name').in('id', clientIds)
          : { data: [] as any[] };
      const cMap = new Map((clients || []).map((c: any) => [c.id, c.business_name]));
      return (data || []).map((s: any) => ({
        recordType: 'management_service',
        id: s.id,
        label: s.domain ? `${s.service_type} (${s.domain})` : s.service_type,
        secondaryLabel: `${cMap.get(s.client_id) || 'Client'} · ${s.service_status}${s.next_renewal_date ? ` · Renews ${s.next_renewal_date}` : ''}`,
        navigationPath: `/admin/services?serviceId=${encodeURIComponent(s.id)}`,
      }));
    }

    case 'affiliate': {
      // NEVER select banking_details
      let dbQ = supabase
        .from('affiliates')
        .select('id, full_name, email, referral_code, status')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (q) {
        dbQ = dbQ.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,referral_code.ilike.%${q}%`);
      }
      const { data, error } = await dbQ;
      if (error) throw error;
      return (data || []).map((a: any) => ({
        recordType: 'affiliate',
        id: a.id,
        label: a.referral_code ? `${a.full_name} (${a.referral_code})` : a.full_name,
        secondaryLabel: `${a.status} · ${a.email}`,
        navigationPath: `/admin/affiliates?affiliateId=${encodeURIComponent(a.id)}`,
      }));
    }
  }
}

/**
 * Writes an audit entry to public.audit_logs (canonical table).
 */
async function writeFollowupAuditLog(
  supabase: SupabaseClient,
  params: {
    actor: AdminUserRef | null;
    fallbackActorName?: string;
    followupId: string;
    action: string;
    description: string;
    metadata?: Record<string, any>;
    ipAddress?: string;
  }
) {
  try {
    await supabase.from('audit_logs').insert({
      actor_id: params.actor?.userId && isValidUuid(params.actor.userId) ? params.actor.userId : null,
      actor_name: params.actor?.fullName || params.fallbackActorName || 'System',
      actor_role: 'admin',
      category: 'crm',
      target_type: 'crm_followup',
      target_id: params.followupId,
      action: params.action,
      description: params.description,
      metadata: params.metadata || {},
      ip_address: params.ipAddress || null,
    });
  } catch (err) {
    console.warn('Notice writing crm_followup audit_logs entry:', err);
  }
}

/**
 * Inserts a deduplicated admin notification into public.notifications (uses canonical is_read column).
 */
export async function createDeduplicatedAdminNotification(
  supabase: SupabaseClient,
  params: {
    assignedAdmin?: AdminUserRef | null;
    type: string;
    title: string;
    message: string;
    link: string;
    dedupeWindowMinutes?: number;
    idempotencyKey?: string;
  }
) {
  try {
    const idempotencyKey = String(params.idempotencyKey || '').trim();
    if (idempotencyKey) {
      const { data: existingByKey, error: idempotencyLookupError } = await supabase
        .from('notifications')
        .select('id')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();
      if (idempotencyLookupError) throw idempotencyLookupError;
      if (existingByKey?.id) return existingByKey;
    }

    const windowMs = (params.dedupeWindowMinutes ?? 720) * 60 * 1000;
    const sinceIso = new Date(Date.now() - windowMs).toISOString();

    const { data: existing } = await supabase
      .from('notifications')
      .select('id')
      .eq('role', 'admin')
      .eq('type', params.type)
      .eq('link', params.link)
      .eq('title', params.title)
      .gte('created_at', sinceIso)
      .limit(1);

    if (existing && existing.length > 0) {
      return null;
    }

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        user_id:
          params.assignedAdmin?.userId && isValidUuid(params.assignedAdmin.userId)
            ? params.assignedAdmin.userId
            : null,
        client_id: null,
        affiliate_id: null,
        role: 'admin',
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link,
        is_read: false,
        ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      })
      .select()
      .single();

    if (error) {
      console.warn('Notice creating admin followup notification:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('Notice creating admin followup notification:', err);
    return null;
  }
}

/**
 * Creates (or confirms an existing) reminder notification, then marks the
 * follow-up as reminded. If the marker write fails, a later cron run can safely
 * reconcile against the existing notification without sending another one.
 */
export async function createFollowupReminderNotificationOnce(
  supabase: SupabaseClient,
  followup: { id: string; title: string; priority: string; scheduled_at: string },
  assignedAdmin: AdminUserRef | null,
  nowIso: string,
): Promise<boolean> {
  const title = `${String(followup.priority).toUpperCase()} Follow-up Due Soon`;
  const link = `/admin/followups?followupId=${followup.id}`;
  const notification = await createDeduplicatedAdminNotification(supabase, {
    assignedAdmin,
    type: 'followup_reminder',
    title,
    message: `"${followup.title}" is scheduled for ${new Date(followup.scheduled_at).toLocaleString('en-ZA', { timeZone: TIME_ZONE })}.`,
    link,
    dedupeWindowMinutes: 1440,
    idempotencyKey: `followup-reminder:${followup.id}:${followup.scheduled_at}`,
  });

  if (!notification) {
    const idempotencyKey = `followup-reminder:${followup.id}:${followup.scheduled_at}`;
    const { data: existingByKey, error: idempotencyLookupError } = await supabase
      .from('notifications')
      .select('id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (idempotencyLookupError) throw idempotencyLookupError;

    // Compatibility recovery for reminders created before idempotency keys were added.
    if (!existingByKey?.id) {
      const sinceIso = new Date(Date.parse(nowIso) - 24 * 60 * 60 * 1000).toISOString();
      const { data: existing, error: lookupError } = await supabase
        .from('notifications')
        .select('id')
        .eq('role', 'admin')
        .eq('type', 'followup_reminder')
        .eq('link', link)
        .eq('title', title)
        .gte('created_at', sinceIso)
        .limit(1);
      if (lookupError) throw lookupError;
      if (!existing?.length) throw new Error('Follow-up reminder notification could not be created.');
    }
  }

  const { data: marked, error: markError } = await supabase
    .from('crm_followups')
    .update({ reminder_sent_at: nowIso })
    .eq('id', followup.id)
    .is('reminder_sent_at', null)
    .select('id')
    .maybeSingle();
  if (markError) throw markError;
  return Boolean(marked?.id);
}

export async function getFollowupDetailFromSupabase(
  supabase: SupabaseClient,
  followupId: string
) {
  if (!isValidUuid(followupId)) {
    throw new ValidationError('Invalid follow-up ID.');
  }

  const { data: row, error } = await supabase
    .from('crm_followups')
    .select('*')
    .eq('id', followupId.trim())
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    throw new NotFoundError('Follow-up not found.');
  }

  const [hydrated] = await hydrateFollowupRows(supabase, [row]);

  const { data: auditRows } = await supabase
    .from('audit_logs')
    .select('id, actor_name, actor_role, action, description, metadata, created_at')
    .eq('target_type', 'crm_followup')
    .eq('target_id', row.id)
    .order('created_at', { ascending: false })
    .limit(50);

  return {
    followup: hydrated,
    auditHistory: (auditRows || []).map((a: any) => ({
      id: a.id,
      actorName: a.actor_name,
      actorRole: a.actor_role,
      action: a.action,
      description: a.description,
      metadata: a.metadata || {},
      createdAt: a.created_at,
    })),
  };
}

export interface CreateFollowupInput {
  title: string;
  category?: FollowupCategory;
  recordType?: PrimaryRecordType;
  recordId?: string;
  leadId?: string | null;
  clientId?: string | null;
  projectId?: string | null;
  invoiceId?: string | null;
  managementServiceId?: string | null;
  affiliateId?: string | null;
  notes?: string | null;
  followupType?: FollowupType;
  scheduledAt?: string;
  dueDate?: string;
  dueTime?: string;
  priority?: FollowupPriority;
  assignedTo?: string | null;
}

export async function createManualFollowupInSupabase(
  supabase: SupabaseClient,
  input: CreateFollowupInput,
  actor?: { id?: string; email?: string; fullName?: string; ipAddress?: string }
): Promise<HydratedFollowup> {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) {
    throw new ValidationError('Title is required.');
  }

  const category = (input.category || 'sales') as FollowupCategory;
  if (!VALID_CATEGORIES.includes(category)) {
    throw new ValidationError('Category must be sales, client, or operations.');
  }

  const followupType = (input.followupType || 'call') as FollowupType;
  if (!VALID_FOLLOWUP_TYPES.includes(followupType)) {
    throw new ValidationError('Follow-up type must be call, email, meeting, or task.');
  }

  const priority = (input.priority || 'normal') as FollowupPriority;
  if (!VALID_PRIORITIES.includes(priority)) {
    throw new ValidationError('Priority must be low, normal, high, or urgent.');
  }

  const scheduledIso = parseScheduledAtToUtcIso({
    scheduledAt: input.scheduledAt,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
  });
  if (!scheduledIso) {
    throw new ValidationError('A valid due date and due time are required.');
  }

  const [linkResult, actorAdmin, assignedAdmin] = await Promise.all([
    validateAndResolvePrimaryLink(supabase, input),
    resolveActorAdminRecord(supabase, actor),
    validateAssignedAdmin(supabase, input.assignedTo || null),
  ]);

  const effectiveAssigned = assignedAdmin || (actorAdmin?.isActive ? actorAdmin : null);
  const nowIso = new Date().toISOString();

  const { data: inserted, error } = await supabase
    .from('crm_followups')
    .insert({
      ...linkResult.fkPayload,
      title,
      category,
      followup_type: followupType,
      priority,
      status: 'pending',
      notes: input.notes && String(input.notes).trim() ? String(input.notes).trim() : null,
      scheduled_at: scheduledIso,
      assigned_to: effectiveAssigned?.id || null,
      created_by: actorAdmin?.id || null,
      source: 'manual',
      automation_key: null,
      updated_at: nowIso,
    })
    .select()
    .single();

  if (error) throw error;

  const [hydrated] = await hydrateFollowupRows(supabase, [inserted]);

  await writeFollowupAuditLog(supabase, {
    actor: actorAdmin,
    fallbackActorName: actor?.fullName,
    followupId: inserted.id,
    action: 'FOLLOWUP_CREATED',
    description: `Scheduled ${category} ${followupType} follow-up "${title}" for ${linkResult.recordReference}`,
    metadata: {
      recordType: linkResult.recordType,
      recordId: linkResult.recordId,
      priority,
      scheduledAt: scheduledIso,
      assignedTo: effectiveAssigned?.id || null,
    },
    ipAddress: actor?.ipAddress,
  });

  if (effectiveAssigned && actorAdmin && effectiveAssigned.id !== actorAdmin.id) {
    await createDeduplicatedAdminNotification(supabase, {
      assignedAdmin: effectiveAssigned,
      type: 'followup_assigned',
      title: 'Follow-up Assigned to You',
      message: `${actorAdmin.fullName} assigned "${title}" (${linkResult.recordReference}) to you.`,
      link: `/admin/followups?followupId=${inserted.id}`,
      dedupeWindowMinutes: 15,
    });
  }

  return hydrated;
}

export interface UpdateFollowupInput {
  title?: string;
  category?: FollowupCategory;
  followupType?: FollowupType;
  notes?: string | null;
  priority?: FollowupPriority;
  status?: 'pending' | 'in_progress';
  scheduledAt?: string;
  dueDate?: string;
  dueTime?: string;
  assignedTo?: string | null;
}

/**
 * Edits, reschedules, reassigns, reprioritizes, or marks a follow-up in_progress.
 * Completion & Cancellation use dedicated workflow methods.
 */
export async function updateFollowupInSupabase(
  supabase: SupabaseClient,
  followupId: string,
  input: UpdateFollowupInput,
  actor?: { id?: string; email?: string; fullName?: string; ipAddress?: string }
): Promise<HydratedFollowup> {
  if (!isValidUuid(followupId)) {
    throw new ValidationError('Invalid follow-up ID.');
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('crm_followups')
    .select('*')
    .eq('id', followupId.trim())
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new NotFoundError('Follow-up not found.');

  if (existing.status === 'completed' || existing.status === 'cancelled') {
    throw new ConflictError(`Cannot modify a ${existing.status} follow-up.`);
  }

  const updates: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  const changes: string[] = [];

  if (input.title !== undefined) {
    const cleanTitle = String(input.title).trim();
    if (!cleanTitle) throw new ValidationError('Title cannot be blank.');
    if (cleanTitle !== existing.title) {
      updates.title = cleanTitle;
      changes.push(`title changed to "${cleanTitle}"`);
    }
  }

  if (input.category !== undefined) {
    if (!VALID_CATEGORIES.includes(input.category)) {
      throw new ValidationError('Invalid follow-up category.');
    }
    if (input.category !== existing.category) {
      updates.category = input.category;
      changes.push(`category changed from ${existing.category} to ${input.category}`);
    }
  }

  if (input.followupType !== undefined) {
    if (!VALID_FOLLOWUP_TYPES.includes(input.followupType)) {
      throw new ValidationError('Invalid follow-up type.');
    }
    if (input.followupType !== existing.followup_type) {
      updates.followup_type = input.followupType;
      changes.push(`type changed to ${input.followupType}`);
    }
  }

  if (input.notes !== undefined) {
    const cleanNotes = input.notes === null ? null : String(input.notes).trim() || null;
    if (cleanNotes !== existing.notes) {
      updates.notes = cleanNotes;
      changes.push('notes updated');
    }
  }

  if (input.priority !== undefined) {
    if (!VALID_PRIORITIES.includes(input.priority)) {
      throw new ValidationError('Invalid priority.');
    }
    if (input.priority !== existing.priority) {
      updates.priority = input.priority;
      changes.push(`priority changed from ${existing.priority} to ${input.priority}`);
    }
  }

  if (input.status !== undefined) {
    if (input.status !== 'pending' && input.status !== 'in_progress') {
      throw new ValidationError('Use the complete or cancel endpoint for completed/cancelled statuses.');
    }
    if (input.status !== existing.status) {
      updates.status = input.status;
      changes.push(`status changed from ${existing.status} to ${input.status}`);
    }
  }

  if (input.scheduledAt !== undefined || input.dueDate !== undefined) {
    const newScheduledIso = parseScheduledAtToUtcIso({
      scheduledAt: input.scheduledAt,
      dueDate: input.dueDate,
      dueTime: input.dueTime,
    });
    if (!newScheduledIso) {
      throw new ValidationError('Invalid scheduled date or time.');
    }
    if (newScheduledIso !== existing.scheduled_at) {
      updates.scheduled_at = newScheduledIso;
      // Clear reminder_sent_at if rescheduled into the future so reminders can fire for the new time
      if (new Date(newScheduledIso).getTime() > Date.now()) {
        updates.reminder_sent_at = null;
      }
      changes.push(`rescheduled from ${existing.scheduled_at} to ${newScheduledIso}`);
    }
  }

  let reassignedAdmin: AdminUserRef | null = null;
  if (input.assignedTo !== undefined) {
    if (input.assignedTo === null || input.assignedTo === '') {
      if (existing.assigned_to !== null) {
        updates.assigned_to = null;
        changes.push('unassigned');
      }
    } else {
      reassignedAdmin = await validateAssignedAdmin(supabase, input.assignedTo);
      if (reassignedAdmin && reassignedAdmin.id !== existing.assigned_to) {
        updates.assigned_to = reassignedAdmin.id;
        changes.push(`reassigned to ${reassignedAdmin.fullName}`);
      }
    }
  }

  const actorAdmin = await resolveActorAdminRecord(supabase, actor);

  const { data: updated, error: updErr } = await supabase
    .from('crm_followups')
    .update(updates)
    .eq('id', existing.id)
    .select()
    .single();

  if (updErr) throw updErr;

  const [hydrated] = await hydrateFollowupRows(supabase, [updated]);

  if (changes.length > 0) {
    const actionName =
      updates.scheduled_at && !updates.assigned_to && !updates.title
        ? 'FOLLOWUP_RESCHEDULED'
        : updates.assigned_to && Object.keys(updates).length <= 2
        ? 'FOLLOWUP_REASSIGNED'
        : 'FOLLOWUP_UPDATED';

    await writeFollowupAuditLog(supabase, {
      actor: actorAdmin,
      fallbackActorName: actor?.fullName,
      followupId: existing.id,
      action: actionName,
      description: `Updated follow-up "${hydrated.title}": ${changes.join('; ')}`,
      metadata: {
        previous: {
          title: existing.title,
          scheduled_at: existing.scheduled_at,
          priority: existing.priority,
          status: existing.status,
          assigned_to: existing.assigned_to,
        },
        updates,
      },
      ipAddress: actor?.ipAddress,
    });
  }

  if (reassignedAdmin && reassignedAdmin.id !== existing.assigned_to && (!actorAdmin || reassignedAdmin.id !== actorAdmin.id)) {
    await createDeduplicatedAdminNotification(supabase, {
      assignedAdmin: reassignedAdmin,
      type: 'followup_assigned',
      title: 'Follow-up Assigned to You',
      message: `${actorAdmin?.fullName || actor?.fullName || 'An administrator'} assigned "${hydrated.title}" (${hydrated.recordReference}) to you.`,
      link: `/admin/followups?followupId=${hydrated.id}`,
      dedupeWindowMinutes: 15,
    });
  }

  return hydrated;
}

export interface CompleteFollowupInput {
  outcome: string;
  createNext?: {
    title: string;
    followupType?: FollowupType;
    priority?: FollowupPriority;
    scheduledAt?: string;
    dueDate?: string;
    dueTime?: string;
    notes?: string;
    assignedTo?: string | null;
  };
}

/**
 * Completes a follow-up (requires outcome, sets completed_at + completed_by),
 * preserves the completed row intact, and optionally creates a new follow-up linked to the SAME primary record.
 */
export async function completeFollowupInSupabase(
  supabase: SupabaseClient,
  followupId: string,
  input: CompleteFollowupInput,
  actor?: { id?: string; email?: string; fullName?: string; ipAddress?: string }
): Promise<{ followup: HydratedFollowup; nextFollowup: HydratedFollowup | null }> {
  if (!isValidUuid(followupId)) {
    throw new ValidationError('Invalid follow-up ID.');
  }

  const outcome = typeof input.outcome === 'string' ? input.outcome.trim() : '';
  if (!outcome) {
    throw new ValidationError('An outcome / result summary is required to complete a follow-up.');
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('crm_followups')
    .select('*')
    .eq('id', followupId.trim())
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new NotFoundError('Follow-up not found.');

  if (existing.status === 'completed') {
    throw new ConflictError('This follow-up has already been completed.');
  }
  if (existing.status === 'cancelled') {
    throw new ConflictError('Cancelled follow-ups cannot be marked as completed.');
  }

  // Pre-validate optional next follow-up before completing so transaction intent is clean
  let nextPayload: {
    title: string;
    followupType: FollowupType;
    priority: FollowupPriority;
    scheduledAt: string;
    notes: string | null;
    assignedAdmin: AdminUserRef | null;
  } | null = null;

  if (input.createNext) {
    const nextTitle = typeof input.createNext.title === 'string' ? input.createNext.title.trim() : '';
    if (!nextTitle) {
      throw new ValidationError('Title is required when creating a next follow-up.');
    }
    const nextSched = parseScheduledAtToUtcIso({
      scheduledAt: input.createNext.scheduledAt,
      dueDate: input.createNext.dueDate,
      dueTime: input.createNext.dueTime,
    });
    if (!nextSched) {
      throw new ValidationError('A valid due date and time are required for the next follow-up.');
    }
    const nextType = (input.createNext.followupType || existing.followup_type || 'call') as FollowupType;
    if (!VALID_FOLLOWUP_TYPES.includes(nextType)) {
      throw new ValidationError('Invalid follow-up type for next follow-up.');
    }
    const nextPriority = (input.createNext.priority || 'normal') as FollowupPriority;
    if (!VALID_PRIORITIES.includes(nextPriority)) {
      throw new ValidationError('Invalid priority for next follow-up.');
    }
    const nextAssigned = input.createNext.assignedTo
      ? await validateAssignedAdmin(supabase, input.createNext.assignedTo)
      : null;

    nextPayload = {
      title: nextTitle,
      followupType: nextType,
      priority: nextPriority,
      scheduledAt: nextSched,
      notes: input.createNext.notes?.trim() || null,
      assignedAdmin: nextAssigned,
    };
  }

  const actorAdmin = await resolveActorAdminRecord(supabase, actor);
  const nowIso = new Date().toISOString();

  const { data: completedRow, error: updErr } = await supabase
    .from('crm_followups')
    .update({
      status: 'completed',
      outcome,
      completed_at: nowIso,
      completed_by: actorAdmin?.id || null,
      updated_at: nowIso,
    })
    .eq('id', existing.id)
    .select()
    .single();

  if (updErr) throw updErr;

  const [hydratedCompleted] = await hydrateFollowupRows(supabase, [completedRow]);

  await writeFollowupAuditLog(supabase, {
    actor: actorAdmin,
    fallbackActorName: actor?.fullName,
    followupId: existing.id,
    action: 'FOLLOWUP_COMPLETED',
    description: `Completed follow-up "${hydratedCompleted.title}" — Outcome: ${outcome}`,
    metadata: {
      outcome,
      completedAt: nowIso,
      recordType: hydratedCompleted.recordType,
      recordId: hydratedCompleted.recordId,
    },
    ipAddress: actor?.ipAddress,
  });

  let nextFollowup: HydratedFollowup | null = null;
  if (nextPayload) {
    const { data: nextInserted, error: nextErr } = await supabase
      .from('crm_followups')
      .insert({
        lead_id: existing.lead_id || null,
        client_id: existing.client_id || null,
        project_id: existing.project_id || null,
        invoice_id: existing.invoice_id || null,
        management_service_id: existing.management_service_id || null,
        affiliate_id: existing.affiliate_id || null,
        title: nextPayload.title,
        category: existing.category || 'sales',
        followup_type: nextPayload.followupType,
        priority: nextPayload.priority,
        status: 'pending',
        notes: nextPayload.notes,
        scheduled_at: nextPayload.scheduledAt,
        assigned_to: nextPayload.assignedAdmin?.id || existing.assigned_to || actorAdmin?.id || null,
        created_by: actorAdmin?.id || null,
        source: 'manual',
        automation_key: null,
        updated_at: nowIso,
      })
      .select()
      .single();

    if (nextErr) throw nextErr;
    const [hydratedNext] = await hydrateFollowupRows(supabase, [nextInserted]);
    nextFollowup = hydratedNext;

    await writeFollowupAuditLog(supabase, {
      actor: actorAdmin,
      fallbackActorName: actor?.fullName,
      followupId: nextInserted.id,
      action: 'FOLLOWUP_CREATED',
      description: `Created next follow-up "${nextPayload.title}" after completing "${hydratedCompleted.title}"`,
      metadata: {
        previousFollowupId: existing.id,
        recordType: hydratedNext.recordType,
        recordId: hydratedNext.recordId,
        scheduledAt: nextPayload.scheduledAt,
      },
      ipAddress: actor?.ipAddress,
    });
  }

  return { followup: hydratedCompleted, nextFollowup };
}

/**
 * Cancels a follow-up while preserving historical data.
 */
export async function cancelFollowupInSupabase(
  supabase: SupabaseClient,
  followupId: string,
  reason: string | undefined,
  actor?: { id?: string; email?: string; fullName?: string; ipAddress?: string }
): Promise<HydratedFollowup> {
  if (!isValidUuid(followupId)) {
    throw new ValidationError('Invalid follow-up ID.');
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('crm_followups')
    .select('*')
    .eq('id', followupId.trim())
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new NotFoundError('Follow-up not found.');

  if (existing.status === 'completed') {
    throw new ConflictError('Completed follow-ups cannot be cancelled.');
  }
  if (existing.status === 'cancelled') {
    throw new ConflictError('This follow-up is already cancelled.');
  }

  const actorAdmin = await resolveActorAdminRecord(supabase, actor);
  const nowIso = new Date().toISOString();
  const cleanReason = reason && reason.trim() ? reason.trim() : null;

  const { data: updated, error: updErr } = await supabase
    .from('crm_followups')
    .update({
      status: 'cancelled',
      outcome: cleanReason ? `Cancelled: ${cleanReason}` : existing.outcome || 'Cancelled',
      updated_at: nowIso,
    })
    .eq('id', existing.id)
    .select()
    .single();

  if (updErr) throw updErr;

  const [hydrated] = await hydrateFollowupRows(supabase, [updated]);

  await writeFollowupAuditLog(supabase, {
    actor: actorAdmin,
    fallbackActorName: actor?.fullName,
    followupId: existing.id,
    action: 'FOLLOWUP_CANCELLED',
    description: `Cancelled follow-up "${hydrated.title}"${cleanReason ? `: ${cleanReason}` : ''}`,
    metadata: { reason: cleanReason },
    ipAddress: actor?.ipAddress,
  });

  return hydrated;
}

// ============================================================================
// Automated Follow-ups & Reminder Sweeper (Idempotent via automation_key)
// ============================================================================

export interface AutomatedFollowupParams {
  automationKey: string;
  recordType: PrimaryRecordType;
  recordId: string;
  title: string;
  category: FollowupCategory;
  followupType?: FollowupType;
  priority?: FollowupPriority;
  scheduledAt: string;
  notes?: string;
  assignedTo?: string | null;
}

/**
 * Idempotently creates an automated follow-up using unique automation_key.
 * If a follow-up with the same automation_key already exists, no duplicate is inserted.
 */
export async function createAutomatedFollowupInSupabase(
  supabase: SupabaseClient,
  params: AutomatedFollowupParams
): Promise<{ created: boolean; followup: any | null }> {
  try {
    if (!params.automationKey || !isValidUuid(params.recordId)) {
      return { created: false, followup: null };
    }

    const { data: existing, error: existingErr } = await supabase
      .from('crm_followups')
      .select('id, status')
      .eq('automation_key', params.automationKey)
      .maybeSingle();

    if (existingErr) {
      // Schema without migration 0008 columns (42703 = undefined_column): fail safely without crashing caller
      if (existingErr.code === '42703') {
        console.warn(`Notice checking automation_key (${params.automationKey}): migration 0008 column missing.`);
        return { created: false, followup: null };
      }
      console.warn(`Notice checking automated follow-up (${params.automationKey}):`, existingErr.message);
      return { created: false, followup: null };
    }

    if (existing) {
      return { created: false, followup: existing };
    }

    const fkPayload: PrimaryFkPayload = {
      lead_id: params.recordType === 'lead' ? params.recordId : null,
      client_id: params.recordType === 'client' ? params.recordId : null,
      project_id: params.recordType === 'project' ? params.recordId : null,
      invoice_id: params.recordType === 'invoice' ? params.recordId : null,
      management_service_id: params.recordType === 'management_service' ? params.recordId : null,
      affiliate_id: params.recordType === 'affiliate' ? params.recordId : null,
    };

    const nowIso = new Date().toISOString();
    const rowPayload = {
      ...fkPayload,
      title: params.title,
      category: params.category,
      followup_type: params.followupType || 'task',
      priority: params.priority || 'normal',
      status: 'pending' as const,
      notes: params.notes || null,
      scheduled_at: new Date(params.scheduledAt).toISOString(),
      assigned_to: params.assignedTo && isValidUuid(params.assignedTo) ? params.assignedTo : null,
      created_by: null,
      source: 'automation' as const,
      automation_key: params.automationKey,
      updated_at: nowIso,
    };

    let createdRow: any = null;
    const { data, error } = await supabase
      .from('crm_followups')
      .upsert(rowPayload, { onConflict: 'automation_key', ignoreDuplicates: true })
      .select()
      .maybeSingle();

    if (error) {
      // 42P10: Live DB lacks uq_crm_followups_automation_key UNIQUE constraint (e.g. if migration 0008
      // was partially applied without unique constraint). Fall back safely to plain insert after prior lookup.
      const isMissingConflictConstraint =
        error.code === '42P10' ||
        /no unique or exclusion constraint matching the on conflict/i.test(error.message || '');

      if (isMissingConflictConstraint) {
        const { data: insertedRow, error: insertErr } = await supabase
          .from('crm_followups')
          .insert(rowPayload)
          .select()
          .maybeSingle();

        if (insertErr) {
          if (insertErr.code === '23505') {
            return { created: false, followup: null };
          }
          console.warn(
            `Notice fallback-inserting automated follow-up (${params.automationKey}):`,
            insertErr.message
          );
          return { created: false, followup: null };
        }
        createdRow = insertedRow;
      } else {
        console.warn(`Notice upserting automated follow-up (${params.automationKey}):`, error.message);
        return { created: false, followup: null };
      }
    } else {
      createdRow = data;
    }

    if (createdRow) {
      await writeFollowupAuditLog(supabase, {
        actor: null,
        fallbackActorName: 'AVIO Automation',
        followupId: createdRow.id,
        action: 'FOLLOWUP_AUTOMATED_CREATED',
        description: `Automated follow-up created: "${params.title}" (${params.automationKey})`,
        metadata: {
          automationKey: params.automationKey,
          recordType: params.recordType,
          recordId: params.recordId,
          priority: params.priority || 'normal',
        },
      });
      return { created: true, followup: createdRow };
    }

    return { created: false, followup: null };
  } catch (err: any) {
    console.warn(`Notice in createAutomatedFollowupInSupabase (${params.automationKey}):`, err?.message || err);
    return { created: false, followup: null };
  }
}

/**
 * Scans live operational tables + crm_followups to:
 *  1. Generate idempotent automated follow-ups for:
 *     - Overdue invoices
 *     - Management services renewing within 7 days
 *     - Project deliverables due within 3 days
 *     - Pending affiliate applications older than 24h
 *  2. Send deduplicated admin notifications for:
 *     - High/Urgent follow-ups approaching within 24 hours (marks reminder_sent_at)
 *     - Overdue follow-ups
 */
export async function runFollowupAutomationsAndReminders(
  supabase: SupabaseClient,
  now: Date = new Date()
) {
  const nowIso = now.toISOString();
  const todayStr = getJohannesburgDateString(now);
  const in24hIso = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const in3DaysStr = getJohannesburgDateString(new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000));
  const in7DaysStr = getJohannesburgDateString(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  const minus24hIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  let automatedCreated = 0;
  let remindersSent = 0;
  let overdueAlertsSent = 0;
  const errors: string[] = [];

  // 1. Overdue Invoices -> Client Follow-up
  try {
    const { data: overdueInvoices } = await supabase
      .from('invoices')
      .select('id, invoice_number, remaining_balance_cents, due_date, status')
      .in('status', ['issued', 'overdue'])
      .gt('remaining_balance_cents', 0)
      .lt('due_date', todayStr)
      .limit(50);

    for (const inv of overdueInvoices || []) {
      const res = await createAutomatedFollowupInSupabase(supabase, {
        automationKey: `invoice_overdue:${inv.id}`,
        recordType: 'invoice',
        recordId: inv.id,
        title: `Follow up overdue invoice ${inv.invoice_number}`,
        category: 'client',
        followupType: 'email',
        priority: 'high',
        scheduledAt: new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString(),
        notes: `Automated reminder: Invoice ${inv.invoice_number} (due ${inv.due_date}) has an outstanding balance of R ${(Number(inv.remaining_balance_cents) / 100).toFixed(2)}.`,
      });
      if (res.created) automatedCreated++;
    }
  } catch (err: any) {
    errors.push(`invoices: ${err?.message || err}`);
  }

  // 2. Approaching Management Service Renewals (within 7 days) -> Client Follow-up
  try {
    const { data: renewingServices } = await supabase
      .from('management_services')
      .select('id, service_type, domain, next_renewal_date, service_status')
      .eq('service_status', 'active')
      .not('next_renewal_date', 'is', null)
      .gte('next_renewal_date', todayStr)
      .lte('next_renewal_date', in7DaysStr)
      .limit(50);

    for (const srv of renewingServices || []) {
      const label = srv.domain ? `${srv.service_type} (${srv.domain})` : srv.service_type;
      const res = await createAutomatedFollowupInSupabase(supabase, {
        automationKey: `service_renewal:${srv.id}:${srv.next_renewal_date}`,
        recordType: 'management_service',
        recordId: srv.id,
        title: `Review upcoming renewal: ${label}`,
        category: 'client',
        followupType: 'task',
        priority: 'normal',
        scheduledAt: new Date(`${srv.next_renewal_date}T09:00:00+02:00`).toISOString(),
        notes: `Automated renewal reminder: ${label} is scheduled to renew on ${srv.next_renewal_date}.`,
      });
      if (res.created) automatedCreated++;
    }
  } catch (err: any) {
    errors.push(`management_services: ${err?.message || err}`);
  }

  // 3. Approaching Project Deliverables (due within 3 days) -> Operations Follow-up
  try {
    const { data: deliverables } = await supabase
      .from('project_deliverables')
      .select('id, project_id, title, due_date, status')
      .in('status', ['pending', 'in_review', 'revisions_requested'])
      .not('due_date', 'is', null)
      .gte('due_date', todayStr)
      .lte('due_date', in3DaysStr)
      .limit(50);

    for (const deliv of deliverables || []) {
      if (!deliv.project_id) continue;
      const res = await createAutomatedFollowupInSupabase(supabase, {
        automationKey: `deliverable_due:${deliv.id}`,
        recordType: 'project',
        recordId: deliv.project_id,
        title: `Check project deliverable: ${deliv.title}`,
        category: 'operations',
        followupType: 'task',
        priority: 'high',
        scheduledAt: new Date(`${deliv.due_date}T09:00:00+02:00`).toISOString(),
        notes: `Automated deliverable reminder: "${deliv.title}" is due on ${deliv.due_date} (status: ${deliv.status}).`,
      });
      if (res.created) automatedCreated++;
    }
  } catch (err: any) {
    errors.push(`project_deliverables: ${err?.message || err}`);
  }

  // 4. Pending Affiliate Applications older than 24h -> Operations Follow-up
  try {
    const { data: pendingAffiliates } = await supabase
      .from('affiliates')
      .select('id, full_name, email, status, created_at')
      .in('status', ['Pending', 'pending'])
      .lt('created_at', minus24hIso)
      .limit(50);

    for (const aff of pendingAffiliates || []) {
      const res = await createAutomatedFollowupInSupabase(supabase, {
        automationKey: `affiliate_pending:${aff.id}`,
        recordType: 'affiliate',
        recordId: aff.id,
        title: `Review pending affiliate application: ${aff.full_name}`,
        category: 'operations',
        followupType: 'task',
        priority: 'normal',
        scheduledAt: new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(),
        notes: `Automated reminder: Affiliate application from ${aff.full_name} (${aff.email}) has been pending for over 24 hours.`,
      });
      if (res.created) automatedCreated++;
    }
  } catch (err: any) {
    errors.push(`affiliates: ${err?.message || err}`);
  }

  // 5. Reminder notifications for approaching high/urgent follow-ups (within 24h, reminder_sent_at IS NULL)
  try {
    const { data: approaching } = await supabase
      .from('crm_followups')
      .select('id, title, priority, scheduled_at, assigned_to')
      .in('status', ['pending', 'in_progress'])
      .in('priority', ['high', 'urgent'])
      .is('reminder_sent_at', null)
      .gte('scheduled_at', nowIso)
      .lte('scheduled_at', in24hIso)
      .limit(50);

    for (const fol of approaching || []) {
      let assignedAdmin: AdminUserRef | null = null;
      if (fol.assigned_to) {
        const { data: adm } = await supabase
          .from('admin_users')
          .select('id, user_id, email, full_name, role, is_active')
          .eq('id', fol.assigned_to)
          .maybeSingle();
        if (adm) {
          assignedAdmin = {
            id: adm.id,
            userId: adm.user_id || null,
            email: adm.email,
            fullName: adm.full_name,
            role: adm.role,
            isActive: Boolean(adm.is_active),
          };
        }
      }

      try {
        const marked = await createFollowupReminderNotificationOnce(supabase, fol, assignedAdmin, nowIso);
        if (marked) remindersSent++;
      } catch (reminderError: any) {
        errors.push(`approaching_reminders:${fol.id}: ${reminderError?.message || reminderError}`);
      }
    }
  } catch (err: any) {
    errors.push(`approaching_reminders: ${err?.message || err}`);
  }

  // 6. Overdue follow-up notifications (deduplicated per follow-up within 24h)
  try {
    const { data: overdueRows } = await supabase
      .from('crm_followups')
      .select('id, title, priority, scheduled_at, assigned_to')
      .in('status', ['pending', 'in_progress'])
      .lt('scheduled_at', nowIso)
      .order('scheduled_at', { ascending: true })
      .limit(25);

    for (const fol of overdueRows || []) {
      const created = await createDeduplicatedAdminNotification(supabase, {
        type: 'followup_overdue',
        title: 'Overdue Follow-up Action Required',
        message: `"${fol.title}" was due on ${new Date(fol.scheduled_at).toLocaleString('en-ZA', { timeZone: TIME_ZONE })}.`,
        link: `/admin/followups?followupId=${fol.id}`,
        dedupeWindowMinutes: 1440,
      });
      if (created) overdueAlertsSent++;
    }
  } catch (err: any) {
    errors.push(`overdue_alerts: ${err?.message || err}`);
  }

  return {
    success: true,
    executedAt: nowIso,
    automatedCreated,
    remindersSent,
    overdueAlertsSent,
    errors,
  };
}
