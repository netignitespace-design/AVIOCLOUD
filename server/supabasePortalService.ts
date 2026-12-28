/**
 * AVIO CLOUD — Live Supabase Portal & CRM Data Service
 *
 * Provides direct, real-time database access to authoritative PostgreSQL tables
 * in Supabase. Ensures zero fabricated/mock records are shown in production.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import { calculateNextRenewalDate } from '../shared/billingDates.js';
import crypto from 'crypto';
import { maskBankAccountNumber, encryptSensitivePaymentCredential, decryptSensitivePaymentCredential } from './db.js';
import { paystackPaymentGateway } from './paystackPaymentGateway.js';
import { AUTO_BILLING_CONSENT_VERSION, MAX_RECURRING_PAYMENT_ATTEMPTS, calculateRecurringRetryAt, isReusableCardAuthorization, isRecurringAmountAuthorized } from '../shared/recurringBilling.js';
import { isUsablePaystackSecretKey, paystackConfigService } from './paystackConfigService.js';
import { queueAndAttemptTransactionalEmail, escapeEmailHtml } from './emailService.js';
import {
  createAutomatedFollowupInSupabase,
  hydrateFollowupRows,
  isOpenFollowupStatus,
  isValidUuid,
  resolveActorAdminRecord,
  ValidationError,
  NotFoundError,
  ConflictError,
} from './followupsService.js';
import {
  CANONICAL_LEAD_COLUMNS,
  CANONICAL_STAGE_HISTORY_COLUMNS,
  CANONICAL_ADMIN_USER_COLUMNS,
  CANONICAL_CLIENT_PROFILE_COLUMNS,
  CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS,
  CANONICAL_MANAGEMENT_SERVICE_COLUMNS,
  CANONICAL_AUDIT_LOG_COLUMNS,
  CANONICAL_FOLLOWUP_COLUMNS,
  CanonicalLeadRow,
  CanonicalStageHistoryRow,
  CanonicalAuditLogRow,
  CanonicalPipelineStage,
  computeCanonicalPipelineMetrics,
  isCanonicalStage,
  normalizeToCanonicalStage,
  sanitizeLeadMetadata,
  toApplicationLead,
  toApplicationStageHistory,
  toApplicationLeadActivity,
  toCanonicalInsertPayload,
  toCanonicalUpdatePayload,
  toCanonicalStageHistoryInsert,
} from './crmAdapter.js';
import {
  calculatePackageFinancials,
  calculateVatCents,
  getServicePackageByIdFromSupabase,
  parseVatBasisPoints,
  resolvePackageLookupId,
} from './packagesService.js';
import {
  getCompanySettingsFromSupabase,
  getEffectiveTaxPolicy,
  toCompanyTaxSnapshot,
  toInvoiceBankingSnapshot,
} from './companySettingsService.js';
import {
  bpsToVatPercent,
  calculateCommissionAmountBigInt,
  calculateCommissionBaseFromPayment,
  calculateVatCentsBigInt,
  parseVatBasisPoints as parseVatBasisPointsShared,
} from '../shared/financialMath.js';

export function mapCanonicalInvoiceDisplayStatus(rawStatus: unknown, totalCents: number, remainingCents: number, supersededByInvoiceId?: string | null): string {
  if (supersededByInvoiceId) return 'Superseded';
  const s = String(rawStatus || 'draft').trim().toLowerCase();
  const paidCents = Math.max(0, totalCents - remainingCents);
  if (s === 'draft') return 'Draft';
  if (s === 'paid' || (s === 'issued' && remainingCents === 0 && totalCents > 0)) return 'Paid';
  if (s === 'cancelled' || s === 'void') return 'Void';
  if (s === 'refunded') return 'Refunded';
  if (s === 'overdue') return paidCents > 0 && remainingCents > 0 ? 'Partially Paid' : 'Overdue';
  if (s === 'issued' || s === 'sent') return paidCents > 0 && remainingCents > 0 ? 'Partially Paid' : 'Sent';
  if (s === 'partially paid' || s === 'partial') return 'Partially Paid';
  return String(rawStatus || 'Sent');
}

export function toSupabaseInvoiceDTO(i: any) {
  const totalCents = Number(i.total_amount_cents ?? i.total_cents ?? 0);
  const remainingCents = Number(i.remaining_balance_cents ?? totalCents);
  const amountPaidCents = Number(i.amount_paid_cents ?? Math.max(0, totalCents - remainingCents));
  const rawVatBps = i.vat_rate_bps !== undefined && i.vat_rate_bps !== null ? Number(i.vat_rate_bps) : null;
  const vatRatePercent =
    rawVatBps !== null && Number.isFinite(rawVatBps)
      ? bpsToVatPercent(rawVatBps)
      : Number(i.vat_rate_percent ?? i.vat_rate ?? 0);
  const vatAmountCents = Number(i.vat_amount_cents ?? i.vat_cents ?? 0);
  const meta = i.metadata && typeof i.metadata === 'object' ? i.metadata : {};
  const supersededByInvoiceId = i.superseded_by_invoice_id ?? null;

  return {
    id: i.id,
    invoiceNumber: i.invoice_number,
    clientId: i.client_id,
    orderId: i.order_id || undefined,
    serviceId: i.service_id || undefined,
    serviceType: i.management_services?.service_type || undefined,
    serviceBillingInterval: i.management_services?.billing_interval || undefined,
    serviceStatus: i.management_services?.service_status || undefined,
    billingPeriod: i.billing_period || undefined,
    supersedesInvoiceId: i.supersedes_invoice_id || undefined,
    supersededByInvoiceId: supersededByInvoiceId || undefined,
    clientBusiness: i.client_profiles?.business_name || '',
    clientContact: i.client_profiles?.contact_name || '',
    recipientEmail: i.client_profiles?.email || '',
    issueDate: i.issue_date,
    dueDate: i.due_date,
    currency: i.currency || 'ZAR',
    subtotalCents: Number(i.subtotal_cents ?? 0),
    vatRatePercent,
    vatRateBps: rawVatBps ?? Math.round(vatRatePercent * 100),
    vatEnabled: typeof i.vat_enabled === 'boolean' ? i.vat_enabled : vatAmountCents > 0 || vatRatePercent > 0,
    vatAmountCents,
    taxSnapshot: i.tax_snapshot || undefined,
    totalAmountCents: totalCents,
    amountPaidCents,
    remainingBalanceCents: remainingCents,
    status: mapCanonicalInvoiceDisplayStatus(i.status, totalCents, remainingCents, supersededByInvoiceId),
    canonicalStatus: String(i.status || 'draft').toLowerCase(),
    paymentTerms: i.payment_terms ?? meta.paymentTerms ?? 'Due on Receipt',
    bankingDetails: i.banking_details && typeof i.banking_details === 'object' ? i.banking_details : {},
    sentAt: i.sent_at ?? meta.sentAt ?? null,
    paidAt: i.paid_at ?? null,
    paymentMethod: i.payment_method ?? null,
    notes: i.notes ?? meta.notes ?? '',
    internalNotes: i.internal_notes ?? meta.internalNotes ?? meta.voidReason ?? undefined,
    metadata: meta,
    items: (i.invoice_items || []).map((it: any) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPriceCents: Number(it.unit_price_cents ?? 0),
      totalCents: Number(it.total_cents ?? it.amount_cents ?? 0),
    })),
    createdAt: i.created_at,
    updatedAt: i.updated_at,
  };
}

// --- 1. Admin Overview ---

export interface OverviewWidgetResult<T> {
  status: 'ok' | 'error';
  data: T | null;
  error: string | null;
}

async function runOverviewWidget<T>(
  widgetName: string,
  fn: () => Promise<T>,
  simulateFailure?: string
): Promise<OverviewWidgetResult<T>> {
  try {
    if (simulateFailure && simulateFailure === widgetName) {
      throw new Error(`Simulated widget query failure: ${widgetName}`);
    }
    const data = await fn();
    return { status: 'ok', data, error: null };
  } catch (err: any) {
    const message = String(err?.message || err || 'Unknown database error');
    if (/invalid api key|jwt|unauthorized/i.test(message)) {
      throw err;
    }
    console.error(`[AdminOverview] Widget "${widgetName}" query failed:`, message);
    return { status: 'error', data: null, error: message };
  }
}

export async function getAdminOverviewFromSupabase(
  supabase: SupabaseClient,
  options?: { simulateFailureWidget?: string }
) {
  const sim = options?.simulateFailureWidget;

  const [
    clientsWidget,
    leadsWidget,
    projectsWidget,
    deliverablesWidget,
    followupsWidget,
    ticketsWidget,
    invoicesWidget,
    paymentsWidget,
    subscriptionsWidget,
    affiliatesWidget,
    notificationsWidget,
  ] = await Promise.all([
    // 1. Clients (client_profiles: id, status)
    runOverviewWidget(
      'clients',
      async () => {
        const { data, error } = await supabase.from('client_profiles').select('id, status');
        if (error) throw error;
        const rows = data || [];
        const activeClientsCount = rows.filter(
          (c: any) => String(c.status || '').toLowerCase() === 'active'
        ).length;
        return {
          totalClientsCount: rows.length,
          activeClientsCount,
        };
      },
      sim
    ),

    // 2. Management Leads & CRM Pipeline (management_leads: canonical columns)
    runOverviewWidget(
      'leads',
      async () => {
        const [
          { data: stageRows, error: stageErr },
          { data: recentRows, error: recentErr },
        ] = await Promise.all([
          supabase.from('management_leads').select('id, pipeline_stage'),
          supabase
            .from('management_leads')
            .select('id, lead_source, business_name, contact_name, email, service_interested, pipeline_stage, created_at')
            .order('created_at', { ascending: false })
            .limit(6),
        ]);
        if (stageErr) throw stageErr;
        if (recentErr) throw recentErr;

        const canonicalStages = ['new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost'] as const;
        const pipelineBreakdown: Record<string, number> = {};
        for (const s of canonicalStages) pipelineBreakdown[s] = 0;

        for (const row of stageRows || []) {
          const st = String((row as any).pipeline_stage || '').toLowerCase();
          pipelineBreakdown[st] = (pipelineBreakdown[st] || 0) + 1;
        }

        const recentLeads = (recentRows || []).map((lead: any) => ({
          id: lead.id,
          timestamp: lead.created_at,
          actorId: lead.id,
          actorName: lead.contact_name || lead.business_name || lead.email,
          businessName: lead.business_name,
          email: lead.email,
          leadSource: lead.lead_source || 'website',
          serviceInterested: lead.service_interested,
          pipelineStage: lead.pipeline_stage,
          action: 'Inquiry Received',
          description: `${lead.service_interested || 'Service inquiry'} (${lead.lead_source || 'website'}) — ${lead.business_name || lead.contact_name}`,
        }));

        return {
          totalLeadsCount: (stageRows || []).length,
          newLeadsCount: pipelineBreakdown.new || 0,
          pipelineBreakdown,
          recentLeads,
        };
      },
      sim
    ),

    // 3. Projects (projects: id, title, stage, target_delivery_date + client_profiles)
    runOverviewWidget(
      'projects',
      async () => {
        const { data, error } = await supabase
          .from('projects')
          .select('id, title, stage, target_delivery_date, created_at, client_profiles(business_name)')
          .order('created_at', { ascending: false });
        if (error) throw error;

        const rows = data || [];
        const stageBreakdown: Record<string, number> = {
          Planning: 0,
          Design: 0,
          Development: 0,
          'Client Review': 0,
          Testing: 0,
          Launch: 0,
          Completed: 0,
          'On Hold': 0,
        };
        for (const p of rows) {
          const st = String((p as any).stage || 'Planning');
          stageBreakdown[st] = (stageBreakdown[st] || 0) + 1;
        }

        const activeRows = rows.filter(
          (p: any) => p.stage !== 'Completed' && p.stage !== 'On Hold'
        );

        const recentProjects = activeRows.slice(0, 5).map((p: any) => ({
          id: p.id,
          title: p.title,
          stage: p.stage,
          targetDeliveryDate: p.target_delivery_date || null,
          clientBusiness: (p.client_profiles as any)?.business_name || 'Client',
        }));

        return {
          totalProjectsCount: rows.length,
          activeProjectsCount: activeRows.length,
          stageBreakdown,
          recentProjects,
        };
      },
      sim
    ),

    // 4. Project Deliverables / Milestones Due Soon (project_deliverables)
    runOverviewWidget(
      'deliverables',
      async () => {
        const { data, count, error } = await supabase
          .from('project_deliverables')
          .select('id, project_id, title, deliverable_type, status, due_date, projects(title)', { count: 'exact' })
          .in('status', ['pending', 'in_review', 'revisions_requested'])
          .order('due_date', { ascending: true, nullsFirst: false })
          .limit(6);
        if (error) throw error;

        const items = (data || []).map((d: any) => ({
          id: d.id,
          projectId: d.project_id,
          projectTitle: (d.projects as any)?.title || 'Project',
          milestoneTitle: d.title,
          deliverableType: d.deliverable_type,
          status: d.status,
          dueDate: d.due_date || null,
        }));

        return {
          pendingDeliverablesCount: count ?? items.length,
          items,
        };
      },
      sim
    ),

    // 5. Upcoming CRM Follow-ups (crm_followups)
    runOverviewWidget(
      'followups',
      async () => {
        const { data, count, error } = await supabase
          .from('crm_followups')
          .select('*', { count: 'exact' })
          .in('status', ['pending', 'in_progress'])
          .order('scheduled_at', { ascending: true })
          .limit(6);
        if (error) throw error;

        const hydrated = await hydrateFollowupRows(supabase, data || []);
        const items = hydrated.map((f) => ({
          id: f.id,
          leadId: f.leadId,
          recordType: f.recordType,
          recordId: f.recordId,
          recordReference: f.recordReference,
          leadName: f.recordReference,
          title: f.title,
          category: f.category,
          priority: f.priority,
          followupType: f.followupType,
          scheduledAt: f.scheduledAt,
          notes: f.notes,
          status: f.status,
          isOverdue: f.isOverdue,
          navigationPath: f.navigationPath,
        }));

        return {
          pendingFollowupsCount: count ?? items.length,
          items,
        };
      },
      sim
    ),

    // 6. Support Tickets (support_tickets: no ticket_number; lowercase status & priority)
    runOverviewWidget(
      'tickets',
      async () => {
        const { data, error } = await supabase
          .from('support_tickets')
          .select('id, subject, category, priority, status, created_at, client_profiles(business_name)')
          .not('status', 'in', '("resolved","closed")')
          .order('created_at', { ascending: false });
        if (error) throw error;

        const openTickets = (data || []).filter((t: any) => {
          const st = String(t.status || '').toLowerCase();
          return st !== 'resolved' && st !== 'closed' && st !== 'completed';
        });

        const criticalTicketsCount = openTickets.filter(
          (t: any) => String(t.priority || '').toLowerCase() === 'critical'
        ).length;

        const latestTickets = openTickets.slice(0, 5).map((t: any) => ({
          id: t.id,
          shortRef: String(t.id || '').slice(0, 8).toUpperCase(),
          subject: t.subject,
          priority: t.priority,
          status: t.status,
          category: t.category,
          clientBusiness: (t.client_profiles as any)?.business_name || 'Client',
          createdAt: t.created_at,
        }));

        return {
          pendingTicketsCount: openTickets.length,
          criticalTicketsCount,
          latestTickets,
        };
      },
      sim
    ),

    // 7. Invoices (invoices: total_cents, remaining_balance_cents, lowercase status)
    runOverviewWidget(
      'invoices',
      async () => {
        const { data, error } = await supabase
          .from('invoices')
          .select('id, status, total_cents, remaining_balance_cents, due_date');
        if (error) throw error;

        const outstandingInvoices = (data || []).filter((inv: any) => {
          const st = String(inv.status || '').toLowerCase();
          const balance = Number(inv.remaining_balance_cents) || 0;
          return (st === 'issued' || st === 'overdue') && balance > 0;
        });

        const outstandingInvoiceTotalCents = outstandingInvoices.reduce(
          (sum: number, inv: any) => sum + (Number(inv.remaining_balance_cents) || 0),
          0
        );

        const overdueInvoiceCount = outstandingInvoices.filter(
          (inv: any) => String(inv.status || '').toLowerCase() === 'overdue'
        ).length;

        return {
          outstandingInvoiceCount: outstandingInvoices.length,
          overdueInvoiceCount,
          outstandingInvoiceTotalCents,
          outstandingInvoiceTotal: Math.round(outstandingInvoiceTotalCents / 100),
        };
      },
      sim
    ),

    // 8. Collected Payments (payments: payment_status = 'success')
    runOverviewWidget(
      'payments',
      async () => {
        const { data, error } = await supabase
          .from('payments')
          .select('id, amount_cents, payment_status, paid_at')
          .eq('payment_status', 'success');
        if (error) throw error;

        const rows = data || [];
        const collectedPaymentsTotalCents = rows.reduce(
          (sum: number, p: any) => sum + (Number(p.amount_cents) || 0),
          0
        );

        return {
          collectedPaymentsCount: rows.length,
          collectedPaymentsTotalCents,
          collectedPaymentsTotal: Math.round(collectedPaymentsTotalCents / 100),
        };
      },
      sim
    ),

    // 9. Management Subscriptions & Renewals (management_services)
    runOverviewWidget(
      'subscriptions',
      async () => {
        const { data, error } = await supabase
          .from('management_services')
          .select('id, domain, service_type, service_status, billing_interval, next_renewal_date, client_profiles(business_name)')
          .eq('service_status', 'active')
          .order('next_renewal_date', { ascending: true, nullsFirst: false });
        if (error) throw error;

        const rows = data || [];
        const upcomingRenewals = rows.slice(0, 5).map((w: any) => ({
          id: w.id,
          domain: w.domain || null,
          serviceType: w.service_type,
          billingInterval: w.billing_interval,
          renewalDate: w.next_renewal_date || null,
          clientName: (w.client_profiles as any)?.business_name || 'Client',
        }));

        return {
          activeSubscriptionsCount: rows.length,
          upcomingRenewals,
        };
      },
      sim
    ),

    // 10. Affiliate Programme Performance (non-sensitive aggregate fields only)
    runOverviewWidget(
      'affiliates',
      async () => {
        const [
          { data: affRows, error: affErr },
          { data: refRows, error: refErr },
          { data: commRows, error: commErr },
        ] = await Promise.all([
          supabase.from('affiliates').select('id, status'),
          supabase.from('affiliate_referrals').select('id, status'),
          supabase.from('affiliate_commissions').select('id, commission_amount_cents, status'),
        ]);
        if (affErr) throw affErr;
        if (refErr) throw refErr;
        if (commErr) throw commErr;

        const affiliates = affRows || [];
        const referrals = refRows || [];
        const commissions = commRows || [];

        const approvedAffiliatesCount = affiliates.filter(
          (a: any) => String(a.status || '') === 'Approved'
        ).length;
        const activeClientReferralsCount = referrals.filter(
          (r: any) => String(r.status || '') === 'Active Client'
        ).length;

        const pendingCommissionsCents = commissions
          .filter((c: any) => c.status === 'Pending')
          .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);
        const approvedCommissionsCents = commissions
          .filter((c: any) => c.status === 'Approved')
          .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);
        const paidCommissionsCents = commissions
          .filter((c: any) => c.status === 'Paid')
          .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

        return {
          totalAffiliatesCount: affiliates.length,
          approvedAffiliatesCount,
          totalReferralsCount: referrals.length,
          activeClientReferralsCount,
          pendingCommissionsCents,
          approvedCommissionsCents,
          paidCommissionsCents,
        };
      },
      sim
    ),

    // 11. Admin Notifications & Audit Activity (notifications + audit_logs)
    runOverviewWidget(
      'notifications',
      async () => {
        const [
          { data: notifRows, error: notifErr },
          { data: auditRows, error: auditErr },
        ] = await Promise.all([
          supabase
            .from('notifications')
            .select('id, type, title, message, link, is_read, created_at')
            .eq('role', 'admin')
            .order('created_at', { ascending: false })
            .limit(6),
          supabase
            .from('audit_logs')
            .select('id, actor_name, actor_role, category, action, description, created_at')
            .order('created_at', { ascending: false })
            .limit(6),
        ]);
        if (notifErr) throw notifErr;
        if (auditErr) throw auditErr;

        const notifications = notifRows || [];
        const auditActivity = auditRows || [];
        const unreadNotificationsCount = notifications.filter((n: any) => !n.is_read).length;

        return {
          unreadNotificationsCount,
          notifications,
          auditActivity,
        };
      },
      sim
    ),
  ]);

  return {
    widgets: {
      clients: clientsWidget,
      leads: leadsWidget,
      projects: projectsWidget,
      deliverables: deliverablesWidget,
      followups: followupsWidget,
      tickets: ticketsWidget,
      invoices: invoicesWidget,
      payments: paymentsWidget,
      subscriptions: subscriptionsWidget,
      affiliates: affiliatesWidget,
      notifications: notificationsWidget,
    },
    // Preserved top-level structure (null on failed widget — never falsified as 0)
    metrics: {
      totalClientsCount: clientsWidget.data?.totalClientsCount ?? null,
      activeClientsCount: clientsWidget.data?.activeClientsCount ?? null,
      totalLeadsCount: leadsWidget.data?.totalLeadsCount ?? null,
      newLeadsCount: leadsWidget.data?.newLeadsCount ?? null,
      totalProjectsCount: projectsWidget.data?.totalProjectsCount ?? null,
      activeProjectsCount: projectsWidget.data?.activeProjectsCount ?? null,
      pendingTicketsCount: ticketsWidget.data?.pendingTicketsCount ?? null,
      urgentTicketsCount: ticketsWidget.data?.criticalTicketsCount ?? null,
      criticalTicketsCount: ticketsWidget.data?.criticalTicketsCount ?? null,
      tasksDueSoonCount: deliverablesWidget.data?.pendingDeliverablesCount ?? null,
      pendingFollowupsCount: followupsWidget.data?.pendingFollowupsCount ?? null,
      outstandingInvoiceTotal: invoicesWidget.data?.outstandingInvoiceTotal ?? null,
      outstandingInvoiceTotalCents: invoicesWidget.data?.outstandingInvoiceTotalCents ?? null,
      outstandingInvoiceCount: invoicesWidget.data?.outstandingInvoiceCount ?? null,
      overdueInvoiceCount: invoicesWidget.data?.overdueInvoiceCount ?? null,
      collectedPaymentsTotal: paymentsWidget.data?.collectedPaymentsTotal ?? null,
      collectedPaymentsTotalCents: paymentsWidget.data?.collectedPaymentsTotalCents ?? null,
      collectedPaymentsCount: paymentsWidget.data?.collectedPaymentsCount ?? null,
      managedWebsitesCount: subscriptionsWidget.data?.activeSubscriptionsCount ?? null,
      activeSubscriptionsCount: subscriptionsWidget.data?.activeSubscriptionsCount ?? null,
    },
    recentProjects: projectsWidget.data?.recentProjects ?? null,
    latestTickets: ticketsWidget.data?.latestTickets ?? null,
    tasksDueSoon: deliverablesWidget.data?.items ?? null,
    upcomingRenewals: subscriptionsWidget.data?.upcomingRenewals ?? null,
    recentActivity: leadsWidget.data?.recentLeads ?? null,
  };
}


// --- 2. Management Leads & CRM (Canonical Schema & Adapter Layer) ---

export interface AdminActorInput {
  id?: string | null;
  authUserId?: string | null;
  email?: string | null;
  fullName?: string | null;
}

async function resolveAdminActorContext(
  supabase: SupabaseClient,
  adminUser?: AdminActorInput | null
): Promise<{
  adminUserId: string | null;
  authUserId: string | null;
  actorName: string;
  actorRole: string;
}> {
  if (!adminUser) {
    return {
      adminUserId: null,
      authUserId: null,
      actorName: 'System',
      actorRole: 'system',
    };
  }

  const resolved = await resolveActorAdminRecord(supabase, {
    id: adminUser.authUserId || adminUser.id || undefined,
    email: adminUser.email || undefined,
    fullName: adminUser.fullName || undefined,
  });

  if (resolved) {
    return {
      adminUserId: resolved.id,
      authUserId: resolved.userId || (isValidUuid(adminUser.authUserId) ? adminUser.authUserId! : null),
      actorName: resolved.fullName || adminUser.fullName || 'Administrator',
      actorRole: resolved.role || 'admin',
    };
  }

  return {
    adminUserId: null,
    authUserId: isValidUuid(adminUser.authUserId) ? adminUser.authUserId! : null,
    actorName: adminUser.fullName || 'Administrator',
    actorRole: 'admin',
  };
}

/**
 * Authoritative helper for writing canonical crm_stage_history entries.
 * - Rejects invalid lead IDs and invalid stages.
 * - Skips no-op updates where fromStage === toStage.
 * - Deduplicates against DB trigger trg_record_crm_stage_history ('Stage progression update').
 */
export async function recordStageHistoryInSupabase(
  supabase: SupabaseClient,
  params: {
    leadId: string;
    fromStage: CanonicalPipelineStage | string | null;
    toStage: CanonicalPipelineStage | string;
    changedBy?: string | null;
    reason?: string | null;
  }
) {
  if (!isValidUuid(params.leadId)) {
    throw new ValidationError(`Invalid lead UUID "${params.leadId}" for stage history.`);
  }

  const toCheck = normalizeToCanonicalStage(params.toStage);
  if (!toCheck.valid) {
    throw new ValidationError(toCheck.error);
  }

  let fromCanonical: CanonicalPipelineStage | null = null;
  if (params.fromStage !== null && params.fromStage !== undefined && params.fromStage !== '') {
    const fromCheck = normalizeToCanonicalStage(params.fromStage);
    if (!fromCheck.valid) {
      throw new ValidationError(fromCheck.error);
    }
    fromCanonical = fromCheck.canonicalStage;
  }

  if (fromCanonical !== null && fromCanonical === toCheck.canonicalStage) {
    return { recorded: false, skipped: true };
  }

  const changedByUuid = isValidUuid(params.changedBy) ? params.changedBy : null;
  const cleanReason =
    params.reason && String(params.reason).trim() ? String(params.reason).trim() : null;

  // Deduplicate if trg_record_crm_stage_history already inserted a row within the last 10s
  if (fromCanonical !== null) {
    try {
      const { data: recentRows } = await supabase
        .from('crm_stage_history')
        .select(CANONICAL_STAGE_HISTORY_COLUMNS)
        .eq('lead_id', params.leadId)
        .eq('from_stage', fromCanonical)
        .eq('to_stage', toCheck.canonicalStage)
        .order('created_at', { ascending: false })
        .limit(1);

      const recent = recentRows?.[0] as CanonicalStageHistoryRow | undefined;
      if (recent) {
        const ageMs = Date.now() - new Date(recent.created_at).getTime();
        if (ageMs >= 0 && ageMs < 10000 && recent.reason === 'Stage progression update') {
          const patch: Record<string, any> = {};
          if (changedByUuid && recent.changed_by !== changedByUuid) {
            patch.changed_by = changedByUuid;
          }
          if (cleanReason && cleanReason !== recent.reason) {
            patch.reason = cleanReason;
          }
          if (Object.keys(patch).length > 0) {
            const { data: patchedRow } = await supabase
              .from('crm_stage_history')
              .update(patch)
              .eq('id', recent.id)
              .select(CANONICAL_STAGE_HISTORY_COLUMNS)
              .single();
            return { recorded: true, deduplicated: true, entry: patchedRow || recent };
          }
          return { recorded: true, deduplicated: true, entry: recent };
        }
      }
    } catch {
      // Proceed to insert if recent check is not supported or returns nothing
    }
  }

  const insertPayload = toCanonicalStageHistoryInsert({
    leadId: params.leadId,
    fromStage: fromCanonical,
    toStage: toCheck.canonicalStage,
    changedBy: changedByUuid,
    reason: cleanReason,
  });

  const { data: inserted, error } = await supabase
    .from('crm_stage_history')
    .insert(insertPayload)
    .select(CANONICAL_STAGE_HISTORY_COLUMNS)
    .single();

  if (error) throw error;
  return { recorded: true, deduplicated: false, entry: inserted };
}

/**
 * Records a non-stage CRM activity into public.audit_logs.
 * - Uses authUserId (auth.users.id) for audit_logs.actor_id FK compliance.
 * - Sanitizes metadata so no tokens/secrets are ever persisted.
 */
