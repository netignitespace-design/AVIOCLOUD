import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import {
  resolvePortalUserProfile,
  handleChangePasswordRequest,
  handleCheckoutSessionCreateRequest,
} from '../server/portalRoutes.js';
import {
  handlePaystackInitializeRequest,
  handlePaystackVerifyRequest,
} from '../server/paystackRoutes.js';
import {
  addTicketReplyInSupabase,
  getUserNotificationsFromSupabase,
} from '../server/supabasePortalService.js';

let passed = 0;
let failed = 0;

function check(condition: boolean, name: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

function createNotificationsMockSupabase(recordedFilters: Array<{ method: string; args: any[] }>) {
  const sampleRows = [
    { id: 'n1', role: 'admin', user_id: null, title: 'Admin Alert', message: 'Internal', is_read: false },
  ];
  const builder: any = {
    select: (...args: any[]) => {
      recordedFilters.push({ method: 'select', args });
      return builder;
    },
    order: (...args: any[]) => {
      recordedFilters.push({ method: 'order', args });
      return builder;
    },
    eq: (...args: any[]) => {
      recordedFilters.push({ method: 'eq', args });
      return builder;
    },
    or: (...args: any[]) => {
      recordedFilters.push({ method: 'or', args });
      return builder;
    },
    is: (...args: any[]) => {
      recordedFilters.push({ method: 'is', args });
      return builder;
    },
    limit: async (...args: any[]) => {
      recordedFilters.push({ method: 'limit', args });
      return { data: sampleRows, error: null };
    },
  };
  return {
    from: (_table: string) => builder,
  } as any;
}

function createTicketsMockSupabase(tickets: Array<{ id: string; client_id: string; status: string }>) {
  const insertedMessages: any[] = [];
  const updatedTickets: any[] = [];

  return {
    insertedMessages,
    updatedTickets,
    client: {
      from: (table: string) => {
        if (table === 'support_tickets') {
          let filters: Record<string, any> = {};
          let mode: 'select' | 'update' = 'select';
          let updatePayload: any = null;

          const builder: any = {
            select: (_cols?: string) => builder,
            update: (payload: any) => {
              mode = 'update';
              updatePayload = payload;
              return builder;
            },
            eq: (col: string, val: any) => {
              filters[col] = val;
              return builder;
            },
            then: (resolve: (val: any) => void, reject?: (err: any) => void) => {
              if (mode === 'update') {
                const match = tickets.find(
                  (t) =>
                    (!filters.id || t.id === filters.id) &&
                    (!filters.client_id || t.client_id === filters.client_id)
                );
                if (match && updatePayload) {
                  Object.assign(match, updatePayload);
                  updatedTickets.push({ id: match.id, ...updatePayload });
                }
                return Promise.resolve({ error: null }).then(resolve, reject);
              }
              return Promise.resolve({ data: null, error: null }).then(resolve, reject);
            },
            maybeSingle: async () => {
              const found = tickets.find(
                (t) =>
                  (!filters.id || t.id === filters.id) &&
                  (!filters.client_id || t.client_id === filters.client_id)
              );
              return { data: found ? { ...found } : null, error: null };
            },
            single: async () => {
              const found = tickets.find(
                (t) =>
                  (!filters.id || t.id === filters.id) &&
                  (!filters.client_id || t.client_id === filters.client_id)
              );
              if (!found) return { data: null, error: new Error('Not found') };
              return {
                data: {
                  ...found,
                  ticket_number: 'AC-9001',
                  category: 'technical',
                  priority: 'high',
                  subject: 'Test Ticket',
                  description: 'Initial',
                  created_at: '2026-11-01T00:00:00Z',
                  updated_at: found.status,
                  ticket_messages: insertedMessages.filter((m) => m.ticket_id === found.id),
                },
                error: null,
              };
            },
          };
          return builder;
        }

        if (table === 'ticket_messages') {
          return {
            insert: (payload: any) => {
              const row = { id: `msg_${insertedMessages.length + 1}`, ...payload, created_at: new Date().toISOString() };
              insertedMessages.push(row);
              return {
                select: () => ({
                  single: async () => ({ data: row, error: null }),
                }),
              };
            },
          };
        }

        throw new Error(`Unexpected table ${table}`);
      },
    } as any,
  };
}

function createProfileLookupMockSupabase(tables: Record<string, any[]>) {
  const updates: Array<{ table: string; id: string; payload: any }> = [];
  return {
    updates,
    client: {
      from: (table: string) => {
        const rows = tables[table] || [];
        let eqFilters: Record<string, any> = {};
        let ilikeFilter: { col: string; pattern: string } | null = null;
        let isNullCol: string | null = null;
        let updatePayload: any = null;

        const matchRows = () =>
          rows.filter((r) => {
            for (const [k, v] of Object.entries(eqFilters)) {
              if (r[k] !== v) return false;
            }
            if (ilikeFilter) {
              // Simulate Postgres ILIKE with backslash escape
              const regexStr =
                '^' +
                ilikeFilter.pattern
                  .replace(/\\(.)/g, (_, ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
                  .replace(/%/g, '.*')
                  .replace(/_/g, '.') +
                '$';
              // Actually handle escaped vs unescaped carefully: simple exact-case-insensitive check after unescaping
              const unescaped = ilikeFilter.pattern.replace(/\\([%_\\])/g, '$1').toLowerCase();
              const rawVal = String(r[ilikeFilter.col] || '').toLowerCase();
              if (ilikeFilter.pattern.includes('\\_') || !ilikeFilter.pattern.includes('_')) {
                if (rawVal !== unescaped) return false;
              } else {
                const re = new RegExp(regexStr, 'i');
                if (!re.test(rawVal)) return false;
              }
            }
            if (isNullCol && r[isNullCol] !== null && r[isNullCol] !== undefined) {
              return false;
            }
            return true;
          });

        const builder: any = {
          select: (_cols?: string) => builder,
          update: (payload: any) => {
            updatePayload = payload;
            return builder;
          },
          eq: (col: string, val: any) => {
            eqFilters[col] = val;
            return builder;
          },
          ilike: (col: string, pattern: string) => {
            ilikeFilter = { col, pattern };
            return builder;
          },
          is: (col: string, val: any) => {
            if (val === null) isNullCol = col;
            return builder;
          },
          maybeSingle: async () => {
            const matched = matchRows();
            if (updatePayload) {
              if (matched.length === 0) return { data: null, error: null };
              Object.assign(matched[0], updatePayload);
              updates.push({ table, id: matched[0].id, payload: updatePayload });
              return { data: { ...matched[0] }, error: null };
            }
            return { data: matched[0] ? { ...matched[0] } : null, error: null };
          },
        };
        return builder;
      },
    } as any,
  };
}

async function runTests() {
  console.log('====================================================================');
  console.log('AVIO CLOUD — PHASE 1 SECURITY REMEDIATION VERIFICATION SUITE');
  console.log('====================================================================\n');

  const portalRoutesSource = fs.readFileSync(path.join(process.cwd(), 'server/portalRoutes.ts'), 'utf-8');
  const affiliateStatusRouteStart = portalRoutesSource.indexOf("// POST /api/portal/admin/affiliates/:id/status");
  const affiliateStatusRouteEnd = portalRoutesSource.indexOf("// POST /api/portal/admin/affiliates/:id/archive", affiliateStatusRouteStart);
  const affiliateStatusRoute = portalRoutesSource.slice(affiliateStatusRouteStart, affiliateStatusRouteEnd);
  const productionFailClosedIndex = affiliateStatusRoute.indexOf("if (process.env.NODE_ENV === 'production')");
  const localFallbackIndex = affiliateStatusRoute.indexOf("dbManager.updateAffiliateStatus");
  check(
    productionFailClosedIndex >= 0 && localFallbackIndex > productionFailClosedIndex && affiliateStatusRoute.includes("res.status(503)"),
    'Affiliate approval fails closed with HTTP 503 when Supabase is unavailable in production'
  );

  const portalDbPath = path.join(process.cwd(), 'server/data/portal-db.json');
  const originalPortalDbSnapshot = fs.existsSync(portalDbPath)
    ? fs.readFileSync(portalDbPath, 'utf-8')
    : null;

  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Prepare temporary isolated data in dbManager (cleaned up in finally)
  const ts = Date.now();
  const otherClientId = `cli_other_${ts}`;
  const ownClientId = 'cli_apex_law';
  const ownReceiptId = `pay_own_${ts}`;
  const otherReceiptId = `pay_other_${ts}`;
  const ownInvoiceId = `inv_own_${ts}`;
  const otherInvoiceId = `inv_other_${ts}`;
  const ownTicketId = `tkt_own_${ts}`;
  const otherTicketId = `tkt_other_${ts}`;

  const rawData = (dbManager as any).data;
  rawData.clients.push({
    id: otherClientId,
    userId: `usr_other_${ts}`,
    businessName: 'Other Client Corp',
    contactName: 'Other Client',
    email: `other.${ts}@example.com`,
    phone: '+27 11 111 1111',
    status: 'Active',
    portalStatus: 'Active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  rawData.invoices.push(
    {
      id: ownInvoiceId,
      invoiceNumber: `INV-OWN-${ts}`,
      clientId: ownClientId,
      clientBusiness: 'Apex Law & Advisory',
      recipientEmail: 'client@apexlaw.co.za',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      currency: 'ZAR',
      subtotalCents: 100000,
      vatRatePercent: 15,
      vatAmountCents: 15000,
      totalAmountCents: 115000,
      amountPaidCents: 0,
      remainingBalanceCents: 115000,
      status: 'Sent',
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: otherInvoiceId,
      invoiceNumber: `INV-OTHER-${ts}`,
      clientId: otherClientId,
      clientBusiness: 'Other Client Corp',
      recipientEmail: `other.${ts}@example.com`,
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      currency: 'ZAR',
      subtotalCents: 200000,
      vatRatePercent: 15,
      vatAmountCents: 30000,
      totalAmountCents: 230000,
      amountPaidCents: 0,
      remainingBalanceCents: 230000,
      status: 'Sent',
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  );
  rawData.payments.push(
    {
      id: ownReceiptId,
      receiptNumber: `REC-OWN-${ts}`,
      invoiceId: ownInvoiceId,
      invoiceNumber: `INV-OWN-${ts}`,
      clientId: ownClientId,
      clientBusiness: 'Apex Law & Advisory',
      amountCents: 50000,
      currency: 'ZAR',
      paymentMethod: 'EFT',
      status: 'Confirmed',
      recordedBy: 'Admin',
      recordedAt: new Date().toISOString(),
      previousBalanceCents: 115000,
      newBalanceCents: 65000,
    },
    {
      id: otherReceiptId,
      receiptNumber: `REC-OTHER-${ts}`,
      invoiceId: otherInvoiceId,
      invoiceNumber: `INV-OTHER-${ts}`,
      clientId: otherClientId,
      clientBusiness: 'Other Client Corp',
      amountCents: 50000,
      currency: 'ZAR',
      paymentMethod: 'EFT',
      status: 'Confirmed',
      recordedBy: 'Admin',
      recordedAt: new Date().toISOString(),
      previousBalanceCents: 230000,
      newBalanceCents: 180000,
    }
  );
  rawData.tickets.push(
    {
      id: ownTicketId,
      clientId: ownClientId,
      ticketNumber: `AC-OWN-${ts}`,
      category: 'technical',
      priority: 'medium',
      status: 'open',
      subject: 'Own Ticket',
      description: 'Own description',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    },
    {
      id: otherTicketId,
      clientId: otherClientId,
      ticketNumber: `AC-OTH-${ts}`,
      category: 'Technical',
      priority: 'Normal',
      status: 'Submitted',
      subject: 'Other Ticket',
      description: 'Other description',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    }
  );

  const origNodeEnv = process.env.NODE_ENV;

  try {
    // ------------------------------------------------------------------
    // 1. Test-Token Auth Bypass Removal
    // ------------------------------------------------------------------
    console.log('--- 1. Test-Token Authentication Bypass Fix ---');

    process.env.NODE_ENV = 'production';
    const prodAdminRes = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: 'Bearer test_auth_super_admin' },
    });
    check(prodAdminRes.status === 401, 'Production rejects test_auth_super_admin with HTTP 401', `got ${prodAdminRes.status}`);

    const prodHeaderBypassRes = await fetch(`${baseUrl}/api/portal/auth/me?test=1&env=test`, {
      headers: {
        Authorization: 'Bearer test_auth_super_admin',
        'x-test-mode': 'true',
        'x-node-env': 'test',
      },
    });
    check(
      prodHeaderBypassRes.status === 401,
      'Production ignores spoofed headers/query params and returns HTTP 401 for test token',
      `got ${prodHeaderBypassRes.status}`
    );

    process.env.NODE_ENV = 'development';
    const devTokenRes = await fetch(`${baseUrl}/api/portal/auth/me`, {
      headers: { Authorization: 'Bearer test_auth_client' },
    });
    check(devTokenRes.status === 401, 'Development rejects test_auth_client with HTTP 401', `got ${devTokenRes.status}`);

    process.env.NODE_ENV = 'test';
    const testTokenRes = await fetch(`${baseUrl}/api/portal/auth/me`, {
      headers: { Authorization: 'Bearer test_auth_super_admin' },
    });
    check(testTokenRes.status === 200, 'Test environment permits test_auth_super_admin (HTTP 200)', `got ${testTokenRes.status}`);

    // ------------------------------------------------------------------
    // 2. Support Ticket Ownership Verification
    // ------------------------------------------------------------------
    console.log('\n--- 2. Support Ticket Ownership Fix ---');
    const clientA = '11111111-1111-4111-8111-111111111111';
    const clientB = '22222222-2222-4222-8222-222222222222';
    const ticketOwnedByA = '33333333-3333-4333-8333-333333333333';
    const missingTicket = '44444444-4444-4444-8444-444444444444';

    const ticketMock = createTicketsMockSupabase([
      { id: ticketOwnedByA, client_id: clientA, status: 'open' },
    ]);

    let missingStatus = 0;
    try {
      await addTicketReplyInSupabase(ticketMock.client, missingTicket, clientA, 'Client A', 'client', 'Hi');
    } catch (err: any) {
      missingStatus = err.statusCode;
    }
    check(missingStatus === 404 && ticketMock.insertedMessages.length === 0, 'addTicketReplyInSupabase rejects missing ticket with 404');

    let crossOwnerStatus = 0;
    try {
      await addTicketReplyInSupabase(ticketMock.client, ticketOwnedByA, clientB, 'Client B', 'client', 'Hijack attempt', clientB);
    } catch (err: any) {
      crossOwnerStatus = err.statusCode;
    }
    check(
      crossOwnerStatus === 403 && ticketMock.insertedMessages.length === 0,
      'addTicketReplyInSupabase blocks Client B replying to Client A ticket with 403'
    );

    const ownReplyRes = await addTicketReplyInSupabase(
      ticketMock.client,
      ticketOwnedByA,
      clientA,
      'Client A',
      'client',
      'Legitimate client reply',
      clientA
    );
    check(
      ownReplyRes.id === ticketOwnedByA &&
        ownReplyRes.messages.length === 1 &&
        ownReplyRes.messages[0].senderId === clientA,
      'addTicketReplyInSupabase allows owning client reply and scopes returned message thread'
    );

    const adminReplyRes = await addTicketReplyInSupabase(
      ticketMock.client,
      ticketOwnedByA,
      '99999999-9999-4999-8999-999999999999',
      'Support Engineer',
      'admin',
      'Admin reply'
    );
    check(adminReplyRes.messages.length === 2, 'addTicketReplyInSupabase preserves admin support reply workflow');

    // HTTP route check: client cannot reply to another client's ticket even with spoofed body.clientId
    const httpCrossTicket = await fetch(`${baseUrl}/api/portal/tickets/${otherTicketId}/reply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ message: 'Attempt', clientId: otherClientId }),
    });
    check(
      httpCrossTicket.status === 403 || httpCrossTicket.status === 404,
      'HTTP POST /tickets/:id/reply blocks replying to another client ticket even with spoofed body.clientId',
      `got ${httpCrossTicket.status}`
    );

    const httpOwnTicket = await fetch(`${baseUrl}/api/portal/tickets/${ownTicketId}/reply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ message: 'Valid reply', clientId: otherClientId }),
    });
    const httpOwnTicketJson = await httpOwnTicket.json();
    check(
      httpOwnTicket.status === 200 &&
        httpOwnTicketJson.ticket?.messages?.at(-1)?.senderId === ownClientId,
      'HTTP POST /tickets/:id/reply ignores spoofed body.clientId and binds reply to authenticated client'
    );

    // ------------------------------------------------------------------
    // 3. Receipt Endpoint Authorization
    // ------------------------------------------------------------------
    console.log('\n--- 3. Receipt Endpoint Security (/admin/receipts/:id) ---');
    const affReceiptRes = await fetch(`${baseUrl}/api/portal/admin/receipts/${ownReceiptId}`, {
      headers: { Authorization: 'Bearer test_affiliate_token_partner@test.com' },
    });
    check(affReceiptRes.status === 403, 'Affiliate is strictly denied GET /admin/receipts/:id (403)', `got ${affReceiptRes.status}`);

    const noneReceiptRes = await fetch(`${baseUrl}/api/portal/admin/receipts/${ownReceiptId}`, {
      headers: { Authorization: 'Bearer test_auth_no_portal' },
    });
    check(noneReceiptRes.status === 403, 'Role none is strictly denied GET /admin/receipts/:id (403)', `got ${noneReceiptRes.status}`);

    const otherClientReceiptRes = await fetch(`${baseUrl}/api/portal/admin/receipts/${otherReceiptId}`, {
      headers: { Authorization: 'Bearer test_auth_client' },
    });
    check(
      otherClientReceiptRes.status === 403,
      'Client cannot access another client receipt via GET /admin/receipts/:id (403)',
      `got ${otherClientReceiptRes.status}`
    );

    const ownClientReceiptRes = await fetch(`${baseUrl}/api/portal/admin/receipts/${ownReceiptId}`, {
      headers: { Authorization: 'Bearer test_auth_client' },
    });
    check(ownClientReceiptRes.status === 200, 'Owning client can access own receipt (200)', `got ${ownClientReceiptRes.status}`);

    const adminReceiptRes = await fetch(`${baseUrl}/api/portal/admin/receipts/${otherReceiptId}`, {
      headers: { Authorization: 'Bearer test_auth_super_admin' },
    });
    check(adminReceiptRes.status === 200, 'Active admin can access receipt (200)', `got ${adminReceiptRes.status}`);

    // ------------------------------------------------------------------
    // 4. Checkout Session Creation Authorization
    // ------------------------------------------------------------------
    console.log('\n--- 4. Checkout Session Security (/payments/checkout-session) ---');
    const affCheckoutRes = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_affiliate_token_partner@test.com',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(affCheckoutRes.status === 403, 'Affiliate is strictly denied POST /payments/checkout-session (403)', `got ${affCheckoutRes.status}`);

    const noneCheckoutRes = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_no_portal',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(noneCheckoutRes.status === 403, 'Role none is strictly denied POST /payments/checkout-session (403)', `got ${noneCheckoutRes.status}`);

    const crossClientCheckoutRes = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ invoiceId: otherInvoiceId, clientId: ownClientId }),
    });
    check(
      crossClientCheckoutRes.status === 403,
      'Client cannot create checkout session for another client invoice even with spoofed clientId (403)',
      `got ${crossClientCheckoutRes.status}`
    );

    const ownCheckoutRes = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(ownCheckoutRes.status === 200, 'Owning client can create checkout session for own invoice (200)', `got ${ownCheckoutRes.status}`);

    const adminCheckoutRes = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_super_admin',
      },
      body: JSON.stringify({ invoiceId: otherInvoiceId }),
    });
    check(adminCheckoutRes.status === 200, 'Active admin can create checkout session for invoice (200)', `got ${adminCheckoutRes.status}`);

    // ------------------------------------------------------------------
    // 5. Notification Retrieval Scoping
    // ------------------------------------------------------------------
    console.log('\n--- 5. Notification Retrieval Security ---');
    const noneFilters: Array<{ method: string; args: any[] }> = [];
    const noneNotifs = await getUserNotificationsFromSupabase(createNotificationsMockSupabase(noneFilters), {
      role: 'none',
      userId: clientA,
      targetId: clientA,
    });
    check(noneNotifs.length === 0 && noneFilters.length === 0, 'getUserNotificationsFromSupabase returns [] for role none without querying');

    const unknownFilters: Array<{ method: string; args: any[] }> = [];
    const unknownNotifs = await getUserNotificationsFromSupabase(createNotificationsMockSupabase(unknownFilters), {
      role: 'guest' as any,
      userId: clientA,
    });
    check(unknownNotifs.length === 0 && unknownFilters.length === 0, 'getUserNotificationsFromSupabase returns [] for unknown role without querying');

    const badUuidClientFilters: Array<{ method: string; args: any[] }> = [];
    const badUuidClientNotifs = await getUserNotificationsFromSupabase(createNotificationsMockSupabase(badUuidClientFilters), {
      role: 'client',
      userId: 'not-a-uuid',
      targetId: 'cli_apex_law',
    });
    check(
      badUuidClientNotifs.length === 0 && badUuidClientFilters.length === 0,
      'getUserNotificationsFromSupabase returns [] when client has no valid UUID (never leaks company-wide notifications)'
    );

    const validClientFilters: Array<{ method: string; args: any[] }> = [];
    await getUserNotificationsFromSupabase(createNotificationsMockSupabase(validClientFilters), {
      role: 'client',
      userId: clientA,
      targetId: clientB,
    });
    const clientRoleEq = validClientFilters.some((f) => f.method === 'eq' && f.args[0] === 'role' && f.args[1] === 'client');
    const clientOwnerOr = validClientFilters.some(
      (f) => f.method === 'or' && String(f.args[0]).includes(`client_id.eq.${clientB},user_id.eq.${clientA}`)
    );
    check(clientRoleEq && clientOwnerOr, 'Client notification query enforces role=client and ownership filter');

    const validAffFilters: Array<{ method: string; args: any[] }> = [];
    await getUserNotificationsFromSupabase(createNotificationsMockSupabase(validAffFilters), {
      role: 'affiliate',
      userId: clientA,
      targetId: clientB,
    });
    const affRoleEq = validAffFilters.some((f) => f.method === 'eq' && f.args[0] === 'role' && f.args[1] === 'affiliate');
    const affOwnerOr = validAffFilters.some(
      (f) => f.method === 'or' && String(f.args[0]).includes(`affiliate_id.eq.${clientB},user_id.eq.${clientA}`)
    );
    check(affRoleEq && affOwnerOr, 'Affiliate notification query enforces role=affiliate and ownership filter');

    const httpNoneNotifs = await fetch(`${baseUrl}/api/portal/notifications`, {
      headers: { Authorization: 'Bearer test_auth_no_portal' },
    });
    const httpNoneNotifsJson = await httpNoneNotifs.json();
    check(
      httpNoneNotifs.status === 403 && Array.isArray(httpNoneNotifsJson.notifications) && httpNoneNotifsJson.notifications.length === 0,
      'HTTP GET /notifications rejects role none with 403 and empty notifications'
    );

    // ------------------------------------------------------------------
    // 6. AffiliateLogin Admin Redirect Fix
    // ------------------------------------------------------------------
    console.log('\n--- 6. AffiliateLogin Admin Redirect Fix ---');
    const affLoginSrc = fs.readFileSync(path.join(process.cwd(), 'src/affiliate/AffiliateLogin.tsx'), 'utf-8');
    check(!affLoginSrc.includes("user.role === 'admin'"), 'AffiliateLogin no longer treats user.role === admin as approved affiliate');
    check(
      affLoginSrc.includes("user.role === 'affiliate' || Boolean(user.availableRoles?.includes('affiliate'))"),
      'AffiliateLogin preserves independent affiliate / multi-role affiliate access check'
    );

    // ------------------------------------------------------------------
    // 7. Case-Insensitive Email Matching & Conflicting user_id Guard
    // ------------------------------------------------------------------
    console.log('\n--- 7. Email Normalization & Conflicting user_id Lazy-Link Guard ---');
    const unlinkedUuid = '55555555-5555-4555-8555-555555555555';
    const existingOwnerUuid = '66666666-6666-4666-8666-666666666666';
    const attackerUuid = '77777777-7777-4777-8777-777777777777';

    // Case A: Case-insensitive email links when user_id is NULL
    const mockCaseInsensitive = createProfileLookupMockSupabase({
      admin_users: [
        { id: 'adm_1', user_id: null, email: 'Kay@AvioCloud.Space', full_name: 'Kay', role: 'super_admin', is_active: true },
      ],
      client_profiles: [],
      affiliates: [],
    });
    const linkedProfile = await resolvePortalUserProfile(
      { id: unlinkedUuid, email: '  kay@aviocloud.space  ' },
      mockCaseInsensitive.client
    );
    check(
      linkedProfile.role === 'admin' && mockCaseInsensitive.updates.length === 1 && mockCaseInsensitive.updates[0].payload.user_id === unlinkedUuid,
      'Case-insensitive normalized email links unlinked admin_users record safely'
    );

    // Case B: Conflicting user_id MUST NOT be linked or granted role across admin, client, or affiliate
    const mockConflict = createProfileLookupMockSupabase({
      admin_users: [
        { id: 'adm_conf', user_id: existingOwnerUuid, email: 'kay@aviocloud.space', full_name: 'Real Kay', role: 'super_admin', is_active: true },
      ],
      client_profiles: [
        { id: 'cli_conf', user_id: existingOwnerUuid, email: 'kay@aviocloud.space', contact_name: 'Real Client', business_name: 'Biz', status: 'active' },
      ],
      affiliates: [
        { id: 'aff_conf', user_id: existingOwnerUuid, email: 'kay@aviocloud.space', full_name: 'Real Aff', status: 'Approved', referral_code: 'KAY20' },
      ],
    });
    const conflictProfile = await resolvePortalUserProfile(
      { id: attackerUuid, email: 'KAY@AVIOCLOUD.SPACE' },
      mockConflict.client
    );
    check(
      conflictProfile.role === 'none' &&
        conflictProfile.availableRoles?.length === 0 &&
        mockConflict.updates.length === 0,
      'Conflicting user_id blocks lazy-linking and denies role across admin, client, and affiliate'
    );

    // Case C: Wildcard-like characters in email ('_') do not match arbitrary characters
    const mockWildcard = createProfileLookupMockSupabase({
      admin_users: [
        { id: 'adm_wild', user_id: null, email: 'userXone@aviocloud.space', full_name: 'Wild', role: 'admin', is_active: true },
      ],
      client_profiles: [],
      affiliates: [],
    });
    const wildcardProfile = await resolvePortalUserProfile(
      { id: unlinkedUuid, email: 'user_one@aviocloud.space' },
      mockWildcard.client
    );
    check(
      wildcardProfile.role === 'none' && mockWildcard.updates.length === 0,
      'Underscore in email does not trigger ILIKE wildcard false match'
    );

    // ------------------------------------------------------------------
    // 8. Migration 0009 Static Review Assertions
    // ------------------------------------------------------------------
    console.log('\n--- 8. Migration 0009 Hardening Verification (Static Only — Not Executed) ---');
    const mig0009 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0009_auth_and_permissions_hardening.sql'),
      'utf-8'
    );
    check(!/GRANT\s+SELECT.*management_leads\s+TO\s+anon/i.test(mig0009), 'Migration 0009 removes anon SELECT on management_leads');
    check(!/GRANT\s+SELECT.*checkout_sessions\s+TO\s+anon/i.test(mig0009), 'Migration 0009 removes anon SELECT on checkout_sessions');
    check(!/GRANT\s+SELECT.*client_invitations\s+TO\s+anon/i.test(mig0009), 'Migration 0009 removes anon SELECT on client_invitations');
    check(!/GRANT\s+SELECT.*direct_orders\s+TO\s+anon/i.test(mig0009), 'Migration 0009 removes anon SELECT on direct_orders');
    check(!/GRANT\s+SELECT.*\bpublic\.affiliate_settings\s+TO\s+anon/i.test(mig0009), 'Migration 0009 removes anon SELECT on raw affiliate_settings');
    check(!/GRANT\s+.*\s+ON\s+public\.crm_followups\s+TO\s+authenticated/i.test(mig0009), 'Migration 0009 preserves 0008 lockdown on crm_followups');
    check(mig0009.includes('GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated'), 'Migration 0009 restores EXECUTE on is_admin() to authenticated');
    check(mig0009.includes('Refusing silent reassignment'), 'Migration 0009 refuses silent user_id reassignment in admin_users provisioning');

    // ------------------------------------------------------------------
    // 9. Phase 1.1 Residual Security Fixes & Migration 0009 Finalisation
    // ------------------------------------------------------------------
    console.log('\n--- 9. Phase 1.1 Residual Security Fixes & Migration 0009 Finalisation ---');

    const createMockRes = () => {
      const state: { statusCode: number; body: any } = { statusCode: 200, body: null };
      const res: any = {
        status: (code: number) => {
          state.statusCode = code;
          return res;
        },
        json: (payload: any) => {
          state.body = payload;
          return res;
        },
      };
      return { res, state };
    };

    // 9A. Paystack endpoints HTTP authentication & role gating
    const unauthPsInit = await fetch(`${baseUrl}/api/portal/payments/paystack/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(unauthPsInit.status === 401, 'Unauthenticated POST /payments/paystack/initialize rejected with 401', `got ${unauthPsInit.status}`);

    const unauthPsVerify = await fetch(`${baseUrl}/api/portal/payments/paystack/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: 'ps_fake_ref' }),
    });
    check(unauthPsVerify.status === 401, 'Unauthenticated POST /payments/paystack/verify rejected with 401', `got ${unauthPsVerify.status}`);

    const affPsInit = await fetch(`${baseUrl}/api/portal/payments/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_affiliate_token_partner@test.com',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(affPsInit.status === 403, 'Affiliate denied POST /payments/paystack/initialize with 403', `got ${affPsInit.status}`);

    const affPsVerify = await fetch(`${baseUrl}/api/portal/payments/paystack/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_affiliate_token_partner@test.com',
      },
      body: JSON.stringify({ reference: 'ps_fake_ref' }),
    });
    check(affPsVerify.status === 403, 'Affiliate denied POST /payments/paystack/verify with 403', `got ${affPsVerify.status}`);

    const nonePsInit = await fetch(`${baseUrl}/api/portal/payments/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_no_portal',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId }),
    });
    check(nonePsInit.status === 403, 'Role none denied POST /payments/paystack/initialize with 403', `got ${nonePsInit.status}`);

    const nonePsVerify = await fetch(`${baseUrl}/api/portal/payments/paystack/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_no_portal',
      },
      body: JSON.stringify({ reference: 'ps_fake_ref' }),
    });
    check(nonePsVerify.status === 403, 'Role none denied POST /payments/paystack/verify with 403', `got ${nonePsVerify.status}`);

    // 9B. Paystack HTTP invoice ownership & authoritative amount enforcement
    const crossClientPsInit = await fetch(`${baseUrl}/api/portal/payments/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ invoiceId: otherInvoiceId, clientId: ownClientId, amountCents: 100 }),
    });
    check(
      crossClientPsInit.status === 403,
      'Client cannot initialize Paystack for another client invoice even with spoofed clientId/amount (403)',
      `got ${crossClientPsInit.status}`
    );

    const ownPsInit = await fetch(`${baseUrl}/api/portal/payments/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_client',
      },
      body: JSON.stringify({ invoiceId: ownInvoiceId, amountCents: 1, currency: 'USD', status: 'Paid' }),
    });
    const ownPsInitJson = await ownPsInit.json();
    check(
      ownPsInit.status === 200 &&
        ownPsInitJson.session?.amountCents === 115000 &&
        ownPsInitJson.session?.currency === 'ZAR',
      'Owning client Paystack initialize succeeds using DB invoice amount (115000 ZAR) and ignores spoofed amount/currency',
      `status=${ownPsInit.status}, amount=${ownPsInitJson.session?.amountCents}`
    );

    const psSessionRef = ownPsInitJson.reference as string;

    // Cross-client verification, mismatched invoiceId, settlement & replay via Paystack verify
    const mockPaystackSession = {
      sessionId: ownPsInitJson.session?.sessionId || 'ps_sess_mock',
      invoiceId: ownInvoiceId,
      invoiceNumber: `INV-OWN-${ts}`,
      amountCents: 115000,
      currency: 'ZAR',
      clientEmail: 'client@apexlaw.co.za',
      clientBusiness: 'Apex Law & Advisory',
      checkoutUrl: 'https://checkout.paystack.test/mock',
      reference: psSessionRef,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      status: 'open' as const,
      provider: 'paystack' as const,
      environment: 'test' as const,
    };
    const stubGateway = {
      createCheckoutSession: async () => mockPaystackSession,
      getSession: (ref: string) => (ref === psSessionRef ? mockPaystackSession : null),
      verifyTransaction: async (ref: string) => ({
        valid: ref === psSessionRef,
        provider: 'paystack',
        amountCents: 115000,
        currency: 'ZAR',
        status: 'success',
        reference: ref,
        metadata: { invoiceId: ownInvoiceId },
      }),
    };

    const clientBOwnedUser: any = {
      id: otherClientId,
      clientId: otherClientId,
      authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
      email: `other.${ts}@example.com`,
      fullName: 'Other Client',
      role: 'client',
      availableRoles: ['client'],
    };
    const clientAOwnedUser: any = {
      id: ownClientId,
      clientId: ownClientId,
      authUserId: '11111111-1111-4111-8111-111111111199',
      email: 'client@apexlaw.co.za',
      fullName: 'Apex Client',
      role: 'client',
      availableRoles: ['client'],
    };

    const crossVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: clientBOwnedUser,
        body: { reference: psSessionRef },
      } as any,
      crossVerifyMock.res,
      { supabaseAdmin: null, gateway: stubGateway }
    );
    check(
      crossVerifyMock.state.statusCode === 403,
      'Paystack verify blocks Client B from verifying Client A reference/invoice (403)',
      `got ${crossVerifyMock.state.statusCode}`
    );

    // Mismatched body.invoiceId vs verified reference metadata/session
    const mismatchVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: clientAOwnedUser,
        body: { reference: psSessionRef, invoiceId: otherInvoiceId },
      } as any,
      mismatchVerifyMock.res,
      { supabaseAdmin: null, gateway: stubGateway }
    );
    check(
      mismatchVerifyMock.state.statusCode === 403,
      'Paystack verify rejects mismatched body.invoiceId pointing to another invoice (403)',
      `got ${mismatchVerifyMock.state.statusCode}`
    );

    // First legitimate Paystack verification settles invoice, second replay returns 409 without duplicate payment
    const paymentCountBeforePs = dbManager.getAllPayments().length;
    const validVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: clientAOwnedUser,
        body: { reference: psSessionRef, invoiceId: ownInvoiceId },
      } as any,
      validVerifyMock.res,
      { supabaseAdmin: null, gateway: stubGateway }
    );
    const paymentCountAfterFirstPs = dbManager.getAllPayments().length;
    check(
      validVerifyMock.state.statusCode === 200 && paymentCountAfterFirstPs === paymentCountBeforePs + 1,
      'Valid Paystack verification settles invoice once and records single payment',
      `status=${validVerifyMock.state.statusCode}, delta=${paymentCountAfterFirstPs - paymentCountBeforePs}`
    );

    const replayVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: clientAOwnedUser,
        body: { reference: psSessionRef, invoiceId: ownInvoiceId },
      } as any,
      replayVerifyMock.res,
      { supabaseAdmin: null, gateway: stubGateway }
    );
    const paymentCountAfterReplayPs = dbManager.getAllPayments().length;
    check(
      replayVerifyMock.state.statusCode === 200 &&
        replayVerifyMock.state.body?.verified === true &&
        replayVerifyMock.state.body?.duplicate === true &&
        paymentCountAfterReplayPs === paymentCountAfterFirstPs,
      'Replayed Paystack reference with matching invoice/amount/currency returns HTTP 200 duplicate:true without creating a second payment',
      `status=${replayVerifyMock.state.statusCode}, duplicate=${replayVerifyMock.state.body?.duplicate}, count=${paymentCountAfterReplayPs}`
    );

    const conflictVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: clientAOwnedUser,
        body: { reference: psSessionRef, invoiceId: ownInvoiceId },
      } as any,
      conflictVerifyMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          ...stubGateway,
          verifyTransaction: async (ref: string) => ({
            valid: ref === psSessionRef,
            provider: 'paystack',
            amountCents: 99000, // Conflicting amount vs settled 115000!
            currency: 'ZAR',
            status: 'success',
            reference: ref,
            metadata: { invoiceId: ownInvoiceId },
          }),
        },
      }
    );
    check(
      conflictVerifyMock.state.statusCode === 409 &&
        conflictVerifyMock.state.body?.conflict === true &&
        dbManager.getAllPayments().length === paymentCountAfterFirstPs,
      'Reused Paystack reference with conflicting amount returns HTTP 409 conflict',
      `status=${conflictVerifyMock.state.statusCode}`
    );

    // 9C. Supabase Checkout Session Schema Alignment (0003) & DB Error Propagation
    const clientUuidA = '11111111-1111-4111-8111-111111111111';
    const clientUuidB = '22222222-2222-4222-8222-222222222222';
    const invUuidA = '33333333-3333-4333-8333-333333333333';
    const orderUuidA = '44444444-4444-4444-8444-444444444444';

    const createCheckoutMockSupabase = (opts?: { forceInsertError?: boolean; seededSessions?: any[] }) => {
      const insertedCheckoutRows: any[] = [];
      const sessions = [...(opts?.seededSessions || [])];
      const invoices = [
        {
          id: invUuidA,
          invoice_number: 'INV-SB-001',
          client_id: clientUuidA,
          order_id: orderUuidA,
          remaining_balance_cents: 95000,
          total_cents: 95000,
          currency: 'ZAR',
          status: 'sent',
          client_profiles: {
            id: clientUuidA,
            business_name: 'Supabase Client Co',
            email: 'sbclient@example.com',
          },
        },
      ];

      const client: any = {
        from: (table: string) => {
          const filters: Record<string, any> = {};
          const gtFilters: Record<string, any> = {};
          let insertPayload: any = null;
          let updatePayload: any = null;

          const applyFilters = (rows: any[]) =>
            rows.filter((r) => {
              for (const [k, v] of Object.entries(filters)) {
                if (r[k] !== v) return false;
              }
              for (const [k, v] of Object.entries(gtFilters)) {
                if (!(String(r[k]) > String(v))) return false;
              }
              return true;
            });

          const performInsertOrSelect = async () => {
            if (table === 'checkout_sessions' && insertPayload) {
              if (opts?.forceInsertError) {
                return { data: null, error: { code: '42703', message: 'column checkout_url does not exist' } };
              }
              const saved = { id: `cs_uuid_${insertedCheckoutRows.length + 1}`, ...insertPayload };
              insertedCheckoutRows.push(saved);
              sessions.push(saved);
              return { data: saved, error: null };
            }
            if (table === 'invoices') {
              return { data: applyFilters(invoices)[0] || null, error: null };
            }
            if (table === 'checkout_sessions') {
              return { data: applyFilters(sessions)[0] || null, error: null };
            }
            if (table === 'payments' || table === 'client_profiles') {
              return { data: null, error: null };
            }
            return { data: null, error: null };
          };

          const builder: any = {
            select: () => builder,
            insert: (payload: any) => {
              insertPayload = payload;
              return builder;
            },
            update: (payload: any) => {
              updatePayload = payload;
              return builder;
            },
            eq: (col: string, val: any) => {
              filters[col] = val;
              return builder;
            },
            gt: (col: string, val: any) => {
              gtFilters[col] = val;
              return builder;
            },
            order: () => builder,
            limit: () => builder,
            maybeSingle: performInsertOrSelect,
            single: performInsertOrSelect,
            then: (resolve: any, reject?: any) => {
              if (table === 'checkout_sessions') {
                if (updatePayload) {
                  const matched = applyFilters(sessions);
                  matched.forEach((m) => Object.assign(m, updatePayload));
                  return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
                }
                return Promise.resolve({ data: applyFilters(sessions), error: null }).then(resolve, reject);
              }
              return Promise.resolve({ data: [], error: null }).then(resolve, reject);
            },
          };
          return builder;
        },
      };

      return { client, insertedCheckoutRows, sessions };
    };

    const sbCheckoutOk = createCheckoutMockSupabase();
    const yocoInitMock = createMockRes();
    await handleCheckoutSessionCreateRequest(
      {
        clientUser: {
          id: clientUuidA,
          clientId: clientUuidA,
          authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          email: 'sbclient@example.com',
          fullName: 'SB Client',
          role: 'client',
          availableRoles: ['client'],
        },
        body: { invoiceId: invUuidA },
        headers: { origin: 'https://portal.aviocloud.space' },
      } as any,
      yocoInitMock.res,
      {
        supabaseAdmin: sbCheckoutOk.client,
        createCheckoutSession: async (inv: any) => ({
          sessionId: 'cs_yoco_0003_test',
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          amountCents: inv.remainingBalanceCents,
          currency: inv.currency || 'ZAR',
          clientEmail: inv.recipientEmail,
          clientBusiness: inv.clientBusiness,
          checkoutUrl: 'https://checkout.yoco.test/cs_yoco_0003_test',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          status: 'open',
          provider: 'paystack',
          accessCode: 'AC_cs_yoco_0003_test',
          environment: 'test',
        }),
      }
    );

    const inserted0003 = sbCheckoutOk.insertedCheckoutRows[0];
    const hasOnly0003Cols =
      Boolean(inserted0003) &&
      inserted0003.session_reference === 'cs_yoco_0003_test' &&
      inserted0003.client_id === clientUuidA &&
      inserted0003.invoice_id === invUuidA &&
      inserted0003.amount_cents === 95000 &&
      inserted0003.currency === 'ZAR' &&
      inserted0003.status === 'initialized' &&
      inserted0003.authorization_url === 'https://checkout.yoco.test/cs_yoco_0003_test' &&
      !('client_email' in inserted0003) &&
      !('client_business' in inserted0003) &&
      !('checkout_url' in inserted0003) &&
      inserted0003.metadata?.provider === 'paystack' &&
      inserted0003.metadata?.accessCode === 'AC_cs_yoco_0003_test';

    check(
      yocoInitMock.state.statusCode === 200 && hasOnly0003Cols,
      'Checkout session persists strictly with Migration 0003 columns (status=initialized, authorization_url, session_reference)',
      `status=${yocoInitMock.state.statusCode}, row=${JSON.stringify(inserted0003)}`
    );

    // Idempotent reuse of active non-expired initialized Paystack session
    const yocoReuseMock = createMockRes();
    await handleCheckoutSessionCreateRequest(
      {
        clientUser: {
          id: clientUuidA,
          clientId: clientUuidA,
          authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          email: 'sbclient@example.com',
          fullName: 'SB Client',
          role: 'client',
          availableRoles: ['client'],
        },
        body: { invoiceId: invUuidA },
      } as any,
      yocoReuseMock.res,
      {
        supabaseAdmin: sbCheckoutOk.client,
        createCheckoutSession: async () => {
          throw new Error('Should not create duplicate gateway session when active initialized session exists');
        },
      }
    );
    check(
      yocoReuseMock.state.statusCode === 200 && yocoReuseMock.state.body?.reused === true,
      'Active initialized Paystack checkout_session with accessCode is reused idempotently for matching invoice/amount/provider'
    );

    // Controlled 500 failure when checkout_sessions insertion fails (never silently swallowed)
    const sbCheckoutFail = createCheckoutMockSupabase({ forceInsertError: true });
    const yocoFailMock = createMockRes();
    await handleCheckoutSessionCreateRequest(
      {
        clientUser: {
          id: clientUuidA,
          clientId: clientUuidA,
          authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          email: 'sbclient@example.com',
          fullName: 'SB Client',
          role: 'client',
          availableRoles: ['client'],
        },
        body: { invoiceId: invUuidA },
      } as any,
      yocoFailMock.res,
      {
        supabaseAdmin: sbCheckoutFail.client,
        createCheckoutSession: async (inv: any) => ({
          sessionId: 'cs_fail_0003',
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          amountCents: inv.remainingBalanceCents,
          currency: 'ZAR',
          clientEmail: inv.recipientEmail,
          clientBusiness: inv.clientBusiness,
          checkoutUrl: 'https://checkout.yoco.test/cs_fail_0003',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          status: 'open',
          provider: 'yoco',
          environment: 'test',
        }),
      }
    );
    check(
      yocoFailMock.state.statusCode === 500 && yocoFailMock.state.body?.success === false,
      'Checkout session DB insertion error returns HTTP 500 instead of succeeding silently',
      `got ${yocoFailMock.state.statusCode}`
    );

    // Paystack Supabase initialization also uses Migration 0003 columns & surfaces DB insert errors
    const sbPsFail = createCheckoutMockSupabase({ forceInsertError: true });
    const psFailMock = createMockRes();
    await handlePaystackInitializeRequest(
      {
        clientUser: {
          id: clientUuidA,
          clientId: clientUuidA,
          authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          email: 'sbclient@example.com',
          fullName: 'SB Client',
          role: 'client',
          availableRoles: ['client'],
        },
        body: { invoiceId: invUuidA },
      } as any,
      psFailMock.res,
      {
        supabaseAdmin: sbPsFail.client,
        gateway: {
          ...stubGateway,
          createCheckoutSession: async (inv: any) => ({
            sessionId: 'ps_sess_fail',
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            amountCents: inv.remainingBalanceCents,
            currency: inv.currency || 'ZAR',
            clientEmail: inv.recipientEmail,
            clientBusiness: inv.clientBusiness,
            checkoutUrl: 'https://checkout.paystack.test/fail',
            reference: 'PS_REF_FAIL',
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            status: 'open',
            provider: 'paystack',
            environment: 'test',
          }),
        },
      }
    );
    check(
      psFailMock.state.statusCode === 500 && psFailMock.state.body?.success === false,
      'Paystack initialize returns HTTP 500 if checkout_sessions DB insertion fails',
      `got ${psFailMock.state.statusCode}`
    );

    // 9D. Password Change Auth UUID Resolution Across Admin, Client, Affiliate
    const updatedPasswordCalls: Array<{ uid: string; password: string }> = [];
    const mockPasswordVerifier = {
      auth: {
        signInWithPassword: async ({ email }: { email: string }) => {
          const ids: Record<string, string> = {
            'admin@example.com': '12121212-1212-4121-8121-121212121212',
            'client@example.com': '34343434-3434-4343-8343-343434343434',
            'affiliate@example.com': '56565656-5656-4565-8565-565656565656',
            'self@example.com': 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          };
          const id = ids[email];
          return id
            ? { data: { user: { id } }, error: null }
            : { data: { user: null }, error: { message: 'Invalid credentials' } };
        },
      },
    };
    const mockSbAdminForPwd = {
      auth: {
        admin: {
          updateUserById: async (uid: string, attrs: { password: string }) => {
            updatedPasswordCalls.push({ uid, password: attrs.password });
            return { data: { user: { id: uid } }, error: null };
          },
        },
        getUser: async (tok: string) => {
          if (tok === 'tok_verified_self') {
            return { data: { user: { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' } }, error: null };
          }
          return { data: { user: null }, error: { message: 'Invalid token' } };
        },
      },
    };

    for (const [roleLabel, profileId, authUuid] of [
      ['admin', 'adm_profile_id_1', '12121212-1212-4121-8121-121212121212'],
      ['client', 'cli_profile_id_1', '34343434-3434-4343-8343-343434343434'],
      ['affiliate', 'aff_profile_id_1', '56565656-5656-4565-8565-565656565656'],
    ] as const) {
      const beforeLen = updatedPasswordCalls.length;
      const pwdRes = createMockRes();
      await handleChangePasswordRequest(
        {
          clientUser: {
            id: profileId,
            authUserId: authUuid,
            email: `${roleLabel}@example.com`,
            fullName: roleLabel,
            role: roleLabel,
          },
          token: 'tok_any',
          body: { currentPassword: 'CurrentPassword!1', newPassword: 'NewStrongPassword!1', userId: '99999999-9999-4999-8999-999999999999' },
        } as any,
        pwdRes.res,
        { supabaseAdmin: mockSbAdminForPwd, verifyClient: mockSbAdminForPwd, passwordVerifier: mockPasswordVerifier }
      );
      const recordedCall = updatedPasswordCalls[beforeLen];
      check(
        pwdRes.state.statusCode === 200 && recordedCall?.uid === authUuid,
        `Password change for ${roleLabel} targets authUserId (${authUuid}), never profile ID (${profileId}) or body.userId`
      );
    }

    // Verified fallback when authUserId is absent and clientUser.id === getUser(token).id
    const verifiedFallbackRes = createMockRes();
    await handleChangePasswordRequest(
      {
        clientUser: {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          email: 'self@example.com',
          fullName: 'Self',
          role: 'client',
        },
        token: 'tok_verified_self',
        body: { currentPassword: 'CurrentPassword!1', newPassword: 'NewStrongPassword!1' },
      } as any,
      verifiedFallbackRes.res,
      { supabaseAdmin: mockSbAdminForPwd, verifyClient: mockSbAdminForPwd, passwordVerifier: mockPasswordVerifier }
    );
    check(
      verifiedFallbackRes.state.statusCode === 200 &&
        updatedPasswordCalls.at(-1)?.uid === 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      'Password change allows fallback to clientUser.id ONLY when auth.getUser(token) confirms equality'
    );

    // Missing / unverified Auth UUID rejected cleanly (403)
    const missingAuthPwdRes = createMockRes();
    await handleChangePasswordRequest(
      {
        clientUser: {
          id: 'cli_not_a_uuid',
          email: 'client@example.com',
          fullName: 'Client',
          role: 'client',
        },
        token: 'tok_unverified',
        body: { currentPassword: 'CurrentPassword!1', newPassword: 'NewStrongPassword!1' },
      } as any,
      missingAuthPwdRes.res,
      { supabaseAdmin: mockSbAdminForPwd, verifyClient: mockSbAdminForPwd }
    );
    check(
      missingAuthPwdRes.state.statusCode === 403,
      'Password change rejects request with HTTP 403 when verified Supabase Auth UUID cannot be established',
      `got ${missingAuthPwdRes.state.statusCode}`
    );

    const mismatchTokenPwdRes = createMockRes();
    await handleChangePasswordRequest(
      {
        clientUser: {
          id: clientUuidB,
          email: 'clientb@example.com',
          fullName: 'Client B',
          role: 'client',
        },
        token: 'tok_verified_self', // belongs to eeee..., NOT clientUuidB
        body: { currentPassword: 'CurrentPassword!1', newPassword: 'NewStrongPassword!1' },
      } as any,
      mismatchTokenPwdRes.res,
      { supabaseAdmin: mockSbAdminForPwd, verifyClient: mockSbAdminForPwd, passwordVerifier: mockPasswordVerifier }
    );
    check(
      mismatchTokenPwdRes.state.statusCode === 403,
      'Password change rejects request with HTTP 403 when token user UUID mismatches clientUser.id'
    );

    // 9E. Local Affiliate & Client UUID Overwrite Protection
    const tempAffId1 = `aff_tmp_1_${ts}`;
    const tempAffId2 = `aff_tmp_2_${ts}`;
    const affUidA = 'aaaaaaaa-1111-4111-8111-111111111111';
    const affUidB = 'bbbbbbbb-2222-4222-8222-222222222222';
    rawData.affiliates.push(
      {
        id: tempAffId1,
        fullName: 'Temp Aff 1',
        email: `aff1.${ts}@example.com`,
        normalizedEmail: `aff1.${ts}@example.com`,
        whatsapp: '+27 82 000 0001',
        referralCode: `TMP1${ts}`,
        commissionRatePercent: 20,
        status: 'Approved',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: tempAffId2,
        fullName: 'Temp Aff 2',
        email: `aff2.${ts}@example.com`,
        normalizedEmail: `aff2.${ts}@example.com`,
        whatsapp: '+27 82 000 0002',
        referralCode: `TMP2${ts}`,
        commissionRatePercent: 20,
        status: 'Approved',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    );

    check(dbManager.linkAffiliateUserId(tempAffId1, affUidA) === true, 'linkAffiliateUserId links unlinked affiliate (true)');
    check(dbManager.linkAffiliateUserId(tempAffId1, affUidA) === true, 'linkAffiliateUserId returns true idempotently for matching UUID');
    check(dbManager.linkAffiliateUserId(tempAffId1, affUidB) === false, 'linkAffiliateUserId rejects conflicting UUID overwrite (false)');
    check(
      dbManager.linkAffiliateUserId(tempAffId2, affUidA) === false,
      'linkAffiliateUserId rejects assigning UUID already owned by another affiliate (false)'
    );
    check(
      dbManager.getAffiliateById(tempAffId1)?.userId === affUidA,
      'Conflicting link attempt leaves original affiliate.userId intact'
    );

    // 9F. Deliverable Approval Server-Side Identity Binding
    const tempProjId = `prj_tmp_${ts}`;
    const tempDelId = `del_tmp_${ts}`;
    rawData.projects.push({
      id: tempProjId,
      clientId: ownClientId,
      name: 'Temp Deliverable Project',
      serviceType: 'Web App',
      status: 'Active',
      progress: 80,
      stage: 'Review',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deliverables: [
        {
          id: tempDelId,
          title: 'Final Production Build',
          status: 'Pending Approval',
          updatedAt: new Date().toISOString(),
        },
      ],
    });
    const approveRes = await fetch(
      `${baseUrl}/api/portal/projects/${tempProjId}/deliverables/${tempDelId}/approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_client',
        },
        body: JSON.stringify({ approvedBy: '00000000-0000-4000-8000-000000000999' }),
      }
    );
    const approveJson = await approveRes.json();
    check(
      approveRes.status === 200 &&
        approveJson.deliverable?.status === 'approved' &&
        Boolean(approveJson.deliverable?.approvedBy) &&
        approveJson.deliverable?.approvedBy !== '00000000-0000-4000-8000-000000000999',
      'POST /projects/:id/deliverables/:delId/approve ignores spoofed body.approvedBy and uses server identity'
    );

    // 9G. Migration 0009 Finalisation Assertions (Static Only — Zero Live SQL)
    check(
      mig0009.includes('REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC, anon, authenticated;'),
      'Migration 0009 revokes all routines from PUBLIC, anon, and authenticated'
    );
    check(
      mig0009.includes('GRANT EXECUTE ON FUNCTION public.get_current_client_id() TO authenticated') &&
        mig0009.includes('GRANT EXECUTE ON FUNCTION public.get_current_affiliate_id() TO authenticated'),
      'Migration 0009 restores EXECUTE on client/affiliate RLS helper functions to authenticated'
    );
    check(
      !/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.(handle_updated_at|record_crm_stage_history|reconcile_invoice_on_payment)\s*\(\)\s+TO\s+[^;]*authenticated/i.test(
        mig0009
      ),
      'Migration 0009 does NOT grant EXECUTE on trigger functions to authenticated'
    );
    check(
      mig0009.includes("FOREACH v_creator_role IN ARRAY ARRAY['postgres', 'supabase_admin']"),
      'Migration 0009 sets role-specific ALTER DEFAULT PRIVILEGES FOR ROLE postgres and supabase_admin'
    );
    check(
      mig0009.includes('(approved_by IS NULL OR approved_by = auth.uid())') &&
        mig0009.includes("status IN ('approved', 'revisions_requested')"),
      'Migration 0009 tightens project_deliverables UPDATE RLS against approved_by spoofing and invalid status'
    );
    check(
      mig0009.includes("sender_role = 'client'") &&
        mig0009.includes('(sender_id IS NULL OR sender_id = auth.uid())'),
      'Migration 0009 tightens ticket_messages INSERT RLS against admin/sender spoofing'
    );
    check(
      mig0009.includes('GRANT SELECT ON public.public_affiliate_settings TO anon, authenticated;') &&
        mig0009.includes('security_invoker = false'),
      'Migration 0009 documents security model and grants SELECT on public_affiliate_settings view'
    );
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    rawData.clients = rawData.clients.filter((c: any) => c.id !== otherClientId);
    rawData.invoices = rawData.invoices.filter((i: any) => i.id !== ownInvoiceId && i.id !== otherInvoiceId);
    rawData.payments = rawData.payments.filter(
      (p: any) => p.id !== ownReceiptId && p.id !== otherReceiptId && p.invoiceId !== ownInvoiceId
    );
    rawData.tickets = rawData.tickets.filter((t: any) => t.id !== ownTicketId && t.id !== otherTicketId);
    rawData.affiliates = rawData.affiliates.filter(
      (a: any) => !a.id?.startsWith(`aff_tmp_1_${ts}`) && !a.id?.startsWith(`aff_tmp_2_${ts}`)
    );
    rawData.projects = rawData.projects.filter((p: any) => !p.id?.startsWith(`prj_tmp_${ts}`));
    if (originalPortalDbSnapshot !== null) {
      fs.writeFileSync(portalDbPath, originalPortalDbSnapshot, 'utf-8');
    }
    server.close();
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
  }

  console.log('\n====================================================================');
  console.log(`PHASE 1 SECURITY SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================================');
  assert.equal(failed, 0, `${failed} security checks failed`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
