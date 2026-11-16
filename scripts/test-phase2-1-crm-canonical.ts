import crypto from 'crypto';
import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import {
  CANONICAL_STAGES,
  CANONICAL_LEAD_COLUMNS,
  normalizeToCanonicalStage,
  sanitizeLeadMetadata,
  toApplicationLead,
  toCanonicalInsertPayload,
  toCanonicalUpdatePayload,
  toCanonicalStageHistoryInsert,
  toApplicationStageHistory,
  toApplicationLeadActivity,
} from '../server/crmAdapter.js';
import {
  getAllManagementLeadsFromSupabase,
  getManagementLeadFromSupabase,
  createManagementLeadInSupabase,
  updateManagementLeadInSupabase,
  recordStageHistoryInSupabase,
  createLeadActivityInSupabase,
  getLeadActivitiesFromSupabase,
} from '../server/supabasePortalService.js';

process.env.NODE_ENV = 'test';

// Deterministic valid UUIDs for tests
const ADMIN_AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ROW_ID = '22222222-2222-4222-8222-222222222222';
const INACTIVE_ADMIN_ID = '33333333-3333-4333-8333-333333333333';
const AFFILIATE_ID = '44444444-4444-4444-8444-444444444444';

interface QueryLogEntry {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  columns?: string;
  payload?: any;
}