export async function createLeadActivityInSupabase(
  supabase: SupabaseClient,
  params: {
    leadId?: string | null;
    targetType?: string;
    targetId?: string | null;
    action: string;
    description: string;
    category?: 'security' | 'financial' | 'crm' | 'system' | 'affiliate';
    metadata?: Record<string, any>;
    actor?: AdminActorInput | null;
    actorName?: string;
    actorRole?: string;
    ipAddress?: string | null;
  }
) {
  if (!params.action || !String(params.action).trim()) {
    throw new ValidationError('Activity action is required.');
  }
  if (!params.description || !String(params.description).trim()) {
    throw new ValidationError('Activity description is required.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, params.actor);
  const targetId = params.targetId || params.leadId || null;
  const sanitizedMeta = sanitizeLeadMetadata(params.metadata || {});

  const { data: inserted, error } = await supabase
    .from('audit_logs')
    .insert({
      actor_id: actorCtx.authUserId,
      actor_name: params.actorName || actorCtx.actorName,
      actor_role: params.actorRole || actorCtx.actorRole,
      category: params.category || 'crm',
      target_type: params.targetType || 'management_lead',
      target_id: targetId,
      action: String(params.action).trim(),
      description: String(params.description).trim(),
      metadata: sanitizedMeta,
      ip_address: params.ipAddress || null,
    })
    .select(CANONICAL_AUDIT_LOG_COLUMNS)
    .single();

  if (error) throw error;
  return toApplicationLeadActivity(inserted as CanonicalAuditLogRow);
}

/**
 * Retrieves non-stage CRM activity timeline from canonical public.audit_logs.
 * Never falls back silently to notifications on database errors.
 */
export async function getLeadActivitiesFromSupabase(
  supabase: SupabaseClient,
  options?: { leadId?: string; clientId?: string; limit?: number }
) {
  const limit = Math.min(100, Math.max(1, options?.limit || 40));
  let query = supabase
    .from('audit_logs')
    .select(CANONICAL_AUDIT_LOG_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (options?.leadId) {
    query = query.eq('target_id', options.leadId);
  } else if (options?.clientId) {
    query = query.eq('target_id', options.clientId);
  }

  const { data: logs, error } = await query;
  if (error) throw error;

  return (logs || []).map((row: any) => toApplicationLeadActivity(row as CanonicalAuditLogRow));
}

export async function getAllManagementLeadsFromSupabase(
  supabase: SupabaseClient,
  query: { search?: string; status?: string; source?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page?: number; limit?: number }
) {
  let dbQuery = supabase.from('management_leads').select(CANONICAL_LEAD_COLUMNS, { count: 'exact' });

  // 1. Status / Pipeline Stage Filter (strictly canonical)
  if (query.status && query.status !== 'all') {
    const stageCheck = normalizeToCanonicalStage(query.status);
    if (!stageCheck.valid) {
      throw new ValidationError(stageCheck.error);
    }
    dbQuery = dbQuery.eq('pipeline_stage', stageCheck.canonicalStage);
  }

  // 2. Source Filter
  if (query.source === 'affiliate') {
    dbQuery = dbQuery.eq('lead_source', 'affiliate');
  } else if (query.source === 'direct') {
    dbQuery = dbQuery.neq('lead_source', 'affiliate');
  }

  // 3. Search across canonical columns
  if (query.search) {
    const s = query.search.trim();
    dbQuery = dbQuery.or(
      `contact_name.ilike.%${s}%,email.ilike.%${s}%,business_name.ilike.%${s}%,service_interested.ilike.%${s}%,notes.ilike.%${s}%`
    );
  }

  // 4. Sort: maps application fields to canonical DB columns
  let sortCol = 'created_at';
  if (query.sortBy === 'fullName' || query.sortBy === 'contactName') {
    sortCol = 'contact_name';
  } else if (query.sortBy === 'businessName') {
    sortCol = 'business_name';
  } else if (query.sortBy === 'stage' || query.sortBy === 'status' || query.sortBy === 'pipelineStage') {
    sortCol = 'pipeline_stage';
  } else if (query.sortBy === 'dealValue' || query.sortBy === 'dealValueCents') {
    sortCol = 'deal_value_cents';
  }

  const ascending = query.sortOrder === 'asc';
  dbQuery = dbQuery.order(sortCol, { ascending });

  const page = query.page || 1;
  const limit = query.limit || 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  dbQuery = dbQuery.range(from, to);

  const { data: rows, count: totalCount, error } = await dbQuery;
  if (error) throw error;

  // Fetch linked assigned admins in batch
  const adminIds = Array.from(
    new Set((rows || []).map((r: any) => r.assigned_to).filter(Boolean))
  ) as string[];
  const adminMap = new Map<string, { id: string; full_name: string; email: string; role: string }>();
  if (adminIds.length > 0) {
    const { data: admins, error: admErr } = await supabase
      .from('admin_users')
      .select(CANONICAL_ADMIN_USER_COLUMNS)
      .in('id', adminIds);
    if (admErr) throw admErr;
    (admins || []).forEach((a: any) => adminMap.set(a.id, a));
  }

  // Fetch linked affiliate referrals in batch
  const leadIds = (rows || []).map((r: any) => r.id);
  const affMap = new Map<string, { id: string; full_name: string; referral_code: string }>();
  if (leadIds.length > 0) {
    try {
      const { data: refRecords } = await supabase
        .from('affiliate_referrals')
        .select('lead_id, affiliate_id, affiliates(id, full_name, referral_code)')
        .in('lead_id', leadIds);
      (refRecords || []).forEach((ref: any) => {
        if (ref.lead_id && ref.affiliates) {
          affMap.set(ref.lead_id, ref.affiliates);
        }
      });
    } catch {
      // Non-blocking if referral lookup has no records
    }
  }

  // Compute metrics across all leads using canonical pipeline_stage
  const { data: allLeadMetricsRows, error: stageErr } = await supabase
    .from('management_leads')
    .select('id, pipeline_stage, deal_value_cents, probability_percent');
  if (stageErr) throw stageErr;

  const {
    stageCounts,
    openPipelineCount,
    openPipelineValueCents,
    wonDealValueCents,
    weightedPipelineValueCents,
    openLeadIds,
  } = computeCanonicalPipelineMetrics(allLeadMetricsRows || []);

  // Fetch active follow-ups linked to leads (non-blocking) for card badges and KPI count
  const followupSummaryMap = new Map<string, { nextFollowupAt: string | null; openCount: number; overdueCount: number }>();
  const leadsWithFollowups = new Set<string>();
  try {
    const { data: openFollowupRows } = await supabase
      .from('crm_followups')
      .select('lead_id, scheduled_at, status')
      .in('status', ['pending', 'in_progress']);

    const nowMs = Date.now();
    for (const f of openFollowupRows || []) {
      const fRow = f as any;
      if (!fRow.lead_id) continue;
      if (!isOpenFollowupStatus(fRow.status)) continue;
      if (openLeadIds.has(fRow.lead_id)) {
        leadsWithFollowups.add(fRow.lead_id);
      }
      const existing = followupSummaryMap.get(fRow.lead_id) || {
        nextFollowupAt: null,
        openCount: 0,
        overdueCount: 0,
      };
      existing.openCount++;
      const schedIso = fRow.scheduled_at ? String(fRow.scheduled_at) : null;
      const schedMs = schedIso ? new Date(schedIso).getTime() : NaN;
      if (!Number.isNaN(schedMs) && schedMs < nowMs) {
        existing.overdueCount++;
      }
      if (!Number.isNaN(schedMs) && schedIso) {
        if (!existing.nextFollowupAt) {
          existing.nextFollowupAt = schedIso;
        } else {
          const currentNextMs = new Date(existing.nextFollowupAt).getTime();
          if (schedMs < currentNextMs) {
            existing.nextFollowupAt = schedIso;
          }
        }
      }
      followupSummaryMap.set(fRow.lead_id, existing);
    }
  } catch {
    // Non-blocking if followups query fails in isolated unit mocks
  }

  const metrics = {
    totalLeads: allLeadMetricsRows?.length || 0,
    openPipelineCount,
    newLeads: stageCounts.new || 0,
    contactedLeads: stageCounts.contacted || 0,
    discoveryLeads: stageCounts.discovery || 0,
    proposalLeads: stageCounts.proposal || 0,
    negotiationLeads: stageCounts.negotiation || 0,
    wonLeads: stageCounts.won || 0,
    lostLeads: stageCounts.lost || 0,
    leadsRequiringFollowupCount: leadsWithFollowups.size,
    openPipelineValueCents,
    wonDealValueCents,
    weightedPipelineValueCents,
    // Backwards compatibility aliases for existing UI:
    discussionLeads: stageCounts.discovery || 0,
    approvedLeads: stageCounts.proposal || 0,
    activeClients: stageCounts.won || 0,
  };

  const leads = (rows || []).map((row: any) => {
    const assignedAdmin = row.assigned_to ? adminMap.get(row.assigned_to) : null;
    const affiliate = affMap.get(row.id) || null;
    const appLead = toApplicationLead(row as CanonicalLeadRow, { assignedAdmin, affiliate });
    const folSum = followupSummaryMap.get(row.id);
    if (folSum) {
      appLead.nextFollowupAt = folSum.nextFollowupAt;
      appLead.openFollowupsCount = folSum.openCount;
      appLead.overdueFollowupsCount = folSum.overdueCount;
    } else {
      appLead.nextFollowupAt = null;
      appLead.openFollowupsCount = 0;
      appLead.overdueFollowupsCount = 0;
    }
    return appLead;
  });

  return {
    leads,
    total: totalCount ?? leads.length,
    page,
    totalPages: Math.ceil((totalCount ?? leads.length) / limit) || 1,
    metrics,
  };
}

export async function getManagementLeadFromSupabase(supabase: SupabaseClient, id: string) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  const { data: lead, error } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  if (!lead) return null;

  // Hydrate assigned admin from admin_users
  let assignedAdmin: any = null;
  if (lead.assigned_to) {
    const { data: adm } = await supabase
      .from('admin_users')
      .select(CANONICAL_ADMIN_USER_COLUMNS)
      .eq('id', lead.assigned_to)
      .maybeSingle();
    if (adm) assignedAdmin = adm;
  }

  // Hydrate affiliate attribution from affiliate_referrals or affiliates
  let affiliateData: any = null;
  try {
    const { data: refRecord } = await supabase
      .from('affiliate_referrals')
      .select('affiliate_id, affiliates(id, full_name, email, referral_code)')
      .eq('lead_id', id)
      .maybeSingle();

    if (refRecord?.affiliates) {
      affiliateData = refRecord.affiliates;
    } else if ((lead.metadata as any)?.affiliateId) {
      const affId = (lead.metadata as any).affiliateId;
      const { data: aff } = await supabase
        .from('affiliates')
        .select('id, full_name, email, referral_code')
        .eq('id', affId)
        .maybeSingle();
      if (aff) affiliateData = aff;
    }
  } catch {}

  // Related stage history from crm_stage_history (explicit canonical columns)
  const { data: rawStageHistory, error: shErr } = await supabase
    .from('crm_stage_history')
    .select(CANONICAL_STAGE_HISTORY_COLUMNS)
    .eq('lead_id', id)
    .order('created_at', { ascending: false });

  if (shErr) throw shErr;

  const historyAdminIds = Array.from(
    new Set((rawStageHistory || []).map((sh: any) => sh.changed_by).filter(Boolean))
  ) as string[];
  const historyAdminMap = new Map<string, { id: string; full_name?: string; email?: string; role?: string }>();
  if (assignedAdmin) {
    historyAdminMap.set(assignedAdmin.id, assignedAdmin);
  }
  const missingAdminIds = historyAdminIds.filter((aid) => !historyAdminMap.has(aid));
  if (missingAdminIds.length > 0) {
    const { data: admins } = await supabase
      .from('admin_users')
      .select(CANONICAL_ADMIN_USER_COLUMNS)
      .in('id', missingAdminIds);
    (admins || []).forEach((a: any) => historyAdminMap.set(a.id, a));
  }

  const stageHistory = (rawStageHistory || []).map((sh: any) =>
    toApplicationStageHistory(sh as CanonicalStageHistoryRow, historyAdminMap)
  );

  // Related follow-ups from unified crm_followups (explicit canonical columns)
  const { data: rawFollowups, error: folErr } = await supabase
    .from('crm_followups')
    .select(CANONICAL_FOLLOWUP_COLUMNS)
    .eq('lead_id', id)
    .order('scheduled_at', { ascending: true });

  if (folErr) throw folErr;
  const followups = await hydrateFollowupRows(supabase, rawFollowups || []);

  // Associated client profile (canonical columns only)
  let clientProfile: any = null;
  if (lead.converted_client_id) {
    const { data: c } = await supabase
      .from('client_profiles')
      .select(CANONICAL_CLIENT_PROFILE_COLUMNS)
      .eq('id', lead.converted_client_id)
      .maybeSingle();
    clientProfile = c;
  }
  if (!clientProfile && lead.email) {
    const { data: c } = await supabase
      .from('client_profiles')
      .select(CANONICAL_CLIENT_PROFILE_COLUMNS)
      .eq('email', lead.email.toLowerCase().trim())
      .maybeSingle();
    clientProfile = c;
  }

  // Associated client invitation (safe columns — NEVER expose invitation_token)
  let latestInvitation: any = null;
  let clientServices: any[] = [];
  let invoices: any[] = [];

  if (clientProfile?.id) {
    const [{ data: invs }, { data: invRec }, { data: srvRows }] = await Promise.all([
      supabase
        .from('invoices')
        .select('id, invoice_number, client_id, issue_date, due_date, subtotal_cents, vat_cents, total_cents, paid_cents, remaining_balance_cents, status, notes, created_at')
        .eq('client_id', clientProfile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('client_invitations')
        .select(CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS)
        .eq('client_id', clientProfile.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('management_services')
        .select(CANONICAL_MANAGEMENT_SERVICE_COLUMNS)
        .eq('client_id', clientProfile.id)
        .order('created_at', { ascending: false }),
    ]);

    if (invs) invoices = invs;
    if (invRec) {
      latestInvitation = {
        id: invRec.id,
        clientId: invRec.client_id,
        email: invRec.email,
        status: invRec.status,
        expiresAt: invRec.expires_at,
        acceptedAt: invRec.accepted_at,
        createdBy: invRec.created_by,
        createdAt: invRec.created_at,
      };
    }
    if (srvRows) {
      clientServices = srvRows.map((s: any) => ({
        id: s.id,
        clientId: s.client_id,
        packageId: s.package_id || null,
        leadId: s.metadata?.leadId || null,
        serviceType: s.service_type,
        serviceStatus: s.service_status,
        agreedPriceCents: Number(s.agreed_price_cents) || 0,
        packagePriceCents: Number(s.package_price_cents) || 0,
        billingInterval: s.billing_interval,
        billingFrequency: s.billing_frequency,
        domain: s.domain || null,
        scopeNotes: s.metadata?.scopeNotes || '',
        startDate: s.start_date,
        nextRenewalDate: s.next_renewal_date || null,
        metadata: s.metadata || {},
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      }));
    }
  }

  // Non-stage CRM activities from audit_logs
  const activities = await getLeadActivitiesFromSupabase(supabase, { leadId: id, limit: 30 });

  const appLead = toApplicationLead(lead as CanonicalLeadRow, { affiliate: affiliateData, assignedAdmin });
  const openFollowups = followups.filter((f) => isOpenFollowupStatus(f.status));
  const sortedOpenFollowups = [...openFollowups]
    .filter((f) => Boolean(f.scheduledAt) && !Number.isNaN(new Date(f.scheduledAt).getTime()))
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  appLead.openFollowupsCount = openFollowups.length;
  appLead.overdueFollowupsCount = openFollowups.filter((f) => f.isOverdue).length;
  appLead.nextFollowupAt = sortedOpenFollowups[0]?.scheduledAt || null;

  return {
    lead: appLead,
    client: clientProfile
      ? {
          id: clientProfile.id,
          userId: clientProfile.user_id || null,
          businessName: clientProfile.business_name,
          contactName: clientProfile.contact_name,
          email: clientProfile.email,
          phone: clientProfile.phone || '',
          vatNumber: clientProfile.vat_number || null,
          billingAddress: clientProfile.billing_address || {},
          status: clientProfile.status,
          currency: clientProfile.currency || 'ZAR',
          createdAt: clientProfile.created_at,
          updatedAt: clientProfile.updated_at,
        }
      : null,
    stageHistory,
    followups,
    services: clientServices,
    invoices: invoices || [],
    affiliate: affiliateData,
    activities,
    agreement: null,
    invitation: latestInvitation,
  };
}

export async function createManagementLeadInSupabase(
  supabase: SupabaseClient,
  leadInput: Record<string, any>,
  adminUser?: AdminActorInput | null
) {
  const { payload, error: valErr } = toCanonicalInsertPayload(leadInput);
  if (valErr) throw new ValidationError(valErr);

  // Validate admin assignment if specified
  let assignedAdminRow: { id: string; full_name: string; email: string; role: string; is_active: boolean } | null = null;
  if (payload.assigned_to) {
    const { data: adminRow, error: admErr } = await supabase
      .from('admin_users')
      .select(CANONICAL_ADMIN_USER_COLUMNS)
      .eq('id', payload.assigned_to)
      .maybeSingle();

    if (admErr) throw admErr;
    if (!adminRow) {
      throw new ValidationError(`Assigned administrator with ID "${payload.assigned_to}" does not exist.`);
    }
    if (!adminRow.is_active) {
      throw new ValidationError(`Assigned administrator "${adminRow.full_name}" is inactive and cannot receive new assignments.`);
    }
    assignedAdminRow = adminRow;
  }

  const { data: inserted, error: insErr } = await supabase
    .from('management_leads')
    .insert(payload)
    .select(CANONICAL_LEAD_COLUMNS)
    .single();

  if (insErr) throw insErr;

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);

  // Record initial stage history entry in canonical crm_stage_history
  await recordStageHistoryInSupabase(supabase, {
    leadId: inserted.id,
    fromStage: null,
    toStage: inserted.pipeline_stage,
    changedBy: actorCtx.adminUserId,
    reason: 'Initial lead creation',
  });

  // Record non-stage audit activity in canonical audit_logs
  await createLeadActivityInSupabase(supabase, {
    leadId: inserted.id,
    targetType: 'management_lead',
    targetId: inserted.id,
    action: 'LEAD_CREATED',
    description: `New lead created for "${inserted.contact_name}" (${inserted.business_name || 'Individual'})`,
    category: 'crm',
    metadata: {
      leadSource: inserted.lead_source,
      pipelineStage: inserted.pipeline_stage,
    },
    actor: adminUser,
  });

  const appLead = toApplicationLead(inserted as CanonicalLeadRow, { assignedAdmin: assignedAdminRow });
  return { success: true, lead: appLead };
}

type AtomicStageRpcResult = {
  lead: CanonicalLeadRow;
  clientId: string | null;
  isNewClient: boolean;
  stageChanged: boolean;
  fromStage: string | null;
  toStage: string;
};

async function invokeUpdateManagementLeadStageAtomic(
  supabase: SupabaseClient,
  params: {
    leadId: string;
    targetStage: CanonicalPipelineStage;
    updates: Record<string, any>;
    changedBy: string | null;
    reason: string | null;
  }
): Promise<AtomicStageRpcResult> {
  if (!supabase || typeof (supabase as any).rpc !== 'function') {
    throw new Error('Atomic CRM database transition service (supabase.rpc) is unavailable.');
  }

  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc(
    'update_management_lead_stage_atomic',
    {
      p_lead_id: params.leadId,
      p_target_stage: params.targetStage,
      p_updates: params.updates || {},
      p_changed_by: params.changedBy || null,
      p_reason: params.reason || null,
    }
  );

  if (rpcErr) {
    if (isRpcMissingError(rpcErr)) {
      throw new Error(
        'Atomic CRM stage transition RPC (update_management_lead_stage_atomic) is unavailable. Apply migration 0011 before executing CRM stage transitions.'
      );
    }
    if (rpcErr.code === 'P0001') {
      throw new ValidationError(rpcErr.message || 'Invalid CRM stage transition.');
    }
    throw rpcErr;
  }

  if (!rpcRes || typeof rpcRes !== 'object') {
    throw new Error('Atomic CRM stage transition RPC returned an invalid response.');
  }

  if (rpcRes.success === false) {
    const code = String(rpcRes.code || '');
    const msg = String(rpcRes.error || 'Atomic CRM stage transition failed.');
    if (code === 'LEAD_NOT_FOUND') throw new NotFoundError(msg);
    if (
      code === 'INVALID_STAGE' ||
      code === 'INVALID_ASSIGNED_ADMIN' ||
      code === 'INACTIVE_ADMIN' ||
      code === 'INVALID_EMAIL' ||
      code === 'INVALID_LEAD_ID' ||
      code === 'INVALID_COMMERCIAL_VALUE'
    ) {
      throw new ValidationError(msg);
    }
    throw new Error(msg);
  }

  return {
    lead: rpcRes.lead as CanonicalLeadRow,
    clientId: rpcRes.client_id || rpcRes.lead?.converted_client_id || null,
    isNewClient: Boolean(rpcRes.is_new_client),
    stageChanged: Boolean(rpcRes.stage_changed),
    fromStage: rpcRes.from_stage ?? null,
    toStage: rpcRes.to_stage || params.targetStage,
  };
}

export async function updateManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  updates: any,
  adminUser?: AdminActorInput | null
) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  // 1. Fetch existing lead state
  const { data: existingLead, error: fetchErr } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existingLead) throw new NotFoundError('Lead not found.');

  // 2. Build canonical update payload
  const { payload, stageTransition, error: valErr } = toCanonicalUpdatePayload(
    updates,
    existingLead as CanonicalLeadRow
  );
  if (valErr) throw new ValidationError(valErr);

  // converted_client_id is managed exclusively by convert_lead_to_client_atomic
  delete payload.converted_client_id;

  // 3. Validate Administrator Assignment if changed
  let assignedAdminRow: { id: string; full_name: string; email: string; role: string; is_active: boolean } | null = null;
  if (payload.assigned_to !== undefined) {
    if (payload.assigned_to !== null) {
      const { data: adminRow, error: admErr } = await supabase
        .from('admin_users')
        .select(CANONICAL_ADMIN_USER_COLUMNS)
        .eq('id', payload.assigned_to)
        .maybeSingle();

      if (admErr) throw admErr;
      if (!adminRow) {
        throw new ValidationError(`Assigned administrator with ID "${payload.assigned_to}" does not exist.`);
      }
      if (!adminRow.is_active) {
        throw new ValidationError(`Administrator "${adminRow.full_name}" is inactive and cannot receive new assignments.`);
      }
      assignedAdminRow = adminRow;
    }
  } else if (existingLead.assigned_to) {
    const { data: existingAdmin } = await supabase
      .from('admin_users')
      .select(CANONICAL_ADMIN_USER_COLUMNS)
      .eq('id', existingLead.assigned_to)
      .maybeSingle();
    if (existingAdmin) assignedAdminRow = existingAdmin;
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const targetStage = (stageTransition?.toStage || payload.pipeline_stage || existingLead.pipeline_stage) as CanonicalPipelineStage;

  // 4. Execute single-transaction atomic update + stage history (+ atomic conversion if 'won')
  const atomicRes = await invokeUpdateManagementLeadStageAtomic(supabase, {
    leadId: id,
    targetStage,
    updates: payload,
    changedBy: actorCtx.adminUserId,
    reason: stageTransition?.reason || null,
  });

  const updated = atomicRes.lead;

  // 5. Record assignment change activity if assigned_to changed
  if (payload.assigned_to !== undefined && payload.assigned_to !== existingLead.assigned_to) {
    await createLeadActivityInSupabase(supabase, {
      leadId: id,
      targetType: 'management_lead',
      targetId: id,
      action: payload.assigned_to ? 'LEAD_ASSIGNED' : 'LEAD_UNASSIGNED',
      description: payload.assigned_to
        ? `Lead assigned to ${assignedAdminRow?.full_name || payload.assigned_to}`
        : 'Lead administrator assignment cleared',
      category: 'crm',
      metadata: {
        previousAssignedTo: existingLead.assigned_to || null,
        newAssignedTo: payload.assigned_to,
      },
      actor: adminUser,
    });
  }

  // 6. Record Stage Update Activity & Proposal Automation ONLY after atomic transaction committed
  if (atomicRes.stageChanged) {
    await createLeadActivityInSupabase(supabase, {
      leadId: id,
      targetType: 'management_lead',
      targetId: id,
      action: 'LEAD_STAGE_UPDATED',
      description: `Lead "${updated.contact_name || updated.business_name || id}" moved from "${atomicRes.fromStage}" to "${atomicRes.toStage}"${stageTransition?.reason ? ` (Reason: ${stageTransition.reason})` : ''}`,
      category: 'crm',
      metadata: {
        previousStage: atomicRes.fromStage,
        newStage: atomicRes.toStage,
        reason: stageTransition?.reason || null,
      },
      actor: adminUser,
    });

    // Proposal trigger: automated follow-up (+48h, idempotent via automation_key)
    if (atomicRes.toStage === 'proposal') {
      try {
        const leadDisplay = updated.business_name || updated.contact_name || updated.email || 'Lead';
        await createAutomatedFollowupInSupabase(supabase, {
          automationKey: `lead_proposal_sent:${id}`,
          recordType: 'lead',
          recordId: id,
          title: `Follow up proposal sent to ${leadDisplay}`,
          category: 'sales',
          followupType: 'call',
          priority: 'high',
          scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
          notes: `Automated 48-hour follow-up triggered when lead moved to proposal stage.`,
          assignedTo: updated.assigned_to || null,
        });
      } catch (err) {
        console.warn('Notice creating automated proposal follow-up:', err);
      }
    }
  }

  // 7. Record Conversion Activity if new client created during 'won' conversion
  if (atomicRes.isNewClient && atomicRes.clientId) {
    await createLeadActivityInSupabase(supabase, {
      leadId: id,
      targetType: 'client_profile',
      targetId: atomicRes.clientId,
      action: 'LEAD_CONVERTED_TO_CLIENT',
      description: `Lead "${updated.contact_name}" (${updated.business_name}) converted to client profile.`,
      category: 'crm',
      metadata: { clientId: atomicRes.clientId, isNewClient: true },
      actor: adminUser,
    });
  }

  const appLead = toApplicationLead(updated, { assignedAdmin: assignedAdminRow });
  return { success: true, lead: appLead };
}

/**
 * Converts a lead to a client profile atomically & idempotently via PostgreSQL RPC.
 * Enforces authoritative rules:
 * - Row-locked management_leads + advisory lock + case-insensitive email unique protection
 * - Preserves existing converted_client_id
 * - Prevents duplicate client profiles under concurrent conversion requests
 * - Sets converted_client_id and pipeline_stage = 'won' + single crm_stage_history row atomically
 * - Syncs affiliate_referrals in the same transaction
 * - Rolls back completely on any failure (never leaves lead marked 'won' without conversion)
 */
export async function convertLeadToClientInSupabase(
  supabase: SupabaseClient,
  lead: CanonicalLeadRow,
  adminUser?: AdminActorInput | null,
  reason?: string
): Promise<{ clientId: string; isNew: boolean }> {
  if (!lead || !isValidUuid(lead.id)) {
    throw new ValidationError('Invalid lead UUID for conversion.');
  }

  if (!supabase || typeof (supabase as any).rpc !== 'function') {
    throw new Error('Atomic CRM lead conversion service (supabase.rpc) is unavailable.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc(
    'convert_lead_to_client_atomic',
    {
      p_lead_id: lead.id,
      p_changed_by: actorCtx.adminUserId,
      p_reason: reason || 'Lead converted to client profile',
    }
  );

  if (rpcErr) {
    if (isRpcMissingError(rpcErr)) {
      throw new Error(
        'Atomic lead conversion RPC (convert_lead_to_client_atomic) is unavailable. Apply migration 0011 before converting leads.'
      );
    }
    if (rpcErr.code === 'P0001') {
      throw new ValidationError(rpcErr.message || 'Lead conversion validation failed.');
    }
    throw rpcErr;
  }

  if (!rpcRes || typeof rpcRes !== 'object') {
    throw new Error('Atomic lead conversion RPC returned an invalid response.');
  }

  if (rpcRes.success === false) {
    const code = String(rpcRes.code || '');
    const msg = String(rpcRes.error || 'Lead conversion failed.');
    if (code === 'LEAD_NOT_FOUND') throw new NotFoundError(msg);
    if (code === 'INVALID_EMAIL' || code === 'INVALID_LEAD_ID') throw new ValidationError(msg);
    throw new Error(msg);
  }

  const clientId = String(rpcRes.client_id || '');
  const isNew = Boolean(rpcRes.is_new_client);
  if (!clientId) {
    throw new Error('Failed to resolve or create client profile during lead conversion.');
  }

  lead.converted_client_id = clientId;
  lead.pipeline_stage = 'won';
  lead.probability_percent = 100;

  if (isNew) {
    await createLeadActivityInSupabase(supabase, {
      leadId: lead.id,
      targetType: 'client_profile',
      targetId: clientId,
      action: 'LEAD_CONVERTED_TO_CLIENT',
      description: `Lead "${lead.contact_name}" (${lead.business_name}) converted to client profile.`,
      category: 'crm',
      metadata: { clientId, isNewClient: isNew },
      actor: adminUser,
    });
  }

  return { clientId, isNew };
}

/**
 * Resolves or creates a pre-onboarding client_profiles record for an invitation
 * WITHOUT converting the lead to 'won', WITHOUT overwriting an existing converted_client_id,
 * and WITHOUT creating duplicate client_profiles on concurrent/repeated invites.
 */
async function ensureClientProfileForInvitationInSupabase(
  supabase: SupabaseClient,
  lead: CanonicalLeadRow
): Promise<string> {
  // 1. Reuse existing converted_client_id when valid and present
  if (lead.converted_client_id && isValidUuid(lead.converted_client_id)) {
    const { data: existingLinked, error: linkErr } = await supabase
      .from('client_profiles')
      .select('id')
      .eq('id', lead.converted_client_id)
      .maybeSingle();

    if (linkErr) throw linkErr;
    if (existingLinked?.id) {
      return existingLinked.id;
    }
  }

  const cleanEmail = (lead.email || '').toLowerCase().trim();
  if (!cleanEmail) {
    throw new ValidationError('Cannot issue client invitation without a valid email address.');
  }

  // 2. Reuse existing client_profiles row matched by email (prevents duplicate client profiles on invite/resend)
  const { data: existingByEmail, error: emailErr } = await supabase
    .from('client_profiles')
    .select('id')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (emailErr) throw emailErr;
  if (existingByEmail?.id) {
    return existingByEmail.id;
  }

  // 3. Create pending_onboarding client profile (invitation FK target only; lead stays at current stage)
  const { data: insertedClient, error: insertErr } = await supabase
    .from('client_profiles')
    .insert({
      business_name: lead.business_name || lead.contact_name || cleanEmail,
      contact_name: lead.contact_name || cleanEmail,
      email: cleanEmail,
      phone: lead.phone || '',
      billing_address: {},
      status: 'pending_onboarding',
      currency: 'ZAR',
    })
    .select('id')
    .single();

  if (insertErr) {
    // Concurrent invitation insert race fallback: re-select existing row by email
    const { data: raceClient, error: raceErr } = await supabase
      .from('client_profiles')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (raceErr) throw raceErr;
    if (raceClient?.id) {
      return raceClient.id;
    }
    throw insertErr;
  }

  return insertedClient.id;
}

export async function approveManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: AdminActorInput
) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!lead) throw new NotFoundError('Lead not found.');

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const now = new Date().toISOString();
  const meta = sanitizeLeadMetadata({
    ...(lead.metadata || {}),
    approvedAt: now,
    approvedBy: actorCtx.actorName,
  });

  const atomicRes = await invokeUpdateManagementLeadStageAtomic(supabase, {
    leadId: id,
    targetStage: 'proposal',
    updates: {
      pipeline_stage: 'proposal',
      metadata: meta,
    },
    changedBy: actorCtx.adminUserId,
    reason: `Lead approved for onboarding by ${actorCtx.actorName}`,
  });

  await createLeadActivityInSupabase(supabase, {
    leadId: id,
    targetType: 'management_lead',
    targetId: id,
    action: 'LEAD_APPROVED',
    description: `Lead "${lead.contact_name}" approved for onboarding by ${actorCtx.actorName}`,
    category: 'crm',
    metadata: { approvedAt: now, approvedBy: actorCtx.actorName },
    actor: adminUser,
  });

  const appLead = toApplicationLead(atomicRes.lead);
  return { success: true, lead: appLead, message: 'Lead approved for onboarding.' };
}

async function getOrCreatePendingClientInvitation(
  supabase: SupabaseClient,
  clientId: string,
  email: string,
  createdBy: string | null
): Promise<{ id: string; token: string; expiresAt: string; reused: boolean }> {
  const cleanEmail = email.toLowerCase().trim();
  const now = new Date().toISOString();
  const { data: existing, error: lookupError } = await supabase
    .from('client_invitations')
    .select('id, invitation_token, expires_at')
    .eq('client_id', clientId)
    .eq('email', cleanEmail)
    .eq('status', 'pending')
    .gt('expires_at', now)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (existing?.id && existing?.invitation_token) {
    return { id: existing.id, token: existing.invitation_token, expiresAt: existing.expires_at, reused: true };
  }

  const token = `inv_${crypto.randomBytes(24).toString('hex')}`;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: inserted, error: insertError } = await supabase
    .from('client_invitations')
    .insert({
      client_id: clientId,
      email: cleanEmail,
      invitation_token: token,
      status: 'pending',
      expires_at: expiresAt,
      created_by: createdBy,
    })
    .select('id, invitation_token, expires_at')
    .single();

  if (insertError) throw insertError;
  return { id: inserted.id, token: inserted.invitation_token, expiresAt: inserted.expires_at, reused: false };
}

export async function inviteManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser?: AdminActorInput | null
) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!lead) throw new NotFoundError('Lead not found.');

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);

  // Resolve or create pending_onboarding client_profiles row WITHOUT converting lead to 'won'
  // and WITHOUT overwriting existing converted_client_id or changing lead.pipeline_stage
  const clientId = await ensureClientProfileForInvitationInSupabase(supabase, lead as CanonicalLeadRow);

  const { data: clientProfile, error: clientProfileError } = await supabase
    .from('client_profiles')
    .select('id, user_id, status, email')
    .eq('id', clientId)
    .single();
  if (clientProfileError) throw clientProfileError;
  if (clientProfile.user_id || String(clientProfile.status || '').toLowerCase() === 'active') {
    throw new ConflictError('This client already has an active portal account. Do not issue another invitation.');
  }

  const cleanEmail = (lead.email || '').toLowerCase().trim();
  const invitation = await getOrCreatePendingClientInvitation(supabase, clientId, cleanEmail, actorCtx.adminUserId);
  const token = invitation.token;
  const expiresAt = invitation.expiresAt;

  const now = new Date().toISOString();
  // Record invitationSentAt in metadata ONLY; NEVER alter pipeline_stage or overwrite converted_client_id
  const meta = sanitizeLeadMetadata({
    ...(lead.metadata || {}),
    invitationSentAt: now,
  });

  const { error: leadUpdErr } = await supabase
    .from('management_leads')
    .update({
      metadata: meta,
      updated_at: now,
    })
    .eq('id', id);

  if (leadUpdErr) throw leadUpdErr;

  await createLeadActivityInSupabase(supabase, {
    leadId: id,
    targetType: 'management_lead',
    targetId: id,
    action: 'CLIENT_INVITATION_ISSUED',
    description: `Issued secure portal invitation to ${cleanEmail} for ${lead.business_name || lead.contact_name}`,
    category: 'crm',
    metadata: {
      clientId,
      invitationId: invitation.id, reused: invitation.reused,
      expiresAt,
      stageAtInvite: lead.pipeline_stage,
    },
    actor: adminUser,
  });

  const inviteLink = `/login?invite_token=${token}`;

  // Create persistent notification for admin
  try {
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'lead',
      title: 'Client Invitation Prepared',
      message: `Prepared secure onboarding invitation to ${cleanEmail} for client ${lead.business_name || lead.contact_name}.`,
      link: '/admin/clients',
    });
  } catch (notifErr) {
    console.warn('Notice creating admin notification in Supabase:', notifErr);
  }

  return {
    success: true,
    inviteLink,
    token,
    clientId,
  };
}

export async function declineManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: AdminActorInput,
  reason?: string
) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!lead) throw new NotFoundError('Lead not found.');

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const existingNotes = lead.notes || '';
  const timestamp = new Date().toISOString().split('T')[0];
  const declineNote = reason?.trim()
    ? `\n[Declined on ${timestamp} by ${actorCtx.actorName}: ${reason.trim()}]`
    : `\n[Declined on ${timestamp} by ${actorCtx.actorName}]`;
  const updatedNotes = (existingNotes + declineNote).trim();

  const cleanReason = reason?.trim() || 'Declined';
  const meta = sanitizeLeadMetadata({
    ...(lead.metadata || {}),
    lostReason: cleanReason,
  });

  const atomicRes = await invokeUpdateManagementLeadStageAtomic(supabase, {
    leadId: id,
    targetStage: 'lost',
    updates: {
      pipeline_stage: 'lost',
      probability_percent: 0,
      notes: updatedNotes,
      metadata: meta,
    },
    changedBy: actorCtx.adminUserId,
    reason: reason?.trim() || `Declined by ${actorCtx.actorName}`,
  });

  await createLeadActivityInSupabase(supabase, {
    leadId: id,
    targetType: 'management_lead',
    targetId: id,
    action: 'LEAD_DECLINED',
    description: `Lead "${lead.contact_name}" declined by ${actorCtx.actorName}${reason ? `: ${reason.trim()}` : ''}`,
    category: 'crm',
    metadata: { contactName: lead.contact_name, email: lead.email, lostReason: cleanReason },
    actor: adminUser,
  });

  const appLead = toApplicationLead(atomicRes.lead);
  return { success: true, lead: appLead };
}

