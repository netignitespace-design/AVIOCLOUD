import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import {
  createManagementLeadInSupabase,
  updateManagementLeadInSupabase,
  convertLeadToClientInSupabase,
  approveManagementLeadInSupabase,
  inviteManagementLeadInSupabase,
  declineManagementLeadInSupabase,
  bulkDeclineManagementLeadsInSupabase,
  acceptInvitationInSupabase,
} from '../server/supabasePortalService.js';

process.env.NODE_ENV = 'test';

const ADMIN_AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ROW_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ACTOR = {
  id: ADMIN_AUTH_USER_ID,
  authUserId: ADMIN_AUTH_USER_ID,
  email: 'kay@aviocloud.space',
  fullName: 'AVIO Cloud Operations',
};

const CANONICAL_STAGES = ['new', 'contacted', 'discovery', 'proposal', 'negotiation', 'won', 'lost'] as const;

function createAtomicMockSupabase() {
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
    ],
    management_leads: [],
    crm_stage_history: [],
    crm_followups: [],
    client_profiles: [],
    client_invitations: [],
    management_services: [],
    audit_logs: [],
    notifications: [],
    email_outbox: [],
    email_delivery_events: [],
    affiliates: [],
    affiliate_referrals: [],
    affiliate_commissions: [],
    invoices: [],
    payments: [],
    projects: [],
    project_deliverables: [],
    support_tickets: [],
  };

  const rpcCalls: Array<{ fn: string; params: any }> = [];
  let failTable: string | null = null;
  let simulateInsertRaceOnClientProfiles = false;

  const client: any = {
    tables,
    rpcCalls,
    setFailTable(t: string | null) {
      failTable = t;
    },
    setSimulateClientInsertRace(v: boolean) {
      simulateInsertRaceOnClientProfiles = v;
    },
    auth: {
      admin: {
        async createUser(opts: any) {
          return { data: { user: { id: crypto.randomUUID(), email: opts.email } }, error: null };
        },
        async updateUserById(uid: string) {
          return { data: { user: { id: uid } }, error: null };
        },
        async deleteUser(uid: string) {
          return { data: { user: { id: uid } }, error: null };
        },
        async listUsers() {
          return { data: { users: [] }, error: null };
        },
      },
    },
    async rpc(fnName: string, params: Record<string, any> = {}) {
      rpcCalls.push({ fn: fnName, params: JSON.parse(JSON.stringify(params)) });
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

        const preservedId = lead.converted_client_id || clientId;
        lead.converted_client_id = preservedId;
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

        return {
          data: {
            success: true,
            client_id: preservedId,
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

        // Apply non-stage columns inside transaction before potential conversion
        const preservedConverted = lead.converted_client_id;
        const nonStageUpdates = { ...updates };
        delete nonStageUpdates.pipeline_stage;
        Object.assign(lead, nonStageUpdates);
        if (preservedConverted) lead.converted_client_id = preservedConverted;
        lead.updated_at = new Date().toISOString();

        if (nextStage === 'won') {
          const convOut = runConvert(lead.id, params.p_changed_by || null, params.p_reason || null);
          if (convOut.error || !convOut.data?.success) {
            // PostgreSQL transaction rollback semantics: undo step above!
            return rollback(
              convOut.error || { message: convOut.data?.error || 'Conversion failed', code: 'P0001' }
            );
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

      return { data: null, error: { message: `Unknown RPC ${fnName}`, code: 'PGRST202' } };
    },
    from(table: string) {
      const state: {
        op: 'select' | 'insert' | 'update' | 'delete';
        columns?: string;
        payload?: any;
        filters: Array<(row: any) => boolean>;
        orderBy?: { col: string; asc: boolean };
        limitCount?: number;
        wantCount?: boolean;
      } = { op: 'select', filters: [] };

      const execute = () => {
        if (failTable === table) {
          return { data: null, error: { message: `Simulated PostgreSQL failure on ${table}`, code: 'XX000' } };
        }
        if (!tables[table]) {
          return { data: null, error: { message: `Missing table ${table}`, code: 'PGRST205' } };
        }
        const now = new Date().toISOString();

        if (state.op === 'insert') {
          const items = Array.isArray(state.payload) ? state.payload : [state.payload];
          const inserted = items.map((item) => {
            if (table === 'client_profiles') {
              const norm = String(item.email || '').toLowerCase().trim();
              if (simulateInsertRaceOnClientProfiles) {
                simulateInsertRaceOnClientProfiles = false;
                // Simulate another concurrent writer inserting the same email first
                tables.client_profiles.push({
                  id: crypto.randomUUID(),
                  created_at: now,
                  updated_at: now,
                  ...item,
                  email: norm,
                });
              }
              const conflict = tables.client_profiles.find(
                (c) => String(c.email || '').toLowerCase().trim() === norm
              );
              if (conflict) {
                throw { message: 'duplicate key value violates unique constraint uq_client_profiles_email_lower', code: '23505' };
              }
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
          return { data: Array.isArray(state.payload) ? inserted : inserted[0], error: null };
        }

        let rows = tables[table].filter((r) => state.filters.every((fn) => fn(r)));

        if (state.op === 'update') {
          const updated: any[] = [];
          for (const row of rows) {
            Object.assign(row, state.payload);
            updated.push({ ...row });
          }
          return { data: updated, error: null };
        }

        if (state.op === 'delete') {
          const remaining = tables[table].filter((r) => !state.filters.every((fn) => fn(r)));
          tables[table] = remaining;
          return { data: rows, error: null };
        }

        const total = rows.length;
        if (state.orderBy) {
          const { col, asc } = state.orderBy;
          rows = [...rows].sort((a, b) => ((a[col] ?? '') < (b[col] ?? '') ? -1 : 1) * (asc ? 1 : -1));
        }
        if (state.limitCount !== undefined) {
          rows = rows.slice(0, state.limitCount);
        }
        return { data: rows.map((r) => ({ ...r })), error: null, count: state.wantCount ? total : undefined };
      };

      const builder: any = {
        select(cols?: string, opts?: { count?: string }) {
          if (state.op === 'select') state.columns = cols;
          if (opts?.count) state.wantCount = true;
          return builder;
        },
        insert(payload: any) {
          state.op = 'insert';
          state.payload = payload;
          return builder;
        },
        upsert(payload: any, _options?: { onConflict?: string; ignoreDuplicates?: boolean }) {
          // This mock exercises the successful insert path for idempotent
          // automated follow-ups. Duplicate conflict behavior is covered by
          // the dedicated service and database integration tests.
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
        is(col: string, val: any) {
          state.filters.push((r) => val === null ? r[col] == null : r[col] === val);
          return builder;
        },
        gt(col: string, val: any) {
          state.filters.push((r) => r[col] > val);
          return builder;
        },
        in(col: string, vals: any[]) {
          state.filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        not(col: string, _op: string, _val: any) {
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          state.orderBy = { col, asc: opts?.ascending !== false };
          return builder;
        },
        limit(n: number) {
          state.limitCount = n;
          return builder;
        },
        async single() {
          try {
            const res = execute();
            if (res.error) return res;
            const row = Array.isArray(res.data) ? res.data[0] : res.data;
            if (!row) return { data: null, error: { message: 'No rows found', code: 'PGRST116' } };
            return { data: row, error: null };
          } catch (e: any) {
            return { data: null, error: e };
          }
        },
        async maybeSingle() {
          try {
            const res = execute();
            if (res.error) return res;
            const row = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data;
            return { data: row, error: null };
          } catch (e: any) {
            return { data: null, error: e };
          }
        },
        then(resolve: (val: any) => void, reject?: (err: any) => void) {
          try {
            resolve(execute());
          } catch (e: any) {
            if (reject) reject(e);
            else resolve({ data: null, error: e });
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
  console.log('AVIO CLOUD — PHASE 2.1.1 CRM LOGIC CORRECTIONS & ATOMICITY TESTS');
  console.log('====================================================================\n');

  let passed = 0;
  let failed = 0;
  let previousResendKey: string | undefined;

  function assert(condition: boolean, title: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${title}`);
      passed++;
    } else {
      console.error(`[FAIL] ${title}${detail ? ` — ${detail}` : ''}`);
      failed++;
    }
  }

  // -------------------------------------------------------------------------
  // 1. STATIC MIGRATION 0011 VERIFICATION
  // -------------------------------------------------------------------------
  console.log('--- 1. MIGRATION 0011 SECURITY & ATOMICITY VERIFICATION ---');
  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/0011_atomic_crm_stage_and_conversion.sql'),
    'utf-8'
  );
  assert(
    migrationSql.includes('CREATE UNIQUE INDEX IF NOT EXISTS uq_client_profiles_email_lower'),
    'Migration 0011 creates case-insensitive unique index on client_profiles(email)'
  );
  assert(
    migrationSql.includes('SECURITY DEFINER') && migrationSql.includes('SET search_path = public, pg_temp'),
    'Migration 0011 enforces SECURITY DEFINER + pinned search_path = public, pg_temp'
  );
  assert(
    migrationSql.includes("current_setting('app.skip_stage_history_trigger', true)") &&
      migrationSql.includes('FOR UPDATE') &&
      migrationSql.includes('pg_advisory_xact_lock') &&
      migrationSql.includes('ON CONFLICT DO NOTHING'),
    'Migration 0011 uses trigger-safe GUC, FOR UPDATE row locks, advisory lock, and ON CONFLICT race handling'
  );
  assert(
    migrationSql.includes('FROM PUBLIC, anon, authenticated') &&
      migrationSql.includes('TO service_role'),
    'Migration 0011 revokes PUBLIC/anon/authenticated and grants EXECUTE strictly to service_role'
  );

  // -------------------------------------------------------------------------
  // 2. SERVICE LAYER TESTS (MOCKED SUPABASE WITH ATOMIC RPC SIMULATION)
  // -------------------------------------------------------------------------
  console.log('\n--- 2. INVITATION VS. CONVERSION & ATOMICITY (MOCKED SUPABASE) ---');
  const mockSb = createAtomicMockSupabase();

  // Create lead in 'discovery' stage
  const { lead: leadA } = await createManagementLeadInSupabase(
    mockSb,
    {
      fullName: 'Lindiwe Khumalo',
      email: 'lindiwe@khumalocapital.co.za',
      phone: '+27 82 555 1234',
      businessName: 'Khumalo Capital',
      requestedService: 'Managed Hosting',
      status: 'discovery',
    },
    ADMIN_ACTOR
  );

  // Test 1: Sending invitation does NOT convert lead to 'won' or alter stage, and logs activity
  const inv1 = await inviteManagementLeadInSupabase(mockSb, leadA.id, ADMIN_ACTOR);
  const rawLeadAfterInv1 = mockSb.tables.management_leads.find((l: any) => l.id === leadA.id);
  assert(
    inv1.success &&
      rawLeadAfterInv1?.pipeline_stage === 'discovery' &&
      rawLeadAfterInv1?.converted_client_id === null,
    'Sending invitation preserves lead stage ("discovery"), does NOT set "won", and leaves converted_client_id untouched'
  );
  assert(
    mockSb.tables.client_profiles.length === 1 &&
      mockSb.tables.client_profiles[0].status === 'pending_onboarding',
    'Inviting an unconverted lead creates one pending_onboarding client_profiles record'
  );
  assert(
    mockSb.tables.audit_logs.some(
      (a: any) => a.action === 'CLIENT_INVITATION_ISSUED' && a.target_id === leadA.id
    ),
    'Invitation creation records CLIENT_INVITATION_ISSUED activity in audit_logs'
  );

  // Test 2: Resending invitation does NOT create duplicate client profiles (even under simulated insert race)
  const inv2 = await inviteManagementLeadInSupabase(mockSb, leadA.id, ADMIN_ACTOR);
  assert(
    inv2.success &&
      inv2.clientId === inv1.clientId &&
      inv2.token === inv1.token &&
      mockSb.tables.client_profiles.length === 1 &&
      mockSb.tables.client_invitations.length === 1,
    'Resending invitation reuses the same unexpired pending invitation and client profile'
  );

  // Also test race fallback in ensureClientProfileForInvitationInSupabase
  const { lead: leadRace } = await createManagementLeadInSupabase(
    mockSb,
    {
      fullName: 'Race Test',
      email: 'race@example.co.za',
      businessName: 'Race Co',
      requestedService: 'Website Care',
    },
    ADMIN_ACTOR
  );
  mockSb.setSimulateClientInsertRace(true);
  const invRace = await inviteManagementLeadInSupabase(mockSb, leadRace.id, ADMIN_ACTOR);
  const raceProfiles = mockSb.tables.client_profiles.filter((c: any) => c.email === 'race@example.co.za');
  assert(
    invRace.success && raceProfiles.length === 1 && invRace.clientId === raceProfiles[0].id,
    'Concurrent invitation client profile insert race resolves cleanly to 1 client_profiles row'
  );

  // Test 3: Accepting invitation does NOT activate paid service and does NOT convert lead to 'won'
  mockSb.tables.management_services.push({
    id: crypto.randomUUID(),
    client_id: inv1.clientId,
    package_id: 'hosting-plus',
    service_type: 'Website Care',
    service_status: 'pending',
    agreed_price_cents: 100000,
    package_price_cents: 100000,
    billing_interval: 'monthly',
    billing_frequency: 'monthly',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const accRes = await acceptInvitationInSupabase(mockSb, inv2.token, 'StrongPass123!');
  const rawLeadAfterAccept = mockSb.tables.management_leads.find((l: any) => l.id === leadA.id);
  const serviceAfterAccept = mockSb.tables.management_services.find((s: any) => s.client_id === inv1.clientId);
  assert(
    accRes.success &&
      rawLeadAfterAccept?.pipeline_stage === 'discovery' &&
      rawLeadAfterAccept?.converted_client_id === null,
    'Accepting invitation does NOT mark unconverted lead as "won"'
  );
  assert(
    serviceAfterAccept?.service_status === 'pending',
    'Accepting invitation does NOT automatically activate paid management_services'
  );

  // Test 4: Explicit conversion transitions lead to 'won', upgrades client profile, preserves idempotently
  const rawLeadPreConv = mockSb.tables.management_leads.find((l: any) => l.id === leadA.id);
  const conv1 = await convertLeadToClientInSupabase(mockSb, rawLeadPreConv, ADMIN_ACTOR);
  const rawLeadPostConv = mockSb.tables.management_leads.find((l: any) => l.id === leadA.id);
  assert(
    conv1.clientId === inv1.clientId &&
      rawLeadPostConv?.pipeline_stage === 'won' &&
      rawLeadPostConv?.converted_client_id === inv1.clientId,
    'Explicit conversion marks lead as "won" and links existing client_profiles row'
  );

  // Test 5: Repeated conversion is idempotent and preserves existing converted_client_id
  const historyCountAfterConv = mockSb.tables.crm_stage_history.length;
  const convRepeat = await convertLeadToClientInSupabase(mockSb, rawLeadPostConv, ADMIN_ACTOR);
  assert(
    convRepeat.clientId === inv1.clientId &&
      convRepeat.isNew === false &&
      mockSb.tables.crm_stage_history.length === historyCountAfterConv &&
      mockSb.tables.client_profiles.filter((c: any) => c.email === 'lindiwe@khumalocapital.co.za').length === 1,
    'Repeated conversion preserves converted_client_id, creates 0 duplicate client_profiles, and writes 0 duplicate stage history'
  );

  // Test 6: Concurrent conversions produce exactly 1 client_profiles row
  const { lead: concLead } = await createManagementLeadInSupabase(
    mockSb,
    {
      fullName: 'Themba Sibeko',
      email: 'themba@sibekogroup.co.za',
      businessName: 'Sibeko Group',
      requestedService: 'Systems Management',
      status: 'negotiation',
    },
    ADMIN_ACTOR
  );
  const rawConc = mockSb.tables.management_leads.find((l: any) => l.id === concLead.id);
  const [c1, c2] = await Promise.all([
    convertLeadToClientInSupabase(mockSb, { ...rawConc }, ADMIN_ACTOR),
    convertLeadToClientInSupabase(mockSb, { ...rawConc }, ADMIN_ACTOR),
  ]);
  const sibekoClients = mockSb.tables.client_profiles.filter(
    (c: any) => c.email === 'themba@sibekogroup.co.za'
  );
  assert(
    c1.clientId === c2.clientId && sibekoClients.length === 1,
    'Concurrent conversion requests create exactly 1 client_profiles row'
  );

  // Test 7: Failed conversion rolls back cleanly and NEVER leaves lead marked 'won'
  const { lead: failConvLead } = await createManagementLeadInSupabase(
    mockSb,
    {
      fullName: 'Failed Conversion Lead',
      email: 'failconv@example.co.za',
      businessName: 'FailConv Co',
      requestedService: 'Managed Hosting',
      status: 'negotiation',
    },
    ADMIN_ACTOR
  );
  mockSb.setFailTable('client_profiles');
  let conversionThrew = false;
  try {
    await updateManagementLeadInSupabase(mockSb, failConvLead.id, { status: 'won' }, ADMIN_ACTOR);
  } catch {
    conversionThrew = true;
  }
  mockSb.setFailTable(null);
  const rawFailLead = mockSb.tables.management_leads.find((l: any) => l.id === failConvLead.id);
  const failLeadHistory = mockSb.tables.crm_stage_history.filter(
    (h: any) => h.lead_id === failConvLead.id && h.to_stage === 'won'
  );
  assert(
    conversionThrew &&
      rawFailLead?.pipeline_stage === 'negotiation' &&
      rawFailLead?.converted_client_id === null &&
      failLeadHistory.length === 0,
    'Failed conversion rolls back transaction completely — lead is NOT left marked "won" and 0 orphan history rows written'
  );

  // Test 8: Stage-history failure atomicity across stage transitions
  mockSb.setFailTable('crm_stage_history');
  let historyFailureThrew = false;
  try {
    await updateManagementLeadInSupabase(mockSb, failConvLead.id, { status: 'proposal', reason: 'Atomic test' }, ADMIN_ACTOR);
  } catch {
    historyFailureThrew = true;
  }
  mockSb.setFailTable(null);
  const rawAfterHistFail = mockSb.tables.management_leads.find((l: any) => l.id === failConvLead.id);
  assert(
    historyFailureThrew && rawAfterHistFail?.pipeline_stage === 'negotiation',
    'Simulated crm_stage_history failure rolls back management_leads.pipeline_stage change atomically'
  );

  // Verify approve, decline, and bulk-decline ALL use update_management_lead_stage_atomic RPC
  const rpcCountBefore = mockSb.rpcCalls.length;
  await approveManagementLeadInSupabase(mockSb, failConvLead.id, ADMIN_ACTOR);
  await declineManagementLeadInSupabase(mockSb, failConvLead.id, ADMIN_ACTOR, 'Budget declined');
  await bulkDeclineManagementLeadsInSupabase(mockSb, [leadRace.id], ADMIN_ACTOR, 'Bulk archive');
  const stageRpcs = mockSb.rpcCalls
    .slice(rpcCountBefore)
    .filter((c: any) => c.fn === 'update_management_lead_stage_atomic');
  assert(
    stageRpcs.length === 3,
    'approve, decline, and bulk-decline all route stage mutations through update_management_lead_stage_atomic RPC'
  );

  // -------------------------------------------------------------------------
  // 3. EXPRESS HTTP ROUTE TESTS FOR PHASE 2.1.1 & ADMIN OVERVIEW 503/200
  // -------------------------------------------------------------------------
  console.log('\n--- 3. EXPRESS HTTP ROUTES: ADMIN OVERVIEW 503/200 & INVITE/CONVERSION ---');
  const app = createExpressApp();
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  const baseUrl = `http://localhost:${port}`;
  const adminHeaders = { 'Content-Type': 'application/json', Authorization: 'Bearer test_auth_admin' };

  try {
    // Verify non-production fallback without Supabase vs strict fail-closed in production
    setSupabaseAdminOverrideForTests(null);
    const overviewNonProd = await fetch(`${baseUrl}/api/portal/admin/overview`, { headers: adminHeaders });
    assert(
      overviewNonProd.status === 200,
      'GET /api/portal/admin/overview returns HTTP 200 non-production fallback when Supabase is absent'
    );

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const overviewProdTestBlocked = await fetch(`${baseUrl}/api/portal/admin/overview`, { headers: adminHeaders });
      const overview503 = await fetch(`${baseUrl}/api/portal/admin/overview`, {
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer prod_jwt_placeholder' },
      });
      assert(
        overviewProdTestBlocked.status === 401 && overview503.status === 503,
        'GET /api/portal/admin/overview rejects test tokens (401) and fails closed (503) in production when Supabase is absent'
      );
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    // Enable mocked Supabase and verify 200 OK
    setSupabaseAdminOverrideForTests(mockSb);
    const overview200 = await fetch(`${baseUrl}/api/portal/admin/overview`, { headers: adminHeaders });
    assert(
      overview200.status === 200,
      'GET /api/portal/admin/overview returns HTTP 200 when privileged Supabase client is configured'
    );

    // Keep this route test offline: verify outbox queueing without sending a real email.
    previousResendKey = process.env.RESEND_API_KEY;
    process.env.RESEND_API_KEY = '';

    // HTTP Invite does NOT mark lead 'won'
    const httpLeadRes = await fetch(`${baseUrl}/api/website-enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        fullName: 'HTTP Invite Check',
        email: 'httpinvite@example.co.za',
        phone: '+27 82 999 0000',
        businessName: 'HTTP Invite Pty',
        requestedService: 'Managed Hosting',
        sourcePage: '/contact',
        requirements: 'Testing HTTP invite separation',
      }),
    });
    const httpLeadBody = await httpLeadRes.text();
    assert(
      (httpLeadRes.headers.get('content-type') || '').includes('application/json'),
      'Public website enquiry route must return JSON for API submissions; received: ' + httpLeadBody.slice(0, 240)
    );
    const httpLeadData = JSON.parse(httpLeadBody);
    const httpLeadId = httpLeadData.leadId;

    await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}/approve`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const httpInvRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}/invite`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const httpInvData = await httpInvRes.json();
    const leadRowAfterHttpInv = mockSb.tables.management_leads.find((l: any) => l.id === httpLeadId);
    assert(
      httpInvRes.status === 200 &&
        httpInvData.success &&
        leadRowAfterHttpInv?.pipeline_stage === 'proposal',
      'POST /api/portal/admin/management-leads/:id/invite leaves lead in "proposal" instead of forcing "won"'
    );

    // Explicit HTTP PATCH to 'won' converts cleanly
    const httpWonRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${httpLeadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'won', reason: 'Contract signed and confirmed' }),
    });
    const httpWonData = await httpWonRes.json();
    assert(
      httpWonRes.status === 200 &&
        httpWonData.lead?.status === 'won' &&
        httpWonData.lead?.convertedClientId === httpInvData.clientId,
      'Explicit PATCH status="won" converts lead and reuses invitation client profile without duplicates'
    );
  } finally {
    if (typeof previousResendKey !== 'undefined') process.env.RESEND_API_KEY = previousResendKey;
    else delete process.env.RESEND_API_KEY;
    setSupabaseAdminOverrideForTests(null);
    server.close();
  }

  console.log('\n====================================================================');
  console.log(`PHASE 2.1.1 CORRECTIONS SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================================');

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal error running Phase 2.1.1 tests:', err);
  setSupabaseAdminOverrideForTests(null);
  process.exit(1);
});