function createMockSupabase() {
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
        id: INACTIVE_ADMIN_ID,
        user_id: '55555555-5555-4555-8555-555555555555',
        email: 'inactive@aviocloud.co.za',
        full_name: 'Inactive Admin',
        role: 'operations',
        is_active: false,
        last_login_at: null,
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
    audit_logs: [],
    notifications: [],
    affiliates: [
      {
        id: AFFILIATE_ID,
        user_id: '66666666-6666-4666-8666-666666666666',
        full_name: 'Sipho Partner',
        email: 'partner@aviocloud.co.za',
        referral_code: 'AVIO-PARTNER',
        status: 'Approved',
      },
    ],
    affiliate_referrals: [],
    invoices: [],
    projects: [],
    support_tickets: [],
    service_packages: [],
    company_settings: [],
  };

  const queryLogs: QueryLogEntry[] = [];
  let failTable: string | null = null;
  let simulateTriggerOnStageChange = false;

  const client: any = {
    tables,
    queryLogs,
    setFailTable(t: string | null) {
      failTable = t;
    },
    setSimulateTrigger(val: boolean) {
      simulateTriggerOnStageChange = val;
    },
    auth: {
      admin: {
        async getUserById(uid: string) {
          return { data: { user: { id: uid, email: 'client@example.com' } }, error: null };
        },
        async createUser(opts: any) {
          return {
            data: { user: { id: crypto.randomUUID(), email: opts.email } },
            error: null,
          };
        },
        async updateUserById(uid: string) {
          return { data: { user: { id: uid } }, error: null };
        },
      },
    },
    async rpc(fnName: string, params: Record<string, any> = {}) {
      const snapshot = JSON.stringify(tables);
      const rollback = (err: any) => {
        const restored = JSON.parse(snapshot);
        for (const k of Object.keys(tables)) {
          tables[k] = restored[k];
        }
        return { data: null, error: err };
      };

      const runConvert = (pLeadId: string, pChangedBy: string | null, pReason: string | null) => {
        if (failTable === 'management_leads' || failTable === 'client_profiles' || failTable === 'crm_stage_history') {
          return rollback({ message: `Simulated PostgreSQL failure on ${failTable}`, code: 'XX000' });
        }
        const lead = tables.management_leads.find((l) => l.id === pLeadId);
        if (!lead) {
          return { data: { success: false, code: 'LEAD_NOT_FOUND', error: 'Lead not found.' }, error: null };
        }
        const previousStage = lead.pipeline_stage;
        const cleanEmail = String(lead.email || '').toLowerCase().trim();
        let clientId: string | null = null;
        let isNewClient = false;

        if (lead.converted_client_id) {
          const existingLinked = tables.client_profiles.find((c) => c.id === lead.converted_client_id);
          if (existingLinked) {
            clientId = existingLinked.id;
            if (existingLinked.status === 'pending_onboarding') {
              existingLinked.status = 'active';
            }
          }
        }
        if (!clientId) {
          if (!cleanEmail) {
            return {
              data: {
                success: false,
                code: 'INVALID_EMAIL',
                error: 'Cannot convert lead to client profile without a valid email address.',
              },
              error: null,
            };
          }
          const existingByEmail = tables.client_profiles.find(
            (c) => String(c.email || '').toLowerCase().trim() === cleanEmail
          );
          if (existingByEmail) {
            clientId = existingByEmail.id;
            if (existingByEmail.status === 'pending_onboarding') {
              existingByEmail.status = 'active';
            }
          }
        }
        if (!clientId) {
          const nowIso = new Date().toISOString();
          const newClient = {
            id: crypto.randomUUID(),
            business_name: lead.business_name || lead.contact_name,
            contact_name: lead.contact_name,
            email: cleanEmail,
            phone: lead.phone || '',
            billing_address: {},
            status: 'active',
            currency: 'ZAR',
            created_at: nowIso,
            updated_at: nowIso,
          };
          tables.client_profiles.push(newClient);
          clientId = newClient.id;
          isNewClient = true;
        }

        const preservedClientId = lead.converted_client_id || clientId;
        lead.converted_client_id = preservedClientId;
        lead.pipeline_stage = 'won';
        lead.probability_percent = 100;
        lead.updated_at = new Date().toISOString();

        let historyEntry: any = null;
        if (previousStage !== 'won') {
          historyEntry = {
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: previousStage,
            to_stage: 'won',
            changed_by: pChangedBy || null,
            reason: (pReason && pReason.trim()) || 'Lead converted to client profile',
            created_at: new Date().toISOString(),
          };
          tables.crm_stage_history.push(historyEntry);
        }

        for (const ref of tables.affiliate_referrals) {
          if (ref.lead_id === lead.id || (cleanEmail && String(ref.referred_email || '').toLowerCase().trim() === cleanEmail)) {
            ref.client_id = preservedClientId;
            ref.status = 'Active Client';
            ref.converted_at = ref.converted_at || new Date().toISOString();
          }
        }

        return {
          data: {
            success: true,
            client_id: preservedClientId,
            is_new_client: isNewClient,
            stage_changed: previousStage !== 'won',
            from_stage: previousStage,
            to_stage: 'won',
            lead: { ...lead },
            history_entry: historyEntry,
          },
          error: null,
        };
      };

      if (fnName === 'convert_lead_to_client_atomic') {
        return runConvert(params.p_lead_id, params.p_changed_by || null, params.p_reason || null);
      }

      if (fnName === 'update_management_lead_stage_atomic') {
        if (failTable === 'management_leads' || failTable === 'crm_stage_history') {
          return rollback({ message: `Simulated PostgreSQL failure on ${failTable}`, code: 'XX000' });
        }
        const lead = tables.management_leads.find((l) => l.id === params.p_lead_id);
        if (!lead) {
          return { data: { success: false, code: 'LEAD_NOT_FOUND', error: 'Lead not found.' }, error: null };
        }
        const updates = params.p_updates || {};
        const prevStage = lead.pipeline_stage;
        const nextStage = String(params.p_target_stage || updates.pipeline_stage || prevStage).toLowerCase().trim();
        if (!CANONICAL_STAGES.includes(nextStage as any)) {
          return { data: { success: false, code: 'INVALID_STAGE', error: `Invalid stage "${nextStage}"` }, error: null };
        }

        const preservedConverted = lead.converted_client_id;
        const nonStageUpdates = { ...updates };
        delete nonStageUpdates.pipeline_stage;
        Object.assign(lead, nonStageUpdates);
        if (preservedConverted) lead.converted_client_id = preservedConverted;
        lead.updated_at = new Date().toISOString();

        if (nextStage === 'won') {
          const convOut = runConvert(lead.id, params.p_changed_by || null, params.p_reason || null);
          if (convOut.error || !convOut.data?.success) {
            return rollback(convOut.error || { message: convOut.data?.error || 'Conversion failed', code: 'P0001' });
          }
          return convOut;
        }

        lead.pipeline_stage = nextStage;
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
            client_id: lead.converted_client_id || null,
            is_new_client: false,
            stage_changed: prevStage !== nextStage,
            from_stage: prevStage,
            to_stage: nextStage,
            history_entry: historyEntry,
          },
          error: null,
        };
      }

      return { data: null, error: { message: `Unknown mock RPC ${fnName}`, code: 'PGRST202' } };
    },
    from(table: string) {
      const state: {
        op: 'select' | 'insert' | 'update' | 'delete';
        columns?: string;
        payload?: any;
        filters: Array<(row: any) => boolean>;
        orderBy?: { col: string; asc: boolean };
        range?: [number, number];
        limitCount?: number;
        wantCount?: boolean;
      } = {
        op: 'select',
        filters: [],
      };

      const execute = (): { data: any; error: any; count?: number } => {
        if (failTable === table) {
          return {
            data: null,
            error: { message: `Simulated PostgreSQL failure on ${table}`, code: 'XX000' },
          };
        }

        if (!tables[table]) {
          return {
            data: null,
            error: { message: `Could not find the table 'public.${table}' in the schema cache`, code: 'PGRST205' },
          };
        }

        queryLogs.push({
          table,
          op: state.op,
          columns: state.columns,
          payload: state.payload ? JSON.parse(JSON.stringify(state.payload)) : undefined,
        });

        const now = new Date().toISOString();

        if (state.op === 'insert') {
          const items = Array.isArray(state.payload) ? state.payload : [state.payload];
          const insertedRows = items.map((item) => {
            if (table === 'management_leads' && item.pipeline_stage && !CANONICAL_STAGES.includes(item.pipeline_stage)) {
              throw new Error(`CHECK constraint violation on management_leads.pipeline_stage: ${item.pipeline_stage}`);
            }
            const row = {
              id: item.id || crypto.randomUUID(),
              created_at: item.created_at || now,
              updated_at: item.updated_at || now,
              ...item,
            };
            tables[table].push(row);
            return row;
          });
          return {
            data: Array.isArray(state.payload) ? insertedRows : insertedRows[0],
            error: null,
          };
        }

        let rows = tables[table].filter((r) => state.filters.every((fn) => fn(r)));

        if (state.op === 'update') {
          const updated: any[] = [];
          for (const row of rows) {
            if (table === 'management_leads') {
              const prevStage = row.pipeline_stage;
              const nextStage = state.payload.pipeline_stage;
              if (nextStage && !CANONICAL_STAGES.includes(nextStage)) {
                return {
                  data: null,
                  error: { message: `new row for relation "management_leads" violates check constraint "management_leads_pipeline_stage_check"`, code: '23514' },
                };
              }
              Object.assign(row, state.payload);
              if (simulateTriggerOnStageChange && nextStage && nextStage !== prevStage) {
                tables.crm_stage_history.push({
                  id: crypto.randomUUID(),
                  lead_id: row.id,
                  from_stage: prevStage,
                  to_stage: nextStage,
                  changed_by: null,
                  reason: 'Stage progression update',
                  created_at: new Date().toISOString(),
                });
              }
            } else {
              Object.assign(row, state.payload);
            }
            updated.push({ ...row });
          }
          return { data: updated, error: null };
        }

        if (state.op === 'delete') {
          const remaining = tables[table].filter((r) => !state.filters.every((fn) => fn(r)));
          const deleted = [...rows];
          tables[table] = remaining;
          return { data: deleted, error: null };
        }

        // select
        const total = rows.length;
        if (state.orderBy) {
          const { col, asc } = state.orderBy;
          rows = [...rows].sort((a, b) => {
            const av = a[col] ?? '';
            const bv = b[col] ?? '';
            return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
          });
        }
        if (state.range) {
          rows = rows.slice(state.range[0], state.range[1] + 1);
        }
        if (state.limitCount !== undefined) {
          rows = rows.slice(0, state.limitCount);
        }

        // Attach nested join for affiliate_referrals.affiliates if requested
        const enriched = rows.map((r) => {
          if (table === 'affiliate_referrals' && state.columns?.includes('affiliates(')) {
            const aff = tables.affiliates.find((a) => a.id === r.affiliate_id) || null;
            return { ...r, affiliates: aff };
          }
          return { ...r };
        });

        return { data: enriched, error: null, count: state.wantCount ? total : undefined };
      };

      const builder: any = {
        select(cols?: string, opts?: { count?: string; head?: boolean }) {
          if (state.op === 'select') {
            state.columns = cols;
          }
          if (opts?.count) state.wantCount = true;
          return builder;
        },
        insert(payload: any) {
          state.op = 'insert';
          state.payload = payload;
          return builder;
        },
        upsert(payload: any) {
          state.op = 'insert';
          state.payload = payload;
          return builder;
        },
        update(payload: any) {
          state.op = 'update';
          state.payload = payload;
          return builder;
        },
        delete() {
          state.op = 'delete';
          return builder;
        },
        eq(col: string, val: any) {
          state.filters.push((r) => r[col] === val);
          return builder;
        },
        neq(col: string, val: any) {
          state.filters.push((r) => r[col] !== val);
          return builder;
        },
        in(col: string, vals: any[]) {
          state.filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        ilike(col: string, pattern: string) {
          const needle = pattern.replace(/%/g, '').toLowerCase();
          state.filters.push((r) => String(r[col] || '').toLowerCase().includes(needle));
          return builder;
        },
        gte(col: string, val: any) {
          state.filters.push((r) => String(r[col] || '') >= String(val));
          return builder;
        },
        or(expr: string) {
          const parts = expr.split(',');
          state.filters.push((r) =>
            parts.some((p) => {
              const m = p.match(/^([^.]+)\.(eq|ilike)\.(.+)$/);
              if (!m) return false;
              const [, col, op, raw] = m;
              if (op === 'eq') return String(r[col] ?? '') === raw;
              if (op === 'ilike') {
                const needle = raw.replace(/%/g, '').toLowerCase();
                return String(r[col] ?? '').toLowerCase().includes(needle);
              }
              return false;
            })
          );
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          state.orderBy = { col, asc: opts?.ascending !== false };
          return builder;
        },
        range(from: number, to: number) {
          state.range = [from, to];
          return builder;
        },
        limit(n: number) {
          state.limitCount = n;
          return builder;
        },
        async single() {
          const res = execute();
          if (res.error) return res;
          const row = Array.isArray(res.data) ? res.data[0] : res.data;
          if (!row) {
            return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
          }
          return { data: row, error: null };
        },
        async maybeSingle() {
          const res = execute();
          if (res.error) return res;
          const row = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data;
          return { data: row, error: null };
        },
        then(resolve: (val: any) => void, reject?: (err: any) => void) {
          try {
            const res = execute();
            resolve(res);
          } catch (err) {
            if (reject) reject(err);
          }
        },
      };

      return builder;
    },
  };

  return client;
}