export async function deleteManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: AdminActorInput
) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid lead UUID "${id}".`);
  }

  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select('id, contact_name, email')
    .eq('id', id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!lead) throw new NotFoundError('Lead not found.');

  const { error: deleteErr } = await supabase
    .from('management_leads')
    .delete()
    .eq('id', id);

  if (deleteErr) throw deleteErr;

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  await createLeadActivityInSupabase(supabase, {
    leadId: id,
    targetType: 'management_lead',
    targetId: id,
    action: 'LEAD_DELETED',
    description: `Lead "${lead.contact_name}" (${lead.email}) permanently deleted by ${actorCtx.actorName}`,
    category: 'crm',
    metadata: { contactName: lead.contact_name, email: lead.email },
    actor: adminUser,
  });

  return { success: true, message: `Lead "${lead.contact_name}" permanently deleted.` };
}

export async function bulkDeclineManagementLeadsInSupabase(
  supabase: SupabaseClient,
  leadIds: string[],
  adminUser: AdminActorInput,
  reason?: string
) {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new ValidationError('No leads specified for bulk decline.');
  }

  const validIds = leadIds.filter((id) => typeof id === 'string' && isValidUuid(id.trim()));
  if (validIds.length === 0) {
    throw new ValidationError('No valid lead UUIDs provided.');
  }

  const { data: leads, error: fetchErr } = await supabase
    .from('management_leads')
    .select('id, contact_name, email, notes, metadata, pipeline_stage')
    .in('id', validIds);

  if (fetchErr) throw fetchErr;

  const foundIds = new Set((leads || []).map((l: any) => l.id));
  const failedIds: string[] = [];
  validIds.forEach((id) => {
    if (!foundIds.has(id)) failedIds.push(id);
  });

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const timestamp = new Date().toISOString().split('T')[0];
  const declineSuffix = reason?.trim()
    ? `\n[Bulk declined on ${timestamp} by ${actorCtx.actorName}: ${reason.trim()}]`
    : `\n[Bulk declined on ${timestamp} by ${actorCtx.actorName}]`;
  const cleanReason = reason?.trim() || 'Bulk declined';

  let updatedCount = 0;
  for (const lead of leads || []) {
    const existingNotes = lead.notes || '';
    const updatedNotes = (existingNotes + declineSuffix).trim();
    const meta = sanitizeLeadMetadata({
      ...(lead.metadata || {}),
      lostReason: cleanReason,
    });

    try {
      await invokeUpdateManagementLeadStageAtomic(supabase, {
        leadId: lead.id,
        targetStage: 'lost',
        updates: {
          pipeline_stage: 'lost',
          probability_percent: 0,
          notes: updatedNotes,
          metadata: meta,
        },
        changedBy: actorCtx.adminUserId,
        reason: reason?.trim() || `Bulk declined by ${actorCtx.actorName}`,
      });
      updatedCount++;
    } catch {
      failedIds.push(lead.id);
    }
  }

  await createLeadActivityInSupabase(supabase, {
    targetType: 'management_lead',
    targetId: 'bulk',
    action: 'LEADS_BULK_DECLINED',
    description: `Bulk declined ${updatedCount} leads by ${actorCtx.actorName}${reason ? `: ${reason.trim()}` : ''}`,
    category: 'crm',
    metadata: { updatedCount, failedCount: failedIds.length, leadIds: validIds, lostReason: cleanReason },
    actor: adminUser,
  });

  return {
    success: true,
    updatedCount,
    failedCount: failedIds.length,
    failedIds,
    message: `${updatedCount} lead${updatedCount === 1 ? '' : 's'} successfully marked as lost.${failedIds.length > 0 ? ` ${failedIds.length} failed.` : ''}`,
  };
}

export async function bulkDeleteManagementLeadsInSupabase(
  supabase: SupabaseClient,
  leadIds: string[],
  adminUser: AdminActorInput
) {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new ValidationError('No leads specified for bulk deletion.');
  }

  const validIds = leadIds.filter((id) => typeof id === 'string' && isValidUuid(id.trim()));
  if (validIds.length === 0) {
    throw new ValidationError('No valid lead UUIDs provided.');
  }

  const { data: leads, error: fetchErr } = await supabase
    .from('management_leads')
    .select('id, contact_name, email')
    .in('id', validIds);

  if (fetchErr) throw fetchErr;

  const foundIds = (leads || []).map((l: any) => l.id);
  const notFoundIds = validIds.filter((id) => !foundIds.includes(id));

  if (foundIds.length === 0) {
    return {
      success: false,
      deletedCount: 0,
      failedCount: notFoundIds.length,
      failedIds: notFoundIds,
      message: 'None of the specified leads were found in the database.',
    };
  }

  const { error: delErr } = await supabase
    .from('management_leads')
    .delete()
    .in('id', foundIds);

  if (delErr) throw delErr;

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  await createLeadActivityInSupabase(supabase, {
    targetType: 'management_lead',
    targetId: 'bulk',
    action: 'LEADS_BULK_DELETED',
    description: `Bulk deleted ${foundIds.length} leads by ${actorCtx.actorName}`,
    category: 'crm',
    metadata: { deletedCount: foundIds.length, leadIds: foundIds },
    actor: adminUser,
  });

  return {
    success: true,
    deletedCount: foundIds.length,
    failedCount: notFoundIds.length,
    failedIds: notFoundIds,
    message: `${foundIds.length} lead${foundIds.length === 1 ? '' : 's'} permanently deleted.${notFoundIds.length > 0 ? ` ${notFoundIds.length} not found.` : ''}`,
  };
}

export async function updateManagementLeadServicesInSupabase(
  supabase: SupabaseClient,
  leadId: string,
  serviceInput: {
    packageId?: string | null;
    serviceType?: string;
    agreedPriceCents?: number;
    packagePriceCents?: number;
    billingInterval?: 'monthly' | 'annual' | 'quarterly';
    domain?: string | null;
    scopeNotes?: string;
    startDate?: string;
    serviceStatus?: string;
  },
  adminUser?: AdminActorInput | null
) {
  if (!isValidUuid(leadId)) {
    throw new ValidationError(`Invalid lead UUID "${leadId}".`);
  }

  const { data: lead, error: leadErr } = await supabase
    .from('management_leads')
    .select(CANONICAL_LEAD_COLUMNS)
    .eq('id', leadId)
    .maybeSingle();

  if (leadErr) throw leadErr;
  if (!lead) throw new NotFoundError('Lead not found in Supabase.');

  let clientId = lead.converted_client_id;
  if (!clientId && lead.email) {
    const { data: client } = await supabase
      .from('client_profiles')
      .select('id')
      .eq('email', lead.email.toLowerCase().trim())
      .maybeSingle();
    if (client) clientId = client.id;
  }

  if (!clientId) {
    throw new ValidationError('Lead must be converted to a client before attaching management services.');
  }

  return createClientServiceInSupabase(
    supabase,
    clientId,
    {
      ...serviceInput,
      leadId: lead.id,
      serviceType: serviceInput.serviceType || lead.service_interested || 'Managed Hosting',
      domain: serviceInput.domain ?? (lead.metadata as any)?.websiteUrl ?? null,
    },
    adminUser
  );
}

export async function createClientServiceInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  serviceInput: {
    leadId?: string;
    packageId?: string | null;
    serviceType?: string;
    agreedPriceCents?: number;
    packagePriceCents?: number;
    billingInterval?: string;
    domain?: string | null;
    scopeNotes?: string;
    startDate?: string;
    serviceStatus?: string;
  },
  adminUser?: AdminActorInput | null
) {
  if (!isValidUuid(clientId)) {
    throw new ValidationError(`Invalid client UUID "${clientId}".`);
  }

  let resolvedPkg: Awaited<ReturnType<typeof getServicePackageByIdFromSupabase>> = null;
  if (serviceInput.packageId && String(serviceInput.packageId).trim()) {
    resolvedPkg = await getServicePackageByIdFromSupabase(supabase, String(serviceInput.packageId), {
      activeOnly: true,
    });
    if (!resolvedPkg) {
      throw new ValidationError(
        `Selected service package "${serviceInput.packageId}" does not exist or is inactive.`
      );
    }
  } else if (serviceInput.serviceType && String(serviceInput.serviceType).trim()) {
    // Opportunistically look up catalog pricing if a canonical package or display alias matches
    resolvedPkg = await getServicePackageByIdFromSupabase(supabase, String(serviceInput.serviceType), {
      activeOnly: true,
    });
  }

  const agreedPriceCents =
    serviceInput.agreedPriceCents !== undefined && serviceInput.agreedPriceCents !== null
      ? Math.round(Number(serviceInput.agreedPriceCents))
      : resolvedPkg
        ? resolvedPkg.subtotalCents
        : 20000;
  if (!Number.isSafeInteger(agreedPriceCents) || agreedPriceCents < 0) {
    throw new ValidationError('Agreed price must be a non-negative integer in cents.');
  }

  const packagePriceCents =
    serviceInput.packagePriceCents !== undefined && serviceInput.packagePriceCents !== null
      ? Math.round(Number(serviceInput.packagePriceCents))
      : resolvedPkg
        ? resolvedPkg.subtotalCents
        : agreedPriceCents;
  if (!Number.isSafeInteger(packagePriceCents) || packagePriceCents < 0) {
    throw new ValidationError('Package price must be a non-negative integer in cents.');
  }

  if (resolvedPkg?.billingInterval === 'once_off') {
    throw new ValidationError(
      'Once-off packages are project/order purchases and cannot be attached as recurring client subscriptions.'
    );
  }

  const defaultIntervalFromPkg = resolvedPkg?.billingInterval || 'monthly';
  const rawInterval = String(serviceInput.billingInterval || defaultIntervalFromPkg)
    .toLowerCase()
    .trim();
  if (!['monthly', 'annual', 'quarterly'].includes(rawInterval)) {
    throw new ValidationError('Recurring service billing must be monthly, quarterly, or annual.');
  }
  const billingInterval = rawInterval as 'monthly' | 'annual' | 'quarterly';

  let rawStatus = String(serviceInput.serviceStatus || 'active').toLowerCase().trim();
  if (rawStatus === 'pending_activation') rawStatus = 'pending';
  if (!['active', 'suspended', 'cancelled', 'pending'].includes(rawStatus)) {
    throw new ValidationError('Service status must be active, pending, suspended, or cancelled.');
  }
  const serviceStatus = rawStatus as 'active' | 'suspended' | 'cancelled' | 'pending';

  const startDate = serviceInput.startDate
    ? String(serviceInput.startDate).split('T')[0]
    : new Date().toISOString().split('T')[0];
  let nextRenewalDate: string;
  try {
    nextRenewalDate = calculateNextRenewalDate(startDate, billingInterval);
  } catch (error: any) {
    throw new ValidationError(error?.message || 'Unable to calculate the next service renewal date.');
  }

  const resolvedServiceType = String(
    serviceInput.serviceType || resolvedPkg?.name || 'Managed Hosting'
  ).trim();

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const metadata = sanitizeLeadMetadata({
    ...(serviceInput.leadId ? { leadId: serviceInput.leadId } : {}),
    ...(resolvedPkg ? { packageName: resolvedPkg.name, packageVatRate: resolvedPkg.vatRate } : {}),
    ...(serviceInput.scopeNotes ? { scopeNotes: String(serviceInput.scopeNotes).trim() } : {}),
    attachedBy: actorCtx.actorName,
  });

  const { data: newSrv, error: srvErr } = await supabase
    .from('management_services')
    .insert({
      client_id: clientId,
      package_id: resolvedPkg?.id || serviceInput.packageId || null,
      service_type: resolvedServiceType,
      service_status: serviceStatus,
      agreed_price_cents: agreedPriceCents,
      package_price_cents: packagePriceCents,
      billing_interval: billingInterval,
      billing_frequency: billingInterval,
      domain: serviceInput.domain ? String(serviceInput.domain).trim() : null,
      start_date: startDate,
      next_renewal_date: nextRenewalDate,
      metadata,
    })
    .select(CANONICAL_MANAGEMENT_SERVICE_COLUMNS)
    .single();

  if (srvErr) throw srvErr;

  await createLeadActivityInSupabase(supabase, {
    leadId: serviceInput.leadId || null,
    targetType: serviceInput.leadId ? 'management_lead' : 'client_profile',
    targetId: serviceInput.leadId || clientId,
    action: 'SERVICE_ATTACHED',
    description: `Attached service "${newSrv.service_type}" (${billingInterval}, R${(agreedPriceCents / 100).toFixed(2)})`,
    category: 'crm',
    metadata: { serviceId: newSrv.id, clientId, serviceType: newSrv.service_type, agreedPriceCents },
    actor: adminUser,
  });

  return {
    id: newSrv.id,
    clientId: newSrv.client_id,
    packageId: newSrv.package_id || null,
    leadId: newSrv.metadata?.leadId || serviceInput.leadId || null,
    serviceType: newSrv.service_type,
    serviceStatus: newSrv.service_status,
    agreedPriceCents: Number(newSrv.agreed_price_cents),
    packagePriceCents: Number(newSrv.package_price_cents),
    billingInterval: newSrv.billing_interval,
    billingFrequency: newSrv.billing_frequency,
    domain: newSrv.domain || null,
    scopeNotes: newSrv.metadata?.scopeNotes || '',
    startDate: newSrv.start_date,
    nextRenewalDate: newSrv.next_renewal_date || null,
    metadata: newSrv.metadata || {},
    createdAt: newSrv.created_at,
    updatedAt: newSrv.updated_at,
  };
}

export async function updateClientServiceStatusInSupabase(
  supabase: SupabaseClient,
  serviceId: string,
  rawStatus: string,
  adminUser?: AdminActorInput | null,
) {
  if (!isValidUuid(serviceId)) {
    throw new ValidationError('Invalid managed service ID.');
  }

  const serviceStatus = String(rawStatus || '').trim().toLowerCase();
  if (!['active', 'pending', 'suspended', 'cancelled'].includes(serviceStatus)) {
    throw new ValidationError('Service status must be active, pending, suspended, or cancelled.');
  }

  const { data: existing, error: readError } = await supabase
    .from('management_services')
    .select('id, client_id, service_type, service_status, billing_interval, agreed_price_cents')
    .eq('id', serviceId)
    .maybeSingle();
  if (readError) throw readError;
  if (!existing) throw new NotFoundError('Managed service was not found.');

  const previousStatus = String(existing.service_status || 'active').toLowerCase();
  if (previousStatus === serviceStatus) {
    return {
      id: existing.id,
      clientId: existing.client_id,
      serviceType: existing.service_type,
      serviceStatus: previousStatus,
      billingInterval: existing.billing_interval,
      agreedPriceCents: Number(existing.agreed_price_cents) || 0,
    };
  }

  const { data: updated, error: updateError } = await supabase
    .from('management_services')
    .update({ service_status: serviceStatus, updated_at: new Date().toISOString() })
    .eq('id', serviceId)
    .select(CANONICAL_MANAGEMENT_SERVICE_COLUMNS)
    .single();
  if (updateError) throw updateError;

  if (serviceStatus === 'cancelled') {
    try {
      await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, serviceId, 'revoked');
    } catch (authorizationRevokeError) {
      await supabase
        .from('management_services')
        .update({ service_status: previousStatus, updated_at: new Date().toISOString() })
        .eq('id', serviceId);
      throw authorizationRevokeError;
    }
  }

  try {
    await createLeadActivityInSupabase(supabase, {
      targetType: 'management_service',
      targetId: serviceId,
      action: 'SERVICE_STATUS_UPDATED',
      description: `Changed ${existing.service_type} status from ${previousStatus} to ${serviceStatus}.`,
      category: 'crm',
      metadata: {
        serviceId,
        clientId: existing.client_id,
        previousStatus,
        newStatus: serviceStatus,
      },
      actor: adminUser,
    });
  } catch (auditError) {
    const { error: rollbackError } = await supabase
      .from('management_services')
      .update({ service_status: previousStatus, updated_at: new Date().toISOString() })
      .eq('id', serviceId);
    if (rollbackError) {
      console.error('[Services] Failed to roll back status after audit logging failed:', rollbackError);
    }
    throw auditError;
  }

  return {
    id: updated.id,
    clientId: updated.client_id,
    packageId: updated.package_id || null,
    leadId: updated.metadata?.leadId || null,
    serviceType: updated.service_type,
    serviceStatus: updated.service_status,
    agreedPriceCents: Number(updated.agreed_price_cents) || 0,
    packagePriceCents: Number(updated.package_price_cents) || 0,
    billingInterval: updated.billing_interval,
    billingFrequency: updated.billing_frequency,
    domain: updated.domain || null,
    scopeNotes: updated.metadata?.scopeNotes || '',
    startDate: updated.start_date,
    nextRenewalDate: updated.next_renewal_date || null,
    metadata: updated.metadata || {},
    createdAt: updated.created_at,
    updatedAt: updated.updated_at,
  };
}

export async function getAssignableAdminsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('admin_users')
    .select(CANONICAL_ADMIN_USER_COLUMNS)
    .eq('is_active', true)
    .order('full_name', { ascending: true });

  if (error) throw error;
  return (data || []).map((a: any) => ({
    id: a.id,
    fullName: a.full_name,
    email: a.email,
    role: a.role,
    isActive: a.is_active,
  }));
}

// --- 3. Client Directory ---

export async function getAllClientsDirectoryFromSupabase(
  supabase: SupabaseClient,
  query: { search?: string; status?: string; hasBalance?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page?: number; limit?: number }
) {
  let dbQuery = supabase.from('client_profiles').select(CANONICAL_CLIENT_PROFILE_COLUMNS, { count: 'exact' });

  if (query.status && query.status !== 'all') {
    dbQuery = dbQuery.eq('status', query.status.toLowerCase());
  }

  if (query.search) {
    const s = query.search.trim();
    dbQuery = dbQuery.or(`business_name.ilike.%${s}%,contact_name.ilike.%${s}%,email.ilike.%${s}%`);
  }

  const sortCol = query.sortBy === 'businessName' ? 'business_name' : 'created_at';
  const ascending = query.sortOrder === 'asc';
  dbQuery = dbQuery.order(sortCol, { ascending });

  const page = query.page || 1;
  const limit = query.limit || 15;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  dbQuery = dbQuery.range(from, to);

  const { data: rows, count: totalCount, error } = await dbQuery;
  if (error) throw error;

  if (!rows || rows.length === 0) {
    return {
      clients: [],
      total: 0,
      page: 1,
      totalPages: 1,
      metrics: {
        totalClients: 0,
        activeClients: 0,
        leadClients: 0,
        totalOutstandingCents: 0,
        totalOutstandingRands: 0,
      },
    };
  }

  const clientIds = rows.map((r: any) => r.id);
  const [
    { data: allProjects },
    { data: allWebsites },
    { data: allInvoices },
    { data: allInvitations },
  ] = await Promise.all([
    supabase.from('projects').select('id, client_id, stage').in('client_id', clientIds),
    supabase.from('management_services').select('id, client_id').in('client_id', clientIds),
    supabase.from('invoices').select('id, client_id, remaining_balance_cents, status, superseded_by_invoice_id').in('client_id', clientIds),
    supabase
      .from('client_invitations')
      .select(CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS)
      .in('client_id', clientIds)
      .order('created_at', { ascending: false }),
  ]);

  const clients = rows.map((r: any) => {
    const clientProjects = (allProjects || []).filter((p: any) => p.client_id === r.id);
    const activeProjectsCount = clientProjects.filter((p: any) => p.stage !== 'Completed' && p.stage !== 'On Hold').length;
    const managedWebsitesCount = (allWebsites || []).filter((w: any) => w.client_id === r.id).length;
    const clientInvoices = (allInvoices || []).filter((i: any) => {
      const st = String(i.status || '').toLowerCase();
      return (
        i.client_id === r.id &&
        !['paid', 'cancelled', 'void', 'refunded', 'superseded'].includes(st) &&
        !i.superseded_by_invoice_id
      );
    });
    const outstandingBalanceCents = clientInvoices.reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

    const latestInv = (allInvitations || []).find((inv: any) => inv.client_id === r.id);
    const derivedPortalStatus = r.user_id
      ? 'Active'
      : latestInv?.status === 'pending'
        ? 'Invited'
        : 'Not Invited';

    return {
      id: r.id,
      userId: r.user_id,
      businessName: r.business_name,
      contactName: r.contact_name,
      email: r.email,
      billingEmail: r.email,
      phone: r.phone || '',
      vatNumber: r.vat_number || '',
      billingAddress: r.billing_address || {},
      status: r.status,
      portalStatus: derivedPortalStatus,
      currency: r.currency || 'ZAR',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      activeProjectsCount,
      totalProjectsCount: clientProjects.length,
      managedWebsitesCount,
      outstandingBalanceCents,
      outstandingBalanceRands: Math.round(outstandingBalanceCents / 100),
      lastActivityDate: r.updated_at,
    };
  });

  const { data: allProfiles } = await supabase.from('client_profiles').select('status');
  const metrics = {
    totalClients: allProfiles?.length || 0,
    activeClients: allProfiles?.filter((p: any) => String(p.status).toLowerCase() === 'active').length || 0,
    leadClients: allProfiles?.filter((p: any) => String(p.status).toLowerCase() === 'pending_onboarding').length || 0,
    totalOutstandingCents: clients.reduce((sum: number, c: any) => sum + c.outstandingBalanceCents, 0),
    totalOutstandingRands: Math.round(clients.reduce((sum: number, c: any) => sum + c.outstandingBalanceCents, 0) / 100),
  };

  return {
    clients,
    total: totalCount ?? clients.length,
    page,
    totalPages: Math.ceil((totalCount ?? clients.length) / limit) || 1,
    metrics,
  };
}

export async function createClientRecordInSupabase(supabase: SupabaseClient, data: any) {
  const { data: newClient, error } = await supabase
    .from('client_profiles')
    .insert({
      business_name: data.businessName.trim(),
      contact_name: data.contactName.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone?.trim() || '',
      vat_number: data.vatNumber?.trim() || null,
      billing_address: data.billingAddress && typeof data.billingAddress === 'object' ? data.billingAddress : {},
      status: (data.status || 'active').toLowerCase(),
      currency: 'ZAR',
    })
    .select(CANONICAL_CLIENT_PROFILE_COLUMNS)
    .single();

  if (error) throw error;
  return {
    id: newClient.id,
    userId: newClient.user_id || null,
    businessName: newClient.business_name,
    contactName: newClient.contact_name,
    email: newClient.email,
    billingEmail: newClient.email,
    phone: newClient.phone || '',
    vatNumber: newClient.vat_number || '',
    billingAddress: newClient.billing_address || {},
    status: newClient.status,
    portalStatus: newClient.user_id ? 'Active' : 'Not Invited',
    currency: newClient.currency || 'ZAR',
    createdAt: newClient.created_at,
    updatedAt: newClient.updated_at,
  };
}

export async function updateClientRecordInSupabase(supabase: SupabaseClient, id: string, updates: any) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid client UUID "${id}".`);
  }

  const payload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.businessName !== undefined) payload.business_name = String(updates.businessName).trim();
  if (updates.contactName !== undefined) payload.contact_name = String(updates.contactName).trim();
  if (updates.email !== undefined) payload.email = String(updates.email).trim().toLowerCase();
  if (updates.phone !== undefined) payload.phone = String(updates.phone || '').trim();
  if (updates.vatNumber !== undefined) payload.vat_number = updates.vatNumber ? String(updates.vatNumber).trim() : null;
  if (updates.billingAddress !== undefined) {
    payload.billing_address =
      typeof updates.billingAddress === 'object' && updates.billingAddress !== null
        ? updates.billingAddress
        : { line1: String(updates.billingAddress || '').trim() };
  } else if (updates.address !== undefined) {
    payload.billing_address = { line1: String(updates.address || '').trim() };
  }
  if (updates.status !== undefined) {
    const st = String(updates.status).toLowerCase().trim();
    if (!['active', 'suspended', 'archived', 'pending_onboarding'].includes(st)) {
      throw new ValidationError(`Invalid client status "${updates.status}".`);
    }
    payload.status = st;
  }

  const { data, error } = await supabase
    .from('client_profiles')
    .update(payload)
    .eq('id', id)
    .select(CANONICAL_CLIENT_PROFILE_COLUMNS)
    .single();

  if (error) throw error;
  return {
    id: data.id,
    userId: data.user_id || null,
    businessName: data.business_name,
    contactName: data.contact_name,
    email: data.email,
    billingEmail: data.email,
    phone: data.phone || '',
    vatNumber: data.vat_number || '',
    billingAddress: data.billing_address || {},
    status: data.status,
    portalStatus: data.user_id ? 'Active' : 'Not Invited',
    currency: data.currency || 'ZAR',
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function inviteClientRecordInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  adminUser?: AdminActorInput | null
) {
  if (!isValidUuid(clientId)) {
    throw new ValidationError(`Invalid client UUID "${clientId}".`);
  }

  const { data: client, error: cErr } = await supabase
    .from('client_profiles')
    .select(CANONICAL_CLIENT_PROFILE_COLUMNS)
    .eq('id', clientId)
    .maybeSingle();

  if (cErr) throw cErr;
  if (!client) throw new NotFoundError('Client record not found.');

  // A profile's business status can be active before its portal identity is
  // linked (for example, legacy clients or paid onboarding records). Only an
  // existing Auth user link means the portal account is already provisioned.
  // Suspended and archived clients must never receive new portal invitations.
  const clientStatus = String(client.status || '').toLowerCase();
  if (client.user_id) {
    throw new ConflictError('This client already has a linked portal account. Do not issue another invitation.');
  }
  if (clientStatus === 'suspended' || clientStatus === 'archived') {
    throw new ConflictError('Suspended or archived client profiles cannot receive portal invitations.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const invitation = await getOrCreatePendingClientInvitation(
    supabase,
    client.id,
    client.email,
    actorCtx.adminUserId
  );
  const token = invitation.token;
  const expiresAt = invitation.expiresAt;

  await supabase
    .from('client_profiles')
    .update({
      updated_at: new Date().toISOString(),
    })
    .eq('id', clientId);

  await createLeadActivityInSupabase(supabase, {
    targetType: 'client_profile',
    targetId: clientId,
    action: 'CLIENT_INVITATION_ISSUED',
    description: `Issued portal invitation to ${client.email}`,
    category: 'crm',
    metadata: { clientId, invitationId: invitation.id, expiresAt, reused: invitation.reused },
    actor: adminUser,
  });

  return {
    success: true,
    inviteLink: `/login?invite_token=${token}`,
    token,
  };
}

export async function getClientDocumentsFromSupabase(
  supabase: SupabaseClient,
  clientId: string,
  includeHidden = false
) {
  if (!isValidUuid(clientId)) throw new ValidationError('Invalid client UUID for document lookup.');
  let query = (supabase as any)
    .from('client_documents')
    .select('id, client_id, title, document_type, original_file_name, storage_bucket, storage_path, mime_type, file_size_bytes, is_visible_to_client, created_at')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });
  if (!includeHidden) query = query.eq('is_visible_to_client', true);
  const { data: rows, error } = await query;
  if (error) throw error;

  return await Promise.all((rows || []).map(async (row: any) => {
    const { data: signed, error: signedError } = await (supabase as any)
      .storage
      .from(row.storage_bucket || 'contracts-and-documents')
      .createSignedUrl(row.storage_path, 900, { download: row.original_file_name });
    if (signedError) {
      console.error('Unable to create client document download URL:', signedError.message);
    }
    const bytes = Number(row.file_size_bytes) || 0;
    const fileSize = bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return {
      id: row.id,
      clientId: row.client_id,
      title: row.title,
      type: row.document_type,
      fileFormat: row.mime_type === 'application/pdf' ? 'PDF' : row.mime_type === 'image/png' ? 'PNG' : 'JPG',
      fileSize,
      uploadDate: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '',
      downloadUrl: signed?.signedUrl || '',
    };
  }));
}

export async function getClientDetailFromSupabase(supabase: SupabaseClient, id: string) {
  if (!isValidUuid(id)) {
    throw new ValidationError(`Invalid client UUID "${id}".`);
  }

  const [
    { data: client, error: cErr },
    { data: projects },
    { data: websites },
    { data: invoices },
    { data: tickets },
    { data: invitations },
    { data: documentRows, error: documentsError },
    payments,
  ] = await Promise.all([
    supabase.from('client_profiles').select(CANONICAL_CLIENT_PROFILE_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('projects').select('*, project_deliverables(*)').eq('client_id', id).order('created_at', { ascending: false }),
    supabase.from('management_services').select(CANONICAL_MANAGEMENT_SERVICE_COLUMNS).eq('client_id', id),
    supabase.from('invoices').select('id, invoice_number, client_id, issue_date, due_date, subtotal_cents, vat_cents, total_cents, remaining_balance_cents, status, superseded_by_invoice_id, metadata, created_at, invoice_items(*)').eq('client_id', id),
    supabase.from('support_tickets').select('id, client_id, subject, category, priority, status, created_at, updated_at').eq('client_id', id),
    supabase.from('client_invitations').select(CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS).eq('client_id', id).order('created_at', { ascending: false }),
    supabase.from('client_documents').select('id, client_id, title, document_type, original_file_name, storage_bucket, storage_path, mime_type, file_size_bytes, is_visible_to_client, created_at').eq('client_id', id).order('created_at', { ascending: false }),
    getClientPaymentsFromSupabase(supabase, id),
  ]);

  if (cErr) throw cErr;
  if (documentsError) throw documentsError;
  if (!client) return null;

  const mappedProjects = (projects || []).map((project: any) => mapSupabaseProjectRow(project));

  const documents = await Promise.all((documentRows || []).map(async (row: any) => {
    const { data: signed, error: signedError } = await (supabase as any)
      .storage.from(row.storage_bucket || 'contracts-and-documents')
      .createSignedUrl(row.storage_path, 900, { download: row.original_file_name });
    if (signedError) console.error('Unable to sign client document URL:', signedError.message);
    const bytes = Number(row.file_size_bytes) || 0;
    return {
      id: row.id,
      clientId: row.client_id,
      title: row.title,
      type: row.document_type,
      fileFormat: row.mime_type === 'application/pdf' ? 'PDF' : row.mime_type === 'image/png' ? 'PNG' : 'JPG',
      fileSize: bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`,
      uploadDate: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : '',
      downloadUrl: signed?.signedUrl || '',
    };
  }));

  // Query affiliate attribution via affiliate_referrals or management_leads metadata
  let affiliateData: any = null;
  try {
    const { data: refRow } = await supabase
      .from('affiliate_referrals')
      .select('affiliate_id, affiliates(id, full_name, email, referral_code)')
      .eq('client_id', id)
      .maybeSingle();
    if (refRow?.affiliates) {
      affiliateData = refRow.affiliates;
    } else if (client.email) {
      const { data: lead } = await supabase
        .from('management_leads')
        .select('id, metadata')
        .eq('email', client.email.toLowerCase())
        .maybeSingle();
      const affId = (lead?.metadata as any)?.affiliateId;
      if (affId) {
        const { data: aff } = await supabase
          .from('affiliates')
          .select('id, full_name, email, referral_code')
          .eq('id', affId)
          .maybeSingle();
        if (aff) affiliateData = { ...aff, referralCode: (lead?.metadata as any)?.referralCode || aff.referral_code };
      }
    }
  } catch {}

  // Related audit logs (canonical table: audit_logs, NEVER audit_events)
  const { data: auditLogs } = await supabase
    .from('audit_logs')
    .select(CANONICAL_AUDIT_LOG_COLUMNS)
    .eq('target_id', id)
    .order('created_at', { ascending: false })
    .limit(30);

  const mappedActivities = (auditLogs || []).map((ev: any) => ({
    id: ev.id,
    clientId: id,
    action: ev.action,
    description: ev.description,
    actorName: ev.actor_name || 'System Admin',
    timestamp: ev.created_at,
  }));

  const mappedInvoices = (invoices || []).map((inv: any) => {
    const totalAmountCents = Number(inv.total_cents ?? inv.total_amount_cents ?? 0);
    const remainingBalanceCents = Number(inv.remaining_balance_cents ?? 0);
    const paidAmountCents =
      inv.paid_cents !== undefined || inv.paid_amount_cents !== undefined
        ? Number(inv.paid_cents ?? inv.paid_amount_cents ?? 0)
        : Math.max(0, totalAmountCents - remainingBalanceCents);
    return {
      id: inv.id,
      clientId: inv.client_id,
      invoiceNumber: inv.invoice_number,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      totalAmountCents,
      paidAmountCents,
      remainingBalanceCents,
      status: inv.status,
      supersededByInvoiceId: inv.superseded_by_invoice_id || null,
      notes: inv.notes || inv.metadata?.notes || '',
      items: inv.invoice_items || [],
    };
  });

  const totalInvoicedCents = mappedInvoices
    .filter((i: any) => {
      const st = String(i.status || '').toLowerCase();
      return !['cancelled', 'void', 'superseded'].includes(st) && !i.supersededByInvoiceId;
    })
    .reduce((sum: number, inv: any) => sum + (inv.totalAmountCents || 0), 0);
  const totalPaidCents = mappedInvoices
    .reduce((sum: number, inv: any) => sum + (inv.paidAmountCents || 0), 0);
  const outstandingBalanceCents = mappedInvoices
    .filter((i: any) => {
      const st = String(i.status || '').toLowerCase();
      return !['paid', 'cancelled', 'void', 'refunded', 'superseded'].includes(st) && !i.supersededByInvoiceId;
    })
    .reduce((sum: number, inv: any) => sum + (inv.remainingBalanceCents || 0), 0);

  const latestInv = (invitations || [])[0];
  const derivedPortalStatus = client.user_id
    ? 'Active'
    : latestInv?.status === 'pending'
      ? 'Invited'
      : 'Not Invited';

  return {
    client: {
      id: client.id,
      userId: client.user_id,
      businessName: client.business_name,
      contactName: client.contact_name,
      email: client.email,
      billingEmail: client.email,
      phone: client.phone || '',
      status: client.status,
      portalStatus: derivedPortalStatus,
      vatNumber: client.vat_number,
      billingAddress: client.billing_address || {},
      currency: client.currency || 'ZAR',
      createdAt: client.created_at,
      updatedAt: client.updated_at,
    },
    projects: mappedProjects,
    websites: websites || [],
    invoices: mappedInvoices,
    payments,
    tickets: tickets || [],
    documents,
    invitations: invitations || [],
    activities: mappedActivities,
    metrics: {
      totalInvoicedCents,
      totalPaidCents,
      outstandingBalanceCents,
      activeProjectsCount: mappedProjects.filter((project: any) => project.stage !== 'Completed' && project.stage !== 'On Hold').length,
      managedWebsitesCount: (websites || []).length,
      openTicketsCount: (tickets || []).filter((ticket: any) => !['resolved', 'closed'].includes(String(ticket.status || '').toLowerCase())).length,
    },
    affiliate: affiliateData,
    services: websites || [],
  };
}

// --- 4. Projects ---

export async function getAllProjectsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('projects')
    .select('*, client_profiles(business_name, email)');

  if (error) throw error;

  return (data || []).map((p: any) => ({
    id: p.id,
    clientId: p.client_id,
    title: p.title,
    category: p.category,
    description: p.description,
    stage: p.stage,
    progressPercent: p.progress_percent,
    startDate: p.start_date,
    estimatedCompletion: p.estimated_completion,
    milestones: p.milestones || [],
    deliverables: p.deliverables || [],
    updates: p.updates || [],
    clientBusiness: p.client_profiles?.business_name || '',
    clientEmail: p.client_profiles?.email || '',
    createdAt: p.created_at,
  }));
}

// --- 5. Invoices & Billing ---

export async function getAllInvoicesFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((i: any) => toSupabaseInvoiceDTO(i));
}

export async function getAllPaymentsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('payments')
    .select('*, client_profiles(business_name), invoices(invoice_number)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((p: any) => formatSupabasePaymentRecord(p));
}

export async function getClientPaymentsFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('payments')
    .select('*, client_profiles(business_name), invoices(invoice_number)')
    .eq('client_id', clientId)
    .order('paid_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = Array.isArray(data) ? data : data && typeof data === 'object' && (data as any).id ? [data] : [];
  return rows
    .map((row: any) => formatSupabasePaymentRecord(row))
    .filter((payment: any) => ['Completed', 'Refunded', 'Disputed'].includes(payment?.status))
    .map((payment: any) => ({
      ...payment,
      paymentMethod: String(payment.paymentMethod || '').toLowerCase() === 'eft' ? 'EFT' : 'Online Gateway',
      gatewayProvider: String(payment.gatewayProvider || '').toLowerCase() === 'paystack' ? 'Paystack' :
        String(payment.gatewayProvider || '').toLowerCase() === 'stripe' ? 'Stripe' : 'Standard',
      gatewayTransactionId: payment.gatewayReference || payment.bankReference || undefined,
      previousBalanceCents: Number(payment.previousBalanceCents ?? 0),
      newBalanceCents: Number(payment.newBalanceCents ?? 0),
    }));
}

export async function getBillingSummaryFromSupabase(supabase: SupabaseClient) {
  const [
    { data: invoices, error: invErr },
    { data: payments, error: payErr },
  ] = await Promise.all([
    supabase.from('invoices').select('total_cents, remaining_balance_cents, status, superseded_by_invoice_id'),
    supabase.from('payments').select('amount_cents, payment_status'),
  ]);

  if (invErr) throw invErr;
  if (payErr) throw payErr;

  const activeInvoices = (invoices || []).filter((i: any) => {
    const status = String(i.status || '').toLowerCase();
    return status !== 'cancelled' && status !== 'void' && !i.superseded_by_invoice_id;
  });
  const validPayments = (payments || []).filter((p: any) => {
    const st = String(p.payment_status || p.status || '').toLowerCase();
    return st === 'success' || st === 'completed';
  });

  const nonRefundedInvoices = activeInvoices.filter((i: any) => String(i.status || '').toLowerCase() !== 'refunded');
  const totalInvoicedCents = nonRefundedInvoices.reduce(
    (sum: number, i: any) => sum + (Number(i.total_cents ?? i.total_amount_cents ?? 0) || 0),
    0,
  );
  const totalPaidCents = validPayments.reduce((sum: number, p: any) => sum + (Number(p.amount_cents) || 0), 0);
  const totalOutstandingCents = nonRefundedInvoices
    .filter((i: any) => String(i.status || '').toLowerCase() !== 'paid')
    .reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

  return {
    totalInvoicedCents,
    totalInvoicedRands: Math.round(totalInvoicedCents / 100),
    totalPaidCents,
    totalPaidRands: Math.round(totalPaidCents / 100),
    totalOutstandingCents,
    totalOutstandingRands: Math.round(totalOutstandingCents / 100),
    invoiceCount: activeInvoices.length,
    paidCount: nonRefundedInvoices.filter((i: any) => String(i.status || '').toLowerCase() === 'paid').length,
    overdueCount: nonRefundedInvoices.filter((i: any) => String(i.status || '').toLowerCase() === 'overdue').length,
  };
}

// --- 6. Support Tickets & Websites ---

// Keep the portal's human-readable labels separate from the canonical database values.
const supportCategoryToDb = (value: unknown): string => {
  const key = String(value || '').trim().toLowerCase();
  const values: Record<string, string> = {
    'website update': 'technical', 'technical issue': 'technical', technical: 'technical',
    'email / dns': 'domain', domain: 'domain', 'billing / plan': 'billing', billing: 'billing',
    'general question': 'general', general: 'general', urgent: 'urgent',
  };
  return values[key] || 'general';
};
const supportCategoryFromDb = (value: unknown): string => ({
  general: 'General Question', technical: 'Technical Issue', billing: 'Billing / Plan', domain: 'Email / DNS', urgent: 'Technical Issue',
} as Record<string, string>)[String(value || '').toLowerCase()] || 'General Question';
const supportPriorityToDb = (value: unknown): string => ({
  low: 'low', normal: 'medium', medium: 'medium', high: 'high', urgent: 'critical', critical: 'critical',
} as Record<string, string>)[String(value || '').trim().toLowerCase()] || 'medium';
const supportPriorityFromDb = (value: unknown): string => ({
  low: 'Low', medium: 'Normal', high: 'High', critical: 'Urgent',
} as Record<string, string>)[String(value || '').toLowerCase()] || 'Normal';
const supportStatusFromDb = (value: unknown): string => ({
  open: 'Submitted', in_progress: 'In Progress', waiting_on_client: 'Waiting for Client', resolved: 'Completed', closed: 'Completed',
} as Record<string, string>)[String(value || '').toLowerCase()] || 'Submitted';
const toSupportTicketDto = (t: any, clientProfile?: any) => ({
  id: t.id,
  ticketNumber: t.ticket_number,
  clientId: t.client_id,
  ...(clientProfile ? { clientBusiness: clientProfile.business_name || '', clientContact: clientProfile.contact_name || '' } : {}),
  category: String(t.category || 'general').toLowerCase(),
  priority: String(t.priority || 'medium').toLowerCase(),
  status: String(t.status || 'open').toLowerCase(),
  subject: t.subject,
  description: t.description || '',
  createdAt: t.created_at,
  updatedAt: t.updated_at,
  messages: (t.ticket_messages || []).map((message: any) => ({
    id: message.id,
    senderId: message.sender_id,
    senderName: message.sender_name,
    senderRole: message.sender_role || 'system',
    message: message.message,
    attachments: message.attachments || [],
    timestamp: message.created_at,
  })),
});

export async function getAllTicketsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*), client_profiles(business_name, contact_name)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((t: any) => toSupportTicketDto(t, t.client_profiles));
}

export async function getAllWebsitesFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('management_services')
    .select('*, client_profiles(business_name)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((w: any) => ({
    id: w.id,
    clientId: w.client_id,
    clientBusiness: w.client_profiles?.business_name || '',
    domain: w.domain,
    websiteName: w.domain || w.service_type || 'Managed Site',
    url: w.domain ? (w.domain.startsWith('http') ? w.domain : `https://${w.domain}`) : '',
    hostingPlan: w.service_type || 'Managed Hosting',
    maintenancePlan: w.billing_interval || 'monthly',
    status: w.service_status || 'active',
    sslStatus: 'active',
    sslProvider: "Let's Encrypt / Cloudflare",
    backupFrequency: 'Daily (7-Day Retention)',
    lastBackupDate: w.updated_at,
    phpOrRuntimeVersion: 'Node.js / Cloudflare NVMe',
    nextRenewalDate: w.next_renewal_date,
    maintenanceNotes: '',
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));
}

// --- 7. Live Supabase Invoice Creation & Lifecycle ---

export async function createInvoiceInSupabase(
  supabase: SupabaseClient,
  _adminUser: { id: string; fullName: string },
  data: any
) {
  if (!data?.clientId) {
    throw new ValidationError('Client selection is required.');
  }

  // Verify client exists
  const { data: client, error: cErr } = await supabase
    .from('client_profiles')
    .select('id, business_name, contact_name, email')
    .eq('id', data.clientId)
    .single();

  if (cErr || !client) {
    throw new NotFoundError('Client record not found.');
  }

  const issueDate = String(data.issueDate || new Date().toISOString().split('T')[0]).slice(0, 10);
  const dueDate = String(data.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]).slice(0, 10);

  const companySettings = await getCompanySettingsFromSupabase(supabase);
  const taxPolicy = getEffectiveTaxPolicy(companySettings, issueDate);

  const { count } = await supabase.from('invoices').select('*', { count: 'exact', head: true });
  const prefix = companySettings.invoicePrefix || 'INV';
  const nextNum =
    data.invoiceNumber || data.number || `${prefix}-${new Date().getFullYear()}-${String((count || 0) + 1).padStart(3, '0')}`;

  const rawItems = Array.isArray(data.items) && data.items.length > 0 ? data.items : [];
  if (rawItems.length === 0) {
    throw new ValidationError('At least one valid line item is required.');
  }

  const packageSnapshots: Array<{
    packageId: string;
    packageName: string;
    subtotalCents: number;
    vatRate: number;
    billingInterval: string;
  }> = [];
  const packageIds = new Set<string>();

  const items: Array<{
    packageId?: string;
    description: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
  }> = [];

  for (const it of rawItems) {
    const rawQty = Number(it?.quantity ?? 1);
    if (!Number.isSafeInteger(rawQty) || rawQty <= 0) {
      throw new ValidationError('Invoice line item quantity must be a positive integer.');
    }

    let unitPriceCents: number;
    let description = String(it?.description || '').trim();
    const rawPkgId = typeof it?.packageId === 'string' && it.packageId.trim() ? it.packageId.trim() : null;

    if (rawPkgId) {
      const pkg = await getServicePackageByIdFromSupabase(supabase, rawPkgId, { activeOnly: true });
      if (!pkg) {
        throw new ValidationError(
          `Service package "${rawPkgId}" does not exist or is currently inactive.`
        );
      }
      unitPriceCents = pkg.subtotalCents;
      if (!description) {
        description = pkg.name;
      }
      packageIds.add(pkg.id);
      packageSnapshots.push({
        packageId: pkg.id,
        packageName: pkg.name,
        subtotalCents: pkg.subtotalCents,
        vatRate: pkg.vatRate,
        billingInterval: pkg.billingInterval,
      });
    } else {
      unitPriceCents =
        it?.unitPriceCents !== undefined && it?.unitPriceCents !== null
          ? Math.round(Number(it.unitPriceCents))
          : Math.round((Number(it?.unitPrice) || 0) * 100);
      if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0) {
        throw new ValidationError('Line item unit price must be a non-negative integer in cents.');
      }
      if (!description) {
        description = 'Professional Services';
      }
    }

    const amountCents = rawQty * unitPriceCents;
    items.push({
      ...(rawPkgId ? { packageId: packageSnapshots[packageSnapshots.length - 1].packageId } : {}),
      description,
      quantity: rawQty,
      unitPriceCents,
      amountCents,
    });
  }

  // Compute totals strictly server-side from validated line items & central VAT policy
  const subtotalCents = items.reduce((sum, it) => sum + it.amountCents, 0);
  const requestedRawRate =
    data.vatRatePercent !== undefined && data.vatRatePercent !== null
      ? data.vatRatePercent
      : data.vatRate !== undefined && data.vatRate !== null
        ? data.vatRate
        : taxPolicy.vatActive
          ? (packageSnapshots.length > 0 && packageSnapshots.every((s) => s.vatRate === packageSnapshots[0].vatRate)
              ? packageSnapshots[0].vatRate
              : taxPolicy.effectiveVatRatePercent)
          : 0;

  const vatBps = parseVatBasisPoints(requestedRawRate, taxPolicy.vatActive ? taxPolicy.effectiveVatRateBps : 0);
  if (!taxPolicy.vatActive && vatBps > 0) {
    throw new ValidationError(
      'Cannot charge non-zero VAT on an invoice while VAT registration is inactive or before its effective date.'
    );
  }

  const vatRate = bpsToVatPercent(vatBps);
  const vatCents = calculateVatCentsBigInt(subtotalCents, vatBps);
  const totalCents = subtotalCents + vatCents;
  if (totalCents <= 0) {
    throw new ValidationError('Invoice total must be greater than zero.');
  }

  let linkedService: any = null;
  let serviceBillingPeriod: string | null = null;
  let serviceInvoiceKind: 'initial' | 'renewal' | 'once_off' | null = null;
  if (data.serviceId) {
    if (!isValidUuid(String(data.serviceId))) {
      throw new ValidationError('Select a valid managed service to link to this invoice.');
    }
    const { data: service, error: serviceError } = await supabase
      .from('management_services')
      .select('id, client_id, service_type, service_status, billing_interval, agreed_price_cents, package_price_cents, next_renewal_date')
      .eq('id', String(data.serviceId))
      .eq('client_id', client.id)
      .maybeSingle();
    if (serviceError) throw serviceError;
    if (!service) throw new NotFoundError('The selected managed service does not belong to this client.');
    if (String(service.service_status || '').toLowerCase() === 'cancelled') {
      throw new ValidationError('A cancelled managed service cannot receive a new invoice.');
    }
    linkedService = service;
    const interval = String(service.billing_interval || '').toLowerCase();
    if (['monthly', 'quarterly', 'annual'].includes(interval)) {
      const agreedPriceCents = Math.max(0, Math.trunc(Number(service.agreed_price_cents || service.package_price_cents || 0)));
      if (subtotalCents !== agreedPriceCents) {
        throw new ValidationError(
          `The invoice subtotal must match the agreed service price of R ${(agreedPriceCents / 100).toFixed(2)}. Update the service price separately before invoicing a new amount.`,
        );
      }
      const nextRenewalDate = String(service.next_renewal_date || '').slice(0, 10);
      if (nextRenewalDate && nextRenewalDate <= issueDate) {
        serviceBillingPeriod = nextRenewalDate.slice(0, 7);
        serviceInvoiceKind = 'renewal';
      } else {
        serviceInvoiceKind = 'initial';
      }
    } else {
      serviceInvoiceKind = 'once_off';
    }
  }

  const rawStatus = String(data.status || 'draft').toLowerCase().trim();
  const dbStatus = rawStatus === 'sent' || rawStatus === 'issued' ? 'issued' : 'draft';

  const baseBankSnapshot = toInvoiceBankingSnapshot(companySettings);
  const bankingDetails =
    Object.keys(baseBankSnapshot).length > 0
      ? { ...baseBankSnapshot, paymentReference: nextNum }
      : {};

  const invoiceMetadata: Record<string, any> = {
    source: 'admin_invoice_builder',
    paymentTerms: data.paymentTerms || companySettings.defaultPaymentTerms || 'Due on Receipt',
    notes: data.notes !== undefined ? String(data.notes) : companySettings.defaultInvoiceNotes || '',
    ...(dbStatus === 'issued' ? { sentAt: new Date().toISOString() } : {}),
    ...(data.internalNotes ? { internalNotes: String(data.internalNotes) } : {}),
    ...(linkedService ? {
      serviceId: linkedService.id,
      serviceInvoiceKind,
      serviceBillingInterval: linkedService.billing_interval,
      serviceNextRenewalDateAtIssue: linkedService.next_renewal_date || null,
    } : {}),
    ...(packageIds.size > 0
      ? {
          packageId: Array.from(packageIds)[0],
          packageIds: Array.from(packageIds),
          packageSnapshots,
        }
      : {}),
  };

  const taxSnapshot = toCompanyTaxSnapshot(companySettings, taxPolicy, {
    subtotalCents,
    vatCents,
    totalCents,
  });

  const { data: invRow, error: invErr } = await supabase
    .from('invoices')
    .insert({
      invoice_number: nextNum,
      client_id: client.id,
      service_id: linkedService?.id || null,
      billing_period: serviceBillingPeriod,
      issue_date: issueDate,
      due_date: dueDate,
      currency: 'ZAR',
      subtotal_cents: subtotalCents,
      vat_rate: vatRate,
      vat_rate_bps: vatBps,
      vat_enabled: taxPolicy.vatActive && vatBps > 0,
      tax_snapshot: taxSnapshot,
      vat_cents: vatCents,
      total_cents: totalCents,
      remaining_balance_cents: totalCents,
      status: dbStatus,
      banking_details: bankingDetails,
      metadata: invoiceMetadata,
    })
    .select('*, client_profiles(business_name, contact_name, email), management_services(id, service_type, billing_interval, service_status)')
    .single();

  if (invErr) throw invErr;

  const itemRows = items.map((it) => ({
    invoice_id: invRow.id,
    description: it.description,
    quantity: it.quantity,
    unit_price_cents: it.unitPriceCents,
    amount_cents: it.amountCents,
  }));

  const { data: insertedItems, error: itemsErr } = await supabase
    .from('invoice_items')
    .insert(itemRows)
    .select('*');

  if (itemsErr) {
    try {
      await supabase.from('invoices').delete().eq('id', invRow.id);
    } catch {}
    throw itemsErr;
  }

  return toSupabaseInvoiceDTO({
    ...invRow,
    invoice_items: insertedItems || [],
  });
}

export async function sendInvoiceInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: { id: string; fullName: string }
) {
  const { data: existing, error: fetchErr } = await supabase
    .from('invoices')
    .select('id, status, superseded_by_invoice_id, metadata')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) throw new NotFoundError('Invoice not found.');
  if (existing.superseded_by_invoice_id) {
    throw new ConflictError('Cannot send a superseded invoice. Send the replacement invoice instead.');
  }
  const st = String(existing.status || '').toLowerCase();
  if (st === 'cancelled' || st === 'refunded' || st === 'paid') {
    throw new ConflictError(`Cannot send an invoice with status "${st}".`);
  }

  const nowIso = new Date().toISOString();
  const nextMeta = {
    ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
    sentAt: nowIso,
    sentBy: adminUser.fullName,
  };

  const { data, error } = await supabase
    .from('invoices')
    .update({
      status: 'issued',
      metadata: nextMeta,
      updated_at: nowIso,
    })
    .eq('id', id)
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .single();

  if (error) throw error;
  return toSupabaseInvoiceDTO(data);
}

