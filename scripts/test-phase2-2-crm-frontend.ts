import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import {
  CANONICAL_PIPELINE_STAGES,
  CANONICAL_STAGE_VALUES,
  DEFAULT_PIPELINE_FILTERS,
  OPEN_PIPELINE_STAGES,
  calculateWeightedDealCents,
  computePipelineMetrics,
  filterPipelineLeads,
  formatZarFromCents,
  getStageMeta,
  isCanonicalPipelineStage,
  parseRandsToCents,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
  resolveLeadStage,
} from '../src/portal/crmPipeline.js';
import type { ManagementLead } from '../src/portal/types.js';

process.env.NODE_ENV = 'test';

const ADMIN_AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ROW_ID = '22222222-2222-4222-8222-222222222222';
const SECOND_ADMIN_ROW_ID = '33333333-3333-4333-8333-333333333333';
const INACTIVE_ADMIN_ROW_ID = '44444444-4444-4444-8444-444444444444';

function createPhase22MockSupabase() {
  const tables: Record<string, any[]> = {
    admin_users: [
      {
        id: ADMIN_USER_ROW_ID,
        user_id: ADMIN_AUTH_USER_ID,
        email: 'kay@aviocloud.space',
        full_name: 'AVIO Cloud Operations',
        role: 'super_admin',
        is_active: true,
        last_login_at: null,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      },
      {
        id: SECOND_ADMIN_ROW_ID,
        user_id: '55555555-5555-4555-8555-555555555555',
        email: 'sales@aviocloud.space',
        full_name: 'Naledi Khumalo',
        role: 'operations',
        is_active: true,
        last_login_at: null,
        created_at: '2026-10-02T00:00:00.000Z',
        updated_at: '2026-10-02T00:00:00.000Z',
      },
      {
        id: INACTIVE_ADMIN_ROW_ID,
        user_id: '66666666-6666-4666-8666-666666666666',
        email: 'former@aviocloud.space',
        full_name: 'Former Admin',
        role: 'support',
        is_active: false,
        last_login_at: null,
        created_at: '2026-10-03T00:00:00.000Z',
        updated_at: '2026-10-03T00:00:00.000Z',
      },
    ],
    management_leads: [],
    crm_stage_history: [],
    crm_followups: [],
    client_profiles: [],
    client_invitations: [],
    management_services: [],
    audit_logs: [],
    notifications: [],
    affiliates: [],
    affiliate_referrals: [],
    affiliate_commissions: [],
    invoices: [],
    payments: [],
    projects: [],
    project_deliverables: [],
    support_tickets: [],
  };

  const client: any = {
    tables,
    auth: {
      admin: {
        async createUser(opts: any) {
          return { data: { user: { id: crypto.randomUUID(), email: opts.email } }, error: null };
        },
        async updateUserById(uid: string) {
          return { data: { user: { id: uid } }, error: null };
        },
        async listUsers() {
          return { data: { users: [] }, error: null };
        },
      },
    },
    async rpc(fnName: string, params: Record<string, any> = {}) {
      if (fnName === 'update_management_lead_stage_atomic') {
        const lead = tables.management_leads.find((l) => l.id === params.p_lead_id);
        if (!lead) {
          return { data: { success: false, code: 'LEAD_NOT_FOUND', error: 'Lead not found.' }, error: null };
        }
        const prevStage = lead.pipeline_stage;
        const nextStage = params.p_target_stage;
        const patch = { ...(params.p_updates || {}) };
        let clientId: string | null = lead.converted_client_id || null;
        let isNewClient = false;

        if (nextStage === 'won') {
          const cleanEmail = String(lead.email || '').toLowerCase().trim();
          let clientRow =
            (clientId && tables.client_profiles.find((c) => c.id === clientId)) ||
            tables.client_profiles.find((c) => String(c.email || '').toLowerCase().trim() === cleanEmail);
          if (!clientRow) {
            isNewClient = true;
            clientRow = {
              id: crypto.randomUUID(),
              user_id: null,
              business_name: lead.business_name || lead.contact_name,
              contact_name: lead.contact_name,
              email: cleanEmail,
              billing_email: cleanEmail,
              phone: lead.phone || '',
              status: 'active',
              internal_notes: '',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            tables.client_profiles.push(clientRow);
          } else if (clientRow.status === 'pending_onboarding') {
            clientRow.status = 'active';
            clientRow.updated_at = new Date().toISOString();
          }
          clientId = clientRow.id;
        }

        Object.assign(lead, patch, {
          pipeline_stage: nextStage,
          converted_client_id: clientId,
          updated_at: new Date().toISOString(),
        });

        const stageChanged = prevStage !== nextStage;
        if (stageChanged) {
          tables.crm_stage_history.push({
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: prevStage,
            to_stage: nextStage,
            changed_by: params.p_changed_by || null,
            reason: params.p_reason || null,
            created_at: new Date().toISOString(),
          });
        }
        return {
          data: {
            success: true,
            lead: { ...lead },
            client_id: clientId,
            is_new_client: isNewClient,
            stage_changed: stageChanged,
            from_stage: prevStage,
            to_stage: nextStage,
          },
          error: null,
        };
      }

      if (fnName === 'convert_lead_to_client_atomic') {
        const lead = tables.management_leads.find((l) => l.id === params.p_lead_id);
        if (!lead) {
          return { data: { success: false, code: 'LEAD_NOT_FOUND', error: 'Lead not found.' }, error: null };
        }
        const prevStage = lead.pipeline_stage;
        const cleanEmail = String(lead.email || '').toLowerCase().trim();
        let clientRow =
          (lead.converted_client_id &&
            tables.client_profiles.find((c) => c.id === lead.converted_client_id)) ||
          tables.client_profiles.find((c) => String(c.email || '').toLowerCase().trim() === cleanEmail);

        let isNew = false;
        if (!clientRow) {
          isNew = true;
          clientRow = {
            id: crypto.randomUUID(),
            user_id: null,
            business_name: lead.business_name || lead.contact_name,
            contact_name: lead.contact_name,
            email: cleanEmail,
            billing_email: cleanEmail,
            phone: lead.phone || '',
            status: 'active',
            internal_notes: '',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          tables.client_profiles.push(clientRow);
        } else if (clientRow.status === 'pending_onboarding') {
          clientRow.status = 'active';
          clientRow.updated_at = new Date().toISOString();
        }

        lead.pipeline_stage = 'won';
        lead.probability_percent = 100;
        lead.converted_client_id = clientRow.id;
        lead.updated_at = new Date().toISOString();

        if (prevStage !== 'won') {
          tables.crm_stage_history.push({
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: prevStage,
            to_stage: 'won',
            changed_by: params.p_changed_by || null,
            reason: params.p_reason || 'Converted lead to active client profile.',
            created_at: new Date().toISOString(),
          });
        }

        return {
          data: {
            success: true,
            client_id: clientRow.id,
            is_new_client: isNew,
            previous_stage: prevStage,
            lead: { ...lead },
          },
          error: null,
        };
      }

      return { data: null, error: { message: `Unknown RPC ${fnName}` } };
    },
    from(table: string) {
      const state: any = {
        table,
        op: 'select',
        filters: [] as Array<(row: any) => boolean>,
        orderBy: null as { col: string; ascending: boolean } | null,
        limitNum: null as number | null,
        rangeBounds: null as [number, number] | null,
        insertPayload: null as any,
        updatePayload: null as any,
        wantCount: false,
        singleMode: null as 'single' | 'maybeSingle' | null,
      };

      const execute = () => {
        const rows = tables[table] || [];

        if (state.op === 'insert') {
          const items = Array.isArray(state.insertPayload)
            ? state.insertPayload
            : [state.insertPayload];
          const inserted = items.map((item: any) => ({
            id: item.id || crypto.randomUUID(),
            created_at: item.created_at || new Date().toISOString(),
            updated_at: item.updated_at || new Date().toISOString(),
            ...item,
          }));
          rows.push(...inserted);
          if (state.singleMode === 'single') {
            return { data: inserted[0], error: null };
          }
          if (state.singleMode === 'maybeSingle') {
            return { data: inserted[0] || null, error: null };
          }
          return { data: inserted, error: null };
        }

        const matched = rows.filter((r) => state.filters.every((fn: any) => fn(r)));

        if (state.op === 'update') {
          const updated: any[] = [];
          for (const r of matched) {
            Object.assign(r, state.updatePayload);
            updated.push({ ...r });
          }
          if (state.singleMode === 'single') {
            return { data: updated[0] || null, error: updated[0] ? null : { message: 'Not found' } };
          }
          if (state.singleMode === 'maybeSingle') {
            return { data: updated[0] || null, error: null };
          }
          return { data: updated, error: null };
        }

        if (state.op === 'delete') {
          const remaining = rows.filter((r) => !state.filters.every((fn: any) => fn(r)));
          tables[table] = remaining;
          return { data: matched, error: null };
        }

        let result = [...matched];
        if (state.orderBy) {
          const { col, ascending } = state.orderBy;
          result.sort((a, b) => {
            const va = a[col] ?? '';
            const vb = b[col] ?? '';
            if (va < vb) return ascending ? -1 : 1;
            if (va > vb) return ascending ? 1 : -1;
            return 0;
          });
        }
        const count = result.length;
        if (state.rangeBounds) {
          result = result.slice(state.rangeBounds[0], state.rangeBounds[1] + 1);
        } else if (state.limitNum !== null) {
          result = result.slice(0, state.limitNum);
        }

        if (state.singleMode === 'single') {
          if (!result[0]) return { data: null, error: { message: 'Not found', code: 'PGRST116' }, count };
          return { data: result[0], error: null, count };
        }
        if (state.singleMode === 'maybeSingle') {
          return { data: result[0] || null, error: null, count };
        }
        return { data: result, error: null, count };
      };

      const builder: any = {
        select(_cols?: string, opts?: { count?: string }) {
          if (opts?.count) state.wantCount = true;
          return builder;
        },
        insert(payload: any) {
          state.op = 'insert';
          state.insertPayload = payload;
          return builder;
        },
        update(payload: any) {
          state.op = 'update';
          state.updatePayload = payload;
          return builder;
        },
        delete() {
          state.op = 'delete';
          return builder;
        },
        eq(col: string, val: any) {
          state.filters.push((r: any) => r[col] === val);
          return builder;
        },
        neq(col: string, val: any) {
          state.filters.push((r: any) => r[col] !== val);
          return builder;
        },
        in(col: string, vals: any[]) {
          state.filters.push((r: any) => vals.includes(r[col]));
          return builder;
        },
        ilike(col: string, pattern: string) {
          const clean = String(pattern || '').replace(/%/g, '').toLowerCase();
          state.filters.push((r: any) => String(r[col] || '').toLowerCase().includes(clean));
          return builder;
        },
        or(expr: string) {
          const parts = expr.split(',').map((p) => p.trim());
          state.filters.push((r: any) =>
            parts.some((p) => {
              const m = p.match(/^([a-z0-9_]+)\.(eq|ilike)\.(.+)$/i);
              if (!m) return false;
              const [, col, op, raw] = m;
              if (op === 'eq') return String(r[col] ?? '') === raw;
              const needle = raw.replace(/%/g, '').toLowerCase();
              return String(r[col] ?? '').toLowerCase().includes(needle);
            })
          );
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          state.orderBy = { col, ascending: opts?.ascending !== false };
          return builder;
        },
        limit(n: number) {
          state.limitNum = n;
          return builder;
        },
        range(from: number, to: number) {
          state.rangeBounds = [from, to];
          return builder;
        },
        single() {
          state.singleMode = 'single';
          return Promise.resolve(execute());
        },
        maybeSingle() {
          state.singleMode = 'maybeSingle';
          return Promise.resolve(execute());
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(execute()).then(resolve, reject);
        },
      };

      return builder;
    },
  };

  return client;
}

let passed = 0;
let failed = 0;

function assert(condition: unknown, label: string) {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}`);
  }
}

function collectFilesRecursive(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

async function runTests() {
  console.log('\n====================================================================');
  console.log('AVIO CLOUD — PHASE 2.2 CRM FRONTEND & INTEGRATION TEST SUITE');
  console.log('====================================================================');

  // -------------------------------------------------------------------------
  // 1. Canonical Pipeline Single Source of Truth & Legacy Audit
  // -------------------------------------------------------------------------
  console.log('\n--- 1. Canonical Pipeline Single Source of Truth & Static Audit ---');
  assert(
    JSON.stringify(CANONICAL_STAGE_VALUES) ===
      JSON.stringify(['new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost']),
    'CANONICAL_STAGE_VALUES defines exact 7 canonical stages in order'
  );
  assert(
    CANONICAL_PIPELINE_STAGES.length === 7 &&
      OPEN_PIPELINE_STAGES.map((s) => s.value).join(',') === 'new,contacted,discovery,proposal,negotiation',
    'OPEN_PIPELINE_STAGES excludes terminal won & lost stages'
  );
  assert(
    isCanonicalPipelineStage('proposal') &&
      !isCanonicalPipelineStage('awaiting_agreement') &&
      !isCanonicalPipelineStage('active_client'),
    'isCanonicalPipelineStage accepts canonical stages and rejects legacy keys'
  );
  assert(
    getStageMeta('discovery').label === 'Discovery' &&
      getStageMeta('negotiation').label === 'Negotiation' &&
      getStageMeta('won').label === 'Won' &&
      getStageMeta('lost').label === 'Lost',
    'getStageMeta returns clean canonical display labels'
  );

  const adminSrcFiles = collectFilesRecursive(path.resolve(process.cwd(), 'src/admin'));
  const legacyStagePattern =
    /\b(discussion|awaiting_agreement|invitation_sent|active_client|not_proceeding|quote_sent|awaiting_payment)\b/;
  const offendingFiles = adminSrcFiles.filter((filePath) =>
    legacyStagePattern.test(fs.readFileSync(filePath, 'utf8'))
  );
  assert(
    offendingFiles.length === 0,
    `src/admin contains ZERO legacy CRM stage strings (checked ${adminSrcFiles.length} files)`
  );

  // -------------------------------------------------------------------------
  // 2. Metrics Calculation, ZAR Math & Zero-Percent Probability Preservation
  // -------------------------------------------------------------------------
  console.log('\n--- 2. Pipeline Metrics, Probability 0% & ZAR Currency Math ---');
  const zeroProbLead: Partial<ManagementLead> = {
    pipelineStage: 'proposal',
    dealValueCents: 1500000, // R 15,000
    probabilityPercent: 0,
  };
  assert(
    resolveLeadProbabilityPercent(zeroProbLead) === 0 &&
      calculateWeightedDealCents(1500000, resolveLeadProbabilityPercent(zeroProbLead)) === 0,
    'Explicit 0% probability is preserved (does NOT fall back to stage default)'
  );

  const negCheck = parseRandsToCents('-250');
  assert(
    !negCheck.valid && resolveLeadDealValueCents({ dealValueCents: -9900 }) === 0,
    'Negative ZAR inputs are rejected by parseRandsToCents and clamped to 0 in lead helper'
  );

  const validRands = parseRandsToCents('12500.50');
  assert(
    validRands.valid && validRands.cents === 1250050 && formatZarFromCents(1250050).includes('12'),
    'parseRandsToCents converts ZAR decimal input cleanly to integer cents'
  );

  const sampleLeads: ManagementLead[] = [
    {
      id: 'l-1',
      fullName: 'Amina Patel',
      contactName: 'Amina Patel',
      businessName: 'Patel Fintech',
      email: 'amina@patelfintech.co.za',
      normalizedEmail: 'amina@patelfintech.co.za',
      phone: '+27 82 111 0001',
      requestedService: 'Managed Hosting',
      serviceInterested: 'Managed Hosting',
      requirements: 'Multi-region hosting',
      status: 'new',
      pipelineStage: 'new',
      dealValueCents: 1000000, // R 10,000
      probabilityPercent: 20, // weighted R 2,000
      assignedAdminId: ADMIN_USER_ROW_ID,
      assignedAdminName: 'AVIO Cloud Operations',
      leadSource: 'website',
      source: 'website',
      sourcePage: '/managed-hosting',
      agreementStatus: 'none',
      paymentStatus: 'none',
      openFollowupsCount: 1,
      overdueFollowupsCount: 0,
      nextFollowupAt: '2026-11-20T10:00:00.000Z',
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z',
    },
    {
      id: 'l-2',
      fullName: 'Johan Meyer',
      contactName: 'Johan Meyer',
      businessName: 'Meyer Logistics',
      email: 'johan@meyer.co.za',
      normalizedEmail: 'johan@meyer.co.za',
      phone: '+27 83 222 0002',
      requestedService: 'Systems Management',
      serviceInterested: 'Systems Management',
      requirements: 'Zero-downtime systems care',
      status: 'proposal',
      pipelineStage: 'proposal',
      dealValueCents: 2000000, // R 20,000
      probabilityPercent: 0, // explicit 0% -> weighted R 0
      assignedAdminId: null,
      leadSource: 'affiliate',
      source: 'affiliate',
      referralCode: 'PARTNER-01',
      sourcePage: '/systems-management',
      agreementStatus: 'none',
      paymentStatus: 'none',
      openFollowupsCount: 1,
      overdueFollowupsCount: 1,
      createdAt: '2026-11-05T10:00:00.000Z',
      updatedAt: '2026-11-05T10:00:00.000Z',
    },
    {
      id: 'l-3',
      fullName: 'Sipho Nkosi',
      contactName: 'Sipho Nkosi',
      businessName: 'Nkosi Retail',
      email: 'sipho@nkosi.co.za',
      normalizedEmail: 'sipho@nkosi.co.za',
      phone: '+27 84 333 0003',
      requestedService: 'Website Care',
      serviceInterested: 'Website Care',
      requirements: 'Care plan',
      status: 'won',
      pipelineStage: 'won',
      dealValueCents: 5000000, // R 50,000 (excluded from open pipeline & weighted value)
      probabilityPercent: 100,
      leadSource: 'referral',
      source: 'referral',
      sourcePage: '/website-care',
      agreementStatus: 'signed',
      paymentStatus: 'paid',
      openFollowupsCount: 1, // won lead follow-up should NOT increment open leads requiring follow-up
      createdAt: '2026-11-06T10:00:00.000Z',
      updatedAt: '2026-11-06T10:00:00.000Z',
    },
    {
      id: 'l-4',
      fullName: 'Claire Botha',
      contactName: 'Claire Botha',
      businessName: 'Botha Studio',
      email: 'claire@botha.co.za',
      normalizedEmail: 'claire@botha.co.za',
      phone: '+27 81 444 0004',
      requestedService: 'Website Design',
      serviceInterested: 'Website Design',
      requirements: 'Redesign',
      status: 'lost',
      pipelineStage: 'lost',
      dealValueCents: 3000000, // R 30,000 (excluded from open & won)
      probabilityPercent: 0,
      leadSource: 'website',
      source: 'website',
      sourcePage: '/website-design',
      agreementStatus: 'none',
      paymentStatus: 'none',
      lostReason: 'Timeline mismatch',
      createdAt: '2026-11-07T10:00:00.000Z',
      updatedAt: '2026-11-07T10:00:00.000Z',
    },
  ];

  const metrics = computePipelineMetrics(sampleLeads);
  assert(
    metrics.openOpportunitiesCount === 2 &&
      metrics.newLeadsCount === 1 &&
      metrics.leadsRequiringFollowupCount === 2 &&
      metrics.openPipelineValueCents === 3000000 &&
      metrics.wonDealValueCents === 5000000 &&
      metrics.weightedPipelineValueCents === 200000, // 20% of R10k + 0% of R20k = R2,000
    'computePipelineMetrics excludes won/lost from open & weighted values and honors 0% probability'
  );

  // -------------------------------------------------------------------------
  // 3. Multi-Filter Logic Verification
  // -------------------------------------------------------------------------
  console.log('\n--- 3. Multi-Filter Pipeline Logic ---');
  assert(
    filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, search: 'Patel' }).length === 1 &&
      filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, assignedAdminId: 'unassigned' }).length === 3 &&
      filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, source: 'affiliate' }).length === 1 &&
      filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, followupStatus: 'overdue' }).length === 1 &&
      filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, minDealRands: '15000', maxDealRands: '35000' }).length === 2 &&
      filterPipelineLeads(sampleLeads, { ...DEFAULT_PIPELINE_FILTERS, dateFrom: '2026-11-05', dateTo: '2026-11-06' }).length === 2,
    'filterPipelineLeads accurately filters by search, assignee, source, overdue follow-ups, ZAR range, and date range'
  );

  // -------------------------------------------------------------------------
  // 4. End-to-End Backend API Flows Exercised by Phase 2.2 Frontend
  // -------------------------------------------------------------------------
  console.log('\n--- 4. End-to-End Frontend-to-Backend CRM API Integration ---');
  const mockSb = createPhase22MockSupabase();
  setSupabaseAdminOverrideForTests(mockSb);

  const app = createExpressApp();
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://localhost:${port}`;
  const adminHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer test_auth_admin',
  };

  try {
    // 4a. Assignable Admins list excludes inactive admins
    const admRes = await fetch(`${baseUrl}/api/portal/admin/assignable-admins`, {
      headers: adminHeaders,
    });
    const admJson = await admRes.json();
    assert(
      admRes.status === 200 &&
        admJson.success &&
        admJson.admins.length === 2 &&
        !admJson.admins.some((a: any) => a.id === INACTIVE_ADMIN_ROW_ID),
      'GET /api/portal/admin/assignable-admins returns active administrators only'
    );

    // 4b. Create lead via Add Lead modal payload (ZAR cents + 0% probability + assigned admin)
    const createRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        contactName: 'Zanele Mthembu',
        fullName: 'Zanele Mthembu',
        businessName: 'Mthembu Health Systems',
        email: 'zanele@mthembuhealth.co.za',
        phone: '+27 82 777 8899',
        serviceInterested: 'Managed Hosting',
        requestedService: 'Managed Hosting',
        leadSource: 'referral',
        source: 'referral',
        budgetRange: 'R 15k - R 30k / mo',
        status: 'discovery',
        pipelineStage: 'discovery',
        dealValueCents: 2400000,
        probabilityPercent: 0,
        assignedAdminId: SECOND_ADMIN_ROW_ID,
        assignedTo: SECOND_ADMIN_ROW_ID,
        requirements: 'POPIA-compliant managed production environment',
        internalNotes: 'Initial scoping booked for Thursday',
      }),
    });
    const createJson = await createRes.json();
    const leadId = createJson.lead?.id;
    assert(
      createRes.status === 201 &&
        createJson.success &&
        Boolean(leadId) &&
        resolveLeadStage(createJson.lead) === 'discovery' &&
        createJson.lead?.dealValueCents === 2400000 &&
        createJson.lead?.probabilityPercent === 0 &&
        createJson.lead?.assignedAdminName === 'Naledi Khumalo',
      'POST /api/portal/admin/management-leads persists canonical stage, ZAR value, 0% probability, and active admin owner'
    );

    // 4c. Linked Follow-up creation enriches pipeline list follow-up badges & metrics
    const folRes = await fetch(`${baseUrl}/api/portal/admin/followups`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        recordType: 'lead',
        recordId: leadId,
        title: 'Send hosting architecture quote',
        followupType: 'call',
        category: 'sales',
        priority: 'high',
        scheduledAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      }),
    });
    const folJson = await folRes.json();
    assert(
      folRes.status === 201 && folJson.success,
      'POST /api/portal/admin/followups creates linked follow-up for lead'
    );

    const listRes = await fetch(`${baseUrl}/api/portal/admin/management-leads?limit=200`, {
      headers: adminHeaders,
    });
    const listJson = await listRes.json();
    const listedLead = (listJson.leads || []).find((l: any) => l.id === leadId);
    assert(
      listRes.status === 200 &&
        listedLead &&
        listedLead.openFollowupsCount === 1 &&
        Boolean(listedLead.nextFollowupAt) &&
        listJson.metrics?.openPipelineValueCents === 2400000 &&
        listJson.metrics?.leadsRequiringFollowupCount === 1,
      'GET /api/portal/admin/management-leads returns openFollowupsCount, nextFollowupAt, and ZAR pipeline metrics'
    );

    // 4d. Stage transition + invalid stage rejection (supports optimistic UI rollback)
    const stageMoveRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'proposal', pipelineStage: 'proposal' }),
    });
    const stageMoveJson = await stageMoveRes.json();
    assert(
      stageMoveRes.status === 200 && stageMoveJson.lead?.pipelineStage === 'proposal',
      'PATCH lead stage updates cleanly using canonical stage value "proposal"'
    );

    const badStageRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'legacy_invalid_stage' }),
    });
    assert(
      badStageRes.status === 400,
      'PATCH lead rejects invalid/legacy stage cleanly (HTTP 400 for optimistic UI rollback)'
    );

    // 4e. Manual Activity recording & Invite Client without automatic Won conversion
    const actRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}/activities`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'CALL_LOGGED',
        description: 'Confirmed uptime SLA requirements with CTO',
      }),
    });
    const actJson = await actRes.json();
    assert(
      actRes.status === 201 && actJson.success && actJson.activity?.action === 'CALL_LOGGED',
      'POST /api/portal/admin/management-leads/:id/activities persists manual CRM activity'
    );

    const invRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}/invite`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const invJson = await invRes.json();
    assert(
      invRes.status === 200 &&
        invJson.success &&
        typeof invJson.inviteLink === 'string' &&
        invJson.inviteLink.startsWith('/login?invite_token='),
      'POST /api/portal/admin/management-leads/:id/invite returns portal invitation link'
    );

    const detailAfterInviteRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
      headers: adminHeaders,
    });
    const detailAfterInviteJson = await detailAfterInviteRes.json();
    assert(
      detailAfterInviteRes.status === 200 &&
        detailAfterInviteJson.lead?.pipelineStage === 'proposal' &&
        detailAfterInviteJson.activities?.some((a: any) => a.action === 'CALL_LOGGED') &&
        detailAfterInviteJson.stageHistory?.length >= 1 &&
        detailAfterInviteJson.followups?.length === 1,
      'GET lead detail preserves "proposal" after invite and hydrates stageHistory + activities + followups'
    );

    // 4f. Explicit Conversion to Won (idempotent) + Mark Lost with reason on a second lead
    const convRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'won', pipelineStage: 'won' }),
    });
    const convJson = await convRes.json();
    assert(
      convRes.status === 200 &&
        convJson.lead?.pipelineStage === 'won' &&
        convJson.lead?.convertedClientId === invJson.clientId,
      'Explicit conversion moves lead to "won" and links single client_profiles record'
    );

    const createLead2Res = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        contactName: 'Pieter Joubert',
        businessName: 'Joubert Freight',
        email: 'pieter@joubertfreight.co.za',
        requestedService: 'Website Design',
        status: 'contacted',
        dealValueCents: 1800000,
      }),
    });
    const lead2Id = (await createLead2Res.json()).lead?.id;

    const lostRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${lead2Id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({
        status: 'lost',
        pipelineStage: 'lost',
        reason: 'Price too high / Budget mismatch',
        lostReason: 'Price too high / Budget mismatch',
      }),
    });
    const lostJson = await lostRes.json();
    assert(
      lostRes.status === 200 &&
        lostJson.lead?.pipelineStage === 'lost' &&
        lostJson.lead?.lostReason === 'Price too high / Budget mismatch',
      'Marking lead as Lost persists canonical "lost" stage and required lostReason'
    );
  } finally {
    setSupabaseAdminOverrideForTests(null);
    server.close();
  }

  console.log('\n====================================================================');
  console.log(`PHASE 2.2 TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal error in Phase 2.2 tests:', err);
  setSupabaseAdminOverrideForTests(null);
  process.exit(1);
});