async function runTests() {
  console.log('====================================================================');
  console.log('AVIO CLOUD — PHASE 2.1 CANONICAL CRM & SUPABASE ALIGNMENT TEST SUITE');
  console.log('====================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, title: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${title}`);
      passed++;
    } else {
      console.error(`[FAIL] ${title}${detail ? ` — ${detail}` : ''}`);
      failed++;
    }
  }

  // =========================================================================
  // 1. CANONICAL ADAPTER UNIT TESTS
  // =========================================================================
  console.log('--- 1. CANONICAL CRM ADAPTER UNIT TESTS ---');

  // Stage normalization checks
  for (const s of CANONICAL_STAGES) {
    const res = normalizeToCanonicalStage(s);
    assert(res.valid && res.canonicalStage === s && !res.legacyStage, `Adapter accepts canonical stage "${s}"`);
  }

  const legacyExpectations: Array<[string, string]> = [
    ['in_progress', 'contacted'],
    ['discussion', 'discovery'],
    ['quote_sent', 'proposal'],
    ['awaiting_agreement', 'proposal'],
    ['approved', 'proposal'],
    ['awaiting_payment', 'negotiation'],
    ['invitation_sent', 'negotiation'],
    ['active_client', 'won'],
    ['not_proceeding', 'lost'],
  ];

  for (const [legacy, expected] of legacyExpectations) {
    const res = normalizeToCanonicalStage(legacy);
    assert(
      res.valid && res.canonicalStage === expected && res.legacyStage === legacy,
      `Adapter normalizes legacy "${legacy}" -> "${expected}" with legacyStage preserved`
    );
  }

  const invalidStageRes = normalizeToCanonicalStage('invalid_bogus_stage');
  assert(!invalidStageRes.valid, 'Adapter rejects unrecognized stage without silently defaulting to "new"');

  // Metadata sanitization security check
  const dirtyMeta = {
    token: 'secret_token_123',
    invitation_token: 'inv_leak',
    inviteToken: 'inv_leak2',
    password: 'Password123!',
    paystackSecret: 'sk_live_abc',
    serviceRoleKey: 'srv_key',
    creditCard: '4111',
    cvv: '999',
    contact_name: 'Duplicate Canonical',
    pipeline_stage: 'won',
    requirements: 'Valid project scope',
    preferredContactMethod: 'WhatsApp',
    customFlag: true,
  };
  const cleanMeta = sanitizeLeadMetadata(dirtyMeta);
  assert(
    !('token' in cleanMeta) &&
      !('invitation_token' in cleanMeta) &&
      !('inviteToken' in cleanMeta) &&
      !('password' in cleanMeta) &&
      !('paystackSecret' in cleanMeta) &&
      !('serviceRoleKey' in cleanMeta) &&
      !('creditCard' in cleanMeta) &&
      !('cvv' in cleanMeta) &&
      !('contact_name' in cleanMeta) &&
      !('pipeline_stage' in cleanMeta) &&
      cleanMeta.requirements === 'Valid project scope' &&
      cleanMeta.preferredContactMethod === 'WhatsApp' &&
      cleanMeta.customFlag === true,
    'sanitizeLeadMetadata strips secrets/tokens/duplicate canonical columns and keeps safe CRM auxiliary fields'
  );

  // Bidirectional round-trip with probabilityPercent = 0 preserved
  const { payload: insertPayload, error: insErr } = toCanonicalInsertPayload({
    fullName: 'Amina Patel',
    email: 'AMINA@PATELTECH.CO.ZA',
    phone: '+27 82 555 0101',
    businessName: 'Patel Tech',
    requestedService: 'Managed Hosting',
    budgetRange: 'R2,000 - R5,000',
    status: 'lost',
    dealValueCents: 250000,
    probabilityPercent: 0,
    requirements: 'Cloud migration',
    preferredContactMethod: 'WhatsApp',
    leadType: 'management',
    sourcePage: '/managed-hosting',
    lostReason: 'Budget frozen',
    metadata: { token: 'must_strip', sourceCampaign: 'q4' },
  });

  assert(!insErr && insertPayload !== null, 'toCanonicalInsertPayload builds valid canonical payload');
  assert(
    insertPayload.contact_name === 'Amina Patel' &&
      insertPayload.email === 'amina@pateltech.co.za' &&
      insertPayload.service_interested === 'Managed Hosting' &&
      insertPayload.pipeline_stage === 'lost' &&
      insertPayload.deal_value_cents === 250000 &&
      insertPayload.probability_percent === 0 &&
      insertPayload.metadata.requirements === 'Cloud migration' &&
      insertPayload.metadata.lostReason === 'Budget frozen' &&
      !('token' in insertPayload.metadata),
    'toCanonicalInsertPayload maps canonical columns, preserves 0 probability, stores auxiliary fields in metadata, and strips secrets'
  );

  const mockCanonicalRow: any = {
    id: crypto.randomUUID(),
    ...insertPayload,
    created_at: '2026-11-14T09:00:00.000Z',
    updated_at: '2026-11-14T09:00:00.000Z',
  };
  const appRoundTrip = toApplicationLead(mockCanonicalRow);
  assert(
    appRoundTrip.id === mockCanonicalRow.id &&
      appRoundTrip.fullName === 'Amina Patel' &&
      appRoundTrip.requestedService === 'Managed Hosting' &&
      appRoundTrip.status === 'lost' &&
      appRoundTrip.probabilityPercent === 0 &&
      appRoundTrip.dealValueCents === 250000 &&
      appRoundTrip.requirements === 'Cloud migration' &&
      appRoundTrip.lostReason === 'Budget frozen',
    'toApplicationLead translates canonical DB record back to application CRM model accurately'
  );

  // =========================================================================
  // 2. SERVICE LAYER TESTS AGAINST MOCKED SUPABASE
  // =========================================================================
  console.log('\n--- 2. SERVICE LAYER TESTS (MOCKED SUPABASE) ---');
  const mockSb = createMockSupabase();

  const { lead: createdLead } = await createManagementLeadInSupabase(
    mockSb,
    {
      fullName: 'Kabelo Mokoena',
      email: 'kabelo@mokoena.co.za',
      phone: '+27 82 444 9999',
      businessName: 'Mokoena Systems',
      requestedService: 'Systems Management',
      requirements: 'Managed Kubernetes cluster',
      assignedAdminId: ADMIN_USER_ROW_ID,
      dealValueCents: 500000,
    },
    { id: ADMIN_AUTH_USER_ID, authUserId: ADMIN_AUTH_USER_ID, fullName: 'AVIO Cloud Operations', email: 'admin@aviocloud.co.za' }
  );

  assert(Boolean(createdLead.id) && createdLead.status === 'new', 'createManagementLeadInSupabase returns canonical lead with stage "new"');
  assert(createdLead.assignedAdmin?.id === ADMIN_USER_ROW_ID, 'Valid active admin assigned cleanly');
  assert(
    mockSb.tables.crm_stage_history.length === 1 &&
      mockSb.tables.crm_stage_history[0].from_stage === null &&
      mockSb.tables.crm_stage_history[0].to_stage === 'new',
    'Initial crm_stage_history row written with from_stage=null, to_stage="new"'
  );
  assert(
    mockSb.tables.audit_logs.some((a: any) => a.action === 'LEAD_CREATED' && a.actor_id === ADMIN_AUTH_USER_ID),
    'audit_logs entry created using auth.users.id as actor_id'
  );

  // Inactive admin assignment rejected
  let inactiveRejected = false;
  try {
    await updateManagementLeadInSupabase(mockSb, createdLead.id, { assignedAdminId: INACTIVE_ADMIN_ID }, { fullName: 'Admin' });
  } catch (err: any) {
    inactiveRejected = err.statusCode === 400;
  }
  assert(inactiveRejected, 'Assigning an inactive admin throws 400 ValidationError');

  // Invalid UUID admin assignment rejected
  let badAdminUuidRejected = false;
  try {
    await updateManagementLeadInSupabase(mockSb, createdLead.id, { assignedAdminId: 'not-a-uuid' }, { fullName: 'Admin' });
  } catch (err: any) {
    badAdminUuidRejected = err.statusCode === 400;
  }
  assert(badAdminUuidRejected, 'Assigning a non-UUID admin ID throws 400 ValidationError');

  // Unassign admin
  const unassignedRes = await updateManagementLeadInSupabase(mockSb, createdLead.id, { assignedAdminId: 'unassigned' }, { fullName: 'Admin' });
  assert(unassignedRes.lead.assignedAdminId === null, 'Unassigning admin clears assigned_to to null');

  // Trigger deduplication test
  mockSb.setSimulateTrigger(true);
  await updateManagementLeadInSupabase(
    mockSb,
    createdLead.id,
    { status: 'contacted', reason: 'First outreach call completed' },
    { authUserId: ADMIN_AUTH_USER_ID, fullName: 'AVIO Cloud Operations' }
  );
  const contactedHistory = mockSb.tables.crm_stage_history.filter(
    (h: any) => h.lead_id === createdLead.id && h.to_stage === 'contacted'
  );
  assert(
    contactedHistory.length === 1 &&
      contactedHistory[0].reason === 'First outreach call completed' &&
      contactedHistory[0].changed_by === ADMIN_USER_ROW_ID,
    'Stage history deduplicates against trigger row and enriches changed_by (admin_users.id) + reason'
  );
  mockSb.setSimulateTrigger(false);

  // No-op update creates zero extra stage history rows
  const historyCountBeforeNoop = mockSb.tables.crm_stage_history.length;
  await updateManagementLeadInSupabase(mockSb, createdLead.id, { status: 'contacted', notes: 'Updated note only' }, { fullName: 'Admin' });
  assert(
    mockSb.tables.crm_stage_history.length === historyCountBeforeNoop,
    'No-op stage update creates zero duplicate crm_stage_history entries'
  );

  // Stage update failure produces zero orphan history rows
  mockSb.setFailTable('management_leads');
  let updateFailed = false;
  try {
    await updateManagementLeadInSupabase(mockSb, createdLead.id, { status: 'discovery' }, { fullName: 'Admin' });
  } catch {
    updateFailed = true;
  }
  mockSb.setFailTable(null);
  assert(
    updateFailed && mockSb.tables.crm_stage_history.length === historyCountBeforeNoop,
    'Failed management_leads update throws error and leaves zero orphan crm_stage_history rows'
  );

  // =========================================================================
  // 3. EXPRESS HTTP ROUTE TESTS WITH MOCKED SUPABASE
  // =========================================================================
  console.log('\n--- 3. EXPRESS HTTP ROUTE INTEGRATION TESTS (MOCKED SUPABASE) ---');
  setSupabaseAdminOverrideForTests(mockSb);

  const app = createExpressApp();
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://localhost:${port}`;

  const adminHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer test_auth_admin' };
  const clientHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer test_auth_client' };
  const affiliateHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer test_auth_affiliate' };

  try {
    // Role isolation checks
    const rUnauth = await fetch(`${baseUrl}/api/portal/admin/management-leads`);
    const rClient = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: clientHeaders });
    const rAff = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: affiliateHeaders });
    const rAdmin = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: adminHeaders });
    assert(rUnauth.status === 401, 'Unauthenticated blocked from CRM (401)');
    assert(rClient.status === 403, 'Client blocked from CRM (403)');
    assert(rAff.status === 403, 'Affiliate blocked from CRM (403)');
    assert(rAdmin.status === 200, 'Admin authorized for CRM (200)');

    // Public intake routes -> Supabase UUID returned, initial stage history + audit log created
    const pubMgmtRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Sibusiso Ndlovu',
        email: 'sibusiso@ndlovucloud.co.za',
        phone: '+27 83 111 2233',
        businessName: 'Ndlovu Cloud',
        requestedService: 'Managed Hosting',
        requirements: 'High-availability web cluster',
        referralCode: 'AVIO-PARTNER',
      }),
    });
    const pubMgmtData = await pubMgmtRes.json();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    assert(
      pubMgmtRes.status === 200 && pubMgmtData.success && uuidRegex.test(pubMgmtData.leadId),
      'POST /api/management-leads persists to Supabase and returns authoritative UUID leadId'
    );

    const pubDesignRes = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Tarryn Van Wyk',
        email: 'tarryn@designhouse.co.za',
        phone: '+27 21 555 8899',
        requestedService: 'Website Design',
        requirements: 'Complete architectural firm website redesign',
      }),
    });
    const pubDesignData = await pubDesignRes.json();
    assert(
      pubDesignRes.status === 200 && pubDesignData.success && uuidRegex.test(pubDesignData.leadId),
      'POST /api/design-leads persists to Supabase and returns authoritative UUID leadId'
    );

    const pubContactRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Bongani Dube',
        email: 'bongani@dube.co.za',
        enquiryType: 'General enquiry',
        message: 'Interested in enterprise partnership options.',
      }),
    });
    const pubContactData = await pubContactRes.json();
    assert(
      pubContactRes.status === 200 && pubContactData.success && uuidRegex.test(pubContactData.leadId),
      'POST /api/contact persists to Supabase and returns authoritative UUID leadId'
    );

    const sbLeadId = pubMgmtData.leadId;

    // Invalid stage rejection on PATCH & GET filter
    const invalidPatch = await fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'bogus_stage' }),
    });
    assert(invalidPatch.status === 400, 'PATCH lead with invalid stage returns HTTP 400');

    const invalidFilter = await fetch(`${baseUrl}/api/portal/admin/management-leads?status=bogus_stage`, {
      headers: adminHeaders,
    });
    assert(invalidFilter.status === 400, 'GET leads with invalid status filter returns HTTP 400');

    // Canonical transitions + legacy alias normalization
    for (const [inputStage, expectedStage] of [
      ['contacted', 'contacted'],
      ['discussion', 'discovery'],
      ['quote_sent', 'proposal'],
      ['negotiation', 'negotiation'],
    ]) {
      const pRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: inputStage, reason: `Move to ${expectedStage}` }),
      });
      const pData = await pRes.json();
      assert(
        pRes.status === 200 && pData.lead?.status === expectedStage,
        `PATCH stage "${inputStage}" persists as canonical "${expectedStage}"`
      );
    }

    // Add a follow-up before conversion to verify preservation after won conversion
    const folCreateRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        leadId: sbLeadId,
        title: 'Pre-conversion contract check',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      }),
    });
    assert(folCreateRes.status === 201, 'Created follow-up linked to lead before conversion');

    // Concurrent conversion to 'won' -> idempotent single client profile, zero auto invoices/projects
    const [won1, won2] = await Promise.all([
      fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: 'won', reason: 'Signed proposal' }),
      }),
      fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: 'won', reason: 'Confirmed signed proposal' }),
      }),
    ]);
    const won1Data = await won1.json();
    const won2Data = await won2.json();
    const matchingClients = mockSb.tables.client_profiles.filter((c: any) => c.email === 'sibusiso@ndlovucloud.co.za');
    assert(
      won1.status === 200 &&
        won2.status === 200 &&
        matchingClients.length === 1 &&
        won1Data.lead?.convertedClientId === matchingClients[0].id &&
        won2Data.lead?.convertedClientId === matchingClients[0].id,
      'Idempotent "won" conversion creates exactly 1 canonical client_profiles row and populates convertedClientId'
    );
    assert(
      mockSb.tables.invoices.length === 0 && mockSb.tables.projects.length === 0,
      'Lead conversion does NOT fabricate invoices or projects automatically'
    );

    // Follow-up & history preserved after conversion
    const detailAfterWon = await getManagementLeadFromSupabase(mockSb, sbLeadId);
    assert(
      Boolean(detailAfterWon) &&
        detailAfterWon!.followups.length >= 1 &&
        detailAfterWon!.stageHistory.length >= 5 &&
        detailAfterWon!.client?.id === matchingClients[0].id,
      'Follow-ups, stage history, and client profile remain intact after conversion'
    );

    // Attach management service to lead via canonical management_services
    const srvRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}/services`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        serviceType: 'Managed Hosting',
        agreedPriceCents: 45000,
        billingInterval: 'monthly',
        domain: 'ndlovucloud.co.za',
        scopeNotes: 'Dedicated cluster + daily backups',
      }),
    });
    const srvData = await srvRes.json();
    assert(
      srvRes.status === 201 &&
        srvData.success &&
        srvData.service?.leadId === sbLeadId &&
        srvData.service?.scopeNotes === 'Dedicated cluster + daily backups' &&
        mockSb.tables.management_services.length === 1,
      'POST /admin/management-leads/:id/services inserts canonical management_services with leadId & scopeNotes in metadata'
    );

    // Non-stage CRM activities via GET/POST /admin/management-leads/:id/activities & GET /admin/crm/activities
    const actPostRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}/activities`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'DISCOVERY_NOTES_LOGGED',
        description: 'Documented VPC peering topology with client CTO.',
        metadata: { token: 'should_not_persist', vpcRegion: 'af-south-1' },
      }),
    });
    const actPostData = await actPostRes.json();
    assert(
      actPostRes.status === 201 &&
        actPostData.success &&
        actPostData.activity?.action === 'DISCOVERY_NOTES_LOGGED' &&
        !('token' in (actPostData.activity?.metadata || {})) &&
        actPostData.activity?.metadata?.vpcRegion === 'af-south-1',
      'POST /admin/management-leads/:id/activities persists sanitized activity to audit_logs'
    );

    const actGetRes = await fetch(`${baseUrl}/api/portal/admin/crm/activities`, { headers: adminHeaders });
    const actGetData = await actGetRes.json();
    assert(
      actGetRes.status === 200 && actGetData.success && Array.isArray(actGetData.activities) && actGetData.activities.length > 0,
      'GET /admin/crm/activities returns audit_logs activities cleanly'
    );

    // Client invitation lifecycle -> uses client_invitations ONLY & strips tokens from lead/audit metadata
    const inviteRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${sbLeadId}/invite`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const inviteData = await inviteRes.json();
    assert(
      inviteRes.status === 200 &&
        inviteData.success &&
        Boolean(inviteData.token) &&
        mockSb.tables.client_invitations.length === 1 &&
        mockSb.tables.client_invitations[0].created_by === ADMIN_USER_ROW_ID,
      'POST /admin/management-leads/:id/invite writes to canonical client_invitations with admin_users.id created_by'
    );

    // Ensure invitation token is NEVER leaked into lead metadata or audit_logs metadata
    const serializedLeadsAndAudits = JSON.stringify({
      leads: mockSb.tables.management_leads,
      audits: mockSb.tables.audit_logs,
    });
    assert(
      !serializedLeadsAndAudits.includes(inviteData.token),
      'Invitation token is NEVER stored inside management_leads.metadata or audit_logs.metadata'
    );

    // Validate & accept invitation
    const invValRes = await fetch(`${baseUrl}/api/portal/auth/invitation/${inviteData.token}`);
    const invValData = await invValRes.json();
    assert(invValRes.status === 200 && invValData.success, 'GET /api/portal/auth/invitation/:token validates against client_invitations');

    const invAccRes = await fetch(`${baseUrl}/api/portal/auth/accept-invitation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: inviteData.token, password: 'StrongPassword123!' }),
    });
    const invAccData = await invAccRes.json();
    assert(
      invAccRes.status === 200 &&
        invAccData.success &&
        mockSb.tables.client_invitations[0].status === 'accepted',
      'POST /api/portal/auth/accept-invitation marks client_invitations accepted'
    );

    // Decline & bulk decline -> canonical 'lost' without fake legacy_stage='not_proceeding'
    const decRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${pubDesignData.leadId}/decline`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ reason: 'Timeline postponed to Q2' }),
    });
    const decData = await decRes.json();
    const rawDeclinedLead = mockSb.tables.management_leads.find((l: any) => l.id === pubDesignData.leadId);
    assert(
      decRes.status === 200 &&
        decData.lead?.status === 'lost' &&
        decData.lead?.probabilityPercent === 0 &&
        rawDeclinedLead?.metadata?.lostReason === 'Timeline postponed to Q2' &&
        !rawDeclinedLead?.metadata?.legacy_stage,
      'Decline sets canonical pipeline_stage="lost", probability_percent=0, stores lostReason, and does not fabricate legacy_stage'
    );

    // Bulk decline
    const bulkDecRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/bulk-decline`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ leadIds: [pubContactData.leadId], reason: 'Duplicate inquiry' }),
    });
    const rawBulkDeclined = mockSb.tables.management_leads.find((l: any) => l.id === pubContactData.leadId);
    assert(
      bulkDecRes.status === 200 &&
        rawBulkDeclined?.pipeline_stage === 'lost' &&
        rawBulkDeclined?.probability_percent === 0 &&
        !rawBulkDeclined?.metadata?.legacy_stage,
      'Bulk decline sets canonical pipeline_stage="lost" without fake legacy_stage'
    );

    // Supabase failure propagation (NEVER fallback to dbManager or notifications)
    mockSb.setFailTable('audit_logs');
    const failActRes = await fetch(`${baseUrl}/api/portal/admin/crm/activities`, { headers: adminHeaders });
    assert(failActRes.status === 500, 'Supabase audit_logs failure propagates HTTP 500 instead of silently falling back to notifications');
    mockSb.setFailTable(null);

    mockSb.setFailTable('management_leads');
    const failLeadRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: adminHeaders });
    assert(failLeadRes.status === 500, 'Supabase management_leads failure propagates HTTP 500 instead of silently falling back to dbManager');
    mockSb.setFailTable(null);

    // =========================================================================
    // 4. QUERY SPY ASSERTIONS (ZERO LEGACY TABLES / COLUMNS / SELECT *)
    // =========================================================================
    console.log('\n--- 4. QUERY SPY SCHEMA COMPLIANCE AUDIT ---');

    const forbiddenTables = ['portal_invitations', 'audit_events'];
    const usedForbiddenTables = mockSb.queryLogs.filter((q: QueryLogEntry) => forbiddenTables.includes(q.table));
    assert(usedForbiddenTables.length === 0, 'Zero queries executed against deprecated tables (portal_invitations, audit_events)');

    const strictSelectTables = [
      'management_leads',
      'crm_stage_history',
      'client_profiles',
      'client_invitations',
      'management_services',
      'admin_users',
      'audit_logs',
      'crm_followups',
    ];
    const wildcardSelects = mockSb.queryLogs.filter(
      (q: QueryLogEntry) => q.op === 'select' && strictSelectTables.includes(q.table) && (!q.columns || q.columns.trim() === '*')
    );
    assert(
      wildcardSelects.length === 0,
      'Zero select("*") queries on canonical CRM tables',
      wildcardSelects.map((w: any) => w.table).join(', ')
    );

    const badServiceWrites = mockSb.queryLogs.filter(
      (q: QueryLogEntry) =>
        q.table === 'management_services' &&
        (q.op === 'insert' || q.op === 'update') &&
        q.payload &&
        ('lead_id' in q.payload || 'scope_notes' in q.payload)
    );
    assert(badServiceWrites.length === 0, 'Zero management_services writes use non-canonical lead_id or scope_notes columns');

    const badClientWrites = mockSb.queryLogs.filter(
      (q: QueryLogEntry) =>
        q.table === 'client_profiles' &&
        (q.op === 'insert' || q.op === 'update') &&
        q.payload &&
        ('billing_email' in q.payload ||
          'portal_status' in q.payload ||
          'internal_notes' in q.payload ||
          'affiliate_id' in q.payload)
    );
    assert(badClientWrites.length === 0, 'Zero client_profiles writes use non-canonical columns (billing_email, portal_status, internal_notes, affiliate_id)');

    const badLeadWrites = mockSb.queryLogs.filter(
      (q: QueryLogEntry) =>
        q.table === 'management_leads' &&
        (q.op === 'insert' || q.op === 'update') &&
        q.payload &&
        ('full_name' in q.payload ||
          'requested_service' in q.payload ||
          'status' in q.payload ||
          'internal_notes' in q.payload ||
          'assigned_admin_id' in q.payload)
    );
    assert(badLeadWrites.length === 0, 'Zero management_leads writes use legacy column names');

    // =========================================================================
    // 5. PRODUCTION FAIL-CLOSED VERIFICATION (NO SUPABASE CONFIGURED)
    // =========================================================================
    console.log('\n--- 5. PRODUCTION FAIL-CLOSED (NO SUPABASE) ---');
    setSupabaseAdminOverrideForTests(null);
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodPubRes = await fetch(`${baseUrl}/api/management-leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Prod Guard',
          email: 'prodguard@example.com',
          phone: '+27 82 111 0000',
          requestedService: 'Managed Hosting',
          requirements: 'Verify production fail-closed guard.',
        }),
      });
      assert(prodPubRes.status === 503, 'Production public lead intake fails closed with HTTP 503 when Supabase is unconfigured');

      const prodTestTokenBlocked = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: adminHeaders });
      assert(prodTestTokenBlocked.status === 401, 'Production rejects test_auth_admin token with HTTP 401');

      const prodHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer prod_jwt_placeholder' };
      const prodAdminRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: prodHeaders });
      const prodActRes = await fetch(`${baseUrl}/api/portal/admin/crm/activities`, { headers: prodHeaders });
      const prodClientsRes = await fetch(`${baseUrl}/api/portal/admin/clients`, { headers: prodHeaders });
      assert(
        prodAdminRes.status === 503 && prodActRes.status === 503 && prodClientsRes.status === 503,
        'Production admin CRM endpoints fail closed with HTTP 503 when Supabase is unconfigured'
      );
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    console.log('\n====================================================================');
    console.log(`PHASE 2.1 CANONICAL TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
    console.log('====================================================================');

    server.close();
    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('Fatal error during Phase 2.1 canonical tests:', err);
    server.close();
    process.exit(1);
  }
}

runTests();