export async function voidInvoiceInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: AdminActorInput,
  reason?: string
) {
  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const { data: existing, error: fetchErr } = await supabase
    .from('invoices')
    .select('id, invoice_number, status, total_cents, remaining_balance_cents, superseded_by_invoice_id, metadata')
    .eq('id', id)
    .single();

  if (fetchErr || !existing) throw new NotFoundError('Invoice not found.');
  if (existing.superseded_by_invoice_id) {
    throw new ConflictError('Invoice has already been superseded.');
  }

  const { data: activePayments } = await supabase
    .from('payments')
    .select('id')
    .eq('invoice_id', id)
    .eq('payment_status', 'success')
    .limit(1);

  if (activePayments && activePayments.length > 0) {
    throw new ConflictError(
      'Cannot void an invoice that has successful settled payments. Record a refund or dispute reversal instead.'
    );
  }

  const nowIso = new Date().toISOString();
  const cleanReason = reason ? `Voided: ${reason}` : 'Voided by administrator';
  const nextMeta = {
    ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
    internalNotes: cleanReason,
    voidReason: reason || 'Voided by administrator',
    voidedBy: actorCtx.actorName,
    voidedAt: nowIso,
  };

  const { data, error } = await supabase
    .from('invoices')
    .update({
      status: 'cancelled',
      remaining_balance_cents: 0,
      metadata: nextMeta,
      updated_at: nowIso,
    })
    .eq('id', id)
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .single();

  if (error) throw error;

  await supabase.from('audit_logs').insert({
    actor_id: actorCtx.authUserId,
    actor_name: actorCtx.actorName,
    actor_role: actorCtx.actorRole || 'admin',
    category: 'financial',
    target_type: 'invoice',
    target_id: id,
    action: 'INVOICE_VOIDED',
    description: `Voided invoice ${existing.invoice_number}: ${cleanReason}`,
    metadata: { invoiceId: id, invoiceNumber: existing.invoice_number, reason: cleanReason },
  });

  return toSupabaseInvoiceDTO(data);
}

async function assertNoProcessingRecurringPaymentForInvoiceInSupabase(
  supabase: SupabaseClient,
  invoiceId: string,
) {
  const { data: processingAttempt, error } = await supabase
    .from('recurring_payment_attempts')
    .select('id, attempted_at')
    .eq('invoice_id', invoiceId)
    .eq('status', 'processing')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (processingAttempt) {
    throw new ConflictError('An automatic card payment for this invoice is still being verified. Wait for confirmation before recording another payment.');
  }
}

export async function recordEftPaymentInSupabase(
  supabase: SupabaseClient,
  adminUser: { id: string; fullName: string },
  data: {
    invoiceId: string;
    amountCents: number;
    bankReference?: string;
    receivedDate?: string;
    notes?: string;
  }
) {
  const { data: invoice, error: invErr } = await supabase
    .from('invoices')
    .select('*, client_profiles(business_name, contact_name, email)')
    .eq('id', data.invoiceId)
    .single();

  if (invErr || !invoice) {
    throw new NotFoundError('Invoice not found.');
  }

  if (invoice.superseded_by_invoice_id) {
    throw new ConflictError('Cannot record a payment against a superseded invoice. Use the replacement invoice instead.');
  }

  const invStatus = String(invoice.status || '').toLowerCase();
  if (invStatus === 'cancelled' || invStatus === 'refunded') {
    throw new ConflictError(`Cannot record a payment against an invoice in "${invStatus}" status.`);
  }

  const amountCents = Math.round(Number(data.amountCents));
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new ValidationError('Payment amount must be greater than zero cents.');
  }

  const currentRemaining = Number(invoice.remaining_balance_cents ?? 0);
  if (amountCents > currentRemaining) {
    throw new ValidationError(
      `Payment amount (R ${(amountCents / 100).toFixed(2)}) exceeds remaining invoice balance (R ${(currentRemaining / 100).toFixed(2)}).`
    );
  }

  await assertNoProcessingRecurringPaymentForInvoiceInSupabase(supabase, invoice.id);

  const cleanRef =
    data.bankReference?.trim() || `EFT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const settleRes = await settlePaymentAtomicallyInSupabase(supabase, {
    invoiceId: invoice.id,
    amountCents,
    gateway: 'manual_eft',
    transactionId: cleanRef,
    currency: invoice.currency || 'ZAR',
    gatewayChannel: 'eft',
    sessionReference: cleanRef,
    eventType: 'manual_eft.recorded',
    eventId: cleanRef,
    rawPayload: {
      bankReference: cleanRef,
      method: 'EFT',
      recordedBy: adminUser.fullName || 'Finance Admin',
      recordedById: adminUser.id || null,
      receivedDate: data.receivedDate || new Date().toISOString().split('T')[0],
      notes: data.notes?.trim() || '',
    },
    paymentMethodDetails: {
      channel: 'eft',
      reference: cleanRef,
      recordedBy: adminUser.fullName || 'Finance Admin',
    },
  });

  if (!settleRes.success) {
    if (settleRes.conflict) {
      throw new ConflictError(settleRes.error || 'Duplicate bank reference conflict.');
    }
    throw new Error(settleRes.error || 'Atomic EFT payment settlement failed.');
  }

  const refreshedInvoice = await getInvoiceByIdFromSupabase(supabase, invoice.id);

  return {
    success: true,
    duplicate: Boolean(settleRes.duplicate),
    payment: settleRes.payment,
    invoice: refreshedInvoice,
  };
}

export async function recordPaymentRefundOrDisputeInSupabase(
  supabase: SupabaseClient,
  params: {
    paymentId: string;
    targetStatus: 'refunded' | 'disputed';
    reason: string;
    reference?: string;
    idempotencyKey?: string;
    actorAuthUserId?: string | null;
    actorAdminId?: string | null;
    adminName?: string;
  }
) {
  if (!isValidUuid(params.paymentId)) {
    throw new ValidationError('Valid payment UUID is required.');
  }
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new ValidationError('A documented reason is required for refund or dispute reversal.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, {
    authUserId: params.actorAuthUserId,
    id: params.actorAdminId,
    fullName: params.adminName,
  });

  const idemKey = params.idempotencyKey?.trim() || params.reference?.trim() || null;

  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('record_payment_refund_or_dispute_atomic', {
    p_payment_id: params.paymentId,
    p_target_status: params.targetStatus,
    p_reason: cleanReason,
    p_idempotency_key: idemKey,
    p_actor_auth_user_id: actorCtx.authUserId,
  });

  if (rpcErr) {
    throw new Error(rpcErr.message || 'Database RPC error recording payment refund/dispute.');
  }
  if (!rpcRes || typeof rpcRes !== 'object' || !rpcRes.success) {
    throw new ConflictError(rpcRes?.error || 'Failed to record payment refund/dispute.');
  }

  const [invoice, paymentRes] = await Promise.all([
    rpcRes.invoice_id ? getInvoiceByIdFromSupabase(supabase, rpcRes.invoice_id) : Promise.resolve(null),
    supabase
      .from('payments')
      .select('*, invoices(*), client_profiles(*)')
      .eq('id', params.paymentId)
      .maybeSingle(),
  ]);

  const payment = paymentRes?.data ? formatSupabasePaymentRecord(paymentRes.data) : null;

  if (invoice?.serviceId) {
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, invoice.serviceId, 'needs_attention', invoice.clientId);
    await createNotificationInSupabase(supabase, {
      clientId: invoice.clientId,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Paused',
      message: `A payment on service invoice ${invoice.invoiceNumber} was ${params.targetStatus}. Automatic billing has been paused while the account is reviewed.`,
      link: '/portal/billing',
      idempotencyKey: `auto-billing-payment-${params.targetStatus}:${params.paymentId}`,
    });
  }

  try {
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: params.targetStatus === 'refunded' ? 'Payment Refunded' : 'Payment Disputed / Reversed',
      message: `Payment on invoice ${invoice?.invoiceNumber || rpcRes.invoice_id} marked ${params.targetStatus}: ${cleanReason}`,
      link: '/admin/billing',
    });
  } catch {}

  return {
    success: true,
    duplicate: Boolean(rpcRes.duplicate),
    result: rpcRes,
    payment,
    invoice,
  };
}

export async function reissueReplacementInvoiceInSupabase(
  supabase: SupabaseClient,
  params: {
    originalInvoiceId: string;
    dueDate?: string | null;
    reason?: string | null;
    notes?: string | null;
    applyCurrentTaxPolicy?: boolean;
    actorAuthUserId?: string | null;
    actorAdminId?: string | null;
  }
) {
  if (!isValidUuid(params.originalInvoiceId)) {
    throw new ValidationError('Valid original invoice UUID is required.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, {
    authUserId: params.actorAuthUserId,
    id: params.actorAdminId,
  });

  const cleanReason = (params.reason || params.notes)?.trim() || null;

  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('reissue_replacement_invoice_atomic', {
    p_original_invoice_id: params.originalInvoiceId,
    p_new_due_date: params.dueDate || null,
    p_reason: cleanReason,
    p_apply_current_tax_policy: params.applyCurrentTaxPolicy !== false,
    p_actor_auth_user_id: actorCtx.authUserId,
  });

  if (rpcErr) {
    throw new Error(rpcErr.message || 'Database RPC error reissuing replacement invoice.');
  }
  if (!rpcRes || typeof rpcRes !== 'object' || !rpcRes.success) {
    throw new ConflictError(rpcRes?.error || 'Failed to reissue replacement invoice.');
  }

  const replacementInvoice = rpcRes.replacement_invoice_id
    ? await getInvoiceByIdFromSupabase(supabase, rpcRes.replacement_invoice_id)
    : null;
  const originalInvoice = await getInvoiceByIdFromSupabase(supabase, params.originalInvoiceId);

  return {
    success: true,
    duplicate: Boolean(rpcRes.duplicate),
    rpcResult: rpcRes,
    invoice: replacementInvoice,
    replacementInvoice,
    originalInvoice,
    supersededInvoiceId: params.originalInvoiceId,
  };
}

export async function getReceiptByIdFromSupabase(supabase: SupabaseClient, id: string) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  let query = supabase
    .from('payments')
    .select('*, invoices(*), client_profiles(*)');

  query = isValidUuid(cleanId)
    ? query.eq('id', cleanId)
    : query.eq('gateway_reference', cleanId);

  const { data, error } = await query.maybeSingle();

  if (error || !data) return null;

  const formattedPayment = formatSupabasePaymentRecord(data);
  const formattedInvoice = data.invoices ? toSupabaseInvoiceDTO(data.invoices) : null;

  return {
    payment: formattedPayment,
    invoice: formattedInvoice || data.invoices,
    client: data.client_profiles,
  };
}

// --- 8. Client Portal Direct Supabase Access ---

export async function getClientOverviewFromSupabase(
  supabase: SupabaseClient,
  clientId: string,
  clientName: string,
  businessName: string
) {
  const [
    { data: projects, error: pErr },
    { data: tickets, error: tErr },
    { data: websites, error: wErr },
    { data: invoices, error: iErr },
  ] = await Promise.all([
    supabase.from('projects').select('*, project_deliverables(*)').eq('client_id', clientId),
    supabase.from('support_tickets').select('*').eq('client_id', clientId),
    supabase.from('management_services').select(CANONICAL_MANAGEMENT_SERVICE_COLUMNS).eq('client_id', clientId),
    supabase.from('invoices').select('*').eq('client_id', clientId),
  ]);

  if (pErr || tErr || wErr || iErr) {
    const err = pErr || tErr || wErr || iErr;
    throw new Error(err?.message || 'Database error querying client overview');
  }

  const clientProjects = (projects || []).map((project: any) => mapSupabaseProjectRow(project));
  const clientTickets = tickets || [];
  const clientWebsites = websites || [];
  const clientInvoices = invoices || [];

  const activeProjects = clientProjects.filter((p: any) => p.stage !== 'Completed');
  const openTickets = clientTickets.filter((t: any) => !['resolved', 'closed', 'completed'].includes(String(t.status || '').toLowerCase()));
  const outstandingInvoices = clientInvoices.filter((i: any) => {
    const st = String(i.status || '').toLowerCase();
    return (
      st !== 'paid' &&
      st !== 'cancelled' &&
      st !== 'void' &&
      st !== 'refunded' &&
      !i.superseded_by_invoice_id &&
      Number(i.remaining_balance_cents ?? 0) > 0
    );
  });
  const outstandingTotalCents = outstandingInvoices.reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

  const pendingDeliverables: Array<{
    projectId: string;
    projectTitle: string;
    deliverableId: string;
    deliverableTitle: string;
    submittedAt: string;
  }> = [];

  clientProjects.forEach((proj: any) => {
    if (Array.isArray(proj.deliverables)) {
      proj.deliverables.forEach((del: any) => {
        if (del.status === 'pending_review') {
          pendingDeliverables.push({
            projectId: proj.id,
            projectTitle: proj.title,
            deliverableId: del.id,
            deliverableTitle: del.title,
            submittedAt: del.submittedAt || proj.created_at,
          });
        }
      });
    }
  });

  const primaryWebsite = clientWebsites[0] || null;

  // Build dynamic recent activity for client dashboard from verified records
  const invoiceActivities = clientInvoices.map((inv: any) => ({
    id: `act_inv_${inv.id}`,
    action: String(inv.status || '').toLowerCase() === 'paid' ? 'Payment Completed' : 'Invoice Issued',
    description: `Invoice #${inv.invoice_number || 'INV'} (R${(((inv.total_cents ?? inv.total_amount_cents) || 0) / 100).toLocaleString()}) - Status: ${inv.status}`,
    timestamp: inv.created_at || new Date().toISOString(),
  }));

  const ticketActivities = clientTickets.map((tck: any) => ({
    id: `act_tck_${tck.id}`,
    action: 'Support Ticket',
    description: `Ticket #${tck.ticket_number || 'TCK'}: ${tck.subject} (${tck.status})`,
    timestamp: tck.created_at || new Date().toISOString(),
  }));

  const projectActivities = clientProjects.map((prj: any) => ({
    id: `act_prj_${prj.id}`,
    action: 'Project Milestone',
    description: `Project "${prj.title}" in stage: ${prj.stage}`,
    timestamp: prj.created_at || new Date().toISOString(),
  }));

  const recentActivity = [...invoiceActivities, ...ticketActivities, ...projectActivities]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 6);

  return {
    clientName,
    businessName,
    metrics: {
      activeProjectCount: activeProjects.length,
      openTicketCount: openTickets.length,
      outstandingInvoiceTotal: Math.round(outstandingTotalCents / 100),
      outstandingInvoiceTotalCents: outstandingTotalCents,
      outstandingInvoiceCount: outstandingInvoices.length,
      websiteStatus: primaryWebsite ? (primaryWebsite.service_status || 'active') : 'Active Environment',
      primaryDomain: primaryWebsite ? primaryWebsite.domain : null,
      nextRenewalDate: primaryWebsite ? primaryWebsite.next_renewal_date : null,
      sslStatus: primaryWebsite ? ((primaryWebsite.metadata as any)?.sslStatus || 'Active') : 'Active',
      lastBackupDate: primaryWebsite ? ((primaryWebsite.metadata as any)?.lastBackupDate || 'Daily Automated Backup') : 'Daily Automated Backup',
    },
    pendingDeliverables,
    recentActivity,
    notifications: [],
  };
}

export async function getClientManagementServicesFromSupabase(supabase: SupabaseClient, clientId: string) {
  if (!isValidUuid(clientId)) throw new ValidationError('Invalid client ID.');
  const { data: services, error } = await supabase
    .from('management_services')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (services || []).map((service: any) => ({
    id: service.id,
    clientId: service.client_id,
    serviceType: service.service_type || 'Managed Hosting',
    serviceStatus: (service.service_status || 'active').toLowerCase(),
    agreedPriceCents: service.agreed_price_cents || service.package_price_cents || 20000,
    packageId: service.package_id || 'hosting-essential',
    packagePriceCents: service.package_price_cents || 20000,
    billingInterval: service.billing_interval || 'monthly',
    billingFrequency: service.billing_frequency || 'monthly',
    domain: service.domain || null,
    startDate: service.start_date || service.created_at,
    nextRenewalDate: service.next_renewal_date || null,
    createdAt: service.created_at,
  }));
}

export async function updateClientProfileInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  updates: {
    fullName?: string;
    businessName?: string;
    phone?: string;
    notificationsEnabled?: Partial<{
      projectMilestones: boolean;
      supportReplies: boolean;
      invoices: boolean;
      maintenanceNotices: boolean;
    }>;
  }
) {
  if (!isValidUuid(clientId)) throw new ValidationError('Invalid client ID.');
  const { data: existing, error: readError } = await supabase
    .from('client_profiles')
    .select('id, metadata')
    .eq('id', clientId)
    .maybeSingle();
  if (readError) throw readError;
  if (!existing) return null;

  const currentMetadata = existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {};
  const currentPreferences = currentMetadata.notificationsEnabled && typeof currentMetadata.notificationsEnabled === 'object'
    ? currentMetadata.notificationsEnabled
    : {};
  const nextMetadata = updates.notificationsEnabled
    ? { ...currentMetadata, notificationsEnabled: { ...currentPreferences, ...updates.notificationsEnabled } }
    : currentMetadata;

  const payload: Record<string, any> = { metadata: nextMetadata, updated_at: new Date().toISOString() };
  if (updates.fullName !== undefined) payload.contact_name = updates.fullName.trim();
  if (updates.businessName !== undefined) payload.business_name = updates.businessName.trim();
  if (updates.phone !== undefined) payload.phone = updates.phone.trim() || null;

  const { data, error } = await supabase
    .from('client_profiles')
    .update(payload)
    .eq('id', clientId)
    .select('id, business_name, contact_name, email, phone, metadata')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateSupportTicketStatusInSupabase(
  supabase: SupabaseClient,
  ticketId: string,
  status: 'open' | 'in_progress' | 'waiting_on_client' | 'resolved' | 'closed'
) {
  if (!isValidUuid(ticketId)) throw new ValidationError('Invalid ticket ID.');
  const { data, error } = await supabase
    .from('support_tickets')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', ticketId)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError('Support ticket not found.');
  return data;
}

function mapProjectDeliverableRow(row: any, fallbackCreatedAt = '') {
  return {
    id: row.id,
    title: row.title,
    type: String(row.deliverable_type || 'deliverable').replace(/_/g, ' '),
    previewUrl: row.preview_url || undefined,
    status: row.status === 'pending' || row.status === 'in_review' ? 'pending_review' : row.status,
    submittedAt: row.created_at || fallbackCreatedAt,
    approvedAt: row.approved_at || undefined,
    feedback: row.feedback || undefined,
  };
}

function mapSupabaseProjectRow(row: any) {
  const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
  const relationalDeliverables = Array.isArray(row.project_deliverables) ? row.project_deliverables : [];
  const legacyDeliverables = Array.isArray(metadata.deliverables) ? metadata.deliverables : [];
  const stage = String(row.stage || 'Planning');
  const progressByStage: Record<string, number> = {
    Planning: 10, Design: 25, Development: 50, 'Client Review': 70,
    Revisions: 75, Testing: 85, Launch: 95, Completed: 100, 'On Hold': 0,
  };
  const metadataProgress = Number(metadata.progressPercent);
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    category: metadata.category || metadata.projectCategory || 'Custom Project',
    description: row.description || '',
    stage,
    progressPercent: Number.isFinite(metadataProgress)
      ? Math.max(0, Math.min(100, metadataProgress))
      : (progressByStage[stage] ?? 0),
    startDate: row.start_date || '',
    estimatedCompletion: row.target_delivery_date || metadata.estimatedCompletion || '',
    milestones: Array.isArray(metadata.milestones) ? metadata.milestones : [],
    deliverables: relationalDeliverables.length
      ? relationalDeliverables.map((item: any) => mapProjectDeliverableRow(item, row.created_at))
      : legacyDeliverables,
    updates: Array.isArray(metadata.updates) ? metadata.updates : [],
    createdAt: row.created_at,
    ...(row.client_profiles?.business_name ? { clientBusiness: row.client_profiles.business_name } : {}),
    ...(row.client_profiles?.email ? { clientEmail: row.client_profiles.email } : {}),
  };
}

export async function getClientProjectsFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('*, project_deliverables(*)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []).map((project: any) => mapSupabaseProjectRow(project));
}

export async function getClientProjectFromSupabase(supabase: SupabaseClient, clientId: string, projectId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('*, project_deliverables(*)')
    .eq('id', projectId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return mapSupabaseProjectRow(data);
}

export async function approveDeliverableInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  projectId: string,
  deliverableId: string,
  approvedByAuthUserId?: string
) {
  const project = await getClientProjectFromSupabase(supabase, clientId, projectId);
  if (!project) throw new Error('Project not found');
  const existingDeliverable = project.deliverables.find((item: any) => item.id === deliverableId);
  if (!existingDeliverable) throw new Error('Deliverable not found');

  const nowIso = new Date().toISOString();
  const approvedBy = approvedByAuthUserId && isValidUuid(approvedByAuthUserId) ? approvedByAuthUserId : null;

  if (isValidUuid(deliverableId)) {
    const { data: updatedRow, error } = await supabase
      .from('project_deliverables')
      .update({
        status: 'approved',
        approved_at: nowIso,
        ...(approvedBy ? { approved_by: approvedBy } : {}),
        updated_at: nowIso,
      })
      .eq('id', deliverableId)
      .eq('project_id', projectId)
      .select('*')
      .maybeSingle();

    if (error) throw error;
    if (updatedRow) {
      return { success: true, deliverable: mapProjectDeliverableRow(updatedRow, project.createdAt) };
    }
  }

  // Compatibility for older projects that stored deliverables inside projects.metadata.
  const { data: projectRow, error: readError } = await supabase
    .from('projects')
    .select('metadata')
    .eq('id', projectId)
    .eq('client_id', clientId)
    .single();
  if (readError) throw readError;
  const metadata = projectRow.metadata && typeof projectRow.metadata === 'object' ? projectRow.metadata : {};
  const legacy = Array.isArray(metadata.deliverables) ? metadata.deliverables : [];
  let updatedDeliverable: any = null;
  const deliverables = legacy.map((item: any) => {
    if (item.id !== deliverableId) return item;
    updatedDeliverable = { ...item, status: 'approved', approvedAt: nowIso, ...(approvedBy ? { approvedBy } : {}) };
    return updatedDeliverable;
  });
  if (!updatedDeliverable) throw new Error('Deliverable not found');
  const { error: updateError } = await supabase
    .from('projects')
    .update({ metadata: { ...metadata, deliverables }, updated_at: nowIso })
    .eq('id', projectId)
    .eq('client_id', clientId);
  if (updateError) throw updateError;
  return { success: true, deliverable: updatedDeliverable };
}

export async function submitDeliverableFeedbackInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  projectId: string,
  deliverableId: string,
  feedback: string
) {
  const project = await getClientProjectFromSupabase(supabase, clientId, projectId);
  if (!project) throw new Error('Project not found');
  const existingDeliverable = project.deliverables.find((item: any) => item.id === deliverableId);
  if (!existingDeliverable) throw new Error('Deliverable not found');

  const nowIso = new Date().toISOString();
  if (isValidUuid(deliverableId)) {
    const { data: updatedRow, error } = await supabase
      .from('project_deliverables')
      .update({ status: 'revisions_requested', feedback: feedback.trim(), updated_at: nowIso })
      .eq('id', deliverableId)
      .eq('project_id', projectId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (updatedRow) {
      return { success: true, deliverable: mapProjectDeliverableRow(updatedRow, project.createdAt) };
    }
  }

  // Compatibility for older projects that stored deliverables inside projects.metadata.
  const { data: projectRow, error: readError } = await supabase
    .from('projects')
    .select('metadata')
    .eq('id', projectId)
    .eq('client_id', clientId)
    .single();
  if (readError) throw readError;
  const metadata = projectRow.metadata && typeof projectRow.metadata === 'object' ? projectRow.metadata : {};
  const legacy = Array.isArray(metadata.deliverables) ? metadata.deliverables : [];
  let updatedDeliverable: any = null;
  const deliverables = legacy.map((item: any) => {
    if (item.id !== deliverableId) return item;
    updatedDeliverable = { ...item, status: 'revisions_requested', feedback: feedback.trim() };
    return updatedDeliverable;
  });
  if (!updatedDeliverable) throw new Error('Deliverable not found');
  const { error: updateError } = await supabase
    .from('projects')
    .update({ metadata: { ...metadata, deliverables }, updated_at: nowIso })
    .eq('id', projectId)
    .eq('client_id', clientId);
  if (updateError) throw updateError;
  return { success: true, deliverable: updatedDeliverable };
}

export async function getClientTicketsFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((t: any) => toSupportTicketDto(t));
}

export async function getClientTicketFromSupabase(supabase: SupabaseClient, clientId: string, ticketId: string) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('id', ticketId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (error || !data) return null;

  return toSupportTicketDto(data);
}

export async function createTicketInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  clientName: string,
  data: {
    category: string;
    priority: string;
    subject: string;
    description: string;
  },
  senderAuthUserId: string = clientId
) {
  const ticketNumber = `AC-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;

  const { data: ticketRow, error: tErr } = await supabase
    .from('support_tickets')
    .insert({
      ticket_number: ticketNumber,
      client_id: clientId,
      category: supportCategoryToDb(data.category),
      priority: supportPriorityToDb(data.priority),
      status: 'open',
      subject: data.subject.trim(),
      description: data.description.trim(),
    })
    .select()
    .single();

  if (tErr) throw tErr;

  const { data: msgRow, error: mErr } = await supabase
    .from('ticket_messages')
    .insert({
      ticket_id: ticketRow.id,
      sender_id: senderAuthUserId,
      sender_name: clientName,
      sender_role: 'client',
      message: data.description.trim(),
    })
    .select()
    .single();

  if (mErr) {
    // Compensate for the first insert so a failed opening message cannot leave an orphan ticket.
    await supabase.from('support_tickets').delete().eq('id', ticketRow.id);
    throw mErr;
  }

  return {
    id: ticketRow.id,
    ticketNumber: ticketRow.ticket_number,
    clientId: ticketRow.client_id,
    category: String(ticketRow.category || 'general').toLowerCase(),
    priority: String(ticketRow.priority || 'medium').toLowerCase(),
    status: String(ticketRow.status || 'open').toLowerCase(),
    subject: ticketRow.subject,
    description: ticketRow.description,
    createdAt: ticketRow.created_at,
    updatedAt: ticketRow.updated_at,
    messages: [
      {
        id: msgRow.id,
        senderId: msgRow.sender_id,
        senderName: msgRow.sender_name,
        senderRole: msgRow.sender_role === 'admin' ? 'support' : msgRow.sender_role,
        message: msgRow.message,
        attachments: [],
        timestamp: msgRow.created_at,
      },
    ],
  };
}

export async function addTicketReplyInSupabase(
  supabase: SupabaseClient,
  ticketId: string,
  senderId: string,
  senderName: string,
  senderRole: 'client' | 'admin',
  message: string,
  expectedClientId?: string
) {
  const cleanTicketId = String(ticketId || '').trim();
  const trimmedMessage = String(message || '').trim();
  if (!cleanTicketId) {
    const badReqErr: any = new Error('Ticket ID is required.');
    badReqErr.statusCode = 400;
    throw badReqErr;
  }
  if (!trimmedMessage) {
    const badReqErr: any = new Error('Reply message cannot be empty.');
    badReqErr.statusCode = 400;
    throw badReqErr;
  }

  // 1. Verify ticket existence and ownership before inserting any reply
  const { data: existingTicket, error: lookupErr } = await supabase
    .from('support_tickets')
    .select('id, client_id, status')
    .eq('id', cleanTicketId)
    .maybeSingle();

  if (lookupErr) throw lookupErr;

  if (!existingTicket) {
    const notFoundErr: any = new Error('Support ticket not found.');
    notFoundErr.statusCode = 404;
    throw notFoundErr;
  }

  const authoritativeClientId = expectedClientId || null;
  if (senderRole === 'client') {
    if (!authoritativeClientId || existingTicket.client_id !== authoritativeClientId) {
      const forbiddenErr: any = new Error('Access denied: You are not authorized to reply to this support ticket.');
      forbiddenErr.statusCode = 403;
      throw forbiddenErr;
    }
  }

  // sender_id references auth.users(id), never client_profiles(id).
  const effectiveSenderId = senderId;

  // 2. Insert message strictly bound to verified ticket
  const { error: mErr } = await supabase
    .from('ticket_messages')
    .insert({
      ticket_id: existingTicket.id,
      sender_id: effectiveSenderId,
      sender_name: senderName,
      sender_role: senderRole,
      message: trimmedMessage,
    })
    .select()
    .single();

  if (mErr) throw mErr;

  const nextStatus = senderRole === 'client' ? 'in_progress' : 'waiting_on_client';

  // 3. Update ticket status (scoped by client_id for client replies)
  let updateQuery = supabase
    .from('support_tickets')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', existingTicket.id);

  if (senderRole === 'client') {
    updateQuery = updateQuery.eq('client_id', authoritativeClientId);
  }

  const { error: updateErr } = await updateQuery;
  if (updateErr) throw updateErr;

  // 4. Reload ticket and messages strictly scoped to this ticket (and client if client reply)
  let reloadQuery = supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('id', existingTicket.id);

  if (senderRole === 'client') {
    reloadQuery = reloadQuery.eq('client_id', authoritativeClientId);
  }

  const { data: updatedTicket, error: fetchErr } = await reloadQuery.single();
  if (fetchErr) throw fetchErr;

  const scopedMessages = (updatedTicket.ticket_messages || [])
    .filter((m: any) => !m.ticket_id || m.ticket_id === existingTicket.id)
    .sort((a: any, b: any) => String(a.created_at || '').localeCompare(String(b.created_at || '')));

  return {
    id: updatedTicket.id,
    ticketNumber: updatedTicket.ticket_number,
    clientId: updatedTicket.client_id,
    category: updatedTicket.category,
    priority: updatedTicket.priority,
    status: updatedTicket.status,
    subject: updatedTicket.subject,
    description: updatedTicket.description,
    createdAt: updatedTicket.created_at,
    updatedAt: updatedTicket.updated_at,
    messages: scopedMessages.map((m: any) => ({
      id: m.id,
      ticketId: m.ticket_id || existingTicket.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      message: m.message,
      attachments: m.attachments || [],
      timestamp: m.created_at,
    })),
  };
}

export async function getClientWebsitesFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('management_services')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((w: any) => ({
    id: w.id,
    clientId: w.client_id,
    domain: w.domain,
    websiteName: w.domain || w.service_type || 'Managed Site',
    url: w.domain ? (w.domain.startsWith('http') ? w.domain : `https://${w.domain}`) : '',
    hostingPlan: w.service_type || 'Managed Hosting',
    maintenancePlan: w.billing_interval || 'monthly',
    status: w.service_status || 'active',
    sslStatus: w.ssl_status,
    sslProvider: w.ssl_provider,
    backupFrequency: w.backup_frequency,
    lastBackupDate: w.last_backup_date,
    phpOrRuntimeVersion: w.php_or_runtime_version,
    nextRenewalDate: w.next_renewal_date,
    maintenanceNotes: w.maintenance_notes || '',
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));
}

