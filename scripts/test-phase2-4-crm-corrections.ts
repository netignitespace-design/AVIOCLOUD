import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import { dbManager } from '../server/db.js';
import {
  AUTHORIZED_ADMIN_ROLES,
  requireAdminAuth,
  resolvePortalUserProfile,
} from '../server/portalRoutes.js';
import {
  STAGE_DEFAULT_PROBABILITY,
  calculateWeightedDealCents as serverCalculateWeightedDealCents,
  computeCanonicalPipelineMetrics,
  resolveCanonicalProbabilityPercent,
  sanitizeDealValueCents,
  toCanonicalInsertPayload,
  toCanonicalUpdatePayload,
} from '../server/crmAdapter.js';
import {
  OPEN_FOLLOWUP_STATUSES,
  createAutomatedFollowupInSupabase,
  getFollowupsDashboardFromSupabase,
  getJohannesburgBounds,
  isFollowupOverdue,
  isOpenFollowupStatus,
} from '../server/followupsService.js';
import {
  getAllManagementLeadsFromSupabase,
  getManagementLeadFromSupabase,
  updateManagementLeadInSupabase,
} from '../server/supabasePortalService.js';
import {
  calculateWeightedDealCents as clientCalculateWeightedDealCents,
  computePipelineMetrics as clientComputePipelineMetrics,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
} from '../src/portal/crmPipeline.js';
import type { ManagementLead } from '../src/portal/types.js';

