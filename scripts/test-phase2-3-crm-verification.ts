import crypto from 'crypto';
import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import {
  CANONICAL_STAGE_VALUES,
  CANONICAL_PIPELINE_STAGES,
  calculateWeightedDealCents,
  computePipelineMetrics,
  formatZarFromCents,
  parseRandsToCents,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
  resolveLeadStage,
} from '../src/portal/crmPipeline.js';
import type { ManagementLead } from '../src/portal/types.js';

process.env.NODE_ENV = 'test';

const ADMIN_AUTH_USER_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ROW_ID = '22222222-2222-4222-8222-222222222222';
const ACTIVE_ADMIN_2_ID = '33333333-3333-4333-8333-333333333333';
const INACTIVE_ADMIN_ID = '44444444-4444-4444-8444-444444444444';

function createPhase23MockSupabase() {
  const tables: Record<string, any[]> = {
    admin_users: [
      {
        id: ADMIN_USER_ROW_ID,
        user_id: ADMIN_AUTH_USER_ID,
        email: 'admin@aviocloud.space',
        full_name: 'Lead Operations Staff',
        role: 'super_admin',
        is_active: true,
        created_at: '2026-10-01T00:00:00.000Z',
        updated_at: '2026-10-01T00:00:00.000Z',
      },
      {
        id: ACTIVE_ADMIN_2_ID,
        user_id: '55555555-5555-4555-8555-555555555555',
        email: 'naledi@aviocloud.space',
        full_name: 'Naledi Khumalo',
        role: 'operations',
        is_active: true,
        created_at: '2026-10-02T00:00:00.000Z',
        updated_at: '2026-10-02T00:00:00.000Z',
      },
      {
        id: INACTIVE_ADMIN_ID,
        user_id: '66666666-6666-4666-8666-666666666666',
        email: 'inactive@aviocloud.space',
        full_name: 'Former Staff',
        role: 'support',
        is_active: false,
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
          if (!cleanEmail && !clientId) {
            return {
              data: { success: false, code: 'INVALID_EMAIL', error: 'Cannot convert lead to client profile without a valid email address.' },
              error: null,
            };
          }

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
          probability_percent: nextStage === 'won' ? 100 : nextStage === 'lost' ? 0 : lead.probability_percent,
          updated_at: new Date().toISOString(),
        });

        const stageChanged = prevStage !== nextStage;
        let historyRow = null;
        if (stageChanged) {
          historyRow = {
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: prevStage,
            to_stage: nextStage,
            changed_by: params.p_changed_by || null,
            reason: params.p_reason || null,
            created_at: new Date().toISOString(),
          };
          tables.crm_stage_history.push(historyRow);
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
            history_entry: historyRow,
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
        if (!cleanEmail && !lead.converted_client_id) {
          return {
            data: { success: false, code: 'INVALID_EMAIL', error: 'Cannot convert lead to client profile without a valid email address.' },
            error: null,
          };
        }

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

        let historyRow = null;
        if (prevStage !== 'won') {
          historyRow = {
            id: crypto.randomUUID(),
            lead_id: lead.id,
            from_stage: prevStage,
            to_stage: 'won',
            changed_by: params.p_changed_by || null,
            reason: params.p_reason || 'Converted lead to active client profile.',
            created_at: new Date().toISOString(),
          };
          tables.crm_stage_history.push(historyRow);
        }

        return {
          data: {
            success: true,
            client_id: clientRow.id,
            is_new_client: isNew,
            previous_stage: prevStage,
            lead: { ...lead },
            history_entry: historyRow,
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

async function runVerification() {
  console.log('\n====================================================================');
  console.log('AVIO CLOUD — PHASE 2.3 CRM INTEGRATION & FUNCTIONAL VERIFICATION');
  console.log('====================================================================');

  console.log('\n--- 1. Independent Commercial Calculations (Examples A, B, C, D) ---');
  const exA = calculateWeightedDealCents(1000000, 50);
  assert(exA === 500000 && exA / 100 === 5000, 'Example A: R10,000 @ 50% = R5,000 (500,000 cents) weighted value');

  const exB = calculateWeightedDealCents(1500000, 0);
  assert(exB === 0 && exB / 100 === 0, 'Example B: R15,000 @ 0% = R0 (0 cents) weighted value (0% preserved)');

  const exC = calculateWeightedDealCents(2000000, 85);
  assert(exC === 1700000 && exC / 100 === 17000, 'Example C: R20,000 @ 85% = R17,000 (1,700,000 cents) weighted value');

  // Example D: Won R10,000 + Lost R5,000 + Open R20,000 -> Open Pipeline Value must be R20,000 (NOT R35,000)
  const exampleDLeads: ManagementLead[] = [
    {
      id: 'd-won',
      fullName: 'Won Lead',
      email: 'won@example.co.za',
      normalizedEmail: 'won@example.co.za',
      phone: '+27 82 000 0001',
      requestedService: 'Managed Hosting',
      status: 'won',
      pipelineStage: 'won',
      dealValueCents: 1000000,
      probabilityPercent: 100,
      agreementStatus: 'signed',
      paymentStatus: 'paid',
      sourcePage: '/',
      requirements: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'd-lost',
      fullName: 'Lost Lead',
      email: 'lost@example.co.za',
      normalizedEmail: 'lost@example.co.za',
      phone: '+27 82 000 0002',
      requestedService: 'Website Design',
      status: 'lost',
      pipelineStage: 'lost',
      dealValueCents: 500000,
      probabilityPercent: 0,
      agreementStatus: 'none',
      paymentStatus: 'none',
      sourcePage: '/',
      requirements: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'd-open',
      fullName: 'Open Lead',
      email: 'open@example.co.za',
      normalizedEmail: 'open@example.co.za',
      phone: '+27 82 000 0003',
      requestedService: 'Website Care',
      status: 'proposal',
      pipelineStage: 'proposal',
      dealValueCents: 2000000,
      probabilityPercent: 65,
      agreementStatus: 'none',
      paymentStatus: 'none',
      sourcePage: '/',
      requirements: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
  const exDMetrics = computePipelineMetrics(exampleDLeads);
  assert(
    exDMetrics.openPipelineValueCents === 2000000 &&
      exDMetrics.wonDealValueCents === 1000000 &&
      exDMetrics.openOpportunitiesCount === 1,
    'Example D: Open pipeline value is exactly R20,000 (strictly excludes Won and Lost leads)'
  );

  // --- Test 2: Full Seven-Stage Lifecycle via Express API ---
  console.log('\n--- 2. Full 7-Stage Progression & Reopening Verification ---');
  const mockSb = createPhase23MockSupabase();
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
    // 2a. Create lead
    const crRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        contactName: 'Nandi Sithole',
        businessName: 'Sithole BioTech',
        email: 'nandi@sitholebiotech.co.za',
        phone: '+27 82 444 5566',
        serviceInterested: 'Managed Hosting',
        dealValueCents: 2500000,
        status: 'new',
        assignedAdminId: ACTIVE_ADMIN_2_ID,
      }),
    });
    const crData = await crRes.json();
    const leadId = crData.lead?.id;
    assert(crRes.status === 201 && Boolean(leadId), 'Created initial lead in "new" stage');

    // 2b. Progression: new -> contacted -> discovery -> proposal -> negotiation
    const stages = ['contacted', 'discovery', 'proposal', 'negotiation'] as const;
    for (const st of stages) {
      const pRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: st, reason: `Moved to ${st}` }),
      });
      const pData = await pRes.json();
      assert(pRes.status === 200 && pData.lead?.status === st, `Stage moved to "${st}"`);
    }

    // 2c. Negotiation -> Won (Atomic conversion)
    const wonRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'won', reason: 'Customer signed SLA' }),
    });
    const wonData = await wonRes.json();
    assert(
      wonRes.status === 200 &&
        wonData.lead?.status === 'won' &&
        wonData.lead?.probabilityPercent === 100 &&
        Boolean(wonData.lead?.convertedClientId),
      'Negotiation -> Won atomically sets 100% probability and populates convertedClientId'
    );

    // 2d. Reopen a lost lead: create second lead -> move to lost -> reopen to contacted
    const l2Res = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        contactName: 'Braam Van Der Merwe',
        businessName: 'Merwe Transport',
        email: 'braam@merwetransport.co.za',
        requestedService: 'Systems Management',
        dealValueCents: 1500000,
      }),
    });
    const l2Id = (await l2Res.json()).lead?.id;

    const lostRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${l2Id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'lost', reason: 'Budget mismatch', lostReason: 'Budget mismatch' }),
    });
    const lostData = await lostRes.json();
    assert(
      lostRes.status === 200 &&
        lostData.lead?.status === 'lost' &&
        lostData.lead?.probabilityPercent === 0 &&
        lostData.lead?.lostReason === 'Budget mismatch',
      'Moved lead to "lost" with required lostReason and 0% probability'
    );

    // Reopen to contacted
    const reopenRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${l2Id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'contacted', reason: 'Customer re-engaged after Q1 budget approved' }),
    });
    const reopenData = await reopenRes.json();
    assert(
      reopenRes.status === 200 && reopenData.lead?.status === 'contacted',
      'Reopened lost lead to "contacted" stage successfully'
    );

    // --- Test 3: Rejection of Inactive Admin Assignment ---
    console.log('\n--- 3. Administrator Assignment & Security Rejection ---');
    const badAdminRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${l2Id}`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ assignedAdminId: INACTIVE_ADMIN_ID }),
    });
    assert(
      badAdminRes.status === 400,
      'Assigning inactive administrator is rejected by backend validation (HTTP 400)'
    );

    // --- Test 4: Manual Activity Logging ---
    console.log('\n--- 4. Manual Activity Logging & Audit Trail ---');
    const actRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}/activities`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'CALL_LOGGED',
        description: 'Discovery call held with CTO to discuss cluster specs',
      }),
    });
    const actData = await actRes.json();
    assert(
      actRes.status === 201 && actData.success && actData.activity?.action === 'CALL_LOGGED',
      'POST /api/portal/admin/management-leads/:id/activities creates manual activity record'
    );

    // Blank activity rejected
    const badActRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${leadId}/activities`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: '', description: '' }),
    });
    assert(badActRes.status === 400, 'Blank activity is rejected with HTTP 400 Bad Request');
  } finally {
    setSupabaseAdminOverrideForTests(null);
    server.close();
  }

  console.log('\n====================================================================');
  console.log(`PHASE 2.3 VERIFICATION SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================================');

  if (failed > 0) process.exit(1);
}

runVerification().catch((err) => {
  console.error('Fatal error in Phase 2.3 verification:', err);
  setSupabaseAdminOverrideForTests(null);
  process.exit(1);
});