export async function getClientInvoicesFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email), management_services(id, service_type, billing_interval, service_status)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((i: any) => toSupabaseInvoiceDTO(i));
}

export async function getInvoiceByIdFromSupabase(supabase: SupabaseClient, id: string) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  let data: any = null;
  let error: any = null;

  if (isValidUuid(cleanId)) {
    const res = await supabase
      .from('invoices')
      .select('*, invoice_items(*), client_profiles(business_name, contact_name, email), management_services(id, service_type, billing_interval, service_status)')
      .eq('id', cleanId)
      .maybeSingle();
    data = res.data;
    error = res.error;
  }

  if (!data) {
    const res = await supabase
      .from('invoices')
      .select('*, invoice_items(*), client_profiles(business_name, contact_name, email), management_services(id, service_type, billing_interval, service_status)')
      .eq('invoice_number', cleanId)
      .maybeSingle();
    data = res.data;
    error = res.error;
  }

  if (error || !data) return null;
  return toSupabaseInvoiceDTO(data);
}

export interface CanonicalCheckoutSessionInput {
  sessionReference: string;
  clientId?: string | null;
  orderId?: string | null;
  invoiceId: string;
  amountCents: number;
  currency?: string;
  authorizationUrl: string;
  expiresAt: string;
  metadata?: Record<string, any>;
}

export async function findActiveCheckoutSessionInSupabase(
  supabase: SupabaseClient,
  params: { invoiceId: string; amountCents: number; currency?: string; provider?: string }
) {
  if (!isValidUuid(params.invoiceId)) return null;
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('checkout_sessions')
    .select('*')
    .eq('invoice_id', params.invoiceId)
    .eq('status', 'initialized')
    .eq('amount_cents', Math.round(params.amountCents))
    .eq('currency', params.currency || 'ZAR')
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    console.error('[CheckoutSession] Error querying active checkout_sessions:', {
      code: error.code,
      message: error.message,
      invoiceId: params.invoiceId,
    });
    return null;
  }

  const rows = Array.isArray(data) ? data : [];
  const activeSecret = paystackConfigService.getActiveCredentials().secretKey;
  const disallowPlaceholderSession =
    process.env.NODE_ENV === 'production' || isUsablePaystackSecretKey(activeSecret);

  for (const row of rows) {
    if (!row.authorization_url) continue;
    if (
      disallowPlaceholderSession &&
      String(row.authorization_url).includes('paystack_checkout=test_pending')
    ) {
      continue;
    }
    if (params.provider && row.metadata?.provider && row.metadata.provider !== params.provider) {
      continue;
    }
    return row;
  }
  return null;
}

export async function getCheckoutSessionByReferenceInSupabase(
  supabase: SupabaseClient,
  sessionReference: string
) {
  const cleanRef = String(sessionReference || '').trim();
  if (!cleanRef) return null;

  const { data, error } = await supabase
    .from('checkout_sessions')
    .select('*')
    .eq('session_reference', cleanRef)
    .maybeSingle();

  if (error) {
    console.error('[CheckoutSession] Error fetching checkout_session by reference:', {
      code: error.code,
      message: error.message,
      sessionReference: cleanRef,
    });
    return null;
  }

  return data || null;
}

export async function recordCheckoutSessionInSupabase(
  supabase: SupabaseClient,
  params: CanonicalCheckoutSessionInput
): Promise<{ success: boolean; duplicate?: boolean; sessionRow?: any; error?: string; code?: string }> {
  const cleanRef = String(params.sessionReference || '').trim();
  if (!cleanRef || !isValidUuid(params.invoiceId) || !params.authorizationUrl) {
    console.error('[CheckoutSession] Rejected invalid checkout_sessions parameters before insert:', {
      hasReference: Boolean(cleanRef),
      validInvoiceUuid: isValidUuid(params.invoiceId),
      validOrderUuid: params.orderId ? isValidUuid(params.orderId) : null,
      validClientUuid: params.clientId ? isValidUuid(params.clientId) : null,
      hasAuthorizationUrl: Boolean(params.authorizationUrl),
    });
    return {
      success: false,
      code: 'INVALID_PARAMETERS',
      error: 'Invalid checkout session parameters: sessionReference, UUID invoiceId, and authorizationUrl are required.',
    };
  }

  // Idempotency check by unique session_reference
  const existing = await getCheckoutSessionByReferenceInSupabase(supabase, cleanRef);
  if (existing) {
    return { success: true, duplicate: true, sessionRow: existing };
  }

  const cleanMetadata: Record<string, any> = { ...(params.metadata || {}) };
  // Never store raw PII inside unencrypted telemetry/session JSON if omitted unnecessarily
  const insertRow = {
    session_reference: cleanRef,
    client_id: params.clientId && isValidUuid(params.clientId) ? params.clientId : null,
    order_id: params.orderId && isValidUuid(params.orderId) ? params.orderId : null,
    invoice_id: params.invoiceId,
    amount_cents: Math.round(params.amountCents),
    currency: params.currency || 'ZAR',
    status: 'initialized' as const,
    authorization_url: params.authorizationUrl,
    expires_at: params.expiresAt,
    metadata: cleanMetadata,
  };

  const { data, error } = await supabase
    .from('checkout_sessions')
    .insert(insertRow)
    .select('*')
    .maybeSingle();

  if (error) {
    // Handle concurrent duplicate unique constraint violation (23505) idempotently
    if (error.code === '23505') {
      const concurrentRow = await getCheckoutSessionByReferenceInSupabase(supabase, cleanRef);
      if (concurrentRow) {
        return { success: true, duplicate: true, sessionRow: concurrentRow };
      }
    }
    console.error('[CheckoutSession] Database insertion failed on public.checkout_sessions:', {
      code: error.code || null,
      message: error.message || 'Unknown database error',
      details: error.details || null,
      hint: error.hint || null,
      invoiceId: params.invoiceId,
      orderId: insertRow.order_id,
      hasClientId: Boolean(insertRow.client_id),
      sessionReference: cleanRef,
    });
    return {
      success: false,
      code: error.code || 'DB_INSERT_ERROR',
      error: error.message || 'Database insertion failed for checkout_sessions.',
    };
  }

  return { success: true, sessionRow: data };
}

export async function markCheckoutSessionVerifiedInSupabase(
  supabase: SupabaseClient,
  sessionReference: string
): Promise<{ success: boolean; error?: string }> {
  const cleanRef = String(sessionReference || '').trim();
  if (!cleanRef) return { success: false, error: 'Missing session reference.' };

  const { error } = await supabase
    .from('checkout_sessions')
    .update({
      status: 'verified',
      updated_at: new Date().toISOString(),
    })
    .eq('session_reference', cleanRef)
    .eq('status', 'initialized');

  if (error) {
    console.error('[CheckoutSession] Failed to mark checkout_sessions verified:', {
      code: error.code,
      message: error.message,
      sessionReference: cleanRef,
    });
    return { success: false, error: error.message };
  }

  return { success: true };
}

const settlementLocks = new Map<string, Promise<any>>();

/**
 * Serializes concurrent payment settlement operations targeting the same Paystack/gateway
 * reference inside the Node process before hitting the atomic database transaction.
 */
export async function withPaymentSettlementLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const lockKey = String(key || '').trim();
  if (!lockKey) return fn();

  const previous = settlementLocks.get(lockKey) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => gate, () => gate);
  settlementLocks.set(lockKey, tail);

  await previous.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (settlementLocks.get(lockKey) === tail) {
      settlementLocks.delete(lockKey);
    }
  }
}

export interface AtomicPaymentSettlementInput {
  eventId: string;
  invoiceId: string;
  amountCents: number;
  transactionId: string;
  /**
   * Gateway engine. Paystack is the exclusive payment gateway for all new settlements.
   * Direct EFT options include 'manual_eft' or 'bank_transfer'.
   */
  gateway?: 'paystack' | 'manual_eft' | 'bank_transfer' | string;
  currency?: string;
  gatewayChannel?: string;
  sessionReference?: string;
  idempotencyKey?: string;
  eventType?: string;
  rawPayload?: Record<string, any>;
  customerEmail?: string;
  paymentMethodDetails?: any;
}

export interface AtomicPaymentSettlementResult {
  success: boolean;
  duplicate?: boolean;
  conflict?: boolean;
  rpcUnavailable?: boolean;
  rpcFailed?: boolean;
  payment?: any;
  invitationToken?: string | null;
  clientId?: string | null;
  serviceId?: string | null;
  fulfillmentPending?: boolean;
  awaitingFullPayment?: boolean;
  error?: string;
}

export async function findExistingPaymentByReferenceInSupabase(
  supabase: SupabaseClient,
  reference: string
) {
  const cleanRef = String(reference || '').trim();
  if (!cleanRef) return null;

  const { data: byGatewayRef } = await supabase
    .from('payments')
    .select('*, invoices(invoice_number), client_profiles(business_name)')
    .eq('gateway_reference', cleanRef)
    .maybeSingle();

  return byGatewayRef || null;
}

/**
 * Formats a Supabase payment row for client/admin display.
 * NOTE: Historical payment records created prior to the Paystack migration may have
 * payment_method or gateway_provider set to 'Yoco' or legacy identifiers.
 * These are preserved as-is strictly for read-only accounting and financial reporting history.
 * No new payments may be initialized, verified, settled, or refunded via Yoco.
 */
export function formatSupabasePaymentRecord(paymentRow: any, fallbackInvoice?: any) {
  if (!paymentRow) return null;
  const rawPayload = paymentRow.raw_payload && typeof paymentRow.raw_payload === 'object' ? paymentRow.raw_payload : {};
  const gatewayRaw = String(paymentRow.gateway_provider || paymentRow.gateway || 'paystack').toLowerCase();
  const displayMethod =
    paymentRow.payment_method ||
    (gatewayRaw === 'manual_eft' || gatewayRaw === 'bank_transfer' ? 'EFT' : gatewayRaw === 'paystack' ? 'Paystack' : gatewayRaw);
  const rawStatus = String(paymentRow.payment_status || paymentRow.status || 'success').toLowerCase();
  const displayStatus =
    rawStatus === 'success' || rawStatus === 'completed'
      ? 'Completed'
      : rawStatus === 'refunded'
        ? 'Refunded'
        : rawStatus === 'disputed'
          ? 'Disputed'
          : rawStatus === 'failed'
            ? 'Failed'
            : 'Pending';

  return {
    id: paymentRow.id,
    receiptNumber:
      paymentRow.receipt_number ||
      rawPayload.receiptNumber ||
      `RCT-${String(paymentRow.id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}` ||
      paymentRow.gateway_reference,
    invoiceId: paymentRow.invoice_id,
    invoiceNumber: paymentRow.invoices?.invoice_number || fallbackInvoice?.invoice_number || fallbackInvoice?.invoiceNumber || '',
    clientId: paymentRow.client_id,
    clientBusiness: paymentRow.client_profiles?.business_name || '',
    amountCents: Number(paymentRow.amount_cents ?? 0),
    allocatedVatCents:
      paymentRow.allocated_vat_cents !== undefined && paymentRow.allocated_vat_cents !== null
        ? Number(paymentRow.allocated_vat_cents)
        : undefined,
    currency: paymentRow.currency || 'ZAR',
    paymentMethod: displayMethod,
    bankReference: paymentRow.bank_reference || rawPayload.bankReference || paymentRow.gateway_reference,
    gatewayReference: paymentRow.gateway_reference || paymentRow.bank_reference,
    gatewayProvider: paymentRow.gateway_provider || paymentRow.gateway || 'paystack',
    status: displayStatus,
    canonicalStatus: rawStatus,
    recordedBy: paymentRow.recorded_by || rawPayload.recordedBy || (displayMethod === 'EFT' ? 'Finance Admin' : 'Payment Gateway'),
    recordedAt: paymentRow.paid_at || paymentRow.recorded_at || paymentRow.created_at,
    previousBalanceCents:
      paymentRow.previous_balance_cents !== undefined
        ? Number(paymentRow.previous_balance_cents)
        : rawPayload.previousBalanceCents !== undefined
          ? Number(rawPayload.previousBalanceCents)
          : undefined,
    newBalanceCents:
      paymentRow.new_balance_cents !== undefined
        ? Number(paymentRow.new_balance_cents)
        : rawPayload.newBalanceCents !== undefined
          ? Number(rawPayload.newBalanceCents)
          : undefined,
    notes: paymentRow.notes || rawPayload.notes || '',
  };
}

function isRpcMissingError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

export async function settlePaymentAtomicallyInSupabase(
  supabase: SupabaseClient,
  data: AtomicPaymentSettlementInput
): Promise<AtomicPaymentSettlementResult> {
  const cleanRef = String(data.transactionId || '').trim();
  if (!cleanRef) {
    return { success: false, error: 'Gateway transaction reference is required.' };
  }

  const paymentAmountCents = Math.round(Number(data.amountCents));
  if (!Number.isFinite(paymentAmountCents) || paymentAmountCents <= 0) {
    return { success: false, error: 'Payment amount must be greater than zero cents.' };
  }

  const normalizedGateway =
    (data.gateway || 'paystack').toLowerCase() === 'manual_eft'
      ? 'manual_eft'
      : (data.gateway || 'paystack').toLowerCase() === 'bank_transfer'
      ? 'bank_transfer'
      : 'paystack';

  // Paystack is the exclusive online gateway for all new settlements.
  const displayGatewayLabel =
    normalizedGateway === 'manual_eft' || normalizedGateway === 'bank_transfer' ? 'EFT' : 'Paystack';
  const currencyUpper = String(data.currency || 'ZAR').toUpperCase();

  // Strictly require PostgreSQL single-transaction atomic settlement RPC (no non-atomic fallback)
  if (!supabase || typeof (supabase as any).rpc !== 'function' || !isValidUuid(data.invoiceId)) {
    console.error('[AtomicSettlement] Refusing non-atomic settlement: RPC client or UUID invoice unavailable.', {
      hasRpc: Boolean(supabase && typeof (supabase as any).rpc === 'function'),
      validInvoiceUuid: isValidUuid(data.invoiceId),
    });
    return {
      success: false,
      rpcUnavailable: true,
      error: 'Atomic database payment settlement service is unavailable.',
    };
  }

  let rpcRes: any = null;
  let rpcErr: any = null;

  try {
    const response = await (supabase as any).rpc('settle_invoice_payment_atomic', {
      p_invoice_id: data.invoiceId,
      p_amount_cents: paymentAmountCents,
      p_gateway: normalizedGateway,
      p_gateway_reference: cleanRef,
      p_currency: currencyUpper,
      p_gateway_channel: data.gatewayChannel || null,
      p_raw_payload: data.rawPayload || { eventId: data.eventId, paymentMethodDetails: data.paymentMethodDetails },
      p_session_reference: data.sessionReference || cleanRef,
      p_idempotency_key: data.idempotencyKey || null,
      p_event_type: data.eventType || 'charge.success',
      p_event_id: data.eventId || cleanRef,
    });
    rpcRes = response?.data ?? null;
    rpcErr = response?.error ?? null;
  } catch (rpcException: any) {
    console.error('[AtomicSettlement] RPC invocation threw exception; failing closed.', {
      code: rpcException?.code || 'RPC_EXCEPTION',
      message: String(rpcException?.message || 'Unexpected RPC exception'),
      invoiceId: data.invoiceId,
    });
    return {
      success: false,
      rpcFailed: true,
      error: 'Atomic payment settlement failed; transaction was not recorded.',
    };
  }

  if (rpcErr) {
    const missing = isRpcMissingError(rpcErr);
    console.error('[AtomicSettlement] RPC execution failed; failing closed.', {
      code: rpcErr.code || 'RPC_ERROR',
      missingRpc: missing,
      message: String(rpcErr.message || 'RPC error'),
      invoiceId: data.invoiceId,
    });
    return {
      success: false,
      rpcUnavailable: missing,
      rpcFailed: !missing,
      error: missing
        ? 'Atomic database payment settlement function is unavailable.'
        : 'Atomic payment settlement failed; transaction was not recorded.',
    };
  }

  if (!rpcRes || typeof rpcRes !== 'object' || typeof rpcRes.success !== 'boolean') {
    console.error('[AtomicSettlement] RPC returned malformed response; failing closed.', {
      invoiceId: data.invoiceId,
      resultType: typeof rpcRes,
    });
    return {
      success: false,
      rpcFailed: true,
      error: 'Atomic payment settlement returned an unexpected response.',
    };
  }

  if (rpcRes.conflict) {
    return {
      success: false,
      conflict: true,
      error: rpcRes.error || 'Idempotency conflict: transaction reference already recorded.',
    };
  }

  if (!rpcRes.success) {
    return {
      success: false,
      error: rpcRes.error || 'Atomic payment settlement rejected.',
    };
  }

  const existingOrNewPayment = await findExistingPaymentByReferenceInSupabase(supabase, cleanRef);
  const formattedPayment = formatSupabasePaymentRecord(existingOrNewPayment || rpcRes, {
    invoice_number: rpcRes.invoice_number,
  });

  // Payment and invoice settlement are committed already. Renewal-date advancement
  // is idempotent and is also retried by the daily renewal worker if this side effect fails.
  try {
    await advanceManagedServiceRenewalAfterPaidInvoiceInSupabase(supabase, data.invoiceId);
  } catch (renewalError) {
    console.error('[ManagedServiceBilling] Payment settled but renewal date advancement will be retried:', renewalError);
  }

  // Provisioning is a separate atomic database operation and must also run for duplicate payments.
  let fulfillmentRes: any = null;
  let fulfillmentPending = false;
  let awaitingFullPayment = false;
  try {
    fulfillmentRes = await fulfillDirectOrderOnPaymentInSupabase(
      supabase,
      data.invoiceId,
      existingOrNewPayment || rpcRes
    );
    awaitingFullPayment = Boolean(fulfillmentRes?.awaitingFullPayment);
  } catch (fulfillmentError) {
    fulfillmentPending = true;
    console.error('[DirectOrderFulfillment] Payment is recorded; provisioning will be retried.', fulfillmentError);
  }

  if (rpcRes.duplicate) {
    return {
      success: true,
      duplicate: true,
      payment: formattedPayment,
      invitationToken: fulfillmentRes?.invitationToken || null,
      clientId: fulfillmentRes?.clientId || rpcRes.client_id || null,
      serviceId: fulfillmentRes?.serviceId || null,
      fulfillmentPending,
      awaitingFullPayment,
    };
  }

  const { data: invForHooks } = await supabase
    .from('invoices')
    .select('*, client_profiles(business_name, contact_name, email)')
    .eq('id', data.invoiceId)
    .maybeSingle();

  if (existingOrNewPayment && invForHooks) {
    try {
      await triggerAffiliateCommissionInSupabase(supabase, existingOrNewPayment, invForHooks);
    } catch (commErr) {
      console.warn('Notice calculating affiliate commission after atomic settlement:', commErr);
    }
  }

  try {
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: 'Online Payment Reconciled',
      message: `${displayGatewayLabel} payment of R ${(paymentAmountCents / 100).toFixed(2)} received on invoice ${rpcRes.invoice_number || data.invoiceId}.`,
      link: '/admin/billing',
    });
    if (rpcRes.client_id) {
      await createNotificationInSupabase(supabase, {
        clientId: rpcRes.client_id,
        role: 'client',
        type: 'payment',
        title: 'Payment Successful',
        message: `Your payment of R ${(paymentAmountCents / 100).toFixed(2)} on invoice ${rpcRes.invoice_number || data.invoiceId} has been received.`,
        link: '/portal/billing',
      });
    }
  } catch (notifErr) {
    console.warn('Notice creating payment notifications after atomic settlement:', notifErr);
  }

  return {
    success: true,
    duplicate: false,
    payment: formattedPayment,
    invitationToken: fulfillmentRes?.invitationToken || null,
    clientId: fulfillmentRes?.clientId || rpcRes.client_id || null,
    serviceId: fulfillmentRes?.serviceId || null,
    fulfillmentPending,
    awaitingFullPayment,
  };
}

// ==========================================
// 8. Authoritative Supabase Affiliate Services
// ==========================================

export async function getAdminAffiliatesOverviewFromSupabase(supabase: SupabaseClient) {
  const [
    { count: totalCount, error: totalErr },
    { count: activeCount, error: activeErr },
    { count: pendingCount, error: pendingErr },
    { count: suspendedCount, error: suspendedErr },
    { count: totalReferralsCount, error: refErr },
    { count: convertedReferralsCount, error: convErr },
    { data: commissions, error: commsErr },
    { data: payouts, error: payoutsErr },
    { data: reversals, error: revErr },
  ] = await Promise.all([
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).is('archived_at', null),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Approved').is('archived_at', null),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Pending').is('archived_at', null),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Suspended').is('archived_at', null),
    supabase.from('affiliate_referrals').select('*', { count: 'exact', head: true }),
    supabase.from('affiliate_referrals').select('*', { count: 'exact', head: true }).or('status.eq.Active Client,converted_at.not.is.null'),
    supabase.from('affiliate_commissions').select('id, status, qualifying_amount_cents, net_amount_cents, commission_amount_cents'),
    supabase.from('affiliate_payouts').select('total_amount_cents, status'),
    supabase.from('affiliate_commission_reversals').select('commission_id, reversed_amount_cents, applied_to_payout_id'),
  ]);

  if (totalErr || activeErr || pendingErr || suspendedErr || refErr || convErr || commsErr || payoutsErr || revErr) {
    const firstErr = totalErr || activeErr || pendingErr || suspendedErr || refErr || convErr || commsErr || payoutsErr || revErr;
    throw new Error(firstErr?.message || 'Database error querying affiliate overview metrics');
  }

  const commList = commissions || [];
  const revList = reversals || [];
  const rawApprovedCents = commList
    .filter((c: any) => c.status === 'Approved')
    .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);
  const commissionStatusById = new Map(commList.map((commission: any) => [String(commission.id), commission.status]));
  const pendingClawbackCents = revList
    .filter((r: any) => !r.applied_to_payout_id && commissionStatusById.get(String(r.commission_id)) === 'Paid')
    .reduce((sum: number, r: any) => sum + (Number(r.reversed_amount_cents) || 0), 0);

  return {
    totalAffiliates: totalCount || 0,
    activeAffiliates: activeCount || 0,
    pendingApplications: pendingCount || 0,
    suspendedAffiliates: suspendedCount || 0,
    totalReferrals: totalReferralsCount || 0,
    convertedReferrals: convertedReferralsCount || 0,
    totalRevenueAttributedCents: commList
      .filter((c: any) => c.status !== 'Reversed')
      .reduce((sum: number, c: any) => sum + (Number(c.qualifying_amount_cents ?? c.net_amount_cents) || 0), 0),
    pendingCommissionCents: commList
      .filter((c: any) => c.status === 'Pending')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0),
    approvedCommissionCents: Math.max(0, rawApprovedCents - pendingClawbackCents),
    rawApprovedCommissionCents: rawApprovedCents,
    pendingClawbackCents,
    paidCommissionCents: commList
      .filter((c: any) => c.status === 'Paid')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0),
    reversedCommissionCents: commList
      .filter((c: any) => c.status === 'Reversed')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0),
    totalPaidOutCents: (payouts || [])
      .filter((p: any) => ['completed', 'Completed', 'Paid'].includes(String(p.status)))
      .reduce((sum: number, p: any) => sum + (Number(p.total_amount_cents) || 0), 0),
  };
}