process.env.NODE_ENV = 'test';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function createPhase24MockSupabase(options?: {
  simulate42P10OnFollowupUpsert?: boolean;
  simulate42703OnFollowupSelect?: boolean;
  simulateConversionRpcFailure?: boolean;
}) {
  const adminRowId = '22222222-2222-4222-8222-222222222222';
  const adminAuthId = '11111111-1111-4111-8111-111111111111';

  const tables: Record<string, any[]> = {
    admin_users: [
      {
        id: adminRowId,
        user_id: adminAuthId,
        email: 'kay@aviocloud.space',
        full_name: 'AVIO Cloud Operations',
        role: 'super_admin',
        is_active: true,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        user_id: '55555555-5555-4555-8555-555555555555',
        email: 'inactive@aviocloud.space',
        full_name: 'Former Admin',
        role: 'admin',
        is_active: false,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        user_id: '66666666-6666-4666-8666-666666666666',
        email: 'viewer@aviocloud.space',
        full_name: 'Unauthorized Role Admin Row',
        role: 'viewer',
        is_active: true,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      },
    ],
    management_leads: [],
    crm_stage_history: [],
    crm_followups: [],
    client_profiles: [],
    client_invitations: [],
    management_services: [],
    invoices: [],
    projects: [],
    affiliates: [],
    affiliate_referrals: [],
    audit_logs: [],
    notifications: [],
  };

  const recordedQueries: Array<{ table: string; filters: Array<{ op: string; col: string; val: any }> }> = [];
  const rpcCalls: Array<{ fnName: string; params: Record<string, any> }> = [];

  function makeBuilder(table: string) {
    let rows = [...(tables[table] || [])];
    const filters: Array<{ op: string; col: string; val: any }> = [];
    let isInsert = false;
    let isUpsert = false;
    let isUpdate = false;
    let insertPayload: any = null;
    let upsertOpts: any = null;
    let updatePayload: any = null;
    let orderCol: string | null = null;
    let orderAsc = true;
    let limitN: number | null = null;
    let rangeFrom: number | null = null;
    let rangeTo: number | null = null;
    let headOnly = false;
    let selectOpts: any = null;
    let selectCols = '*';

    function applyFilters(source: any[]) {
      return source.filter((row) =>
        filters.every((f) => {
          const val = row[f.col];
          if (f.op === 'eq') return val === f.val;
          if (f.op === 'neq') return val !== f.val;
          if (f.op === 'ilike') {
            return String(val || '').toLowerCase() === String(f.val || '').toLowerCase();
          }
          if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
          if (f.op === 'is') return val === f.val;
          if (f.op === 'lt') return val != null && String(val) < String(f.val);
          if (f.op === 'lte') return val != null && String(val) <= String(f.val);
          if (f.op === 'gt') return val != null && String(val) > String(f.val);
          if (f.op === 'gte') return val != null && String(val) >= String(f.val);
          if (f.op === 'not') {
            if (f.val?.subOp === 'in') return !f.val.arr.includes(val);
            if (f.val?.subOp === 'is') return val !== f.val.v;
          }
          return true;
        })
      );
    }

    async function execute(singleMode?: 'single' | 'maybeSingle') {
      recordedQueries.push({ table, filters: [...filters] });

      if (
        table === 'crm_followups' &&
        options?.simulate42703OnFollowupSelect &&
        (selectCols.includes('automation_key') || filters.some((f) => f.col === 'automation_key'))
      ) {
        return {
          data: null,
          error: { code: '42703', message: 'column crm_followups.automation_key does not exist' },
        };
      }

      if (isUpsert) {
        if (table === 'crm_followups' && options?.simulate42P10OnFollowupUpsert) {
          return {
            data: null,
            error: {
              code: '42P10',
              message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification',
            },
          };
        }
        const conflictCol = upsertOpts?.onConflict;
        const arr = Array.isArray(insertPayload) ? insertPayload : [insertPayload];
        const inserted: any[] = [];
        for (const item of arr) {
          const existing =
            conflictCol && item[conflictCol] != null
              ? tables[table].find((r) => r[conflictCol] === item[conflictCol])
              : null;
          if (existing) {
            if (!upsertOpts?.ignoreDuplicates) {
              Object.assign(existing, item);
              inserted.push(existing);
            }
          } else {
            const newRow = {
              id: item.id || crypto.randomUUID(),
              created_at: item.created_at || new Date().toISOString(),
              ...item,
            };
            tables[table].push(newRow);
            inserted.push(newRow);
          }
        }
        if (singleMode === 'single') return { data: inserted[0] || null, error: null };
        if (singleMode === 'maybeSingle') return { data: inserted[0] || null, error: null };
        return { data: inserted, error: null };
      }

      if (isInsert) {
        const arr = Array.isArray(insertPayload) ? insertPayload : [insertPayload];
        const inserted: any[] = [];
        for (const item of arr) {
          if (
            table === 'crm_followups' &&
            item.automation_key &&
            tables[table].some((r) => r.automation_key === item.automation_key)
          ) {
            return {
              data: null,
              error: { code: '23505', message: 'duplicate key value violates unique constraint' },
            };
          }
          const newRow = {
            id: item.id || crypto.randomUUID(),
            created_at: item.created_at || new Date().toISOString(),
            ...item,
          };
          tables[table].push(newRow);
          inserted.push(newRow);
        }
        if (singleMode === 'single') return { data: inserted[0] || null, error: null };
        if (singleMode === 'maybeSingle') return { data: inserted[0] || null, error: null };
        return { data: inserted, error: null };
      }

      if (isUpdate) {
        const matched = applyFilters(tables[table]);
        for (const r of matched) {
          Object.assign(r, updatePayload);
        }
        if (singleMode === 'single') return { data: matched[0] || null, error: null };
        if (singleMode === 'maybeSingle') return { data: matched[0] || null, error: null };
        return { data: matched, error: null };
      }

      let filtered = applyFilters(rows);
      const totalCount = filtered.length;

      if (orderCol) {
        const col = orderCol;
        const asc = orderAsc;
        filtered = [...filtered].sort((a, b) => {
          const av = a[col] ?? '';
          const bv = b[col] ?? '';
          return av < bv ? (asc ? -1 : 1) : av > bv ? (asc ? 1 : -1) : 0;
        });
      }

      if (rangeFrom !== null && rangeTo !== null) {
        filtered = filtered.slice(rangeFrom, rangeTo + 1);
      } else if (limitN !== null) {
        filtered = filtered.slice(0, limitN);
      }

      if (headOnly) {
        return { data: null, count: totalCount, error: null };
      }
      if (singleMode === 'single') {
        return { data: filtered[0] || null, count: totalCount, error: null };
      }
      if (singleMode === 'maybeSingle') {
        return { data: filtered[0] || null, count: totalCount, error: null };
      }
      return { data: filtered, count: selectOpts?.count === 'exact' ? totalCount : undefined, error: null };
    }

    const builder: any = {
      select(cols = '*', opts?: any) {
        selectCols = cols;
        selectOpts = opts || null;
        if (opts?.head) headOnly = true;
        return builder;
      },
      insert(payload: any) {
        isInsert = true;
        insertPayload = payload;
        return builder;
      },
      upsert(payload: any, opts?: any) {
        isUpsert = true;
        insertPayload = payload;
        upsertOpts = opts || null;
        return builder;
      },
      update(payload: any) {
        isUpdate = true;
        updatePayload = payload;
        return builder;
      },
      eq(col: string, val: any) {
        filters.push({ op: 'eq', col, val });
        return builder;
      },
      neq(col: string, val: any) {
        filters.push({ op: 'neq', col, val });
        return builder;
      },
      ilike(col: string, val: any) {
        filters.push({ op: 'ilike', col, val });
        return builder;
      },
      in(col: string, val: any[]) {
        filters.push({ op: 'in', col, val });
        return builder;
      },
      is(col: string, val: any) {
        filters.push({ op: 'is', col, val });
        return builder;
      },
      lt(col: string, val: any) {
        filters.push({ op: 'lt', col, val });
        return builder;
      },
      lte(col: string, val: any) {
        filters.push({ op: 'lte', col, val });
        return builder;
      },
      gt(col: string, val: any) {
        filters.push({ op: 'gt', col, val });
        return builder;
      },
      gte(col: string, val: any) {
        filters.push({ op: 'gte', col, val });
        return builder;
      },
      not(col: string, subOp: string, val: any) {
        filters.push({
          op: 'not',
          col,
          val: {
            subOp,
            v: val,
            arr:
              typeof val === 'string' && val.startsWith('(')
                ? val
                    .slice(1, -1)
                    .split(',')
                    .map((s) => s.replace(/"/g, '').trim())
                : [],
          },
        });
        return builder;
      },
      or() {
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      limit(n: number) {
        limitN = n;
        return builder;
      },
      range(from: number, to: number) {
        rangeFrom = from;
        rangeTo = to;
        return builder;
      },
      single() {
        return execute('single');
      },
      maybeSingle() {
        return execute('maybeSingle');
      },
      then(resolve: any, reject: any) {
        return execute().then(resolve, reject);
      },
    };
    return builder;
  }

  return {
    tables,
    recordedQueries,
    rpcCalls,
    from(table: string) {
      return makeBuilder(table);
    },
    async rpc(fnName: string, params: Record<string, any> = {}) {
      rpcCalls.push({ fnName, params });
      if (fnName === 'update_management_lead_stage_atomic') {
        const lead = tables.management_leads.find((l) => l.id === params.p_lead_id);
        if (!lead) {
          return { data: { success: false, code: 'LEAD_NOT_FOUND', error: 'Lead not found.' }, error: null };
        }
        const updates = { ...(params.p_updates || {}) };
        const nextStage = params.p_target_stage || lead.pipeline_stage;
        const prevStage = lead.pipeline_stage;
        const nextDeal = updates.deal_value_cents ?? lead.deal_value_cents ?? 0;
        const nextProb =
          updates.probability_percent ??
          (nextStage === 'won' ? 100 : nextStage === 'lost' ? 0 : lead.probability_percent);

        if (nextDeal < 0 || nextProb < 0 || nextProb > 100) {
          return {
            data: {
              success: false,
              code: 'INVALID_COMMERCIAL_VALUE',
              error: 'Deal value cents must be non-negative and probability percent must be between 0 and 100.',
            },
            error: null,
          };
        }

        if (nextStage === 'won' && options?.simulateConversionRpcFailure) {
          return {
            data: null,
            error: { code: 'P0001', message: 'Simulated atomic conversion rollback failure' },
          };
        }

        // Emulate SQL 0011: never overwrite converted_client_id from p_updates
        let clientId = lead.converted_client_id || null;
        let isNewClient = false;
        if (nextStage === 'won') {
          const cleanEmail = String(updates.email || lead.email || '').toLowerCase().trim();
          if (!cleanEmail && !clientId) {
            return {
              data: { success: false, code: 'INVALID_EMAIL', error: 'Cannot convert without email.' },
              error: null,
            };
          }
          let existingClient =
            (clientId && tables.client_profiles.find((c) => c.id === clientId)) ||
            tables.client_profiles.find((c) => String(c.email).toLowerCase().trim() === cleanEmail);
          if (!existingClient) {
            isNewClient = true;
            existingClient = {
              id: crypto.randomUUID(),
              business_name: updates.business_name || lead.business_name || lead.contact_name,
              contact_name: updates.contact_name || lead.contact_name,
              email: cleanEmail,
              phone: updates.phone ?? lead.phone ?? '',
              status: 'active',
              currency: 'ZAR',
              billing_address: {},
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            tables.client_profiles.push(existingClient);
          }
          clientId = clientId || existingClient.id;
        }

        // Apply allowed fields ONLY (never p_updates.converted_client_id)
        const { converted_client_id: _ignored, ...safeUpdates } = updates;
        Object.assign(lead, safeUpdates, {
          pipeline_stage: nextStage,
          probability_percent: nextProb,
          deal_value_cents: nextDeal,
          converted_client_id: clientId,
          updated_at: new Date().toISOString(),
        });

        let historyEntry: any = null;
        if (prevStage !== nextStage) {
          historyEntry = {
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: prevStage,
            to_stage: nextStage,
            changed_by: params.p_changed_by || null,
            reason: params.p_reason || null,
            created_at: new Date().toISOString(),
          };
          tables.crm_stage_history.push(historyEntry);
        }

        return {
          data: {
            success: true,
            lead: { ...lead },
            client_id: clientId,
            is_new_client: isNewClient,
            stage_changed: prevStage !== nextStage,
            from_stage: prevStage,
            to_stage: nextStage,
            history_entry: historyEntry,
          },
          error: null,
        };
      }
      return { data: null, error: { message: `Unknown RPC ${fnName}` } };
    },
  };
}

async function runTests() {
  let passed = 0;
  function check(name: string, fn: () => void | Promise<void>) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        passed++;
        console.log(`  PASS  ${name}`);
      });
  }

  console.log('\n=== PHASE 2.4 CRM CORRECTIONS & HARDENING VERIFICATION ===\n');

  // --------------------------------------------------------------------------
  // F-2.3-01 — Unified Conversion Confirmation Workflow (Static UI Guard Checks)
  // --------------------------------------------------------------------------
  await check('F-2.3-01a: ConvertLeadModal renders error banner & blocks close during submission', () => {
    const src = readRepoFile('src/admin/components/ConvertLeadModal.tsx');
    assert.ok(src.includes('error?: string | null;'), 'ConvertLeadModal accepts error prop');
    assert.ok(src.includes('role="alert"'), 'ConvertLeadModal displays accessible error alert');
    assert.ok(src.includes('disabled={isSubmitting}'), 'ConvertLeadModal disables close/cancel while submitting');
    assert.ok(src.includes('if (!isSubmitting) onCancel()'), 'ConvertLeadModal guards backdrop/close click during submit');
  });

  await check('F-2.3-01b: LeadFormModal prevents direct won transition without ConvertLeadModal', () => {
    const src = readRepoFile('src/admin/components/LeadFormModal.tsx');
    assert.ok(
      src.includes("pipelineStage === 'won'") &&
        src.includes('Use the Convert Lead confirmation workflow to transition a lead to Won.'),
      'LeadFormModal blocks setting stage to won directly on create/edit'
    );
    assert.ok(src.includes('if (!isSubmitting) onClose()'), 'LeadFormModal prevents closing while submitting');
  });

  await check('F-2.3-01c: AdminLeads routes ALL won transitions through ConvertLeadModal with in-flight lock & rollback-free error handling', () => {
    const src = readRepoFile('src/admin/AdminLeads.tsx');
    assert.ok(src.includes('convertInFlightRef = useRef(false)'), 'AdminLeads uses synchronous convertInFlightRef');
    assert.ok(
      src.includes("if (nextStage === 'won') {") && src.includes('setPendingConvertLead(lead)'),
      'performStageTransition intercepts won and opens ConvertLeadModal instead of pre-mutating'
    );
    assert.ok(
      src.includes('const handleRequestStageChange') &&
        src.includes("const alreadyConverted = currentStage === 'won' && Boolean(lead.convertedClientId);") &&
        src.includes("if (targetStage === 'won') {"),
      'handleRequestStageChange routes all unconverted won attempts (Kanban drop & dropdowns) to ConvertLeadModal'
    );
    assert.ok(
      src.includes('setConvertError(msg)') && src.includes('setPendingConvertLead(null);'),
      'handleConfirmConvert updates stage/closes modal on success and displays convertError on failure without closing modal'
    );
  });

  await check('F-2.3-01d: LeadDetailView routes stepper, dropdown, convert CTA, and quotes CTA through shared ConvertLeadModal cleanly', () => {
    const src = readRepoFile('src/admin/pages/LeadDetailView.tsx');
    assert.ok(src.includes('convertInFlightRef = useRef(false)'), 'LeadDetailView uses synchronous convertInFlightRef');
    assert.ok(
      src.includes("if (nextStage === 'won') {") && src.includes('setShowConvertModal(true)'),
      'LeadDetailView handleStageChange refuses direct won transition and opens shared ConvertLeadModal'
    );
    assert.ok(
      src.includes('setConvertError(msg)') && !src.includes('setShowConvertModal(false);\n      const msg'),
      'LeadDetailView keeps ConvertLeadModal open on conversion error'
    );
  });

  // --------------------------------------------------------------------------
  // F-2.3-02 — Follow-up Status Consistency & Migration 0008 Safety
  // --------------------------------------------------------------------------
  await check('F-2.3-02a: Follow-up open status helpers & dynamic overdue calculation', () => {
    assert.deepEqual([...OPEN_FOLLOWUP_STATUSES], ['pending', 'in_progress']);
    assert.equal(isOpenFollowupStatus('pending'), true);
    assert.equal(isOpenFollowupStatus('in_progress'), true);
    assert.equal(isOpenFollowupStatus('completed'), false);
    assert.equal(isOpenFollowupStatus('cancelled'), false);
    assert.equal(isOpenFollowupStatus('overdue'), false);

    const pastIso = new Date(Date.now() - 3600_000).toISOString();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    assert.equal(isFollowupOverdue('pending', pastIso), true);
    assert.equal(isFollowupOverdue('in_progress', pastIso), true);
    assert.equal(isFollowupOverdue('pending', futureIso), false);
    assert.equal(isFollowupOverdue('completed', pastIso), false);
    assert.equal(isFollowupOverdue('cancelled', pastIso), false);
  });

  await check('F-2.3-02b: Follow-ups dashboard & Lead overview exclude completed/cancelled, keep persisted status, and never query status=overdue', async () => {
    const mock = createPhase24MockSupabase();
    const leadId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const adminId = mock.tables.admin_users[0].id;
    const now = Date.now();
    const pastEarly = new Date(now - 7200_000).toISOString();
    const pastOpen = new Date(now - 3600_000).toISOString();
    const futureOpen = new Date(now + 7200_000).toISOString();

    mock.tables.management_leads.push({
      id: leadId,
      lead_source: 'website',
      business_name: 'Followup Test Co',
      contact_name: 'Jane Doe',
      email: 'jane@followuptest.co.za',
      phone: '+27820001111',
      service_interested: 'Managed Hosting',
      pipeline_stage: 'proposal',
      deal_value_cents: 1500000,
      probability_percent: 65,
      assigned_to: adminId,
      converted_client_id: null,
      notes: '',
      metadata: {},
      created_at: new Date(now - 86400_000).toISOString(),
      updated_at: new Date(now - 86400_000).toISOString(),
    });

    mock.tables.crm_followups.push(
      {
        id: crypto.randomUUID(),
        lead_id: leadId,
        title: 'Past completed should not count as overdue',
        category: 'sales',
        followup_type: 'call',
        priority: 'normal',
        status: 'completed',
        scheduled_at: pastEarly,
        completed_at: pastEarly,
        source: 'manual',
        assigned_to: adminId,
        created_at: pastEarly,
        updated_at: pastEarly,
      },
      {
        id: crypto.randomUUID(),
        lead_id: leadId,
        title: 'Past cancelled should not count as overdue',
        category: 'sales',
        followup_type: 'email',
        priority: 'normal',
        status: 'cancelled',
        scheduled_at: pastEarly,
        completed_at: null,
        source: 'manual',
        assigned_to: adminId,
        created_at: pastEarly,
        updated_at: pastEarly,
      },
      {
        id: crypto.randomUUID(),
        lead_id: leadId,
        title: 'Overdue open pending action',
        category: 'sales',
        followup_type: 'call',
        priority: 'high',
        status: 'pending',
        scheduled_at: pastOpen,
        completed_at: null,
        source: 'manual',
        assigned_to: adminId,
        created_at: pastEarly,
        updated_at: pastEarly,
      },
      {
        id: crypto.randomUUID(),
        lead_id: leadId,
        title: 'Future open in_progress action',
        category: 'sales',
        followup_type: 'meeting',
        priority: 'normal',
        status: 'in_progress',
        scheduled_at: futureOpen,
        completed_at: null,
        source: 'manual',
        assigned_to: adminId,
        created_at: pastEarly,
        updated_at: pastEarly,
      }
    );

    const dash = await getFollowupsDashboardFromSupabase(mock as any, { view: 'overdue' });
    assert.equal(dash.metrics.overdue.count, 1, 'Only open past-due item counts as overdue');
    assert.equal(dash.followups.length, 1);
    assert.equal(dash.followups[0].status, 'pending', 'Overdue item retains persisted status=pending');
    assert.equal(dash.followups[0].isOverdue, true);
    assert.equal(dash.followups[0].displayStatus, 'overdue');

    // Verify ZERO Supabase queries asked for status = 'overdue'
    const queriedPersistedOverdue = mock.recordedQueries.some((q) =>
      q.filters.some(
        (f) =>
          f.col === 'status' &&
          (f.val === 'overdue' || (Array.isArray(f.val) && f.val.includes('overdue')))
      )
    );
    assert.equal(queriedPersistedOverdue, false, 'Never queries persisted status=overdue');

    const leadsRes = await getAllManagementLeadsFromSupabase(mock as any, {});
    assert.equal(leadsRes.leads[0].openFollowupsCount, 2);
    assert.equal(leadsRes.leads[0].overdueFollowupsCount, 1);
    assert.equal(leadsRes.leads[0].nextFollowupAt, pastOpen, 'nextFollowupAt is earliest open scheduled_at');

    const detailRes = await getManagementLeadFromSupabase(mock as any, leadId);
    assert.ok(detailRes);
    assert.equal(detailRes.lead.openFollowupsCount, 2);
    assert.equal(detailRes.lead.overdueFollowupsCount, 1);
    assert.equal(detailRes.lead.nextFollowupAt, pastOpen);

    // Check LeadDetailView fixed openFollowupsCount & removed status==='overdue'
    const leadDetailSrc = readRepoFile('src/admin/pages/LeadDetailView.tsx');
    assert.equal(
      leadDetailSrc.includes("f.status === 'overdue'"),
      false,
      'LeadDetailView no longer checks non-existent persisted status === overdue'
    );
  });

  await check('F-2.3-02c: Johannesburg timezone day/month boundaries are deterministic UTC+02:00', () => {
    // 2026-11-14T22:30:00Z is 2026-11-15T00:30:00+02:00 in Johannesburg
    const lateUtc = new Date('2026-11-14T22:30:00.000Z');
    const bounds = getJohannesburgBounds(lateUtc);
    assert.equal(bounds.todayStr, '2026-11-15');
    assert.equal(bounds.startOfTodayIso, '2026-11-14T22:00:00.000Z');
    assert.equal(bounds.endOfTodayIso, '2026-11-15T21:59:59.999Z');
  });

  await check('F-2.3-02d: Migration 0008 missing unique constraint (42P10) and missing column (42703) handled safely without crash', async () => {
    const leadId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const mock42P10 = createPhase24MockSupabase({ simulate42P10OnFollowupUpsert: true });
    const first = await createAutomatedFollowupInSupabase(mock42P10 as any, {
      automationKey: `lead_proposal_sent:${leadId}`,
      recordType: 'lead',
      recordId: leadId,
      title: 'Follow up proposal',
      category: 'sales',
      scheduledAt: new Date(Date.now() + 86400_000).toISOString(),
    });
    assert.equal(first.created, true, '42P10 triggers safe insert fallback after prior check');
    assert.equal(mock42P10.tables.crm_followups.length, 1);

    // Calling second time finds existing by automation_key cleanly without duplicate
    const second = await createAutomatedFollowupInSupabase(mock42P10 as any, {
      automationKey: `lead_proposal_sent:${leadId}`,
      recordType: 'lead',
      recordId: leadId,
      title: 'Follow up proposal',
      category: 'sales',
      scheduledAt: new Date(Date.now() + 86400_000).toISOString(),
    });
    assert.equal(second.created, false);
    assert.equal(mock42P10.tables.crm_followups.length, 1);

    // Missing migration 0008 columns returns safe non-throwing { created: false }
    const mock42703 = createPhase24MockSupabase({ simulate42703OnFollowupSelect: true });
    const missingSchema = await createAutomatedFollowupInSupabase(mock42703 as any, {
      automationKey: `lead_proposal_sent:${leadId}`,
      recordType: 'lead',
      recordId: leadId,
      title: 'Follow up proposal',
      category: 'sales',
      scheduledAt: new Date(Date.now() + 86400_000).toISOString(),
    });
    assert.deepEqual(missingSchema, { created: false, followup: null });
  });

  // --------------------------------------------------------------------------
  // F-2.3-03 — Administrator Authorization Verification
  // --------------------------------------------------------------------------
  await check('F-2.3-03a: resolvePortalUserProfile enforces UUID match + is_active + canonical role and rejects metadata spoofing', async () => {
    assert.deepEqual(Array.from(AUTHORIZED_ADMIN_ROLES).sort(), ['admin', 'operator', 'super_admin']);
    const mock = createPhase24MockSupabase();

    // 1. Valid active super_admin
    const validAdmin = await resolvePortalUserProfile(
      {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'kay@aviocloud.space',
      },
      mock
    );
    assert.equal(validAdmin.role, 'admin');
    assert.equal(validAdmin.portalAccess?.admin, true);
    assert.equal(validAdmin.adminRole, 'super_admin');

    // 2. Inactive admin
    const inactiveAdmin = await resolvePortalUserProfile(
      {
        id: '55555555-5555-4555-8555-555555555555',
        email: 'inactive@aviocloud.space',
      },
      mock
    );
    assert.equal(inactiveAdmin.role, 'none');
    assert.equal(inactiveAdmin.portalAccess?.admin, false);
    assert.equal(inactiveAdmin.adminRole, undefined);

    // 3. Active row in admin_users with unauthorized role ('viewer')
    const viewerAdminRow = await resolvePortalUserProfile(
      {
        id: '66666666-6666-4666-8666-666666666666',
        email: 'viewer@aviocloud.space',
      },
      mock
    );
    assert.equal(viewerAdminRow.role, 'none');
    assert.equal(viewerAdminRow.portalAccess?.admin, false);
    assert.equal(viewerAdminRow.adminRole, undefined);
    assert.ok(viewerAdminRow.accessDeniedReason?.includes('authorized portal role'));

    // 4. Client or stranger with forged user_metadata / app_metadata admin claim
    const spoofed = await resolvePortalUserProfile(
      {
        id: '99999999-9999-4999-8999-999999999999',
        email: 'spoof@example.com',
        user_metadata: { role: 'super_admin', adminRole: 'super_admin', is_admin: true },
        app_metadata: { role: 'admin' },
      },
      mock
    );
    assert.equal(spoofed.role, 'none');
    assert.equal(spoofed.portalAccess?.admin, false);
    assert.equal(spoofed.adminRole, undefined);

    // 5. Email match with conflicting user_id MUST refuse lazy-linking & deny admin
    const conflict = await resolvePortalUserProfile(
      {
        id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        email: 'kay@aviocloud.space',
      },
      mock
    );
    assert.equal(conflict.role, 'none');
    assert.equal(conflict.portalAccess?.admin, false);
  });

  await check('F-2.3-03b: requireAdminAuth middleware rejects malformed/forged admin profiles with 403', () => {
    const makeRes = () => {
      const out: any = { statusCode: 0, body: null };
      const res: any = {
        status(code: number) {
          out.statusCode = code;
          return res;
        },
        json(payload: any) {
          out.body = payload;
          return res;
        },
      };
      return { res, out };
    };

    // Role 'admin' but portalAccess.admin === false
    let nextCalled = false;
    const { res: r1, out: o1 } = makeRes();
    requireAdminAuth(
      {
        clientUser: {
          id: 'u1',
          email: 'u1@example.com',
          fullName: 'Forged',
          businessName: 'X',
          phone: '',
          role: 'admin',
          availableRoles: ['admin'],
          adminRole: 'super_admin',
          portalAccess: { admin: false, client: false, affiliate: false },
          avatarInitials: 'FO',
          notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: false, maintenanceNotices: false },
          createdAt: new Date().toISOString(),
        },
      } as any,
      r1,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(o1.statusCode, 403);

    // Missing/unauthorized adminRole
    nextCalled = false;
    const { res: r2, out: o2 } = makeRes();
    requireAdminAuth(
      {
        clientUser: {
          id: 'u2',
          email: 'u2@example.com',
          fullName: 'Bad Role',
          businessName: 'X',
          phone: '',
          role: 'admin',
          availableRoles: ['admin'],
          adminRole: 'operations' as any,
          portalAccess: { admin: true, client: false, affiliate: false },
          avatarInitials: 'BR',
          notificationsEnabled: { projectMilestones: false, supportReplies: false, invoices: false, maintenanceNotices: false },
          createdAt: new Date().toISOString(),
        },
      } as any,
      r2,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(o2.statusCode, 403);
  });

  // --------------------------------------------------------------------------
  // F-2.3-04 — Atomic Conversion Safeguards
  // --------------------------------------------------------------------------
  await check('F-2.3-04a: Generic PATCH / update cannot mutate converted_client_id directly (adapter, dbManager, supabaseService, SQL 0011)', async () => {
    const existingRow: any = {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      lead_source: 'website',
      business_name: 'Shield Co',
      contact_name: 'Sam',
      email: 'sam@shield.co.za',
      phone: null,
      service_interested: 'Managed Hosting',
      budget_range: null,
      pipeline_stage: 'proposal',
      deal_value_cents: 100000,
      probability_percent: 65,
      assigned_to: null,
      converted_client_id: null,
      notes: null,
      metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const adapterRes = toCanonicalUpdatePayload(
      { convertedClientId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', pipelineStage: 'negotiation' },
      existingRow
    );
    assert.ok(adapterRes.error?.includes('converted_client_id'), 'Adapter rejects convertedClientId mutation');

    const mock = createPhase24MockSupabase();
    mock.tables.management_leads.push({ ...existingRow });
    await assert.rejects(
      () =>
        updateManagementLeadInSupabase(
          mock as any,
          existingRow.id,
          { converted_client_id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' },
          { id: mock.tables.admin_users[0].id, fullName: 'Admin' }
        ),
      /converted_client_id is managed exclusively/i
    );

    // Check migration 0011 SQL invariants statically (no SQL execution)
    const sql0011 = readRepoFile('supabase/migrations/0011_atomic_crm_stage_and_conversion.sql');
    assert.ok(
      sql0011.includes('v_converted_id := v_lead.converted_client_id;') &&
        !sql0011.includes("v_updates ? 'converted_client_id'"),
      'SQL 0011 ignores converted_client_id in p_updates and preserves v_lead.converted_client_id'
    );
    assert.ok(sql0011.includes('INVALID_COMMERCIAL_VALUE'), 'SQL 0011 validates deal_value_cents and probability_percent bounds');
  });

  await check('F-2.3-04b: Atomic won conversion creates single client, single history, zero auto services/invoices, and rolls back cleanly on error', async () => {
    const leadId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const failMock = createPhase24MockSupabase({ simulateConversionRpcFailure: true });
    failMock.tables.management_leads.push({
      id: leadId,
      lead_source: 'website',
      business_name: 'Atomic Rollback Ltd',
      contact_name: 'Lebo Mokoena',
      email: 'lebo@rollback.co.za',
      phone: '+27831112222',
      service_interested: 'Cloud Architecture',
      pipeline_stage: 'negotiation',
      deal_value_cents: 500000,
      probability_percent: 85,
      assigned_to: failMock.tables.admin_users[0].id,
      converted_client_id: null,
      notes: '',
      metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await assert.rejects(
      () =>
        updateManagementLeadInSupabase(
          failMock as any,
          leadId,
          { pipelineStage: 'won' },
          { id: failMock.tables.admin_users[0].id, fullName: 'AVIO Cloud Operations' }
        ),
      /Simulated atomic conversion rollback failure/i
    );
    assert.equal(failMock.tables.management_leads[0].pipeline_stage, 'negotiation', 'Lead stage preserved on RPC failure');
    assert.equal(failMock.tables.client_profiles.length, 0, 'No client created on failure');
    assert.equal(failMock.tables.crm_stage_history.length, 0, 'No history created on failure');

    // Now test clean conversion + idempotency
    const okMock = createPhase24MockSupabase();
    okMock.tables.management_leads.push({ ...failMock.tables.management_leads[0] });
    const conv1 = await updateManagementLeadInSupabase(
      okMock as any,
      leadId,
      { pipelineStage: 'won', reason: 'Signed MSA' },
      { id: okMock.tables.admin_users[0].id, fullName: 'AVIO Cloud Operations' }
    );
    assert.equal(conv1.lead.pipelineStage, 'won');
    assert.ok(conv1.lead.convertedClientId);
    assert.equal(okMock.tables.client_profiles.length, 1);
    assert.equal(okMock.tables.crm_stage_history.length, 1);
    assert.equal(okMock.tables.management_services.length, 0, 'Lead conversion does NOT auto-activate management_services');
    assert.equal(okMock.tables.invoices.length, 0, 'Lead conversion does NOT auto-create invoices');

    // Re-running won conversion on already-converted lead does not duplicate client or stage_history
    await updateManagementLeadInSupabase(
      okMock as any,
      leadId,
      { pipelineStage: 'won', reason: 'Duplicate retry' },
      { id: okMock.tables.admin_users[0].id, fullName: 'AVIO Cloud Operations' }
    );
    assert.equal(okMock.tables.client_profiles.length, 1);
    assert.equal(okMock.tables.crm_stage_history.length, 1);
  });

  // --------------------------------------------------------------------------
  // F-2.3-05 — Commercial Calculation Consistency & HTTP Boundary Validation
  // --------------------------------------------------------------------------
  await check('F-2.3-05a: Integer-cent commercial parity (0% preserved, rounding, open-only weighted, NaN/negative read defense)', () => {
    // 0% explicit probability preserved everywhere
    assert.equal(resolveCanonicalProbabilityPercent(0, 'proposal'), 0);
    assert.equal(
      resolveLeadProbabilityPercent({ pipelineStage: 'proposal', probabilityPercent: 0 } as Partial<ManagementLead>),
      0
    );
    assert.equal(serverCalculateWeightedDealCents(1500000, 0), 0);
    assert.equal(clientCalculateWeightedDealCents(1500000, 0), 0);

    // Exact rounding parity: R33.33 (3333 cents) @ 33% = 1099.89 -> 1100 cents
    assert.equal(serverCalculateWeightedDealCents(3333, 33), 1100);
    assert.equal(clientCalculateWeightedDealCents(3333, 33), 1100);

    // Corrupt reads guard against NaN / negative / Infinity
    assert.equal(sanitizeDealValueCents(NaN), 0);
    assert.equal(sanitizeDealValueCents(-5000), 0);
    assert.equal(sanitizeDealValueCents(Infinity), 0);
    assert.equal(resolveLeadDealValueCents({ dealValueCents: NaN } as Partial<ManagementLead>), 0);
    assert.equal(resolveCanonicalProbabilityPercent(NaN, 'proposal'), STAGE_DEFAULT_PROBABILITY.proposal);

    const sampleRows = [
      { id: '1', pipeline_stage: 'proposal', deal_value_cents: 100000, probability_percent: 0 }, // open, 0% -> weighted 0
      { id: '2', pipeline_stage: 'discovery', deal_value_cents: 3333, probability_percent: 33 }, // open -> weighted 1100
      { id: '3', pipeline_stage: 'won', deal_value_cents: 500000, probability_percent: 100 }, // won -> excluded from open & weighted
      { id: '4', pipeline_stage: 'lost', deal_value_cents: 250000, probability_percent: 0 }, // lost -> excluded from open & weighted
    ];
    const serverMetrics = computeCanonicalPipelineMetrics(sampleRows);
    const clientMetrics = clientComputePipelineMetrics(
      sampleRows.map((r) => ({
        id: r.id,
        pipelineStage: r.pipeline_stage as any,
        status: r.pipeline_stage as any,
        dealValueCents: r.deal_value_cents,
        probabilityPercent: r.probability_percent,
      })) as ManagementLead[]
    );

    assert.equal(serverMetrics.openPipelineValueCents, 103333);
    assert.equal(clientMetrics.openPipelineValueCents, 103333);
    assert.equal(serverMetrics.wonDealValueCents, 500000);
    assert.equal(clientMetrics.wonDealValueCents, 500000);
    assert.equal(serverMetrics.weightedPipelineValueCents, 1100);
    assert.equal(clientMetrics.weightedPipelineValueCents, 1100);
  });

  await check('F-2.3-05b: Server adapter & dbManager reject negative deal values & out-of-range/NaN probabilities', () => {
    assert.ok(toCanonicalInsertPayload({ contactName: 'A', email: 'a@b.co.za', dealValueCents: -100 }).error);
    assert.ok(toCanonicalInsertPayload({ contactName: 'A', email: 'a@b.co.za', dealValueCents: 'bad' }).error);
    assert.ok(toCanonicalInsertPayload({ contactName: 'A', email: 'a@b.co.za', probabilityPercent: -1 }).error);
    assert.ok(toCanonicalInsertPayload({ contactName: 'A', email: 'a@b.co.za', probabilityPercent: 101 }).error);
    assert.ok(toCanonicalInsertPayload({ contactName: 'A', email: 'a@b.co.za', probabilityPercent: 'NaN' }).error);

    const dbBadCreate = dbManager.createManagementLead({
      fullName: 'Bad Create',
      email: 'bad@test.co.za',
      dealValueCents: -50,
    });
    assert.equal(dbBadCreate.success, false);

    const dbBadProbCreate = dbManager.createManagementLead({
      fullName: 'Bad Prob',
      email: 'badprob@test.co.za',
      probabilityPercent: 120,
    });
    assert.equal(dbBadProbCreate.success, false);
  });

  // --------------------------------------------------------------------------
  // Full Express HTTP Integration Tests (Supabase Mock Mode + Local Mode)
  // --------------------------------------------------------------------------
  const mock = createPhase24MockSupabase();
  const httpLeadId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  mock.tables.management_leads.push({
    id: httpLeadId,
    lead_source: 'website',
    business_name: 'HTTP Parity Holdings',
    contact_name: 'Thabo Ndlovu',
    email: 'thabo@httpparity.co.za',
    phone: '+27829998888',
    service_interested: 'Managed Hosting',
    pipeline_stage: 'proposal',
    deal_value_cents: 1500000,
    probability_percent: 0,
    assigned_to: mock.tables.admin_users[0].id,
    converted_client_id: null,
    notes: '',
    metadata: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  setSupabaseAdminOverrideForTests(mock as any);
  const app = createExpressApp();
  const server = await new Promise<import('http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    await check('HTTP F-2.3-03: Auth guards enforce 401/403 across CRM & follow-up endpoints', async () => {
      const noToken = await fetch(`${baseUrl}/api/portal/admin/management-leads`);
      assert.equal(noToken.status, 401);

      const clientToken = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
        headers: { Authorization: 'Bearer test_auth_client' },
      });
      assert.equal(clientToken.status, 403);

      const affToken = await fetch(`${baseUrl}/api/portal/admin/followups`, {
        headers: { Authorization: 'Bearer test_auth_affiliate' },
      });
      assert.equal(affToken.status, 403);

      const inactiveToken = await fetch(`${baseUrl}/api/portal/admin/overview`, {
        headers: { Authorization: 'Bearer test_auth_inactive_admin' },
      });
      assert.equal(inactiveToken.status, 403);

      const validAdmin = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
        headers: { Authorization: 'Bearer test_auth_super_admin' },
      });
      assert.equal(validAdmin.status, 200);
    });

    await check('HTTP F-2.3-05: GET returns 0% weighted pipeline accurately & POST/PATCH reject invalid commercial values with 400', async () => {
      const listRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
        headers: { Authorization: 'Bearer test_auth_super_admin' },
      });
      assert.equal(listRes.status, 200);
      const listJson: any = await listRes.json();
      assert.equal(listJson.leads[0].probabilityPercent, 0);
      assert.equal(listJson.metrics.openPipelineValueCents, 1500000);
      assert.equal(listJson.metrics.weightedPipelineValueCents, 0);

      const badPost = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_super_admin',
        },
        body: JSON.stringify({
          contactName: 'Bad',
          email: 'bad@example.com',
          dealValueCents: -100,
        }),
      });
      assert.equal(badPost.status, 400);

      const badPatch = await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_super_admin',
        },
        body: JSON.stringify({ probabilityPercent: 150 }),
      });
      assert.equal(badPatch.status, 400);
    });

    await check('HTTP F-2.3-04: PATCH rejects converted_client_id tampering with 400 and executes atomic conversion on won', async () => {
      const tamperPatch = await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_super_admin',
        },
        body: JSON.stringify({
          pipelineStage: 'negotiation',
          convertedClientId: '99999999-9999-4999-8999-999999999999',
        }),
      });
      assert.equal(tamperPatch.status, 400);

      const wonPatch = await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_super_admin',
        },
        body: JSON.stringify({
          pipelineStage: 'won',
          dealValueCents: 1500000,
          reason: 'Confirmed via ConvertLeadModal',
        }),
      });
      assert.equal(wonPatch.status, 200);
      const wonJson: any = await wonPatch.json();
      assert.equal(wonJson.lead.pipelineStage, 'won');
      assert.ok(wonJson.lead.convertedClientId);
      assert.equal(mock.tables.management_services.length, 0);
      assert.equal(mock.tables.invoices.length, 0);
    });
  } finally {
    setSupabaseAdminOverrideForTests(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\nALL ${passed} PHASE 2.4 CHECKS PASSED.\n`);
}

runTests().catch((err) => {
  console.error('\nPHASE 2.4 VERIFICATION FAILED:', err);
  process.exit(1);
});