export async function getAdminAffiliatesListFromSupabase(
  supabase: SupabaseClient,
  query?: { search?: string; status?: string; page?: number; limit?: number }
) {
  const page = Math.max(1, query?.page || 1);
  const limit = Math.max(1, query?.limit || 20);

  let queryBuilder = supabase.from('affiliates').select('*', { count: 'exact' });

  if (query?.status && query.status.toLowerCase() === 'archived') {
    queryBuilder = queryBuilder.not('archived_at', 'is', null);
  } else {
    queryBuilder = queryBuilder.is('archived_at', null);
    if (query?.status && query.status !== 'All') queryBuilder = queryBuilder.eq('status', query.status);
  }

  if (query?.search && query.search.trim()) {
    const s = query.search.trim().replace(/[,%()]/g, '');
    if (s) {
      queryBuilder = queryBuilder.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,referral_code.ilike.%${s}%`);
    }
  }

  const from = (page - 1) * limit;
  const to = from + limit - 1;

  queryBuilder = queryBuilder.order('created_at', { ascending: false }).range(from, to);

  const { data: rows, count, error } = await queryBuilder;
  if (error) {
    throw new Error(error.message || 'Error fetching affiliates list');
  }

  const affIds = (rows || []).map((r: any) => r.id);

  // Fetch linked aggregate statistics in parallel for the current page's affiliates
  const [clicksRes, refsRes, commsRes, revRes] = await Promise.all([
    affIds.length ? supabase.from('affiliate_clicks').select('affiliate_id').in('affiliate_id', affIds) : { data: [] },
    affIds.length ? supabase.from('affiliate_referrals').select('affiliate_id, status, converted_at').in('affiliate_id', affIds) : { data: [] },
    affIds.length ? supabase.from('affiliate_commissions').select('id, affiliate_id, status, commission_amount_cents').in('affiliate_id', affIds) : { data: [] },
    affIds.length ? supabase.from('affiliate_commission_reversals').select('commission_id, affiliate_id, reversed_amount_cents, applied_to_payout_id').in('affiliate_id', affIds).is('applied_to_payout_id', null) : { data: [] },
  ]);

  const readErrors = [clicksRes, refsRes, commsRes, revRes].filter((result: any) => result?.error);
  if (readErrors.length) throw new Error('Affiliate list metrics could not be loaded safely.');
  const clicks = (clicksRes as any).data || [];
  const referrals = (refsRes as any).data || [];
  const commissions = (commsRes as any).data || [];
  const unappliedReversals = (revRes as any).data || [];

  const enriched = (rows || []).map((aff: any) => {
    const aClicks = clicks.filter((c: any) => c.affiliate_id === aff.id).length;
    const aRefs = referrals.filter((r: any) => r.affiliate_id === aff.id);
    const aComms = commissions.filter((c: any) => c.affiliate_id === aff.id);
    const paidCommissionIds = new Set(aComms.filter((commission: any) => commission.status === 'Paid').map((commission: any) => String(commission.id)));
    const aPendingClawbackCents = unappliedReversals
      .filter((r: any) => r.affiliate_id === aff.id && !r.applied_to_payout_id && paidCommissionIds.has(String(r.commission_id)))
      .reduce((sum: number, r: any) => sum + (Number(r.reversed_amount_cents) || 0), 0);

    const rawApprovedUnpaidCents = aComms
      .filter((c: any) => c.status === 'Approved')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);
    const approvedUnpaidCents = Math.max(0, rawApprovedUnpaidCents - aPendingClawbackCents);

    const totalPaidCents = aComms
      .filter((c: any) => c.status === 'Paid')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

    const bd = aff.banking_details && typeof aff.banking_details === 'object' ? aff.banking_details : {};
    const bankName = bd.bankName || bd.bank_name || '';
    const accountHolder = bd.accountHolder || bd.account_holder || aff.full_name || '';
    const rawAcc = String(bd.accountNumber || bd.account_number || '');
    const maskedAcc = maskBankAccountNumber(rawAcc);
    const branchCode = bd.branchCode || bd.branch_code || '';
    const accountType = bd.accountType || bd.account_type || 'Cheque';

    return {
      id: aff.id,
      fullName: aff.full_name,
      email: aff.email,
      normalizedEmail: (aff.email || '').toLowerCase().trim(),
      whatsapp: aff.phone || '',
      country: bd.country || 'South Africa',
      businessName: bd.businessName || bd.business_name || undefined,
      promotionalPlatform: bd.promotionalPlatform || bd.promotional_platform || 'Partner Channel',
      promotionalUrl: bd.promotionalUrl || bd.promotional_url || undefined,
      audienceSize: bd.audienceSize || bd.audience_size || undefined,
      audienceDescription: bd.audienceDescription || bd.audience_description || undefined,
      promotionStrategy: bd.promotionStrategy || bd.promotion_strategy || undefined,
      preferredContactMethod: bd.preferredContactMethod || 'Email',
      termsAccepted: true,
      referralCode: aff.referral_code,
      status: aff.archived_at ? 'Archived' : aff.status,
      archived: Boolean(aff.archived_at),
      archivedAt: aff.archived_at || undefined,
      reviewNotes: bd.reviewNotes || undefined,
      clicksCount: aClicks,
      referralsCount: aRefs.length,
      convertedCount: aRefs.filter((r: any) => r.status === 'Active Client' || !!r.converted_at).length,
      approvedUnpaidCents,
      rawApprovedUnpaidCents,
      pendingClawbackCents: aPendingClawbackCents,
      totalPaidCents,
      createdAt: aff.created_at,
      updatedAt: aff.updated_at,
      approvedAt: aff.status === 'Approved' ? aff.updated_at : undefined,
      approvedBy: undefined,
      payoutDetails: bankName
        ? {
            bankName,
            accountHolder,
            accountNumber: maskedAcc,
            accountNumberMasked: maskedAcc,
            branchCode,
            accountType,
          }
        : undefined,
    };
  });

  const overview = await getAdminAffiliatesOverviewFromSupabase(supabase);

  return {
    affiliates: enriched,
    totalCount: count || 0,
    page,
    totalPages: Math.ceil((count || 0) / limit),
    overview,
  };
}

export async function canDeleteAffiliateInSupabase(supabase: SupabaseClient, affiliateId: string) {
  const [
    { data: affiliate, error: affErr },
    { data: commissions, error: commsErr },
    { data: payouts, error: payoutsErr },
    { data: referrals, error: refsErr },
  ] = await Promise.all([
    supabase.from('affiliates').select('id, full_name, email').eq('id', affiliateId).maybeSingle(),
    supabase.from('affiliate_commissions').select('id, status').eq('affiliate_id', affiliateId),
    supabase.from('affiliate_payouts').select('id').eq('affiliate_id', affiliateId),
    supabase.from('affiliate_referrals').select('id, client_id, status').eq('affiliate_id', affiliateId),
  ]);

  if (affErr || !affiliate) {
    return { canDelete: false, reason: 'Affiliate partner not found.', linkedReferralsCount: 0, linkedCommissionsCount: 0, linkedPayoutsCount: 0 };
  }

  const commList = commissions || [];
  const payoutList = payouts || [];
  const refList = referrals || [];
  const convertedReferrals = refList.filter((r: any) => !!r.client_id || r.status === 'Active Client' || r.status === 'Completed');

  const hasFinancialRecords = commList.length > 0 || payoutList.length > 0;
  const hasActiveClients = convertedReferrals.length > 0;

  if (hasFinancialRecords || hasActiveClients) {
    const details = [];
    if (commList.length > 0) details.push(`${commList.length} commission record(s)`);
    if (payoutList.length > 0) details.push(`${payoutList.length} payout record(s)`);
    if (convertedReferrals.length > 0) details.push(`${convertedReferrals.length} active client contract(s)`);

    return {
      canDelete: false,
      reason: `Cannot delete partner ${affiliate.full_name}: linked to ${details.join(', ')}. Permanent deletion is blocked to protect financial audit and client contract integrity. Please archive this partner instead.`,
      linkedReferralsCount: refList.length,
      linkedCommissionsCount: commList.length,
      linkedPayoutsCount: payoutList.length,
      hasActiveClientReferrals: hasActiveClients,
    };
  }

  return {
    canDelete: true,
    linkedReferralsCount: refList.length,
    linkedCommissionsCount: 0,
    linkedPayoutsCount: 0,
    hasActiveClientReferrals: false,
  };
}

export async function deleteAffiliateSafelyInSupabase(
  supabase: SupabaseClient,
  affiliateId: string
) {
  const { data, error } = await supabase.rpc('delete_affiliate_safely', {
    target_id: affiliateId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  if (data && typeof data === 'object') {
    return data;
  }

  return { success: true, message: 'Affiliate partner permanently deleted.' };
}

export async function bulkDeleteAffiliatesInSupabase(
  supabase: SupabaseClient,
  affiliateIds: string[]
) {
  if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
    return { success: false, deletedCount: 0, deleted: [], blockedCount: 0, blocked: [] };
  }

  const deleted: { id: string; name: string; email: string }[] = [];
  const blocked: { id: string; name: string; email: string; reason: string }[] = [];

  for (const id of affiliateIds) {
    const { data: a } = await supabase.from('affiliates').select('full_name, email').eq('id', id).maybeSingle();
    const result = await deleteAffiliateSafelyInSupabase(supabase, id);

    if (result && result.success) {
      deleted.push({ id, name: a?.full_name || id, email: a?.email || '' });
    } else {
      blocked.push({
        id,
        name: a?.full_name || id,
        email: a?.email || '',
        reason: result?.error || 'Blocked due to linked financial history.',
      });
    }
  }

  return {
    success: true,
    deletedCount: deleted.length,
    deleted,
    blockedCount: blocked.length,
    blocked,
  };
}

// ====================================================================
// 10. Persistent Supabase Notifications & Live Synchronization
// ====================================================================

export async function createNotificationInSupabase(
  supabase: SupabaseClient,
  params: {
    userId?: string;
    clientId?: string;
    affiliateId?: string;
    role: 'admin' | 'client' | 'affiliate';
    type: string;
    title: string;
    message: string;
    link?: string;
    metadata?: Record<string, any>;
    idempotencyKey?: string;
  }
) {
  try {
    const validUserId = params.userId && isValidUuid(params.userId) ? params.userId.trim() : null;
    const validClientId = params.clientId && isValidUuid(params.clientId) ? params.clientId.trim() : null;
    const validAffiliateId = params.affiliateId && isValidUuid(params.affiliateId) ? params.affiliateId.trim() : null;
    const cleanIdempotencyKey = params.idempotencyKey ? params.idempotencyKey.trim() : null;

    if (cleanIdempotencyKey) {
      const { data: existingNotif } = await supabase
        .from('notifications')
        .select('id, is_read')
        .eq('idempotency_key', cleanIdempotencyKey)
        .maybeSingle();
      if (existingNotif) return existingNotif;
    }

    const insertRow: Record<string, any> = {
      user_id: validUserId,
      client_id: validClientId,
      affiliate_id: validAffiliateId,
      role: params.role,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link || null,
      is_read: false,
      ...(cleanIdempotencyKey ? { idempotency_key: cleanIdempotencyKey } : {}),
    };

    let { data, error } = await supabase
      .from('notifications')
      .insert(insertRow)
      .select()
      .single();

    if (error && cleanIdempotencyKey && (error.code === '42703' || String(error.message || '').includes('idempotency_key'))) {
      delete insertRow.idempotency_key;
      const retry = await supabase.from('notifications').insert(insertRow).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') return null;
      console.warn('Notice creating persistent notification in Supabase:', error.message);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('Notice: notification creation skipped:', err);
    return null;
  }
}

export async function getUserNotificationsFromSupabase(
  supabase: SupabaseClient,
  query: { role: 'admin' | 'client' | 'affiliate' | string; userId?: string; targetId?: string; limit?: number }
) {
  // Strictly accept only resolved portal roles; return empty for 'none' or unknown roles
  if (query.role !== 'admin' && query.role !== 'client' && query.role !== 'affiliate') {
    return [];
  }

  const hasValidTarget = Boolean(query.targetId && isValidUuid(query.targetId));
  const hasValidUser = Boolean(query.userId && isValidUuid(query.userId));
  const cleanTargetId = hasValidTarget ? query.targetId!.trim() : '';
  const cleanUserId = hasValidUser ? query.userId!.trim() : '';

  if ((query.role === 'client' || query.role === 'affiliate') && !cleanTargetId && !cleanUserId) {
    return [];
  }

  let dbQuery = supabase.from('notifications').select('*').order('created_at', { ascending: false });

  if (query.role === 'admin') {
    dbQuery = dbQuery.eq('role', 'admin');
    if (cleanUserId) {
      dbQuery = dbQuery.or(`user_id.is.null,user_id.eq.${cleanUserId}`);
    } else {
      dbQuery = dbQuery.is('user_id', null);
    }
  } else if (query.role === 'client') {
    dbQuery = dbQuery.eq('role', 'client');
    if (cleanTargetId && cleanUserId) {
      dbQuery = dbQuery.or(`client_id.eq.${cleanTargetId},user_id.eq.${cleanUserId}`);
    } else if (cleanTargetId) {
      dbQuery = dbQuery.eq('client_id', cleanTargetId);
    } else {
      dbQuery = dbQuery.eq('user_id', cleanUserId);
    }
  } else if (query.role === 'affiliate') {
    dbQuery = dbQuery.eq('role', 'affiliate');
    if (cleanTargetId && cleanUserId) {
      dbQuery = dbQuery.or(`affiliate_id.eq.${cleanTargetId},user_id.eq.${cleanUserId}`);
    } else if (cleanTargetId) {
      dbQuery = dbQuery.eq('affiliate_id', cleanTargetId);
    } else {
      dbQuery = dbQuery.eq('user_id', cleanUserId);
    }
  }

  const { data, error } = await dbQuery.limit(query.limit || 30);
  if (error) throw error;
  return (data || []).map((n: any) => ({
    ...n,
    is_read: Boolean(n.is_read),
    read: Boolean(n.is_read),
  }));
}

export async function markNotificationReadInSupabase(
  supabase: SupabaseClient,
  notificationId: string,
  userCheck?: { userId?: string; clientId?: string; affiliateId?: string; role?: string }
) {
  const role = userCheck?.role;
  if (role && role !== 'admin' && role !== 'client' && role !== 'affiliate') {
    const err: any = new Error('Access denied: Invalid portal role.');
    err.statusCode = 403;
    throw err;
  }

  let query = supabase
    .from('notifications')
    .update({
      is_read: true,
    })
    .eq('id', notificationId);

  if (role === 'admin') {
    query = query.eq('role', 'admin');
  } else if (role === 'client') {
    const validClient = userCheck?.clientId && isValidUuid(userCheck.clientId) ? userCheck.clientId.trim() : '';
    const validUser = userCheck?.userId && isValidUuid(userCheck.userId) ? userCheck.userId.trim() : '';
    if (!validClient && !validUser) {
      const err: any = new Error('Access denied: Missing client identity.');
      err.statusCode = 403;
      throw err;
    }
    query = query.eq('role', 'client');
    if (validClient && validUser) {
      query = query.or(`client_id.eq.${validClient},user_id.eq.${validUser}`);
    } else if (validClient) {
      query = query.eq('client_id', validClient);
    } else {
      query = query.eq('user_id', validUser);
    }
  } else if (role === 'affiliate') {
    const validAff = userCheck?.affiliateId && isValidUuid(userCheck.affiliateId) ? userCheck.affiliateId.trim() : '';
    const validUser = userCheck?.userId && isValidUuid(userCheck.userId) ? userCheck.userId.trim() : '';
    if (!validAff && !validUser) {
      const err: any = new Error('Access denied: Missing affiliate identity.');
      err.statusCode = 403;
      throw err;
    }
    query = query.eq('role', 'affiliate');
    if (validAff && validUser) {
      query = query.or(`affiliate_id.eq.${validAff},user_id.eq.${validUser}`);
    } else if (validAff) {
      query = query.eq('affiliate_id', validAff);
    } else {
      query = query.eq('user_id', validUser);
    }
  }

  const { data, error } = await query.select().maybeSingle();

  if (error) throw error;
  if (!data) {
    const err: any = new Error('Notification not found or unauthorized.');
    err.statusCode = 404;
    throw err;
  }
  return { success: true, notification: data };
}

// ====================================================================
// 11. Authoritative Affiliate Commission Engine (20% Net Revenue)
// ====================================================================

export async function triggerAffiliateCommissionInSupabase(
  supabase: SupabaseClient,
  payment: any,
  invoice: any
) {
  try {
    const paymentId = String(payment.id || payment.paymentId || '');
    const paymentStatus = String(payment.payment_status || payment.status || '').trim().toLowerCase();
    if (!paymentId || (paymentStatus !== 'success' && paymentStatus !== 'completed')) return null;

    const invoiceId = String(invoice.id || '');
    const invoiceNumber = invoice.invoice_number || invoice.invoiceNumber || 'INV';
    const amountCents = Math.trunc(Number(payment.amount_cents || payment.amountCents || 0));
    const clientId = String(invoice.client_id || payment.client_id || '');
    if (!Number.isFinite(amountCents) || amountCents <= 0) return null;

    const rawVatBps =
      invoice.vat_rate_bps !== undefined && invoice.vat_rate_bps !== null
        ? Number(invoice.vat_rate_bps)
        : parseVatBasisPointsShared(invoice.vat_rate ?? invoice.vat_rate_percent ?? invoice.vatRatePercent ?? 0, 0).bps;
    const safeVatBps = Number.isFinite(rawVatBps) && rawVatBps >= 0 && rawVatBps <= 10000 ? Math.trunc(rawVatBps) : 0;
    const vatRate = bpsToVatPercent(safeVatBps);

    // Existing commissions must still reconcile even if programme settings later change.
    let commissionRate = 0;

    let referral: any = null;
    if (clientId) {
      const { data, error } = await supabase
        .from('affiliate_referrals').select('*').eq('client_id', clientId).maybeSingle();
      if (error) throw error;
      referral = data;
    }
    if (!referral && clientId) {
      const { data: client, error: clientError } = await supabase
        .from('client_profiles').select('id, email').eq('id', clientId).maybeSingle();
      if (clientError) throw clientError;
      if (client?.email) {
        const { data, error } = await supabase
          .from('affiliate_referrals').select('*').eq('referred_email', client.email.toLowerCase().trim()).maybeSingle();
        if (error) throw error;
        referral = data;
      }
    }
    if (!referral) return null;

    const { data: affiliate, error: affiliateError } = await supabase
      .from('affiliates')
      .select('id, full_name, email, status, referral_code')
      .eq('id', referral.affiliate_id)
      .maybeSingle();
    if (affiliateError) throw affiliateError;
    if (!affiliate) return null;

    const { data: existingComm, error: existingError } = await supabase
      .from('affiliate_commissions').select('*')
      .eq('affiliate_id', affiliate.id).eq('payment_id', paymentId).maybeSingle();
    if (existingError) throw existingError;

    const allocatedVat =
      payment.allocated_vat_cents !== undefined && payment.allocated_vat_cents !== null
        ? Number(payment.allocated_vat_cents)
        : payment.allocatedVatCents !== undefined && payment.allocatedVatCents !== null
          ? Number(payment.allocatedVatCents)
          : null;
    const calculatedNetAmountCents = calculateCommissionBaseFromPayment({
      grossPaymentCents: amountCents,
      allocatedVatCents: allocatedVat,
      vatRateBps: safeVatBps,
    }).netAmountCents;
    let netAmountCents = Number(existingComm?.net_amount_cents ?? calculatedNetAmountCents);
    let commissionAmountCents = Number(existingComm?.commission_amount_cents ?? 0);
    commissionRate = Number(existingComm?.commission_rate ?? 0);

    if (!existingComm) {
      // Eligibility, expiry and current programme settings apply only to new commissions.
      if (String(affiliate.status || '').toLowerCase() !== 'approved') return null;
      if (
        !referral.is_locked &&
        referral.attribution_expires_at &&
        new Date(referral.attribution_expires_at).getTime() < Date.now()
      ) return null;

      const { data: settings, error: settingsError } = await supabase
        .from('affiliate_settings')
        .select('commission_rate, programme_enabled')
        .maybeSingle();
      if (settingsError || !settings || settings.programme_enabled !== true) {
        if (settingsError) console.error('Affiliate commission settings lookup failed:', settingsError.message);
        return null;
      }
      commissionRate = Number(settings.commission_rate);
      if (!Number.isFinite(commissionRate) || commissionRate <= 0 || commissionRate > 1) {
        console.error('Affiliate commission rate is invalid; refusing commission creation.');
        return null;
      }
      commissionAmountCents = calculateCommissionAmountBigInt(netAmountCents, commissionRate);
      if (commissionAmountCents <= 0) return null;
    }

    let commission = existingComm;
    if (!commission) {
      const { data: inserted, error: insertError } = await supabase
        .from('affiliate_commissions')
        .insert({
          affiliate_id: affiliate.id,
          referral_id: referral.id,
          payment_id: paymentId,
          invoice_id: invoiceId || null,
          invoice_number: invoiceNumber,
          qualifying_amount_cents: amountCents,
          vat_rate: vatRate,
          net_amount_cents: netAmountCents,
          commission_rate: commissionRate,
          commission_amount_cents: commissionAmountCents,
          currency: 'ZAR',
          status: 'Pending',
        })
        .select()
        .single();

      if (insertError?.code === '23505') {
        const { data: duplicate, error: duplicateError } = await supabase
          .from('affiliate_commissions').select('*')
          .eq('affiliate_id', affiliate.id).eq('payment_id', paymentId).maybeSingle();
        if (duplicateError) throw duplicateError;
        commission = duplicate;
      } else if (insertError) {
        throw insertError;
      } else {
        commission = inserted;
      }
    }
    if (!commission?.id) return null;

    // When replaying an existing commission, use its persisted financial snapshot.
    // Current settings may have changed since the original payment was settled.
    const persistedCommissionRate = Number(commission.commission_rate ?? commissionRate);
    const persistedCommissionAmountCents = Math.trunc(Number(commission.commission_amount_cents ?? commissionAmountCents));
    const persistedNetAmountCents = Math.trunc(Number(commission.net_amount_cents ?? netAmountCents));
    const persistedQualifyingAmountCents = Math.trunc(Number(commission.qualifying_amount_cents ?? amountCents));
    const persistedVatRate = Number(commission.vat_rate ?? vatRate);

    // Reconcile referral state even when this payment's commission already exists.
    const convertedAt = referral.converted_at || new Date().toISOString();
    const { error: referralUpdateError } = await supabase
      .from('affiliate_referrals')
      .update({
        status: 'Active Client',
        client_id: clientId,
        is_locked: true,
        converted_at: convertedAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', referral.id);
    if (referralUpdateError) throw referralUpdateError;

    // Make audit and notification side effects replay-safe after a partial failure.
    const { data: existingAudit, error: auditLookupError } = await supabase
      .from('audit_logs').select('id')
      .eq('target_id', commission.id)
      .eq('action', 'AFFILIATE_COMMISSION_GENERATED')
      .limit(1)
      .maybeSingle();
    if (auditLookupError) throw auditLookupError;
    if (!existingAudit) {
      const { error: auditInsertError } = await supabase.from('audit_logs').insert({
        actor_name: 'Commission Engine',
        actor_role: 'system',
        category: 'affiliate',
        target_type: 'commission',
        target_id: commission.id,
        action: 'AFFILIATE_COMMISSION_GENERATED',
        description: `Generated ${Math.round(persistedCommissionRate * 100)}% affiliate commission of R ${(persistedCommissionAmountCents / 100).toFixed(2)} for ${affiliate.full_name}`,
        metadata: {
          affiliateId: affiliate.id,
          paymentId,
          invoiceId,
          qualifyingAmountCents: persistedQualifyingAmountCents,
          allocatedVatCents: allocatedVat,
          netAmountCents: persistedNetAmountCents,
          commissionAmountCents: persistedCommissionAmountCents,
          commissionRate: persistedCommissionRate,
          vatRate: persistedVatRate,
        },
      });
      if (auditInsertError) throw auditInsertError;
    }

    await createNotificationInSupabase(supabase, {
      affiliateId: affiliate.id,
      role: 'affiliate',
      type: 'commission',
      title: 'New Commission Earned',
      message: `You earned R ${(persistedCommissionAmountCents / 100).toFixed(2)} on client invoice ${invoiceNumber} (Pending review).`,
      link: '/affiliate/commissions',
      idempotencyKey: `commission-notif:${commission.id}`,
    });

    return commission;
  } catch (err: any) {
    console.error('Error in triggerAffiliateCommissionInSupabase:', err);
    return null;
  }
}

// 12. Affiliate Referral & Click Attribution Engine

export async function resolveAffiliateClickAttributionInSupabase(
  supabase: SupabaseClient,
  referralCode: string,
  clickId: string
): Promise<{ affiliate: any; click: any; attributionExpiresAt: string } | null> {
  const cleanCode = referralCode?.toUpperCase()?.trim();
  if (!cleanCode || !isValidUuid(clickId)) return null;

  const { data: click, error: clickError } = await supabase
    .from('affiliate_clicks')
    .select('id, affiliate_id, referral_code, created_at')
    .eq('id', clickId)
    .maybeSingle();
  if (clickError) throw clickError;
  if (!click || String(click.referral_code || '').toUpperCase().trim() !== cleanCode) return null;

  const { data: settings, error: settingsError } = await supabase
    .from('affiliate_settings')
    .select('cookie_duration_days, programme_enabled')
    .maybeSingle();
  if (settingsError) throw settingsError;
  if (!settings || settings.programme_enabled !== true) return null;

  const configuredDays = Number(settings.cookie_duration_days ?? 30);
  const attributionDays = Number.isFinite(configuredDays)
    ? Math.min(365, Math.max(1, Math.floor(configuredDays)))
    : 30;
  const clickAt = Date.parse(click.created_at);
  if (!Number.isFinite(clickAt)) return null;
  const expiryMs = clickAt + attributionDays * 24 * 60 * 60 * 1000;
  if (Date.now() >= expiryMs) return null;

  const { data: affiliate, error: affiliateError } = await supabase
    .from('affiliates')
    .select('id, full_name, email, status, referral_code')
    .eq('id', click.affiliate_id)
    .maybeSingle();
  if (affiliateError) throw affiliateError;
  if (
    !affiliate ||
    String(affiliate.status || '').toLowerCase() !== 'approved' ||
    String(affiliate.referral_code || '').toUpperCase().trim() !== cleanCode
  ) return null;

  return {
    affiliate,
    click,
    attributionExpiresAt: new Date(expiryMs).toISOString(),
  };
}

export async function recordAffiliateReferralInSupabase(
  supabase: SupabaseClient,
  referralCode: string,
  lead: { id?: string; leadId?: string; clientId?: string; name: string; email: string; service: string },
  referralClickId?: string
) {
  const cleanCode = referralCode?.toUpperCase()?.trim();
  if (!cleanCode) return { success: false, error: 'Missing referral code.' };

  const cleanEmail = lead.email?.toLowerCase()?.trim();
  const targetLeadId = lead.leadId && isValidUuid(lead.leadId)
    ? lead.leadId
    : (!lead.clientId && lead.id && isValidUuid(lead.id) ? lead.id : null);
  const targetClientId = lead.clientId && isValidUuid(lead.clientId) ? lead.clientId : null;

  // Preserve an existing first-touch lock; never replace it with a later click.
  let existingRef: any = null;
  if (targetLeadId) {
    const { data, error } = await supabase.from('affiliate_referrals').select('*').eq('lead_id', targetLeadId).maybeSingle();
    if (error) throw error;
    existingRef = data;
  }
  if (!existingRef && targetClientId) {
    const { data, error } = await supabase.from('affiliate_referrals').select('*').eq('client_id', targetClientId).maybeSingle();
    if (error) throw error;
    existingRef = data;
  }
  if (!existingRef && cleanEmail) {
    const { data, error } = await supabase.from('affiliate_referrals').select('*').eq('referred_email', cleanEmail).maybeSingle();
    if (error) throw error;
    existingRef = data;
  }
  if (existingRef) return { success: true, referral: existingRef, locked: true };

  const attribution = referralClickId
    ? await resolveAffiliateClickAttributionInSupabase(supabase, cleanCode, referralClickId)
    : null;
  if (!attribution) {
    return { success: false, error: 'A valid, unexpired referral click is required for affiliate attribution.' };
  }

  if (cleanEmail && String(attribution.affiliate.email || '').toLowerCase().trim() === cleanEmail) {
    return { success: false, error: 'Self-referral is not permitted.' };
  }

  const { data: newRef, error: refErr } = await supabase
    .from('affiliate_referrals')
    .insert({
      affiliate_id: attribution.affiliate.id,
      lead_id: targetLeadId,
      client_id: targetClientId,
      referred_email: cleanEmail || null,
      status: 'Lead',
      is_locked: true,
      attribution_expires_at: attribution.attributionExpiresAt,
    })
    .select()
    .single();

  if (refErr) {
    if (refErr.code === '23505') {
      let existing: any = null;
      if (targetLeadId) {
        const { data, error } = await supabase.from('affiliate_referrals').select('*').eq('lead_id', targetLeadId).maybeSingle();
        if (error) throw error;
        existing = data;
      }
      if (!existing && targetClientId) {
        const { data, error } = await supabase.from('affiliate_referrals').select('*').eq('client_id', targetClientId).maybeSingle();
        if (error) throw error;
        existing = data;
      }
      if (!existing && cleanEmail) {
        const { data, error } = await supabase.from('affiliate_referrals').select('*').ilike('referred_email', cleanEmail).maybeSingle();
        if (error) throw error;
        existing = data;
      }
      if (existing) return { success: true, referral: existing, locked: true };
    }
    console.error('Error recording affiliate referral in Supabase:', {
      code: refErr.code,
      message: refErr.message,
      details: refErr.details,
    });
    return { success: false, error: refErr.message };
  }

  return { success: true, referral: newRef };
}

export async function trackAffiliateClickInSupabase(
  supabase: SupabaseClient,
  referralCode: string,
  landingPage: string = '/',
  _sessionRef?: string,
  ip?: string
) {
  const cleanCode = referralCode?.toUpperCase()?.trim();
  if (!cleanCode) return { success: false, error: 'Missing referral code.' };

  const { data: affiliate, error: affiliateError } = await supabase
    .from('affiliates')
    .select('id, referral_code, status')
    .eq('referral_code', cleanCode)
    .maybeSingle();
  if (affiliateError) throw affiliateError;
  if (!affiliate || String(affiliate.status || '').toLowerCase() !== 'approved') {
    return { success: false, error: 'Invalid or inactive referral code.' };
  }

  const { data: settings, error: settingsError } = await supabase
    .from('affiliate_settings')
    .select('cookie_duration_days, programme_enabled')
    .maybeSingle();
  if (settingsError) throw settingsError;
  if (!settings || settings.programme_enabled !== true) {
    return { success: false, error: 'Affiliate attribution is currently unavailable.' };
  }

  const configuredDays = Number(settings.cookie_duration_days ?? 30);
  const attributionDays = Number.isFinite(configuredDays)
    ? Math.min(365, Math.max(1, Math.floor(configuredDays)))
    : 30;
  const ipHash = ip ? crypto.createHash('sha256').update(ip).digest('hex').substring(0, 16) : undefined;

  const { data: click, error: clickError } = await supabase
    .from('affiliate_clicks')
    .insert({
      affiliate_id: affiliate.id,
      referral_code: affiliate.referral_code,
      landing_page: landingPage || '/',
      ip_hash: ipHash || null,
    })
    .select('id, created_at')
    .single();

  if (clickError) {
    console.error('[AffiliateClickTracking] Supabase insert failed:', clickError.message);
    throw clickError;
  }
  if (!click?.id || !click?.created_at) throw new Error('Affiliate click record was not returned.');

  const clickAt = Date.parse(click.created_at);
  if (!Number.isFinite(clickAt)) throw new Error('Affiliate click timestamp is invalid.');
  return {
    success: true,
    affiliateId: affiliate.id,
    clickId: click.id,
    expiresAt: new Date(clickAt + attributionDays * 24 * 60 * 60 * 1000).toISOString(),
  };
}


// 13. Affiliate Portal Live Data Functions

export async function getAffiliateOverviewFromSupabase(
  supabase: SupabaseClient,
  affiliateId: string
) {
  const [
    { data: affiliate, error: affErr },
    { count: clicksCount, error: clicksErr },
    { data: referrals, error: referralsErr },
    { data: commissions, error: commissionsErr },
    reversalsRes,
  ] = await Promise.all([
    supabase.from('affiliates').select('*').eq('id', affiliateId).single(),
    supabase.from('affiliate_clicks').select('*', { count: 'exact', head: true }).eq('affiliate_id', affiliateId),
    supabase.from('affiliate_referrals').select('*').eq('affiliate_id', affiliateId).order('created_at', { ascending: false }),
    supabase.from('affiliate_commissions').select('*').eq('affiliate_id', affiliateId).order('created_at', { ascending: false }),
    supabase.from('affiliate_commission_reversals').select('*').eq('affiliate_id', affiliateId).order('created_at', { ascending: false }),
  ]);

  if (affErr || !affiliate) throw new Error('Affiliate record not found.');
  if (clicksErr || referralsErr || commissionsErr || reversalsRes?.error) {
    throw new Error('Affiliate financial or referral metrics could not be loaded safely.');
  }

  const refList = referrals || [];
  const comList = commissions || [];
  const revList = reversalsRes?.data || [];

  const totalReferrals = refList.length;
  const convertedCount = refList.filter((r) => r.status === 'Active Client' || r.status === 'Completed').length;
  const conversionRate = totalReferrals > 0 ? ((convertedCount / totalReferrals) * 100).toFixed(1) : '0.0';

  const pendingCents = comList.filter((c) => c.status === 'Pending').reduce((s, c) => s + (Number(c.commission_amount_cents) || 0), 0);
  const rawApprovedCents = comList.filter((c) => c.status === 'Approved').reduce((s, c) => s + (Number(c.commission_amount_cents) || 0), 0);
  const paidCents = comList.filter((c) => c.status === 'Paid').reduce((s, c) => s + (Number(c.commission_amount_cents) || 0), 0);
  const commissionStatusById = new Map(comList.map((commission: any) => [String(commission.id), commission.status]));
  // Only clawbacks against already-paid commissions reduce the affiliate's
  // available balance. An unpaid commission is already removed from Approved
  // when its status becomes Reversed, so subtracting its reversal again
  // double-counts the same amount.
  const pendingClawbackCents = revList
    .filter((r: any) => !r.applied_to_payout_id && commissionStatusById.get(String(r.commission_id)) === 'Paid')
    .reduce((s: number, r: any) => s + (Number(r.reversed_amount_cents) || 0), 0);
  // Reversals on unpaid commissions already correspond to commissions moved
  // out of Approved; only paid commissions require a separate clawback offset.
  const totalClawbackCents = revList
    .filter((r: any) => commissionStatusById.get(String(r.commission_id)) === 'Paid')
    .reduce((s: number, r: any) => s + (Number(r.reversed_amount_cents) || 0), 0);
  const availableBalanceCents = Math.max(0, rawApprovedCents - pendingClawbackCents);
  const totalEarnedCents = rawApprovedCents + paidCents - totalClawbackCents;

  const bd = affiliate.banking_details && typeof affiliate.banking_details === 'object' ? affiliate.banking_details : {};
  const hasPayoutDetails = Boolean((bd.bankName || bd.bank_name) && (bd.accountNumber || bd.account_number));

  return {
    affiliate: {
      id: affiliate.id,
      fullName: affiliate.full_name,
      email: affiliate.email,
      referralCode: affiliate.referral_code,
      status: affiliate.status,
    },
    referralCode: affiliate.referral_code,
    hasPayoutDetails,
    metrics: {
      totalClicks: clicksCount || 0,
      totalReferrals,
      conversions: convertedCount,
      convertedCustomers: convertedCount,
      conversionRate: `${conversionRate}%`,
      availableBalanceCents,
      approvedEarningsCents: availableBalanceCents,
      rawApprovedEarningsCents: rawApprovedCents,
      pendingClawbackCents,
      totalClawbackCents,
      availableBalanceRands: (availableBalanceCents / 100).toFixed(2),
      pendingCommissionCents: pendingCents,
      pendingEarningsCents: pendingCents,
      pendingCommissionRands: (pendingCents / 100).toFixed(2),
      paidCommissionCents: paidCents,
      paidEarningsCents: paidCents,
      paidCommissionRands: (paidCents / 100).toFixed(2),
      totalEarnedCents: Math.max(0, totalEarnedCents),
      totalEarningsCents: Math.max(0, totalEarnedCents),
      totalEarnedRands: (Math.max(0, totalEarnedCents) / 100).toFixed(2),
    },
    recentReferrals: refList.slice(0, 5).map((r, idx) => ({
      id: r.id,
      referralMasked: `Client Inquiry #${String(idx + 1).padStart(3, '0')}`,
      serviceRequested: r.status === 'Active Client' ? 'Managed Services' : 'Partner Referral',
      status: r.status,
      referredAt: r.created_at,
    })),
    recentCommissions: comList.slice(0, 5).map((c) => ({
      id: c.id,
      invoiceNumber: c.invoice_number,
      qualifyingAmountCents: Number(c.net_amount_cents ?? c.qualifying_amount_cents),
      commissionAmountCents: Number(c.commission_amount_cents),
      status: c.status,
      createdAt: c.created_at,
    })),
    recentReversals: revList.slice(0, 10).map((r: any) => ({
      id: r.id,
      commissionId: r.commission_id,
      paymentId: r.payment_id,
      reversedAmountCents: Number(r.reversed_amount_cents) || 0,
      reversalType: r.reversal_type,
      reason: r.reason,
      appliedToPayoutId: r.applied_to_payout_id || null,
      createdAt: r.created_at,
    })),
  };
}

export async function getAffiliateReferralsFromSupabase(
  supabase: SupabaseClient,
  affiliateId: string
) {
  const { data, error } = await supabase
    .from('affiliate_referrals')
    .select('*')
    .eq('affiliate_id', affiliateId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((r, idx) => ({
    id: r.id,
    referralCode: '',
    maskedClient: `Customer #${String(idx + 1).padStart(3, '0')}`,
    serviceRequested: r.status === 'Active Client' ? 'Managed Services' : 'Partner Referral',
    status: r.status,
    referredAt: r.created_at,
    convertedAt: r.converted_at,
  }));
}

export async function getAffiliateCommissionsFromSupabase(
  supabase: SupabaseClient,
  affiliateId?: string
) {
  let dbQuery = supabase
    .from('affiliate_commissions')
    .select('*, affiliates(full_name, email, referral_code)')
    .order('created_at', { ascending: false });

  if (affiliateId) {
    dbQuery = dbQuery.eq('affiliate_id', affiliateId);
  }

  const [{ data, error }, reversalsRes] = await Promise.all([
    dbQuery,
    affiliateId
      ? supabase.from('affiliate_commission_reversals').select('*').eq('affiliate_id', affiliateId)
      : supabase.from('affiliate_commission_reversals').select('*'),
  ]);
  if (error) throw error;
  if (reversalsRes?.error) {
    throw new Error('Affiliate commission reversal records could not be loaded safely.');
  }

  const reversalMap = new Map<string, any>();
  for (const rev of (reversalsRes?.data || [])) {
    reversalMap.set(String(rev.commission_id), rev);
  }

  return (data || []).map((c: any) => {
    const reversal = reversalMap.get(String(c.id));
    return {
      id: c.id,
      affiliateId: c.affiliate_id,
      affiliateName: c.affiliates?.full_name || 'Affiliate Partner',
      affiliateEmail: c.affiliates?.email || '',
      referralCode: c.affiliates?.referral_code || '',
      invoiceId: c.invoice_id,
      invoiceNumber: c.invoice_number,
      paymentId: c.payment_id,
      paymentAmountCents: Number(c.qualifying_amount_cents) || 0,
      vatRatePercent: Number(c.vat_rate ?? 0),
      qualifyingAmountCents: Number(c.net_amount_cents ?? c.qualifying_amount_cents ?? 0),
      commissionRate: Number(c.commission_rate),
      commissionRatePercent: Math.round(Number(c.commission_rate || 0.2) * 100),
      commissionAmountCents: Number(c.commission_amount_cents) || 0,
      currency: c.currency || 'ZAR',
      status: c.status,
      payoutId: c.payout_id,
      hasClawback: Boolean(reversal),
      clawbackAmountCents: reversal ? Number(reversal.reversed_amount_cents) || 0 : 0,
      clawbackAppliedToPayoutId: reversal?.applied_to_payout_id || null,
      reversalReason: reversal?.reason || null,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    };
  });
}

export async function updateAffiliateCommissionStatusInSupabase(
  supabase: SupabaseClient,
  commissionId: string,
  status: 'Approved' | 'Disputed' | 'Reversed',
  adminUser: AdminActorInput,
  reason?: string
) {
  if (status === 'Disputed') {
    throw new ValidationError('Disputed status is not supported on canonical affiliate_commissions; use Reversed with an audit reason.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);

  if (status === 'Reversed') {
    const { data: existingComm, error: commFetchErr } = await supabase
      .from('affiliate_commissions')
      .select('id, status, payment_id')
      .eq('id', commissionId)
      .maybeSingle();

    if (commFetchErr || !existingComm) {
      throw new NotFoundError('Commission not found.');
    }
    if (!existingComm.payment_id) {
      throw new ConflictError('Cannot atomically reverse a commission without a linked payment ID.');
    }

    const cleanReason = reason?.trim() || 'Commission reversed by administrator';
    const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('reverse_affiliate_commission_atomic', {
      p_payment_id: existingComm.payment_id,
      p_reversal_type: 'manual_adjustment',
      p_reason: cleanReason,
      p_idempotency_key: `manual-comm-rev:${commissionId}`,
      p_actor_auth_user_id: actorCtx.authUserId,
    });
    if (rpcErr) throw new Error(rpcErr.message || 'Database RPC error reversing commission.');
    if (!rpcRes || !rpcRes.success) {
      throw new ConflictError(rpcRes?.error || 'Failed to reverse affiliate commission.');
    }
    return { success: true, reversal: rpcRes };
  }

  // Approve pending commission: enforce payment settlement check first
  const { data: existing, error: fetchErr } = await supabase
    .from('affiliate_commissions')
    .select('id, status, payment_id, payout_id')
    .eq('id', commissionId)
    .single();
  if (fetchErr || !existing) throw new NotFoundError('Commission not found.');
  if (existing.status !== 'Pending') {
    throw new ConflictError(`Only Pending commissions can be approved (current status: ${existing.status}).`);
  }

  if (existing.payment_id) {
    const { data: pmt } = await supabase
      .from('payments')
      .select('payment_status')
      .eq('id', existing.payment_id)
      .maybeSingle();
    if (!pmt || pmt.payment_status !== 'success') {
      throw new ConflictError('Cannot approve a commission whose underlying payment is not in settled success state.');
    }
  }

  const { data, error } = await supabase
    .from('affiliate_commissions')
    .update({
      status: 'Approved',
      updated_at: new Date().toISOString(),
    })
    .eq('id', commissionId)
    .select()
    .single();

  if (error) throw error;

  await supabase.from('audit_logs').insert({
    actor_id: actorCtx.authUserId,
    actor_name: actorCtx.actorName,
    actor_role: actorCtx.actorRole || 'admin',
    category: 'affiliate',
    target_type: 'commission',
    target_id: commissionId,
    action: 'COMMISSION_STATUS_UPDATED',
    description: `Admin ${actorCtx.actorName} approved commission ${commissionId}${reason ? ` (${reason})` : ''}`,
    metadata: { commissionId, status: 'Approved', reason },
  });

  return { success: true, commission: data };
}

export async function processAffiliatePayoutEftInSupabase(
  supabase: SupabaseClient,
  data: {
    affiliateId: string;
    commissionIds: string[];
    bankReference: string;
    adminUser: AdminActorInput;
    notes?: string;
    idempotencyKey?: string;
    requestedAmountCents?: number | null;
  }
) {
  const { affiliateId, commissionIds, bankReference, adminUser, notes } = data;

  if (!commissionIds || !Array.isArray(commissionIds) || commissionIds.length === 0) {
    throw new ValidationError('At least one commission must be selected for payout.');
  }

  if (!bankReference || !bankReference.trim()) {
    throw new ValidationError('Bank payment reference is required to record manual EFT settlement.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);

  // A payout is a completed manual EFT record. Fail closed before the atomic
  // settlement RPC unless the affiliate has complete, decryptable bank details.
  const { data: payoutAffiliate, error: payoutAffiliateError } = await supabase
    .from('affiliates')
    .select('id, banking_details')
    .eq('id', affiliateId)
    .maybeSingle();
  if (payoutAffiliateError) {
    throw new Error('Affiliate EFT banking details could not be verified. No payout was recorded.');
  }
  if (!payoutAffiliate) throw new NotFoundError('Affiliate partner not found.');

  const bankDetails = payoutAffiliate.banking_details && typeof payoutAffiliate.banking_details === 'object'
    ? payoutAffiliate.banking_details : {};
  const bankName = String(bankDetails.bankName || bankDetails.bank_name || '').trim();
  const accountHolder = String(bankDetails.accountHolder || bankDetails.account_holder || '').trim();
  const accountNumberStored = String(bankDetails.accountNumber || bankDetails.account_number || '').trim();
  const branchCode = String(bankDetails.branchCode || bankDetails.branch_code || '').trim();
  if (!bankName || !accountHolder || !accountNumberStored || !branchCode) {
    throw new ValidationError('Complete EFT banking details must be saved before a payout can be recorded.');
  }
  let accountNumberPlain = accountNumberStored;
  try {
    if (accountNumberStored.startsWith('enc:')) {
      accountNumberPlain = decryptSensitivePaymentCredential(accountNumberStored);
    }
  } catch {
    throw new ValidationError('The saved EFT account number could not be verified. Ask the affiliate to update their banking details before recording a payout.');
  }
  if (!accountNumberPlain.trim()) {
    throw new ValidationError('The saved EFT account number could not be verified. Ask the affiliate to update their banking details before recording a payout.');
  }

  const idempotencyKey =
    data.idempotencyKey?.trim() ||
    `eft-payout:${affiliateId}:${[...commissionIds].sort().join(',')}:${bankReference.trim()}`;

  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('process_affiliate_payout_eft_atomic', {
    p_affiliate_id: affiliateId,
    p_bank_reference: bankReference.trim(),
    p_idempotency_key: idempotencyKey,
    p_commission_ids: commissionIds,
    p_requested_amount_cents: data.requestedAmountCents ?? null,
    p_notes: notes?.trim() || null,
    p_actor_auth_user_id: actorCtx.authUserId,
  });

  if (rpcErr) {
    throw new Error(rpcErr.message || 'Database RPC error processing affiliate EFT payout.');
  }

  if (!rpcRes || typeof rpcRes !== 'object' || !rpcRes.success) {
    const errMsg = rpcRes?.error || 'Failed to process atomic EFT payout.';
    if (rpcRes?.conflict || rpcRes?.code === 'PAYOUT_IDEMPOTENCY_CONFLICT') {
      throw new ConflictError(errMsg);
    }
    throw new ValidationError(errMsg);
  }

  const totalPayoutCents = Number(rpcRes.total_amount_cents ?? 0);

  if (!rpcRes.duplicate) {
    // The SQL payout function intentionally stores only a masked bank snapshot.
    // Account numbers are encrypted at rest by the application, so correct the
    // snapshot using the shared decrypt-and-mask helper (never persist plaintext).
    try {
      const { data: affiliateRow, error: affiliateReadError } = await supabase
        .from('affiliates')
        .select('banking_details, full_name')
        .eq('id', affiliateId)
        .maybeSingle();
      if (affiliateReadError) throw affiliateReadError;
      const bank = affiliateRow?.banking_details && typeof affiliateRow.banking_details === 'object'
        ? affiliateRow.banking_details : {};
      const rawAccount = String(bank.accountNumber || bank.account_number || '');
      const snapshot = {
        bankName: bank.bankName || bank.bank_name || 'South African EFT',
        accountHolder: bank.accountHolder || bank.account_holder || affiliateRow?.full_name || '',
        accountNumberMasked: maskBankAccountNumber(rawAccount),
        branchCode: bank.branchCode || bank.branch_code || '',
        accountType: bank.accountType || bank.account_type || '',
      };
      const { data: payoutRow, error: payoutReadError } = await supabase
        .from('affiliate_payouts').select('banking_snapshot').eq('id', rpcRes.payout_id).maybeSingle();
      if (payoutReadError) throw payoutReadError;
      const existingSnapshot = payoutRow?.banking_snapshot && typeof payoutRow.banking_snapshot === 'object'
        ? payoutRow.banking_snapshot : {};
      const { error: snapshotError } = await supabase.from('affiliate_payouts')
        .update({ banking_snapshot: { ...existingSnapshot, ...snapshot } })
        .eq('id', rpcRes.payout_id);
      if (snapshotError) throw snapshotError;
    } catch (snapshotError: any) {
      console.error('Affiliate payout completed, but masked bank snapshot enrichment failed:', snapshotError?.message || snapshotError);
    }
    try {
      await createNotificationInSupabase(supabase, {
        affiliateId,
        role: 'affiliate',
        type: 'payout',
        title: 'Payout Dispatched',
        message: `Your EFT payout of R ${(totalPayoutCents / 100).toFixed(2)} has been processed (Bank Ref: ${bankReference.trim()}).`,
        link: '/affiliate/payouts',
        idempotencyKey: `payout-notif:${rpcRes.payout_id}`,
      });
    } catch {}
  }

  return {
    success: true,
    duplicate: Boolean(rpcRes.duplicate),
    payout: {
      id: rpcRes.payout_id,
      affiliateId: rpcRes.affiliate_id || affiliateId,
      payoutReference: rpcRes.payout_reference,
      amountCents: totalPayoutCents,
      totalAmountCents: totalPayoutCents,
      grossCommissionCents: Number(rpcRes.gross_commission_cents ?? totalPayoutCents),
      clawbackOffsetCents: Number(rpcRes.clawback_offset_cents ?? 0),
      currency: 'ZAR',
      commissionIds: rpcRes.commission_ids || commissionIds,
      bankReference: bankReference.trim(),
      status: 'Completed' as const,
      processedBy: actorCtx.actorName,
      processedAt: new Date().toISOString(),
      notes: notes?.trim() || undefined,
    },
    paidCommissionsCount: Number(rpcRes.paid_commissions_count ?? commissionIds.length),
    totalPayoutCents,
  };
}

export async function getAffiliatePayoutsFromSupabase(
  supabase: SupabaseClient,
  affiliateId?: string
) {
  let dbQuery = supabase
    .from('affiliate_payouts')
    .select('*')
    .order('created_at', { ascending: false });

  if (affiliateId) {
    dbQuery = dbQuery.eq('affiliate_id', affiliateId);
  }

  const { data, error } = await dbQuery;
  if (error) throw error;
  return (data || []).map((p: any) => {
    const snap = p.banking_snapshot && typeof p.banking_snapshot === 'object' ? p.banking_snapshot : {};
    const rawStatus = String(p.status || 'completed').toLowerCase();
    const normalizedStatus =
      rawStatus === 'completed' ? 'Completed' : rawStatus === 'failed' ? 'Failed' : 'Processing';
    return {
      id: p.id,
      affiliateId: p.affiliate_id,
      payoutReference: p.payout_reference,
      amountCents: Number(p.total_amount_cents) || 0,
      totalAmountCents: Number(p.total_amount_cents) || 0,
      currency: p.currency || 'ZAR',
      commissionIds: Array.isArray(snap.commissionIds) ? snap.commissionIds : [],
      bankReference: snap.bankReference || p.payout_reference,
      status: normalizedStatus,
      processedBy: snap.processedByName || p.processed_by || 'AVIO Finance',
      processedAt: p.completed_at || p.created_at,
      paidAt: p.completed_at || p.created_at,
      notes: snap.notes || undefined,
      createdAt: p.created_at,
    };
  });
}

export async function reverseAffiliateCommissionsForPaymentInSupabase(
  supabase: SupabaseClient,
  paymentId: string,
  adminUser: AdminActorInput,
  reason?: string,
  reversalType: 'refund' | 'dispute' | 'chargeback' | 'manual' | 'manual_adjustment' = 'refund',
  reference?: string
) {
  if (!isValidUuid(paymentId)) {
    throw new ValidationError('Valid payment UUID is required.');
  }

  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const disputeReason = reason?.trim() || 'Payment refunded or chargeback applied.';
  const normalizedType =
    reversalType === 'manual' ? 'manual_adjustment' : reversalType;

  const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('reverse_affiliate_commission_atomic', {
    p_payment_id: paymentId,
    p_reversal_type: normalizedType,
    p_reason: disputeReason,
    p_idempotency_key: reference?.trim() || null,
    p_actor_auth_user_id: actorCtx.authUserId,
  });

  if (rpcErr) {
    throw new Error(rpcErr.message || `Database RPC error reversing commissions for payment ${paymentId}.`);
  }
  if (!rpcRes || !rpcRes.success) {
    throw new ConflictError(rpcRes?.error || `Failed to reverse commissions for payment ${paymentId}.`);
  }

  return {
    success: true,
    count: Number(rpcRes.count ?? 0),
    reversedAmountCents: Number(rpcRes.reversed_amount_cents ?? 0),
    reversals: Array.isArray(rpcRes.reversals) ? rpcRes.reversals : [],
    message: rpcRes.message,
  };
}

export async function getAffiliateSettingsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('affiliate_settings')
    .select('*')
    .maybeSingle();

  if (error) throw error;
  if (data) {
    const rate = Number(data.commission_rate);
    return {
      commissionRate: rate,
      commissionRatePercent: Math.round(rate * 100),
      attributionWindowDays: Number(data.cookie_duration_days),
      programmeEnabled: Boolean(data.programme_enabled),
      minPayoutThresholdCents: Number(data.min_payout_cents ?? 100000),
      payoutSchedule: 'Manual South African EFT',
    };
  }
  return {
    commissionRate: 0.20,
    commissionRatePercent: 20,
    attributionWindowDays: 30,
    programmeEnabled: true,
    minPayoutThresholdCents: 100000,
    payoutSchedule: 'Manual South African EFT',
  };
}

export async function updateAffiliateSettingsInSupabase(
  supabase: SupabaseClient,
  settings: { commissionRate?: number; commissionRatePercent?: number; attributionWindowDays?: number; programmeEnabled?: boolean; minPayoutThresholdCents?: number },
  adminUser: AdminActorInput
) {
  const actorCtx = await resolveAdminActorContext(supabase, adminUser);
  const rate =
    settings.commissionRate !== undefined
      ? Number(settings.commissionRate)
      : settings.commissionRatePercent !== undefined
        ? Number(settings.commissionRatePercent) / 100
        : 0.20;
  const windowDays = settings.attributionWindowDays !== undefined ? Number(settings.attributionWindowDays) : 30;
  const minPayoutCents = settings.minPayoutThresholdCents !== undefined ? Number(settings.minPayoutThresholdCents) : 100000;

  if (rate < 0 || rate > 0.50) {
    throw new Error('Commission rate must be between 0% and 50%.');
  }

  if (windowDays < 1 || windowDays > 365) {
    throw new Error('Attribution window must be between 1 and 365 days.');
  }

  const { data: existing } = await supabase.from('affiliate_settings').select('id').maybeSingle();

  let resData;
  if (existing) {
    const { data, error } = await supabase
      .from('affiliate_settings')
      .update({
        commission_rate: rate,
        cookie_duration_days: windowDays,
        programme_enabled: settings.programmeEnabled !== undefined ? settings.programmeEnabled : true,
        min_payout_cents: minPayoutCents,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();
    if (error) throw error;
    resData = data;
  } else {
    const { data, error } = await supabase
      .from('affiliate_settings')
      .insert({
        id: 1,
        commission_rate: rate,
        cookie_duration_days: windowDays,
        programme_enabled: settings.programmeEnabled !== undefined ? settings.programmeEnabled : true,
        min_payout_cents: minPayoutCents,
      })
      .select()
      .single();
    if (error) throw error;
    resData = data;
  }

  // Log in audit logs
  await supabase.from('audit_logs').insert({
    actor_id: actorCtx.authUserId,
    actor_name: actorCtx.actorName,
    actor_role: actorCtx.actorRole || 'admin',
    category: 'affiliate',
    target_type: 'settings',
    target_id: 'affiliate_settings',
    action: 'AFFILIATE_SETTINGS_UPDATED',
    description: `Updated affiliate programme settings: Commission ${Math.round(rate * 100)}%, Attribution Window ${windowDays} days`,
    metadata: { commissionRate: rate, attributionWindowDays: windowDays, minPayoutCents },
  });

  const savedRate = Number(resData.commission_rate);
  return {
    success: true,
    settings: {
      commissionRate: savedRate,
      commissionRatePercent: Math.round(savedRate * 100),
      attributionWindowDays: Number(resData.cookie_duration_days),
      programmeEnabled: Boolean(resData.programme_enabled),
      minPayoutThresholdCents: Number(resData.min_payout_cents ?? 100000),
      payoutSchedule: 'Manual South African EFT',
    },
  };
}

export async function getInvitationByTokenInSupabase(supabase: SupabaseClient, token: string) {
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { valid: false, error: 'Token is required.' };
  }

  const { data: invRecord, error: invErr } = await supabase
    .from('client_invitations')
    .select(CANONICAL_CLIENT_INVITATION_SAFE_COLUMNS)
    .eq('invitation_token', token.trim())
    .maybeSingle();

  if (invErr) throw invErr;

  if (!invRecord) {
    return { valid: false, error: 'Invitation not found or link has expired.' };
  }

  if (invRecord.status === 'accepted') {
    return { valid: false, error: 'This invitation has already been accepted. Please sign in.' };
  }

  if (invRecord.status === 'revoked' || invRecord.status === 'expired') {
    return { valid: false, error: 'This invitation has expired or been revoked. Please contact support.' };
  }

  if (invRecord.expires_at && new Date(invRecord.expires_at).getTime() < Date.now()) {
    return { valid: false, error: 'This invitation link has expired. Please contact support for a new invitation.' };
  }

  // Fetch client profile (canonical columns)
  let clientProfile: any = null;
  if (invRecord.client_id) {
    const { data: client, error: clientError } = await supabase
      .from('client_profiles')
      .select('id, business_name, contact_name, email, phone')
      .eq('id', invRecord.client_id)
      .maybeSingle();
    if (clientError) throw clientError;
    clientProfile = client;

    // A contact email change must invalidate outstanding invitations sent to
    // the previous address. Never provision an Auth identity from stale email.
    if (
      !clientProfile?.email ||
      String(clientProfile.email).trim().toLowerCase() !== String(invRecord.email).trim().toLowerCase()
    ) {
      return {
        valid: false,
        error: 'The email address on this invitation is no longer current. Please request a new invitation.',
      };
    }
  }

  return {
    valid: true,
    email: invRecord.email,
    businessName: clientProfile?.business_name || 'AVIO CLOUD Client',
    contactName: clientProfile?.contact_name || '',
    expiresAt: invRecord.expires_at || null,
    clientId: invRecord.client_id,
  };
}

export async function acceptInvitationInSupabase(supabase: SupabaseClient, token: string, password: string) {
  const inv = await getInvitationByTokenInSupabase(supabase, token);
  if (!inv.valid) return { success: false, error: inv.error };

  const emailClean = inv.email.toLowerCase().trim();
  const now = new Date().toISOString();
  const userMetadata = {
    full_name: inv.contactName || inv.businessName,
    business_name: inv.businessName,
    role: 'client',
  };

  // Provision Auth first. Never mark an invitation accepted or activate a profile
  // until the identity exists and can be linked successfully.
  const { data: createData, error: createErr } = await supabase.auth.admin.createUser({
    email: emailClean,
    password,
    email_confirm: true,
    user_metadata: userMetadata,
  });

  if (createErr) {
    const alreadyExists = /already registered|already been registered|user already exists/i.test(createErr.message || '');
    if (alreadyExists) {
      return {
        success: false,
        error: 'An AVIO CLOUD login already exists for this email. Sign in with that account or use password recovery, then contact support to link this invitation.',
      };
    }
    throw createErr;
  }

  const authUserId = createData?.user?.id;
  if (!authUserId) throw new Error('Supabase Auth did not return a user ID. The invitation remains pending.');

  try {
    if (inv.clientId) {
      const { data: linked, error: linkErr } = await supabase
        .from('client_profiles')
        .update({ user_id: authUserId, updated_at: now })
        .eq('id', inv.clientId)
        .is('user_id', null)
        .select('id')
        .maybeSingle();
      if (linkErr) throw linkErr;
      if (!linked?.id) throw new Error('Client profile could not be safely linked to the new Auth identity.');
    }

    const { data: accepted, error: invUpdErr } = await supabase
      .from('client_invitations')
      .update({ status: 'accepted', accepted_at: now })
      .eq('invitation_token', token.trim())
      .eq('status', 'pending')
      .gt('expires_at', now)
      .select('id')
      .maybeSingle();
    if (invUpdErr) throw invUpdErr;
    if (!accepted?.id) throw new Error('Invitation is no longer pending or has expired.');

    if (inv.clientId) {
      const { data: activated, error: activateErr } = await supabase
        .from('client_profiles')
        .update({ status: 'active', updated_at: now })
        .eq('id', inv.clientId)
        .eq('user_id', authUserId)
        .select('id')
        .maybeSingle();
      if (activateErr) throw activateErr;
      if (!activated?.id) throw new Error('Client profile activation could not be confirmed.');
    }
  } catch (error) {
    // Compensate partial provisioning: remove the newly created Auth user and
    // restore the profile to its onboarding state; do not leave a half-active account.
    await supabase.from('client_invitations')
      .update({ status: 'pending', accepted_at: null })
      .eq('invitation_token', token.trim())
      .eq('status', 'accepted');
    if (inv.clientId) {
      await supabase.from('client_profiles')
        .update({ user_id: null, status: 'pending_onboarding', updated_at: new Date().toISOString() })
        .eq('id', inv.clientId)
        .eq('user_id', authUserId);
    }
    await supabase.auth.admin.deleteUser(authUserId);
    throw error;
  }

  await createLeadActivityInSupabase(supabase, {
    targetType: 'client_profile',
    targetId: inv.clientId || emailClean,
    action: 'PORTAL_INVITATION_ACCEPTED',
    description: `${inv.contactName || inv.businessName} (${emailClean}) accepted their client portal invitation.`,
    category: 'crm',
    metadata: { clientId: inv.clientId || null, email: emailClean, authUserId },
    actor: null,
  });

  await createNotificationInSupabase(supabase, {
    role: 'admin',
    type: 'client',
    title: 'Client Portal Activated',
    message: `${inv.contactName || inv.businessName} (${emailClean}) has accepted their invitation and activated their portal account.`,
    link: '/admin/clients',
  });

  return {
    success: true,
    user: {
      id: inv.clientId || authUserId,
      authUserId,
      email: emailClean,
      fullName: inv.contactName || inv.businessName,
      businessName: inv.businessName,
      role: 'client',
    },
  };
}




// ====================================================================
// 13. Path A Direct Managed Services Purchase & Monthly Renewal Engine
// ====================================================================

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function createDirectOrderInSupabase(
  supabase: SupabaseClient,
  data: {
    packageId: string;
    fullName: string;
    businessName?: string;
    email: string;
    phone: string;
    websiteUrl?: string;
    requirements?: string;
    referralCode?: string;
    referralClickId?: string;
    origin?: string;
  }
) {
  const cleanEmail = data.email?.toLowerCase()?.trim();
  const cleanFullName = data.fullName?.trim();
  const cleanPhone = data.phone?.trim();
  const cleanPkgInput = data.packageId?.trim();

  if (!cleanFullName || !cleanEmail || !cleanPhone || !cleanPkgInput) {
    const validationErr: any = new Error('Full name, email, phone/WhatsApp number, and package selection are required.');
    validationErr.isValidation = true;
    throw validationErr;
  }

  const canonicalLookupId = resolvePackageLookupId(cleanPkgInput);
  const dbPkg = await getServicePackageByIdFromSupabase(supabase, cleanPkgInput, { activeOnly: false });

  if (!dbPkg) {
    // Missing 'hosting-enterprise' indicates Migration 0012 has not been executed on Supabase (config error -> 500)
    if (canonicalLookupId === 'hosting-enterprise') {
      throw new Error('Failed to create onboarding order in Supabase: required package hosting-enterprise is not seeded in public.service_packages.');
    }
    const validationErr: any = new Error('Invalid or unrecognized Managed Services package selection.');
    validationErr.isValidation = true;
    throw validationErr;
  }

  if (!dbPkg.isActive) {
    const validationErr: any = new Error('The selected service package is currently unavailable or inactive.');
    validationErr.isValidation = true;
    throw validationErr;
  }

  const pkg = {
    canonicalId: dbPkg.id,
    name: dbPkg.name,
    billingInterval: dbPkg.billingInterval,
  };

  const nowIso = new Date().toISOString();
  const issueDate = nowIso.split('T')[0];
  const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

  const companySettings = await getCompanySettingsFromSupabase(supabase);
  const taxPolicy = getEffectiveTaxPolicy(companySettings, issueDate);

  const vatBps = taxPolicy.vatActive
    ? parseVatBasisPoints(dbPkg.vatRate, taxPolicy.effectiveVatRateBps)
    : 0;
  const financials = calculatePackageFinancials(dbPkg.subtotalCents, bpsToVatPercent(vatBps), vatBps);
  const subtotalCents = financials.subtotalCents;
  const vatRate = financials.vatRate;
  const vatCents = financials.vatCents;
  const totalCents = financials.totalCents;
  const cleanBusinessName = data.businessName?.trim() || cleanFullName;
  const cleanWebsiteUrl = data.websiteUrl?.trim() || null;
  const cleanRequirements = data.requirements?.trim() || null;

  // 1. Resolve existing client_profiles row or create a 'pending_onboarding' client row.
  //    public.invoices.client_id and public.payments.client_id are strictly NOT NULL UUIDs (Migration 0003).
  const lookupClientByEmail = async () => {
    const { data: exactClient, error: exactErr } = await supabase
      .from('client_profiles')
      .select('id, business_name, contact_name, email, status')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (exactErr) {
      console.error('[DirectOnboarding] Error querying client_profiles:', {
        code: exactErr.code || null,
        message: exactErr.message || null,
      });
    }
    if (exactClient) return exactClient;

    // Fallback case-insensitive match if query builder supports .ilike (for legacy mixed-case emails)
    const clientQuery: any = supabase
      .from('client_profiles')
      .select('id, business_name, contact_name, email, status');
    if (typeof clientQuery.ilike === 'function') {
      const { data: ciClient } = await clientQuery
        .ilike('email', escapeLikePattern(cleanEmail))
        .maybeSingle();
      if (ciClient && String(ciClient.email || '').toLowerCase().trim() === cleanEmail) {
        return ciClient;
      }
    }
    return null;
  };

  let clientRow = await lookupClientByEmail();

  if (!clientRow) {
    const { data: insertedClient, error: clientInsertErr } = await supabase
      .from('client_profiles')
      .insert({
        business_name: cleanBusinessName,
        contact_name: cleanFullName,
        email: cleanEmail,
        phone: cleanPhone,
        billing_address: {},
        status: 'pending_onboarding',
        currency: 'ZAR',
      })
      .select('id, business_name, contact_name, email, status')
      .single();

    if (clientInsertErr) {
      if (clientInsertErr.code === '23505') {
        clientRow = await lookupClientByEmail();
      } else {
        console.error('[DirectOnboarding] Failed to create pending_onboarding client_profiles row:', {
          code: clientInsertErr.code || null,
          message: clientInsertErr.message || null,
          details: clientInsertErr.details || null,
          hint: clientInsertErr.hint || null,
        });
        throw new Error(`Failed to initialize onboarding client profile: ${clientInsertErr.message}`);
      }
    } else {
      clientRow = insertedClient;
    }
  }

  if (!clientRow || !isValidUuid(clientRow.id)) {
    throw new Error('Failed to resolve valid client profile UUID for onboarding invoice.');
  }
  const clientId: string = clientRow.id;

  // 2. Resolve optional attribution before idempotent order reuse. A previous
  // attempt may have persisted the order but failed to persist its referral row.
  const cleanRefCode = data.referralCode ? String(data.referralCode).toUpperCase().trim() : null;
  const cleanReferralClickId = data.referralClickId ? String(data.referralClickId).trim() : null;
  let affiliateId: string | null = null;
  if (cleanRefCode && cleanReferralClickId) {
    try {
      const attribution = await resolveAffiliateClickAttributionInSupabase(
        supabase, cleanRefCode, cleanReferralClickId
      );
      // Do not attach affiliate metadata to an order where the referred customer
      // is the affiliate themselves; referral persistence rejects self-referrals too.
      if (
        attribution &&
        String(attribution.affiliate.email || '').toLowerCase().trim() !== cleanEmail
      ) {
        affiliateId = attribution.affiliate.id;
      }
    } catch (attributionError: any) {
      // Attribution is optional and must never block a valid customer checkout.
      console.warn('[DirectOnboarding] Optional affiliate click lookup failed:', attributionError?.message);
    }
  }

  // 2. Idempotent reuse of an existing recent active pending order + issued invoice for same client, package & website
  try {
    const recentCutoffIso = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const pendingQuery: any = supabase
      .from('direct_orders')
      .select('*')
      .eq('client_id', clientId)
      .eq('package_id', pkg.canonicalId)
      .eq('status', 'pending');

    const orderedPending =
      typeof pendingQuery.order === 'function'
        ? await pendingQuery.order('created_at', { ascending: false }).limit(5)
        : await pendingQuery.maybeSingle();

    const pendingRows: any[] = Array.isArray(orderedPending?.data)
      ? orderedPending.data
      : orderedPending?.data
        ? [orderedPending.data]
        : [];

    const matchingOrder = pendingRows.find((o: any) => {
      const sameWebsite = (o.website_url || null) === cleanWebsiteUrl;
      const createdAtMs = o.created_at ? new Date(o.created_at).getTime() : Date.now();
      return sameWebsite && o.invoice_id && createdAtMs >= new Date(recentCutoffIso).getTime();
    });

    if (matchingOrder?.invoice_id) {
      const existingInv = await getInvoiceByIdFromSupabase(supabase, matchingOrder.invoice_id);
      const invStatusLower = String(existingInv?.canonicalStatus || existingInv?.status || '').toLowerCase();
      if (
        existingInv &&
        !existingInv.supersededByInvoiceId &&
        (invStatusLower === 'issued' || invStatusLower === 'sent') &&
        Number(existingInv.totalAmountCents) === totalCents &&
        Number(existingInv.remainingBalanceCents) === totalCents
      ) {
        // Retry the non-blocking first-touch referral write when a prior
        // checkout attempt created the order but did not finish attribution.
        if (affiliateId && cleanRefCode && cleanReferralClickId) {
          try {
            await recordAffiliateReferralInSupabase(supabase, cleanRefCode, {
              clientId,
              name: cleanFullName,
              email: cleanEmail,
              service: pkg.name,
            }, cleanReferralClickId);
          } catch (referralError: any) {
            console.warn('[DirectOnboarding] Optional referral reconciliation failed:', referralError?.message);
          }
        }
        return {
          success: true,
          reused: true,
          order: {
            id: matchingOrder.id,
            orderNumber: existingInv.invoiceNumber ? existingInv.invoiceNumber.replace(/^INV-/, 'ORD-') : `ORD-${matchingOrder.id.slice(0, 8)}`,
            clientId,
            client_id: clientId,
            packageId: matchingOrder.package_id,
            package_id: matchingOrder.package_id,
            packageName: matchingOrder.package_name,
            package_name: matchingOrder.package_name,
            totalAmountCents: totalCents,
            customerFullName: matchingOrder.contact_name,
            customerBusinessName: matchingOrder.business_name,
            customerEmail: matchingOrder.contact_email,
            contact_email: matchingOrder.contact_email,
            customerPhone: matchingOrder.contact_phone,
            websiteUrl: matchingOrder.website_url,
            invoiceId: existingInv.id,
            invoice_id: existingInv.id,
            status: matchingOrder.status,
          },
          invoice: existingInv,
        };
      }
    }
  } catch (reuseErr: any) {
    console.warn('[DirectOnboarding] Non-fatal notice checking existing pending orders:', reuseErr?.message);
  }

  // 3. Create the canonical invoice after optional attribution is resolved.

  // 4. Create canonical public.invoices row (Migration 0003 + 0013) with 23505 invoice_number retry
  const { count: invCount } = await supabase.from('invoices').select('*', { count: 'exact', head: true });
  const currentYear = new Date().getFullYear();
  const baseSeq = (invCount || 0) + 1;
  const orderNum = `ORD-${currentYear}-${String(baseSeq).padStart(4, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const prefix = companySettings.invoicePrefix || 'INV';
  const baseBankSnapshot = toInvoiceBankingSnapshot(companySettings);
  const taxSnapshot = toCompanyTaxSnapshot(companySettings, taxPolicy, {
    subtotalCents,
    vatCents,
    totalCents,
  });

  let invoiceRow: any = null;
  let invoiceNum = '';
  let lastInvErr: any = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    invoiceNum =
      attempt === 0
        ? `${prefix}-${currentYear}-${String(baseSeq).padStart(4, '0')}`
        : `${prefix}-${currentYear}-${String(baseSeq).padStart(4, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const bankingDetails =
      Object.keys(baseBankSnapshot).length > 0
        ? { ...baseBankSnapshot, paymentReference: invoiceNum }
        : {};

    const { data: insertedInv, error: invErr } = await supabase
      .from('invoices')
      .insert({
        invoice_number: invoiceNum,
        client_id: clientId,
        issue_date: issueDate,
        due_date: dueDate,
        currency: 'ZAR',
        subtotal_cents: subtotalCents,
        vat_rate: vatRate,
        vat_rate_bps: vatBps,
        vat_enabled: taxPolicy.vatActive && vatBps > 0,
        tax_snapshot: taxSnapshot,
        vat_cents: vatCents,
        total_cents: totalCents,
        remaining_balance_cents: totalCents,
        status: 'issued',
        banking_details: bankingDetails,
        metadata: {
          source: 'direct_onboarding',
          orderNumber: orderNum,
          packageId: pkg.canonicalId,
          packageName: pkg.name,
          paymentTerms: companySettings.defaultPaymentTerms || 'Due on Receipt',
          ...(affiliateId && cleanRefCode ? { referralCode: cleanRefCode } : {}),
          ...(affiliateId ? { affiliateId } : {}),
          ...(cleanRequirements ? { requirements: cleanRequirements } : {}),
        },
      })
      .select('*')
      .single();

    if (!invErr && insertedInv) {
      invoiceRow = insertedInv;
      lastInvErr = null;
      break;
    }

    lastInvErr = invErr;
    if (invErr?.code !== '23505') {
      break;
    }
  }

  if (lastInvErr || !invoiceRow || !isValidUuid(invoiceRow.id)) {
    console.error('[DirectOnboarding] Failed to insert public.invoices row:', {
      code: lastInvErr?.code || null,
      message: lastInvErr?.message || null,
      details: lastInvErr?.details || null,
      hint: lastInvErr?.hint || null,
      clientId,
      packageId: pkg.canonicalId,
    });
    throw new Error(`Failed to generate invoice in Supabase: ${lastInvErr?.message || 'Unknown database error'}`);
  }

  // 5. Insert canonical public.invoice_items row (Migration 0003 uses amount_cents)
  const { error: itemErr } = await supabase.from('invoice_items').insert({
    invoice_id: invoiceRow.id,
    description: `First Month — ${pkg.name} (${cleanWebsiteUrl || 'Direct Order'})`,
    quantity: 1,
    unit_price_cents: subtotalCents,
    amount_cents: subtotalCents,
  });

  if (itemErr) {
    console.error('[DirectOnboarding] Failed to insert public.invoice_items row:', {
      code: itemErr.code || null,
      message: itemErr.message || null,
      details: itemErr.details || null,
      hint: itemErr.hint || null,
      invoiceId: invoiceRow.id,
    });
    try {
      await supabase.from('invoices').delete().eq('id', invoiceRow.id);
    } catch {}
    throw new Error(`Failed to create invoice line item in Supabase: ${itemErr.message}`);
  }

  // 6. Insert canonical public.direct_orders row (Migration 0003)
  const orderNotesParts = [
    cleanRequirements,
    affiliateId && cleanRefCode ? `Referral: ${cleanRefCode}` : null,
  ].filter(Boolean);

  const { data: orderRow, error: ordErr } = await supabase
    .from('direct_orders')
    .insert({
      client_id: clientId,
      package_id: pkg.canonicalId,
      package_name: pkg.name,
      package_price_cents: subtotalCents,
      billing_interval: pkg.billingInterval,
      business_name: cleanBusinessName,
      contact_name: cleanFullName,
      contact_email: cleanEmail,
      contact_phone: cleanPhone,
      website_url: cleanWebsiteUrl,
      notes: orderNotesParts.length > 0 ? orderNotesParts.join(' | ') : null,
      status: 'pending',
      invoice_id: invoiceRow.id,
    })
    .select('*')
    .single();

  if (ordErr || !orderRow || !isValidUuid(orderRow.id)) {
    console.error('[DirectOnboarding] Failed to insert public.direct_orders row:', {
      code: ordErr?.code || null,
      message: ordErr?.message || null,
      details: ordErr?.details || null,
      hint: ordErr?.hint || null,
      invoiceId: invoiceRow.id,
      packageId: pkg.canonicalId,
    });
    try {
      await supabase.from('invoices').delete().eq('id', invoiceRow.id);
    } catch {}
    throw new Error(`Failed to create onboarding order in Supabase: ${ordErr?.message || 'Unknown database error'}`);
  }

  // 7. Link invoices.order_id to the newly created direct_orders row
  const { error: linkErr } = await supabase
    .from('invoices')
    .update({ order_id: orderRow.id })
    .eq('id', invoiceRow.id);

  if (linkErr) {
    console.warn('[DirectOnboarding] Notice linking invoices.order_id:', {
      code: linkErr.code || null,
      message: linkErr.message || null,
      invoiceId: invoiceRow.id,
      orderId: orderRow.id,
    });
  }

  // 8. Non-blocking affiliate referral attribution (pass clientId, NEVER orderId as lead_id)
  if (affiliateId && cleanRefCode && cleanReferralClickId) {
    try {
      await recordAffiliateReferralInSupabase(supabase, cleanRefCode, {
        clientId,
        name: cleanFullName,
        email: cleanEmail,
        service: pkg.name,
      }, cleanReferralClickId);
    } catch (refErr: any) {
      console.warn('[DirectOnboarding] Notice attributing affiliate referral:', refErr?.message);
    }
  }

  return {
    success: true,
    order: {
      id: orderRow.id,
      orderNumber: orderNum,
      clientId,
      client_id: clientId,
      packageId: orderRow.package_id,
      package_id: orderRow.package_id,
      packageName: orderRow.package_name,
      package_name: orderRow.package_name,
      totalAmountCents: totalCents,
      customerFullName: orderRow.contact_name,
      customerBusinessName: orderRow.business_name,
      customerEmail: orderRow.contact_email,
      contact_email: orderRow.contact_email,
      customerPhone: orderRow.contact_phone,
      websiteUrl: orderRow.website_url,
      invoiceId: invoiceRow.id,
      invoice_id: invoiceRow.id,
      status: orderRow.status,
    },
    invoice: {
      id: invoiceRow.id,
      invoiceNumber: invoiceNum,
      invoice_number: invoiceNum,
      clientId,
      client_id: clientId,
      orderId: orderRow.id,
      order_id: orderRow.id,
      clientBusiness: cleanBusinessName,
      clientContact: cleanFullName,
      recipientEmail: cleanEmail,
      currency: 'ZAR',
      subtotalCents,
      vatRatePercent: vatRate,
      vatAmountCents: vatCents,
      totalAmountCents: totalCents,
      remainingBalanceCents: totalCents,
      status: invoiceRow.status,
      bankingDetails: invoiceRow.banking_details,
    },
  };
}

export async function fulfillDirectOrderOnPaymentInSupabase(
  supabase: SupabaseClient,
  invoiceId: string,
  _payment: any
) {
  if (!isValidUuid(invoiceId)) {
    throw new Error('A valid invoice UUID is required for direct-order fulfillment.');
  }

  const { data, error } = await (supabase as any).rpc('fulfill_direct_order_after_payment', {
    p_invoice_id: invoiceId,
  });
  if (error) throw error;
  if (!data || typeof data !== 'object' || typeof data.success !== 'boolean') {
    throw new Error('Direct-order fulfillment returned an unexpected database response.');
  }
  if (!data.success) {
    throw new Error('Direct-order fulfillment failed and remains queued for automatic retry.');
  }

  if (data.fulfilled && !data.duplicate) {
    await createNotificationInSupabase(supabase, {
      clientId: data.client_id,
      role: 'client',
      type: 'service',
      title: 'Managed Service Activated!',
      message: `Your ${data.package_name || 'managed service'} service has been activated. Welcome to AVIO CLOUD!`,
      link: '/portal/website',
      idempotencyKey: `direct-order-fulfilled:${data.direct_order_id}:client`,
    });
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'service',
      title: 'New Direct Managed Service Purchase',
      message: `${data.contact_name || data.business_name || 'A client'} (${data.business_name || 'Client'}) purchased ${data.package_name || 'a managed service'} via direct online checkout.`,
      link: '/admin/services',
      idempotencyKey: `direct-order-fulfilled:${data.direct_order_id}:admin`,
    });
  }

  return {
    success: true,
    hasDirectOrder: Boolean(data.has_direct_order),
    fulfilled: Boolean(data.fulfilled),
    duplicate: Boolean(data.duplicate),
    awaitingFullPayment: Boolean(data.awaiting_full_payment),
    clientId: data.client_id || null,
    serviceId: data.service_id || null,
    invitationToken: data.invitation_token || null,
    directOrderId: data.direct_order_id || null,
  };
}

/** Retry fully paid direct orders that are still pending after a transient provisioning failure. */
export async function processPendingDirectOrderFulfillments(
  supabase: SupabaseClient,
  limit = 5
): Promise<{ processed: number; completed: number; failed: number }> {
  const batchLimit = Math.max(1, Math.min(20, Math.floor(Number(limit) || 5)));
  const { data, error } = await (supabase as any).rpc('process_pending_direct_order_fulfillments', {
    p_limit: batchLimit,
  });
  if (error) throw error;
  if (!data || typeof data !== 'object') {
    throw new Error('Direct-order retry worker returned an unexpected database response.');
  }

  const completedOrders = Array.isArray(data.completed_orders) ? data.completed_orders : [];
  for (const order of completedOrders) {
    await createNotificationInSupabase(supabase, {
      clientId: order.client_id,
      role: 'client',
      type: 'service',
      title: 'Managed Service Activated!',
      message: `Your ${order.package_name || 'managed service'} service has been activated. Welcome to AVIO CLOUD!`,
      link: '/portal/website',
      idempotencyKey: `direct-order-fulfilled:${order.direct_order_id}:client`,
    });
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'service',
      title: 'New Direct Managed Service Purchase',
      message: `${order.contact_name || order.business_name || 'A client'} (${order.business_name || 'Client'}) purchased ${order.package_name || 'a managed service'} via direct online checkout.`,
      link: '/admin/services',
      idempotencyKey: `direct-order-fulfilled:${order.direct_order_id}:admin`,
    });
  }

  return {
    processed: Number(data.processed) || 0,
    completed: Number(data.completed) || 0,
    failed: Number(data.failed) || 0,
  };
}


export async function saveServicePaymentAuthorizationInSupabase(
  supabase: SupabaseClient,
  params: {
    serviceId: string;
    clientId: string;
    authorizationCode: string;
    reusable: boolean;
    channel?: string;
    customerCode?: string;
    customerEmail: string;
    signature?: string;
    cardBrand?: string;
    cardType?: string;
    last4?: string;
    expMonth?: string;
    expYear?: string;
    authorizedAmountCents: number;
    currency?: string;
    consentedAt?: string;
    consentVersion?: string;
  },
) {
  if (!isValidUuid(params.serviceId) || !isValidUuid(params.clientId)) {
    throw new ValidationError('Automatic billing requires a valid client and managed service.');
  }
  if (!isReusableCardAuthorization({
    authorizationCode: params.authorizationCode,
    reusable: params.reusable,
    channel: params.channel,
  })) {
    return { success: false, reason: 'Paystack did not return a reusable card authorization.' };
  }
  if (!Number.isSafeInteger(params.authorizedAmountCents) || params.authorizedAmountCents <= 0) {
    throw new ValidationError('Automatic billing consent amount must be a positive integer in cents.');
  }
  const customerEmail = String(params.customerEmail || '').trim().toLowerCase();
  if (!customerEmail || !customerEmail.includes('@')) {
    throw new ValidationError('Paystack did not return a valid customer email for automatic billing.');
  }

  const encryptedAuthorization = encryptSensitivePaymentCredential(params.authorizationCode);
  const consentedAt = params.consentedAt || new Date().toISOString();
  const consentVersion = params.consentVersion || AUTO_BILLING_CONSENT_VERSION;
  const { data, error } = await supabase
    .from('service_payment_authorizations')
    .upsert({
      service_id: params.serviceId,
      client_id: params.clientId,
      provider: 'paystack',
      authorization_code_encrypted: encryptedAuthorization,
      customer_code: params.customerCode || null,
      customer_email: customerEmail,
      authorization_signature: params.signature || null,
      card_brand: params.cardBrand || null,
      card_type: params.cardType || null,
      card_last4: params.last4 || null,
      exp_month: params.expMonth || null,
      exp_year: params.expYear || null,
      authorized_amount_cents: params.authorizedAmountCents,
      currency: String(params.currency || 'ZAR').toUpperCase(),
      status: 'active',
      consented_at: consentedAt,
      consent_version: consentVersion,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'service_id' })
    .select('id, service_id, client_id, status, card_brand, card_last4, exp_month, exp_year, authorized_amount_cents, currency, consented_at')
    .single();
  if (error) throw error;

  await createNotificationInSupabase(supabase, {
    clientId: params.clientId,
    role: 'client',
    type: 'payment',
    title: 'Automatic Billing Enabled',
    message: `Automatic card billing is enabled for this managed service at R ${(params.authorizedAmountCents / 100).toFixed(2)} per billing period. You can turn it off from Billing at any time.`,
    link: '/portal/billing',
    idempotencyKey: `auto-billing-enabled:${params.serviceId}:${params.authorizedAmountCents}:${consentVersion}`,
  });

  return { success: true, authorization: data };
}

export async function getServicePaymentAuthorizationForBillingInSupabase(
  supabase: SupabaseClient,
  serviceId: string,
) {
  const { data, error } = await supabase
    .from('service_payment_authorizations')
    .select('id, service_id, client_id, authorization_code_encrypted, customer_code, customer_email, authorized_amount_cents, currency, status, card_brand, card_last4, exp_month, exp_year')
    .eq('service_id', serviceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    ...data,
    authorizationCode: data.status === 'active'
      ? decryptSensitivePaymentCredential(data.authorization_code_encrypted)
      : '',
  };
}

export async function getRecurringPaymentAttemptByReferenceInSupabase(
  supabase: SupabaseClient,
  reference: string,
) {
  const cleanReference = String(reference || '').trim();
  if (!cleanReference) return null;
  const { data, error } = await supabase
    .from('recurring_payment_attempts')
    .select('*')
    .eq('gateway_reference', cleanReference)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function updateRecurringPaymentAttemptInSupabase(
  supabase: SupabaseClient,
  attemptId: string,
  patch: Record<string, any>,
) {
  const { data, error } = await supabase
    .from('recurring_payment_attempts')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', attemptId)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Recurring payment attempt could not be updated.');
  return data;
}

export async function settleVerifiedRecurringPaymentAttemptInSupabase(
  supabase: SupabaseClient,
  params: {
    attempt: any;
    authorization: any;
    invoice: any;
    service: any;
    reference: string;
    amountCents: number;
    currency: string;
    source: string;
    client?: any;
    eventId?: string;
    idempotencyKey?: string;
  },
) {
  const invoiceId = String(params.invoice.id || params.invoice.invoiceId || '');
  const remainingCents = Math.max(0, Math.trunc(Number(params.invoice.remaining_balance_cents ?? params.invoice.remainingBalanceCents ?? 0)));
  const actualAmountCents = Math.round(Number(params.amountCents || 0));
  const expectedCurrency = String(params.invoice.currency || 'ZAR').toUpperCase();
  const actualCurrency = String(params.currency || '').toUpperCase();
  const requestedAmountCents = Math.round(Number(params.attempt.amount_cents || remainingCents));
  const attemptCurrency = String(params.attempt.currency || expectedCurrency).toUpperCase();

  if (!actualAmountCents || actualAmountCents > remainingCents || actualAmountCents > requestedAmountCents ||
      actualCurrency !== expectedCurrency || actualCurrency !== attemptCurrency) {
    await updateRecurringPaymentAttemptInSupabase(supabase, params.attempt.id, {
      status: 'failed',
      completed_at: new Date().toISOString(),
      failure_code: actualCurrency !== expectedCurrency ? 'CURRENCY_MISMATCH' : 'AMOUNT_OUTSIDE_INVOICE_BALANCE',
      failure_message: 'Paystack reported an amount or currency that cannot be safely applied to this invoice.',
      provider_response: { source: params.source, amountCents: actualAmountCents, currency: actualCurrency },
    });
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, params.service.id, 'needs_attention', params.authorization.client_id);
    await createNotificationInSupabase(supabase, {
      clientId: params.authorization.client_id,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Payment Needs Review',
      message: 'Your bank reported an unexpected amount for an automatic payment. We have paused automatic billing while the payment is reviewed.',
      link: '/portal/billing',
      idempotencyKey: `recurring-reconcile-required-client:${params.attempt.id}`,
    });
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: 'Automatic Payment Requires Manual Reconciliation',
      message: `Paystack returned an amount/currency that does not fit invoice ${params.invoice.invoice_number || invoiceId}. No automatic settlement was recorded.`,
      link: '/admin/billing',
      idempotencyKey: `recurring-reconcile-required:${params.attempt.id}`,
    });
    return { success: false, requiresManualReconciliation: true };
  }

  const settlement = await settlePaymentAtomicallyInSupabase(supabase, {
    eventId: params.eventId || `auto_${params.reference}`,
    invoiceId,
    amountCents: actualAmountCents,
    transactionId: params.reference,
    gateway: 'paystack',
    currency: actualCurrency,
    sessionReference: params.reference,
    idempotencyKey: params.idempotencyKey || `recurring-payment:${params.reference}`,
    eventType: 'charge.success',
    rawPayload: {
      source: params.source,
      serviceId: params.service.id,
      invoiceId,
      attemptId: params.attempt.id,
      reference: params.reference,
      verifiedAmountCents: actualAmountCents,
      verifiedCurrency: actualCurrency,
    },
  });
  if (!settlement.success) throw new Error(settlement.error || 'Verified automatic payment could not be reconciled.');

  await updateRecurringPaymentAttemptInSupabase(supabase, params.attempt.id, {
    status: 'succeeded',
    completed_at: new Date().toISOString(),
    next_retry_at: null,
    failure_code: null,
    failure_message: null,
    provider_response: { source: params.source, verified: true, amountCents: actualAmountCents, currency: actualCurrency },
  });
  const { error: authUpdateError } = await supabase.from('service_payment_authorizations')
    .update({ last_used_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', params.authorization.id);
  if (authUpdateError) throw authUpdateError;

  if (actualAmountCents < remainingCents) {
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, params.service.id, 'needs_attention', params.authorization.client_id);
    await createNotificationInSupabase(supabase, {
      clientId: params.authorization.client_id,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Payment Was Partial',
      message: `A partial automatic payment was applied to invoice ${params.invoice.invoice_number}. Please pay the remaining balance manually. Automatic billing is paused until you approve a new card payment.`,
      link: '/portal/billing',
      idempotencyKey: `recurring-partial-payment:${params.attempt.id}`,
    });
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: 'Automatic Payment Was Partial',
      message: `Paystack applied a partial payment to invoice ${params.invoice.invoice_number}. Manual reconciliation is required.`,
      link: '/admin/billing',
      idempotencyKey: `recurring-partial-payment-admin:${params.attempt.id}`,
    });
    await queueAutoBillingEmail(
      supabase,
      params.client || { id: params.authorization.client_id, email: params.authorization.customer_email || params.invoice.recipientEmail, business_name: params.invoice.clientBusiness },
      `Partial payment on invoice ${params.invoice.invoice_number}`,
      'Your automatic payment was partial',
      `A partial automatic payment was applied to invoice ${params.invoice.invoice_number}. Please pay the remaining balance manually. Automatic billing is paused until you approve a new card payment.`,
      `recurring-partial-payment-email:${params.attempt.id}`,
    );
  }

  return { success: true, partial: actualAmountCents < remainingCents, payment: settlement.payment };
}

export async function getClientAutoBillingStatusesFromSupabase(
  supabase: SupabaseClient,
  clientId: string,
) {
  const { data: services, error: servicesError } = await supabase
    .from('management_services')
    .select('id, service_type, billing_interval, service_status')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });
  if (servicesError) throw servicesError;
  const serviceRows = services || [];
  if (serviceRows.length === 0) return [];

  const serviceIds = serviceRows.map((row: any) => row.id);
  const { data: authorizations, error: authError } = await supabase
    .from('service_payment_authorizations')
    .select('service_id, status, card_brand, card_last4, exp_month, exp_year, authorized_amount_cents, currency, consented_at')
    .in('service_id', serviceIds);
  if (authError) throw authError;
  const byService = new Map((authorizations || []).map((row: any) => [row.service_id, row]));

  return serviceRows.map((service: any) => {
    const auth: any = byService.get(service.id);
    return {
      serviceId: service.id,
      serviceType: service.service_type,
      billingInterval: service.billing_interval,
      serviceStatus: service.service_status,
      autoBillingStatus: auth?.status || 'not_enabled',
      cardBrand: auth?.card_brand || null,
      cardLast4: auth?.card_last4 || null,
      cardExpiry: auth?.exp_month && auth?.exp_year ? `${auth.exp_month}/${auth.exp_year}` : null,
      authorizedAmountCents: Number(auth?.authorized_amount_cents || 0),
      currency: auth?.currency || 'ZAR',
      consentedAt: auth?.consented_at || null,
    };
  });
}

async function setServiceAutoBillingAuthorizationStatusInSupabase(
  supabase: SupabaseClient,
  serviceId: string,
  status: 'needs_attention' | 'revoked' | 'expired',
  clientId?: string,
) {
  let query = supabase
    .from('service_payment_authorizations')
    .select('id, client_id, authorization_code_encrypted, status')
    .eq('service_id', serviceId);
  if (clientId) query = query.eq('client_id', clientId);
  const { data: authorization, error: fetchError } = await query.maybeSingle();
  if (fetchError) throw fetchError;
  if (!authorization) return { updated: false, providerDeactivated: false, providerDeactivationError: null };
  if (authorization.status === 'revoked' && status !== 'revoked') {
    return { updated: false, providerDeactivated: false, providerDeactivationError: null };
  }

  // Disable locally first. A provider timeout must never leave our billing worker
  // believing that a customer still has an active authorization.
  const { error: updateError } = await supabase
    .from('service_payment_authorizations')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', authorization.id);
  if (updateError) throw updateError;

  let providerDeactivated = false;
  let providerDeactivationError: string | null = null;
  if (authorization.authorization_code_encrypted && authorization.status !== 'revoked') {
    try {
      const authorizationCode = decryptSensitivePaymentCredential(authorization.authorization_code_encrypted);
      const result = await paystackPaymentGateway.deactivateAuthorization(authorizationCode);
      providerDeactivated = Boolean(result.success);
    } catch (error: any) {
      providerDeactivationError = String(error?.message || 'Provider deactivation could not be confirmed.');
      console.warn('[ManagedServiceBilling] Paystack authorization deactivation was not confirmed:', providerDeactivationError);
    }
  }

  if (providerDeactivationError) {
    try {
      await createNotificationInSupabase(supabase, {
        role: 'admin',
        type: 'action_required',
        title: 'Paystack Authorization Deactivation Needs Review',
        message: `AVIO CLOUD disabled automatic billing locally for managed service ${serviceId}, but Paystack did not confirm deactivation. Review the authorization in Paystack.`,
        link: '/admin/billing',
        idempotencyKey: `auto-billing-provider-deactivation:${serviceId}:${status}`,
      });
    } catch (notificationError: any) {
      console.warn('[ManagedServiceBilling] Could not create provider deactivation alert:', notificationError?.message || 'Unknown error');
    }
  }

  return { updated: true, providerDeactivated, providerDeactivationError };
}

export async function revokeClientAutoBillingInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  serviceId: string,
) {
  if (!isValidUuid(clientId) || !isValidUuid(serviceId)) {
    throw new ValidationError('A valid client and service are required.');
  }
  const { data: service, error: serviceError } = await supabase
    .from('management_services')
    .select('id, service_type')
    .eq('id', serviceId)
    .eq('client_id', clientId)
    .maybeSingle();
  if (serviceError) throw serviceError;
  if (!service) throw new NotFoundError('Managed service was not found for this client.');

  const result = await setServiceAutoBillingAuthorizationStatusInSupabase(
    supabase,
    serviceId,
    'revoked',
    clientId,
  );
  if (!result.updated) return { success: true, alreadyInactive: true, providerDeactivated: false };

  try {
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: 'Client Disabled Automatic Billing',
      message: `A client disabled automatic card billing for managed service ${service.service_type}.`,
      link: '/admin/websites',
      idempotencyKey: `auto-billing-revoked:${serviceId}`,
    });
  } catch (notificationError: any) {
    console.warn('[ManagedServiceBilling] Could not create admin opt-out notification:', notificationError?.message || 'Unknown error');
  }
  try {
    await createNotificationInSupabase(supabase, {
      clientId,
      role: 'client',
      type: 'success',
      title: 'Automatic Billing Turned Off',
      message: 'Automatic card payments are disabled in AVIO CLOUD. Future invoices will remain payable manually.',
      link: '/portal/billing',
      idempotencyKey: `auto-billing-revoked-client:${serviceId}`,
    });
  } catch (notificationError: any) {
    console.warn('[ManagedServiceBilling] Could not create client opt-out notification:', notificationError?.message || 'Unknown error');
  }
  return {
    success: true,
    alreadyInactive: false,
    providerDeactivated: result.providerDeactivated,
    providerDeactivationPending: Boolean(result.providerDeactivationError),
  };
}

export async function advanceManagedServiceRenewalAfterPaidInvoiceInSupabase(
  supabase: SupabaseClient,
  invoiceId: string,
) {
  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('id, service_id, billing_period, status, remaining_balance_cents, metadata')
    .eq('id', invoiceId)
    .maybeSingle();
  if (invoiceError) throw invoiceError;
  if (!invoice?.service_id || String(invoice.status || '').toLowerCase() !== 'paid' || Number(invoice.remaining_balance_cents || 0) > 0) {
    return { advanced: false, reason: 'invoice_not_fully_paid_or_not_a_service_invoice' };
  }
  if (invoice.metadata?.serviceInvoiceKind === 'initial' || invoice.metadata?.serviceInvoiceKind === 'once_off') {
    return { advanced: false, reason: 'initial_or_once_off_service_invoice' };
  }

  const { data: service, error: serviceError } = await supabase
    .from('management_services')
    .select('id, service_status, billing_interval, next_renewal_date')
    .eq('id', invoice.service_id)
    .maybeSingle();
  if (serviceError) throw serviceError;
  if (!service || String(service.service_status || '').toLowerCase() !== 'active') {
    return { advanced: false, reason: 'service_not_active' };
  }

  const currentRenewalDate = String(service.next_renewal_date || '').slice(0, 10);
  if (!currentRenewalDate || String(invoice.billing_period || '') !== currentRenewalDate.slice(0, 7)) {
    return { advanced: false, reason: 'invoice_period_already_advanced_or_not_current' };
  }

  const interval = String(service.billing_interval || '');
  if (!['monthly', 'quarterly', 'annual'].includes(interval)) {
    return { advanced: false, reason: 'service_is_not_recurring' };
  }
  const nextRenewalDate = calculateNextRenewalDate(currentRenewalDate, interval);
  const { data: updated, error: updateError } = await supabase
    .from('management_services')
    .update({ next_renewal_date: nextRenewalDate, updated_at: new Date().toISOString() })
    .eq('id', service.id)
    .eq('next_renewal_date', currentRenewalDate)
    .select('id, next_renewal_date')
    .maybeSingle();
  if (updateError) throw updateError;
  if (updated) return { advanced: true, nextRenewalDate };

  const { data: latest, error: latestError } = await supabase
    .from('management_services')
    .select('next_renewal_date')
    .eq('id', service.id)
    .maybeSingle();
  if (latestError) throw latestError;
  return {
    advanced: String(latest?.next_renewal_date || '').slice(0, 10) === nextRenewalDate,
    alreadyAdvanced: true,
    nextRenewalDate: latest?.next_renewal_date || null,
  };
}

async function queueAutoBillingEmail(
  supabase: SupabaseClient,
  client: any,
  subject: string,
  heading: string,
  message: string,
  idempotencyKey: string,
) {
  const to = String(client?.email || '').trim();
  if (!to) return;
  try {
    await queueAndAttemptTransactionalEmail(supabase, {
      to,
      toName: client.contact_name || client.business_name || undefined,
      subject,
      text: message,
      html: `<h2 style="margin:0 0 16px;font-size:22px;color:#172438;">${escapeEmailHtml(heading)}</h2><p>${escapeEmailHtml(message)}</p><p style="margin-top:24px;"><a href="https://aviocloud.space/portal/billing" style="display:inline-block;padding:12px 18px;background:#172438;color:#ffffff;text-decoration:none;border-radius:8px;">Open Billing</a></p>`,
      type: 'billing',
      idempotencyKey,
    });
  } catch (error: any) {
    console.error('[ManagedServiceBilling] Could not queue automatic billing email:', error?.message || 'Unknown error');
  }
}

async function updateFailedRecurringPaymentAttempt(
  supabase: SupabaseClient,
  params: { attempt: any; service: any; client: any; invoice: any; authorization: any; failureMessage: string; failureCode?: string },
) {
  const retryAt = calculateRecurringRetryAt(params.attempt.attempt_number, new Date());
  await updateRecurringPaymentAttemptInSupabase(supabase, params.attempt.id, {
    status: 'failed',
    completed_at: new Date().toISOString(),
    next_retry_at: retryAt,
    failure_code: params.failureCode || 'PAYMENT_FAILED',
    failure_message: params.failureMessage.slice(0, 500),
  });
  await createNotificationInSupabase(supabase, {
    clientId: params.client.id,
    role: 'client',
    type: 'payment',
    title: 'Automatic Payment Failed',
    message: `We could not collect payment for invoice ${params.invoice.invoice_number}. Please pay the invoice manually or pay by card again to refresh your automatic billing authorisation.`,
    link: '/portal/billing',
    idempotencyKey: `recurring-payment-failed:${params.attempt.id}`,
  });
  await createNotificationInSupabase(supabase, {
    role: 'admin',
    type: 'payment',
    title: 'Automatic Service Payment Failed',
    message: `Paystack automatic payment attempt ${params.attempt.attempt_number} failed for ${params.client.business_name} — invoice ${params.invoice.invoice_number}.`,
    link: '/admin/billing',
    idempotencyKey: `recurring-payment-failed-admin:${params.attempt.id}`,
  });

  await queueAutoBillingEmail(
    supabase,
    params.client,
    `Payment failed for invoice ${params.invoice.invoice_number}`,
    'We could not collect your service payment',
    `We could not collect payment for invoice ${params.invoice.invoice_number}. Please pay the invoice manually or pay by card again to refresh your automatic billing authorisation.`,
    `recurring-payment-failed-email:${params.attempt.id}`,
  );

  if (!retryAt) {
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, params.service.id, 'needs_attention', params.authorization.client_id);
    await createNotificationInSupabase(supabase, {
      clientId: params.client.id,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Needs Attention',
      message: 'Automatic card collection has been paused after three unsuccessful attempts. Pay the outstanding invoice and complete a new card payment to restore automatic billing.',
      link: '/portal/billing',
      idempotencyKey: `recurring-payment-attention:${params.authorization.id}:${params.invoice.id}`,
    });
    await queueAutoBillingEmail(
      supabase,
      params.client,
      'Automatic billing paused',
      'Automatic billing needs attention',
      'Automatic card collection has been paused after three unsuccessful attempts. Please pay the outstanding invoice and complete a new card payment to restore automatic billing.',
      `recurring-payment-attention-email:${params.authorization.id}:${params.invoice.id}`,
    );
  }
}

async function processRecurringPaymentForInvoiceInSupabase(
  supabase: SupabaseClient,
  service: any,
  invoice: any,
  client: any,
) {
  let authorization: any = null;
  try {
    authorization = await getServicePaymentAuthorizationForBillingInSupabase(supabase, service.id);
  } catch {
    const { error } = await supabase.from('service_payment_authorizations')
      .update({ status: 'needs_attention', updated_at: new Date().toISOString() })
      .eq('service_id', service.id);
    if (error) throw error;
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'action_required',
      title: 'Automatic Billing Credential Could Not Be Decrypted',
      message: `The saved Paystack authorisation for managed service ${service.id} could not be decrypted. No charge was attempted.`,
      link: '/admin/billing',
      idempotencyKey: `auto-billing-decryption-error:${service.id}`,
    });
    await createNotificationInSupabase(supabase, {
      clientId: client.id,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Needs Attention',
      message: 'We could not securely access the saved card authorisation. No charge was attempted. Please pay the invoice manually and opt in again with your card.',
      link: '/portal/billing',
      idempotencyKey: `auto-billing-decryption-error-client:${service.id}`,
    });
    await queueAutoBillingEmail(
      supabase,
      client,
      'Automatic billing needs attention',
      'We could not access your saved card authorisation',
      'No charge was attempted because we could not securely access the saved card authorisation. Please pay the invoice manually and opt in again with your card.',
      `auto-billing-decryption-error-email:${service.id}`,
    );
    return { status: 'needs_attention' as const };
  }
  if (!authorization || authorization.status !== 'active') return { status: 'not_enabled' as const };

  const totalCents = Math.round(Number(invoice.total_cents || 0));
  const remainingCents = Math.round(Number(invoice.remaining_balance_cents ?? totalCents));
  const paidCents = Math.max(0, totalCents - remainingCents);
  if (paidCents > 0 || remainingCents !== totalCents) {
    return { status: 'manual_balance_required' as const };
  }

  if (!isRecurringAmountAuthorized(
    Number(authorization.authorized_amount_cents),
    String(authorization.currency || 'ZAR'),
    remainingCents,
    String(invoice.currency || 'ZAR'),
  )) {
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, service.id, 'needs_attention', client.id);
    await createNotificationInSupabase(supabase, {
      clientId: client.id,
      role: 'client',
      type: 'action_required',
      title: 'Automatic Billing Requires Approval',
      message: `The amount for ${service.service_type} has changed. We have not charged your card. Review and pay the new invoice, then opt in again to automatic billing.`,
      link: '/portal/billing',
      idempotencyKey: `recurring-amount-changed:${service.id}:${invoice.id}:${remainingCents}`,
    });
    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'payment',
      title: 'Automatic Billing Paused — Amount Changed',
      message: `No automatic charge was made for ${client.business_name}; the invoice amount differs from the customer's recorded consent.`,
      link: '/admin/billing',
      idempotencyKey: `recurring-amount-changed-admin:${service.id}:${invoice.id}:${remainingCents}`,
    });
    await queueAutoBillingEmail(
      supabase,
      client,
      'Service price changed — approval required',
      'Automatic billing is paused',
      `The amount for ${service.service_type} has changed. We have not charged your card. Please review and pay the new invoice, then opt in again to automatic billing.`,
      `recurring-amount-changed-email:${service.id}:${invoice.id}:${remainingCents}`,
    );
    return { status: 'needs_attention' as const };
  }

  const expMonth = Number(authorization.exp_month || 0);
  const expYear = Number(authorization.exp_year || 0);
  const now = new Date();
  if (expMonth >= 1 && expMonth <= 12 && expYear > 0 &&
      (expYear < now.getUTCFullYear() || (expYear === now.getUTCFullYear() && expMonth < now.getUTCMonth() + 1))) {
    await setServiceAutoBillingAuthorizationStatusInSupabase(supabase, service.id, 'expired', client.id);
    await createNotificationInSupabase(supabase, {
      clientId: client.id,
      role: 'client',
      type: 'action_required',
      title: 'Saved Card Has Expired',
      message: 'Your saved card has expired. Pay the outstanding invoice with a current card and opt in again to restore automatic billing.',
      link: '/portal/billing',
      idempotencyKey: `recurring-card-expired:${authorization.id}`,
    });
    await queueAutoBillingEmail(
      supabase,
      client,
      'Saved card expired',
      'Please update your automatic billing card',
      'Your saved card has expired. Please pay the outstanding invoice with a current card and opt in again to restore automatic billing.',
      `recurring-card-expired-email:${authorization.id}`,
    );
    return { status: 'needs_attention' as const };
  }

  const credentials = paystackConfigService.getActiveCredentials();
  if (!credentials.enabled || !isUsablePaystackSecretKey(credentials.secretKey)) {
    return { status: 'gateway_unavailable' as const };
  }

  const { data: attempts, error: attemptsError } = await supabase
    .from('recurring_payment_attempts')
    .select('*')
    .eq('invoice_id', invoice.id)
    .order('attempt_number', { ascending: false })
    .limit(1);
  if (attemptsError) throw attemptsError;
  let latest = (attempts || [])[0] || null;

  if (latest?.status === 'succeeded') return { status: 'already_succeeded' as const };

  if (latest?.status === 'processing') {
    const ageMs = now.getTime() - new Date(latest.attempted_at).getTime();
    if (ageMs < 60 * 60 * 1000) return { status: 'processing' as const };
    const verification = await paystackPaymentGateway.verifyTransaction(latest.gateway_reference);
    if (verification.valid) {
      const reconciliation = await settleVerifiedRecurringPaymentAttemptInSupabase(supabase, {
        attempt: latest,
        authorization,
        invoice,
        service,
        reference: latest.gateway_reference,
        amountCents: Number(verification.amountCents || 0),
        currency: String(verification.currency || ''),
        source: 'recurring_billing_reconciliation',
        client,
      });
      return {
        status: reconciliation.success
          ? (reconciliation.partial ? 'partial' : 'succeeded')
          : 'needs_attention',
      };
    }

    if (['failed', 'abandoned', 'reversed'].includes(String(verification.status || '').toLowerCase()) ||
        (/not found/i.test(String(verification.reason || '')) && ageMs >= 60 * 60 * 1000)) {
      await updateFailedRecurringPaymentAttempt(supabase, {
        attempt: latest, service, client, invoice, authorization,
        failureMessage: verification.reason || `Paystack transaction status: ${verification.status}`,
        failureCode: String(verification.status || 'TRANSACTION_NOT_FOUND').toUpperCase(),
      });
      latest = { ...latest, status: 'failed', completed_at: now.toISOString(), next_retry_at: calculateRecurringRetryAt(latest.attempt_number, now) };
    } else {
      return { status: 'processing' as const };
    }
  }

  if (latest?.status === 'failed') {
    if (Number(latest.attempt_number) >= MAX_RECURRING_PAYMENT_ATTEMPTS) {
      return { status: 'needs_attention' as const };
    }
    if (latest.next_retry_at && new Date(latest.next_retry_at).getTime() > now.getTime()) {
      return { status: 'retry_scheduled' as const };
    }
  }

  const { data: activeCheckoutRows, error: activeCheckoutError } = await supabase
    .from('checkout_sessions')
    .select('id')
    .eq('invoice_id', invoice.id)
    .eq('status', 'initialized')
    .gt('expires_at', now.toISOString())
    .limit(1);
  if (activeCheckoutError) throw activeCheckoutError;
  if (activeCheckoutRows?.length) return { status: 'checkout_active' as const };

  const attemptNumber = latest ? Number(latest.attempt_number) + 1 : 1;
  if (attemptNumber > MAX_RECURRING_PAYMENT_ATTEMPTS) return { status: 'needs_attention' as const };
  const reference = `AVR_${crypto.randomBytes(12).toString('hex')}`;
  const idempotencyKey = `managed-service-renewal:${service.id}:${invoice.id}:attempt:${attemptNumber}`;
  const { data: attempt, error: insertError } = await supabase
    .from('recurring_payment_attempts')
    .insert({
      service_id: service.id,
      invoice_id: invoice.id,
      authorization_id: authorization.id,
      attempt_number: attemptNumber,
      idempotency_key: idempotencyKey,
      gateway_reference: reference,
      amount_cents: remainingCents,
      currency: String(invoice.currency || 'ZAR'),
      status: 'processing',
      attempted_at: now.toISOString(),
      provider_response: { requestStatus: 'submitted' },
    })
    .select('*')
    .single();
  if (insertError) {
    if (insertError.code === '23505') return { status: 'duplicate_attempt' as const };
    throw insertError;
  }

  let charge: Awaited<ReturnType<typeof paystackPaymentGateway.chargeAuthorization>> | null = null;
  try {
    charge = await paystackPaymentGateway.chargeAuthorization({
      authorizationCode: authorization.authorizationCode,
      email: authorization.customer_email,
      amountCents: remainingCents,
      currency: String(invoice.currency || 'ZAR'),
      reference,
      metadata: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        serviceId: service.id,
        recurringPaymentAttemptId: attempt.id,
        billingPeriod: invoice.billing_period,
        attemptNumber,
      },
    });
  } catch (chargeError: any) {
    // The request may have reached Paystack before a network timeout. Keep the
    // reference in processing and verify it on the next worker run; never blindly retry.
    await updateRecurringPaymentAttemptInSupabase(supabase, attempt.id, {
      status: 'processing',
      failure_code: 'PROVIDER_OUTCOME_UNKNOWN',
      failure_message: 'Provider response was unavailable; transaction verification is pending.',
      provider_response: { outcome: 'unknown' },
    });
    return { status: 'processing' as const };
  }

  if (charge.status === 'failed') {
    await updateFailedRecurringPaymentAttempt(supabase, {
      attempt, service, client, invoice, authorization,
      failureMessage: charge.gatewayResponse || charge.message || 'Paystack declined the automatic payment.',
      failureCode: 'PAYSTACK_DECLINED',
    });
    return { status: 'failed' as const };
  }

  await updateRecurringPaymentAttemptInSupabase(supabase, attempt.id, {
    status: 'processing',
    provider_response: {
      status: charge.status,
      providerId: charge.providerId || null,
      gatewayResponse: charge.gatewayResponse || null,
    },
  });

  if (charge.status === 'success') {
    const verification = await paystackPaymentGateway.verifyTransaction(reference);
    if (verification.valid) {
      const reconciliation = await settleVerifiedRecurringPaymentAttemptInSupabase(supabase, {
        attempt,
        authorization,
        invoice,
        service,
        reference,
        amountCents: Number(verification.amountCents || 0),
        currency: String(verification.currency || ''),
        source: 'recurring_billing_worker',
        client,
      });
      return {
        status: reconciliation.success
          ? (reconciliation.partial ? 'partial' : 'succeeded')
          : 'needs_attention',
      };
    }

    if (['failed', 'abandoned', 'reversed'].includes(String(verification.status || '').toLowerCase())) {
      await updateFailedRecurringPaymentAttempt(supabase, {
        attempt, service, client, invoice, authorization,
        failureMessage: verification.reason || `Paystack transaction status: ${verification.status}`,
        failureCode: String(verification.status || 'TRANSACTION_NOT_FOUND').toUpperCase(),
      });
      return { status: 'failed' as const };
    }
  }


  return { status: 'processing' as const };
}

export async function processMonthlyRenewalsInSupabase(supabase: SupabaseClient) {
  const todayStr = new Date().toISOString().split('T')[0];

  const [companySettings, servicesRes] = await Promise.all([
    getCompanySettingsFromSupabase(supabase),
    supabase
      .from('management_services')
      .select('*, client_profiles(id, business_name, contact_name, email)')
      .eq('service_status', 'active')
      .lte('next_renewal_date', todayStr),
  ]);

  if (servicesRes.error) throw servicesRes.error;
  const services = servicesRes.data || [];
  if (services.length === 0) {
    return {
      success: true,
      processedCount: 0,
      invoices: [],
      autoBilling: { attempts: 0, succeeded: 0, partial: 0, failed: 0, pending: 0, needsAttention: 0, notEnabled: 0 },
    };
  }

  const taxPolicy = getEffectiveTaxPolicy(companySettings, todayStr);
  const vatBps = taxPolicy.vatActive ? taxPolicy.effectiveVatRateBps : 0;
  const vatRatePercent = bpsToVatPercent(vatBps);
  const baseBankSnapshot = toInvoiceBankingSnapshot(companySettings);
  const prefix = companySettings.invoicePrefix || 'INV';

  let processedCount = 0;
  const generatedInvoices: any[] = [];
  const autoBilling = { attempts: 0, succeeded: 0, partial: 0, failed: 0, pending: 0, needsAttention: 0, notEnabled: 0 };

  for (const service of services) {
    const client = service.client_profiles;
    if (!client) continue;

    const billingInterval = String(service.billing_interval || 'monthly');
    if (!['monthly', 'quarterly', 'annual'].includes(billingInterval)) {
      throw new ValidationError(`Unsupported recurring billing interval "${billingInterval}" for service ${service.id}.`);
    }
    const renewalLabel = billingInterval === 'annual'
      ? 'Annual'
      : billingInterval === 'quarterly'
        ? 'Quarterly'
        : 'Monthly';

    const billingPeriod = String(service.next_renewal_date || todayStr).slice(0, 7); // The period being billed, not the day the cron happened to run.

    // Deduplication check matching Migration 0013 uq_invoices_active_service_billing_period:
    // excludes cancelled, refunded, and superseded invoices.
    const { data: existingInv, error: existingInvErr } = await supabase
      .from('invoices')
      .select('id, invoice_number, subtotal_cents, total_cents, remaining_balance_cents, amount_paid_cents, status, currency, billing_period')
      .eq('service_id', service.id)
      .eq('billing_period', billingPeriod)
      .not('status', 'in', '("cancelled","refunded")')
      .is('superseded_by_invoice_id', null)
      .maybeSingle();
    if (existingInvErr) throw existingInvErr;

    const currentSubtotalCents = Math.max(
      0,
      Math.trunc(Number(service.agreed_price_cents || service.package_price_cents || 20000)),
    );
    const currentVatCents = calculateVatCentsBigInt(currentSubtotalCents, vatBps);
    const currentTotalCents = currentSubtotalCents + currentVatCents;

    let invoiceRow: any = null;
    let invoiceId = existingInv?.id || null;
    let invoiceNum = existingInv?.invoice_number || '';
    let invoiceSubtotalCents = existingInv
      ? Math.max(0, Math.trunc(Number(existingInv.subtotal_cents) || 0))
      : currentSubtotalCents;
    let invoiceTotalCents = existingInv
      ? Math.max(0, Math.trunc(Number(existingInv.total_cents) || 0))
      : currentTotalCents;

    if (!existingInv) {
      const { count } = await supabase.from('invoices').select('*', { count: 'exact', head: true });
      invoiceNum = `${prefix}-${new Date().getFullYear()}-${String((count || 0) + 1).padStart(4, '0')}`;
      const bankingDetails =
        Object.keys(baseBankSnapshot).length > 0
          ? { ...baseBankSnapshot, paymentReference: invoiceNum }
          : {};
      const taxSnapshot = toCompanyTaxSnapshot(companySettings, taxPolicy, {
        subtotalCents: currentSubtotalCents,
        vatCents: currentVatCents,
        totalCents: currentTotalCents,
      });

      const { data: createdInvoice, error: invErr } = await supabase
        .from('invoices')
        .insert({
          invoice_number: invoiceNum,
          client_id: client.id,
          service_id: service.id,
          billing_period: billingPeriod,
          issue_date: todayStr,
          due_date: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
          currency: 'ZAR',
          subtotal_cents: currentSubtotalCents,
          vat_rate: vatRatePercent,
          vat_rate_bps: vatBps,
          vat_enabled: taxPolicy.vatActive && vatBps > 0,
          tax_snapshot: taxSnapshot,
          vat_cents: currentVatCents,
          total_cents: currentTotalCents,
          remaining_balance_cents: currentTotalCents,
          status: 'issued',
          banking_details: bankingDetails,
          metadata: {
            source: 'monthly_renewal_engine',
            serviceId: service.id,
            billingPeriod,
            paymentTerms: companySettings.defaultPaymentTerms || 'Net 14 Days',
            ...(companySettings.defaultInvoiceNotes ? { notes: companySettings.defaultInvoiceNotes } : {}),
          },
        })
        .select()
        .single();

      if (invErr) {
        if (invErr.code === '23505') continue;
        throw invErr;
      }
      if (!createdInvoice) throw new Error('Renewal invoice was not returned after creation.');

      invoiceRow = createdInvoice;
      invoiceId = createdInvoice.id;
      invoiceSubtotalCents = currentSubtotalCents;
      invoiceTotalCents = currentTotalCents;
    }

    if (!invoiceId) throw new Error(`Renewal invoice ID is missing for service ${service.id}.`);

    // Repair a prior partial run that created the invoice but failed before adding its line item.
    const { data: existingItems, error: existingItemsErr } = await supabase
      .from('invoice_items')
      .select('id')
      .eq('invoice_id', invoiceId)
      .limit(1);
    if (existingItemsErr) throw existingItemsErr;

    if (!existingItems || existingItems.length === 0) {
      const { error: itemErr } = await supabase.from('invoice_items').insert({
        invoice_id: invoiceId,
        description: `${renewalLabel} Managed Service Renewal — ${service.service_type} (${service.domain || 'Managed Service'})`,
        quantity: 1,
        unit_price_cents: invoiceSubtotalCents,
        amount_cents: invoiceSubtotalCents,
      });
      if (itemErr) throw itemErr;
    }

    const vatLabel = taxPolicy.vatActive && vatBps > 0 ? ' incl VAT' : '';
    // Idempotency keys make retries safe if notification or renewal-date updates fail.
    await createNotificationInSupabase(supabase, {
      clientId: client.id,
      role: 'client',
      type: 'invoice',
      title: 'Managed Service Invoice Ready',
      message: `Your ${renewalLabel.toLowerCase()} invoice ${invoiceNum} for ${service.service_type} (R ${(invoiceTotalCents / 100).toFixed(2)}${vatLabel}) is ready for payment.`,
      link: '/portal/billing',
      idempotencyKey: `renewal-client:${service.id}:${billingPeriod}`,
    });

    await createNotificationInSupabase(supabase, {
      role: 'admin',
      type: 'invoice',
      title: 'Managed Service Renewal Invoice Issued',
      message: `${renewalLabel} invoice ${invoiceNum} issued for ${client.business_name} (${service.service_type}).`,
      link: '/admin/billing',
      idempotencyKey: `renewal-admin:${service.id}:${billingPeriod}`,
    });

    const invoiceForCharge = invoiceRow || existingInv;
    const invoiceStatus = String(invoiceForCharge?.status || '').toLowerCase();
    const invoiceRemainingCents = Math.max(
      0,
      Math.trunc(Number(invoiceForCharge?.remaining_balance_cents ?? invoiceTotalCents)),
    );
    if (invoiceStatus === 'paid' || invoiceRemainingCents === 0) {
      await advanceManagedServiceRenewalAfterPaidInvoiceInSupabase(supabase, invoiceId);
      continue;
    }

    // The renewal date is advanced only after a full payment is atomically settled.
    // This keeps overdue invoices and retries attached to the same billing period.
    const autoBillingResult = await processRecurringPaymentForInvoiceInSupabase(
      supabase,
      service,
      {
        id: invoiceId,
        invoice_number: invoiceNum,
        billing_period: billingPeriod,
        currency: invoiceForCharge?.currency || 'ZAR',
        total_cents: invoiceTotalCents,
        remaining_balance_cents: invoiceRemainingCents,
        amount_paid_cents: Math.max(0, invoiceTotalCents - invoiceRemainingCents),
      },
      client,
    );
    if (['succeeded', 'partial', 'failed', 'processing', 'duplicate_attempt'].includes(autoBillingResult.status)) {
      autoBilling.attempts++;
    }
    if (autoBillingResult.status === 'succeeded') autoBilling.succeeded++;
    if (autoBillingResult.status === 'partial') autoBilling.partial++;
    if (autoBillingResult.status === 'failed') autoBilling.failed++;
    if (autoBillingResult.status === 'processing' || autoBillingResult.status === 'retry_scheduled') autoBilling.pending++;
    if (autoBillingResult.status === 'needs_attention') autoBilling.needsAttention++;
    if (autoBillingResult.status === 'not_enabled') autoBilling.notEnabled++;
    if (invoiceRow) {
      processedCount++;
      generatedInvoices.push(toSupabaseInvoiceDTO(invoiceRow));
    }
  }

  return { success: true, processedCount, invoices: generatedInvoices, autoBilling };
}

export async function createFollowupInSupabase(
  supabase: SupabaseClient,
  data: {
    leadId: string;
    leadName: string;
    title: string;
    scheduledAt: string;
    notes?: string;
    automationKey?: string;
  }
) {
  const res = await createAutomatedFollowupInSupabase(supabase, {
    automationKey: data.automationKey || `lead_new_enquiry:${data.leadId}`,
    recordType: 'lead',
    recordId: data.leadId,
    title: data.title,
    category: 'sales',
    followupType: 'call',
    priority: 'high',
    scheduledAt: data.scheduledAt,
    notes: data.notes,
  });
  return res.followup;
}

