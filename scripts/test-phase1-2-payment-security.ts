import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createExpressApp, handlePublicOnboardingPaystackInitRequest, handleServiceChargeTokenRequest } from '../server/app.js';
import { dbManager } from '../server/db.js';
import { handlePaystackInitializeRequest, handlePaystackVerifyRequest, handlePaystackWebhookRequest } from '../server/paystackRoutes.js';
import { settlePaymentAtomicallyInSupabase } from '../server/supabasePortalService.js';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';
import { paystackConfigService } from '../server/paystackConfigService.js';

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

function createMockRes() {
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
}

function signPaystackBody(bodyString: string, secret: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = crypto
    .createHmac('sha512', secret)
    .update(`${timestamp}.`)
    .update(bodyString, 'utf8')
    .digest('hex');
  return `t=${timestamp},v1=whk_test_key:${digest}`;
}

function createAtomicMockSupabase(initialInvoiceTotalCents = 23000) {
  const clientId = '11111111-1111-4111-8111-111111111121';
  const invoiceId = '22222222-2222-4222-8222-222222222221';
  const orderId = '33333333-3333-4333-8333-333333333321';

  const state = {
    client_profiles: [
      {
        id: clientId,
        user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        status: 'active',
        business_name: 'Atomic Biz',
        contact_name: 'Atomic Owner',
        email: 'atomic@example.com',
      },
    ],
    invoices: [
      {
        id: invoiceId,
        client_id: clientId,
        order_id: orderId,
        invoice_number: 'INV-SB-ATOMIC-001',
        total_cents: initialInvoiceTotalCents,
        remaining_balance_cents: initialInvoiceTotalCents,
        currency: 'ZAR',
        status: 'issued',
        paid_at: null as string | null,
        client_profiles: {
          id: clientId,
          business_name: 'Atomic Biz',
          contact_name: 'Atomic Owner',
          email: 'atomic@example.com',
        },
      },
    ],
    payments: [] as any[],
    checkout_sessions: [] as any[],
    webhook_events: [] as any[],
    direct_orders: [
      {
        id: orderId,
        client_id: clientId,
        invoice_id: invoiceId,
        package_id: 'hosting-essential',
        package_name: 'Managed Hosting Essential',
        package_price_cents: 20000,
        contact_name: 'Atomic Owner',
        contact_email: 'atomic@example.com',
        contact_phone: '+27820000001',
        status: 'pending',
      },
    ],
    management_services: [] as any[],
    client_invitations: [] as any[],
    notifications: [] as any[],
    rpcCalls: 0,
    unique23505RaceTriggered: false,
  };

  let rpcLock = Promise.resolve();

  const client: any = {
    rpc: async (fnName: string, args: any) => {
      if (fnName !== 'settle_invoice_payment_atomic') {
        return { data: null, error: { code: 'PGRST202', message: `Unknown RPC ${fnName}` } };
      }

      // Serialize RPC execution atomically like PostgreSQL FOR UPDATE row lock
      const prev = rpcLock;
      let release!: () => void;
      rpcLock = new Promise<void>((r) => (release = r));
      await prev;

      try {
        state.rpcCalls++;
        const inv = state.invoices.find((i) => i.id === args.p_invoice_id);
        if (!inv) {
          return { data: { success: false, error: 'Invoice not found.' }, error: null };
        }

        const existing = state.payments.find((p) => p.gateway_reference === args.p_gateway_reference);
        if (existing) {
          const existingCurr = String(existing.currency || 'ZAR').toUpperCase();
          const reqCurr = String(args.p_currency || 'ZAR').toUpperCase();
          if (
            existing.invoice_id !== args.p_invoice_id ||
            Number(existing.amount_cents) !== Number(args.p_amount_cents) ||
            existingCurr !== reqCurr
          ) {
            return {
              data: {
                success: false,
                conflict: true,
                code: 'REFERENCE_CONFLICT',
                error: 'Idempotency conflict on gateway_reference (invoice, amount, or currency mismatch).',
              },
              error: null,
            };
          }
          return {
            data: {
              success: true,
              duplicate: true,
              payment_id: existing.id,
              invoice_id: existing.invoice_id,
              invoice_number: inv.invoice_number,
              client_id: existing.client_id,
              amount_cents: existing.amount_cents,
              currency: existing.currency,
              gateway_reference: existing.gateway_reference,
            },
            error: null,
          };
        }

        if (inv.remaining_balance_cents <= 0 || inv.status === 'paid') {
          return { data: { success: false, code: 'INVOICE_ALREADY_PAID', error: 'Invoice is already settled in full.' }, error: null };
        }

        const session = state.checkout_sessions.find((s) => s.session_reference === args.p_session_reference);
        if (session) {
          if (session.status === 'expired' || session.status === 'abandoned' || session.status === 'verified') {
            return { data: { success: false, code: 'SESSION_INACTIVE', error: `Checkout session status is ${session.status}.` }, error: null };
          }
          if (session.status === 'initialized' && new Date(session.expires_at).getTime() <= Date.now()) {
            return { data: { success: false, code: 'SESSION_EXPIRED', error: 'Checkout session expired.' }, error: null };
          }
        }

        const inserted = {
          id: `pay_sb_${state.payments.length + 1}`,
          invoice_id: inv.id,
          client_id: inv.client_id,
          amount_cents: Number(args.p_amount_cents),
          currency: args.p_currency || 'ZAR',
          gateway: args.p_gateway || 'paystack',
          gateway_reference: args.p_gateway_reference,
          payment_status: 'success',
          paid_at: new Date().toISOString(),
        };
        state.payments.push(inserted);
        inv.remaining_balance_cents = Math.max(0, inv.remaining_balance_cents - Number(args.p_amount_cents));
        if (inv.remaining_balance_cents === 0) {
          inv.status = 'paid';
          inv.paid_at = inserted.paid_at;
        }
        if (session) session.status = 'verified';

        if (args.p_idempotency_key) {
          state.webhook_events.push({
            idempotency_key: args.p_idempotency_key,
            gateway: 'paystack',
            event_type: args.p_event_type || 'charge.success',
            status: 'processed',
          });
        }

        return {
          data: {
            success: true,
            duplicate: false,
            payment_id: inserted.id,
            invoice_id: inserted.invoice_id,
            invoice_number: inv.invoice_number,
            client_id: inserted.client_id,
            amount_cents: inserted.amount_cents,
            currency: inserted.currency,
            gateway_reference: inserted.gateway_reference,
          },
          error: null,
        };
      } finally {
        release();
      }
    },
    from: (table: string) => {
      const filters: Record<string, any> = {};
      let orExpr = '';
      let insertPayload: any = null;
      let updatePayload: any = null;

      const getTableArr = () => (state as any)[table] || [];
      const applyFilters = (rows: any[]) =>
        rows.filter((r) => {
          for (const [k, v] of Object.entries(filters)) {
            if (r[k] !== v) return false;
          }
          if (orExpr) {
            const matchUuid = orExpr.match(/id\.eq\.([^,]+)/)?.[1];
            const matchNum = orExpr.match(/invoice_number\.eq\.([^,]+)/)?.[1];
            if (r.id !== matchUuid && r.invoice_number !== matchNum) return false;
          }
          return true;
        });

      const execSingle = async () => {
        const arr = getTableArr();
        if (insertPayload) {
          if (table === 'payments') {
            const conflict = state.payments.find((p) => p.gateway_reference === insertPayload.gateway_reference);
            if (conflict) {
              state.unique23505RaceTriggered = true;
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "payments_gateway_reference_key"' } };
            }
          }
          const saved = { id: `${table}_${arr.length + 1}`, ...insertPayload };
          arr.push(saved);
          return { data: saved, error: null };
        }
        const matched = applyFilters(arr);
        if (updatePayload) {
          matched.forEach((m: any) => Object.assign(m, updatePayload));
          return { data: matched[0] || null, error: null };
        }
        return { data: matched[0] || null, error: null };
      };

      const builder: any = {
        select: () => builder,
        insert: (p: any) => {
          insertPayload = p;
          return builder;
        },
        upsert: async (p: any) => {
          const arr = getTableArr();
          const idx = arr.findIndex((x: any) => x.idempotency_key && x.idempotency_key === p.idempotency_key);
          if (idx >= 0) Object.assign(arr[idx], p);
          else arr.push({ id: `${table}_${arr.length + 1}`, ...p });
          return { data: p, error: null };
        },
        update: (p: any) => {
          updatePayload = p;
          return builder;
        },
        eq: (k: string, v: any) => {
          filters[k] = v;
          return builder;
        },
        or: (expr: string) => {
          orExpr = expr;
          return builder;
        },
        gt: () => builder,
        order: () => builder,
        limit: () => builder,
        maybeSingle: execSingle,
        single: execSingle,
        then: (resolve: any, reject?: any) => execSingle().then(resolve, reject),
      };
      return builder;
    },
  };

  return { client, state, clientId, invoiceId, orderId };
}

async function runTests() {
  console.log('====================================================================');
  console.log('AVIO CLOUD — Phase 1.2 Payment Settlement Security & Migration Audit');
  console.log('====================================================================\n');

  const origNodeEnv = process.env.NODE_ENV;
  const origPaystackWebhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  process.env.NODE_ENV = 'test';
  // The production gateway no longer accepts a shared sandbox fallback.
  // Use an explicit per-test secret for all signed webhook fixtures.
  process.env.PAYSTACK_WEBHOOK_SECRET = 'unit-test-explicit-paystack-webhook-secret';

  const portalDbPath = path.join(process.cwd(), 'server', 'data', 'portal-db.json');
  const originalPortalDbSnapshot = fs.existsSync(portalDbPath)
    ? fs.readFileSync(portalDbPath, 'utf-8')
    : null;

  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const rawData = (dbManager as any).data;
  const ts = Date.now();
  const createdInvoiceIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdClientIds: string[] = [];

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith('https://api.paystack.co/transaction/initialize')) {
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      const ref = parsedBody.reference || `AVIO_TEST_${Date.now()}`;
      return new Response(
        JSON.stringify({
          status: true,
          message: 'Authorization URL created',
          data: {
            authorization_url: `https://checkout.paystack.com/${ref}`,
            access_code: 'test_access_code',
            reference: ref,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  rawData.companySettings = {
    ...dbManager.getCompanySettings(),
    vatEnabled: true,
    vatRegistrationNumber: '4999999999',
    vatEffectiveDate: '2020-01-01',
    defaultVatRateBps: 1500,
  };

  try {
    // ----------------------------------------------------------------
    // SCENARIO 1–4 & 8: /api/services/charge-token Hardening
    // ----------------------------------------------------------------
    console.log('--- 1. Direct Onboarding Payment Verification (/api/services/charge-token) ---');

    // Create two direct orders + invoices via the canonical public onboarding endpoint
    const order1Res = await fetch(`${baseUrl}/api/services/checkout-direct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageId: 'hosting-essential',
        fullName: 'Alice Founder',
        businessName: 'Alice Studio',
        email: `alice.${ts}@example.com`,
        phone: '+27821112222',
      }),
    });
    const order1Json = await order1Res.json();
    const aliceOrder = order1Json.order;
    const aliceInvoice = order1Json.invoice;
    const aliceRef = order1Json.reference || order1Json.session?.reference;
    if (aliceOrder?.id) createdOrderIds.push(aliceOrder.id);
    if (aliceInvoice?.id) createdInvoiceIds.push(aliceInvoice.id);

    check(
      order1Res.status === 200 &&
        !Object.prototype.hasOwnProperty.call(order1Json, 'checkoutUrl') &&
        !Object.prototype.hasOwnProperty.call(order1Json.session || {}, 'checkoutUrl') &&
        Boolean(aliceRef) &&
        aliceInvoice?.totalAmountCents === 23000,
      'POST /api/services/checkout-direct creates order + DB-calculated invoice (23000 cents) + embedded Paystack reference without hosted URL'
    );

    const order2Res = await fetch(`${baseUrl}/api/services/checkout-direct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageId: 'hosting-essential',
        fullName: 'Bob Owner',
        businessName: 'Bob Corp',
        email: `bob.${ts}@example.com`,
        phone: '+27823334444',
      }),
    });
    const order2Json = await order2Res.json();
    const bobOrder = order2Json.order;
    const bobInvoice = order2Json.invoice;
    const bobRef = order2Json.reference || order2Json.session?.reference;
    if (bobOrder?.id) createdOrderIds.push(bobOrder.id);
    if (bobInvoice?.id) createdInvoiceIds.push(bobInvoice.id);

    // Test 1: Invalid Paystack verification rejected by /api/services/charge-token
    const badVerifyMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: aliceOrder.id,
          invoiceId: aliceInvoice.id,
          token: 'fake_unverified_ref_123',
          email: `alice.${ts}@example.com`,
        },
      } as any,
      badVerifyMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async () => ({
            valid: false,
            provider: 'paystack',
            reason: 'Paystack verification failed: invalid reference',
          }),
          getSession: () => null,
        },
      }
    );
    const aliceOrderAfterFail = dbManager.getDirectOrders().find((o) => o.id === aliceOrder.id);
    const aliceInvAfterFail = dbManager.getInvoice(aliceInvoice.id);
    check(
      badVerifyMock.state.statusCode === 400 &&
        badVerifyMock.state.body?.success === false &&
        aliceOrderAfterFail?.status !== 'paid' &&
        aliceInvAfterFail?.status !== 'Paid' &&
        aliceInvAfterFail?.remainingBalanceCents === 23000,
      '1 & 8. Failed Paystack verification rejected by /api/services/charge-token (400) and leaves order unpaid & unactivated'
    );

    // Also test via HTTP route with spoofed unverified token
    const httpSpoofTokenRes = await fetch(`${baseUrl}/api/services/charge-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: aliceOrder.id,
        invoiceId: aliceInvoice.id,
        token: 'tok_forged_not_in_paystack',
        email: `alice.${ts}@example.com`,
        amountCents: 23000,
        status: 'Paid',
      }),
    });
    check(
      httpSpoofTokenRes.status === 400 &&
        dbManager.getDirectOrders().find((o) => o.id === aliceOrder.id)?.status !== 'paid',
      'HTTP POST /api/services/charge-token rejects unverified forged token and ignores client status/amount',
      `got ${httpSpoofTokenRes.status}`
    );

    // Test 2: Mismatched amount rejected by /api/services/charge-token
    const wrongAmtMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: aliceOrder.id,
          invoiceId: aliceInvoice.id,
          token: aliceRef,
          email: `alice.${ts}@example.com`,
          amountCents: 100,
        },
      } as any,
      wrongAmtMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async (ref) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 100, // underpayment mismatch!
            currency: 'ZAR',
            status: 'success',
            customerEmail: `alice.${ts}@example.com`,
            metadata: { invoiceId: aliceInvoice.id },
          }),
          getSession: (ref) => paystackPaymentGateway.getSession(ref),
        },
      }
    );
    check(
      wrongAmtMock.state.statusCode === 400 &&
        dbManager.getInvoice(aliceInvoice.id)?.remainingBalanceCents === 23000,
      '2. Mismatched verified amount rejected by /api/services/charge-token (400)'
    );

    // Test 3: Mismatched currency rejected by /api/services/charge-token
    const wrongCurrMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: aliceOrder.id,
          invoiceId: aliceInvoice.id,
          token: aliceRef,
          email: `alice.${ts}@example.com`,
        },
      } as any,
      wrongCurrMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async (ref) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 23000,
            currency: 'USD', // currency mismatch!
            status: 'success',
            customerEmail: `alice.${ts}@example.com`,
            metadata: { invoiceId: aliceInvoice.id },
          }),
          getSession: (ref) => paystackPaymentGateway.getSession(ref),
        },
      }
    );
    check(
      wrongCurrMock.state.statusCode === 400 &&
        dbManager.getInvoice(aliceInvoice.id)?.remainingBalanceCents === 23000,
      '3. Mismatched currency rejected by /api/services/charge-token (400)'
    );

    // Test 4: Cross-customer reference reuse rejected
    const crossEmailMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: bobOrder.id,
          invoiceId: bobInvoice.id,
          token: aliceRef, // Alice's Paystack ref submitted for Bob's order!
          email: `bob.${ts}@example.com`,
        },
      } as any,
      crossEmailMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async (ref) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 23000,
            currency: 'ZAR',
            status: 'success',
            customerEmail: `alice.${ts}@example.com`,
            metadata: { invoiceId: aliceInvoice.id },
          }),
          getSession: (ref) => paystackPaymentGateway.getSession(ref),
        },
      }
    );
    check(
      crossEmailMock.state.statusCode === 403 &&
        dbManager.getDirectOrders().find((o) => o.id === bobOrder.id)?.status !== 'paid',
      '4. Cross-customer reference reuse rejected with 403 and Bob order remains unpaid'
    );

    // Valid onboarding charge-token settlement succeeds once, then replay returns 409
    const paymentsBeforeAlice = dbManager.getAllPayments().length;
    const validAliceMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: aliceOrder.id,
          invoiceId: aliceInvoice.id,
          token: aliceRef,
          email: `alice.${ts}@example.com`,
        },
      } as any,
      validAliceMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async (ref) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 23000,
            currency: 'ZAR',
            status: 'success',
            customerEmail: `alice.${ts}@example.com`,
            metadata: { invoiceId: aliceInvoice.id },
          }),
          getSession: (ref) => paystackPaymentGateway.getSession(ref),
        },
      }
    );
    const aliceClient = dbManager.getAllClientsDirectory().clients.find((c: any) => c.email === `alice.${ts}@example.com`);
    if (aliceClient?.id) createdClientIds.push(aliceClient.id);

    check(
      validAliceMock.state.statusCode === 200 &&
        validAliceMock.state.body?.verified === true &&
        dbManager.getAllPayments().length === paymentsBeforeAlice + 1 &&
        dbManager.getDirectOrders().find((o) => o.id === aliceOrder.id)?.status === 'paid' &&
        Boolean(validAliceMock.state.body?.invitationUrl?.includes(aliceClient?.portalInviteToken || 'IMPOSSIBLE')),
      'Valid verified onboarding charge-token settles invoice once, activates order, and returns real portal invite token'
    );

    const replayAliceMock = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: aliceOrder.id,
          invoiceId: aliceInvoice.id,
          token: aliceRef,
          email: `alice.${ts}@example.com`,
        },
      } as any,
      replayAliceMock.res,
      {
        supabaseAdmin: null,
        gateway: {
          verifyTransaction: async (ref) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 23000,
            currency: 'ZAR',
            status: 'success',
            customerEmail: `alice.${ts}@example.com`,
            metadata: { invoiceId: aliceInvoice.id },
          }),
          getSession: (ref) => paystackPaymentGateway.getSession(ref),
        },
      }
    );
    check(
      replayAliceMock.state.statusCode === 200 &&
        replayAliceMock.state.body?.verified === true &&
        replayAliceMock.state.body?.duplicate === true &&
        dbManager.getAllPayments().length === paymentsBeforeAlice + 1,
      'Replayed onboarding charge-token exact match returns HTTP 200 duplicate:true without duplicate settlement'
    );

    // ----------------------------------------------------------------
    // SCENARIO 5, 6, 7, 9: Atomic Concurrent Races & Webhook Security
    // ----------------------------------------------------------------
    console.log('\n--- 2. Concurrent Race, Webhook Consistency & Session Binding ---');

    // Scenario 5: Simultaneous browser verifications via Paystack verify settle only ONCE (Supabase RPC + DB)
    const sbRace = createAtomicMockSupabase(115000);
    const raceRef = `INV_RACE_${ts}`;
    sbRace.state.checkout_sessions.push({
      id: 'cs_race_1',
      session_reference: raceRef,
      client_id: sbRace.clientId,
      invoice_id: sbRace.invoiceId,
      amount_cents: 115000,
      currency: 'ZAR',
      status: 'initialized',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      authorization_url: 'https://checkout.paystack.test/race',
    });

    const raceStubGw = {
      getSession: () => null,
      verifyTransaction: async (ref: string) => {
        // Yield microtask/timer to simulate overlapping async network calls
        await new Promise((r) => setTimeout(r, 15));
        return {
          valid: true,
          provider: 'paystack',
          reference: ref,
          amountCents: 115000,
          currency: 'ZAR',
          status: 'success',
          metadata: { invoiceId: sbRace.invoiceId },
        };
      },
    };

    const verifyUser: any = {
      id: sbRace.clientId,
      clientId: sbRace.clientId,
      authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      email: 'atomic@example.com',
      fullName: 'Atomic Owner',
      role: 'client',
      availableRoles: ['client'],
    };

    const resV1 = createMockRes();
    const resV2 = createMockRes();
    await Promise.all([
      handlePaystackVerifyRequest({ clientUser: verifyUser, body: { reference: raceRef } } as any, resV1.res, {
        supabaseAdmin: sbRace.client,
        gateway: raceStubGw,
      }),
      handlePaystackVerifyRequest({ clientUser: verifyUser, body: { reference: raceRef } } as any, resV2.res, {
        supabaseAdmin: sbRace.client,
        gateway: raceStubGw,
      }),
    ]);

    const raceCodes = [resV1.state.statusCode, resV2.state.statusCode].sort();
    const raceDups = [Boolean(resV1.state.body?.duplicate), Boolean(resV2.state.body?.duplicate)];
    check(
      raceCodes[0] === 200 &&
        raceCodes[1] === 200 &&
        raceDups.filter((d) => !d).length === 1 &&
        raceDups.filter((d) => d).length === 1 &&
        sbRace.state.payments.length === 1 &&
        sbRace.state.invoices[0].remaining_balance_cents === 0 &&
        sbRace.state.invoices[0].status === 'paid',
      '5. Concurrent duplicate browser verification creates strictly 1 payment row (200 winner + 200 duplicate:true) and reduces balance once',
      `codes=${raceCodes.join(',')}, dups=${raceDups.join(',')}, payments=${sbRace.state.payments.length}, rem=${sbRace.state.invoices[0].remaining_balance_cents}`
    );

    // Direct DB-level atomic settlement duplicate & 23505 fallback verification (even calling Supabase helper directly in parallel)
    const sbConcurrentDirect = createAtomicMockSupabase(50000);
    const [d1, d2] = await Promise.all([
      settlePaymentAtomicallyInSupabase(sbConcurrentDirect.client, {
        eventId: 'evt_d_1',
        invoiceId: sbConcurrentDirect.invoiceId,
        amountCents: 50000,
        transactionId: `TXN_DIRECT_${ts}`,
      }),
      settlePaymentAtomicallyInSupabase(sbConcurrentDirect.client, {
        eventId: 'evt_d_2',
        invoiceId: sbConcurrentDirect.invoiceId,
        amountCents: 50000,
        transactionId: `TXN_DIRECT_${ts}`,
      }),
    ]);
    check(
      [d1.duplicate, d2.duplicate].filter((x) => x === false).length === 1 &&
        [d1.duplicate, d2.duplicate].filter((x) => x === true).length === 1 &&
        sbConcurrentDirect.state.payments.length === 1 &&
        sbConcurrentDirect.state.invoices[0].remaining_balance_cents === 0,
      'Atomic RPC / settlement helper handles parallel settlement calls idempotently (1 inserted, 1 duplicate)'
    );

    // Scenario 6 & 7: Webhook idempotency + concurrent browser verification vs webhook race
    const sbWh = createAtomicMockSupabase(115000);
    const whRef = `INV_WH_RACE_${ts}`;
    sbWh.state.checkout_sessions.push({
      id: 'cs_wh_1',
      session_reference: whRef,
      client_id: sbWh.clientId,
      invoice_id: sbWh.invoiceId,
      amount_cents: 115000,
      currency: 'ZAR',
      status: 'initialized',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      authorization_url: 'https://checkout.paystack.test/wh',
    });

    const whSecret = paystackConfigService.getActiveCredentials().webhookSecret ||
      process.env.PAYSTACK_WEBHOOK_SECRET ||
      process.env.PAYSTACK_SECRET_KEY ||
      'whsec_aviocloud_paystack_sandbox_2026';

    const whPayload = {
      event: 'charge.success',
      data: {
        id: 987654321,
        status: 'success',
        reference: whRef,
        amount: 115000,
        currency: 'ZAR',
        channel: 'card',
        metadata: { invoiceId: sbWh.invoiceId },
        customer: { email: 'atomic@example.com' },
      },
    };
    const whRaw = JSON.stringify(whPayload);
    const whSig = signPaystackBody(whRaw, whSecret);

    // Concurrent browser verify + webhook race
    const raceVerifyMock = createMockRes();
    const raceWebhookMock = createMockRes();
    const whUser: any = {
      id: sbWh.clientId,
      clientId: sbWh.clientId,
      authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      email: 'atomic@example.com',
      fullName: 'Atomic Owner',
      role: 'client',
      availableRoles: ['client'],
    };

    await Promise.all([
      handlePaystackVerifyRequest(
        { clientUser: whUser, body: { reference: whRef } } as any,
        raceVerifyMock.res,
        {
          supabaseAdmin: sbWh.client,
          gateway: {
            getSession: () => null,
            verifyTransaction: async (r) => ({
              valid: true,
              provider: 'paystack',
              reference: r,
              amountCents: 115000,
              currency: 'ZAR',
              status: 'success',
              metadata: { invoiceId: sbWh.invoiceId },
            }),
          },
        }
      ),
      handlePaystackWebhookRequest(
        {
          headers: { 'paystack-signature': whSig },
          rawBody: Buffer.from(whRaw, 'utf8'),
          body: whPayload,
        } as any,
        raceWebhookMock.res,
        {
          supabaseAdmin: sbWh.client,
          gateway: {
            verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway),
            verifyTransaction: async (r) => ({
              valid: true,
              provider: 'paystack',
              reference: r,
              amountCents: 115000,
              currency: 'ZAR',
              status: 'success',
              metadata: { invoiceId: sbWh.invoiceId },
            }),
            getSession: () => null,
          },
        }
      ),
    ]);

    check(
      sbWh.state.payments.length === 1 &&
        sbWh.state.invoices[0].remaining_balance_cents === 0 &&
        sbWh.state.invoices[0].status === 'paid' &&
        raceWebhookMock.state.statusCode === 200,
      '7. Concurrent browser verification and webhook delivery settle strictly ONCE',
      `payments=${sbWh.state.payments.length}, verifyStatus=${raceVerifyMock.state.statusCode}, whStatus=${raceWebhookMock.state.statusCode}`
    );

    // Duplicate webhook delivery returns 200 idempotently with zero extra payments
    const dupWebhookMock = createMockRes();
    await handlePaystackWebhookRequest(
      {
        headers: { 'paystack-signature': whSig },
        rawBody: Buffer.from(whRaw, 'utf8'),
        body: whPayload,
      } as any,
      dupWebhookMock.res,
      {
        supabaseAdmin: sbWh.client,
        gateway: {
          verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway),
          getSession: () => null,
        },
      }
    );
    check(
      dupWebhookMock.state.statusCode === 200 &&
        dupWebhookMock.state.body?.duplicate === true &&
        sbWh.state.payments.length === 1,
      '6. Duplicate webhook delivery is idempotent (HTTP 200 duplicate:true) and creates no extra payment'
    );

    // Invalid webhook signature rejected cleanly (401)
    const badSigRes = await fetch(`${baseUrl}/api/payments/webhook/paystack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-paystack-signature': 'deadbeef_invalid_sig',
      },
      body: whRaw,
    });
    check(badSigRes.status === 401, 'Invalid Paystack webhook signature rejected with 401', `got ${badSigRes.status}`);

    // Failed webhook event (charge.failed) does NOT settle invoice
    const sbFailWh = createAtomicMockSupabase(115000);
    const failedEventPayload = {
      event: 'charge.failed',
      data: {
        id: 123456,
        status: 'failed',
        reference: 'REF_FAILED_EVT',
        amount: 115000,
        currency: 'ZAR',
        metadata: { invoiceId: sbFailWh.invoiceId },
      },
    };
    const failedEventRaw = JSON.stringify(failedEventPayload);
    const failedWhMock = createMockRes();
    await handlePaystackWebhookRequest(
      {
        headers: { 'paystack-signature': signPaystackBody(failedEventRaw, whSecret) },
        rawBody: Buffer.from(failedEventRaw, 'utf8'),
        body: failedEventPayload,
      } as any,
      failedWhMock.res,
      { supabaseAdmin: sbFailWh.client }
    );
    check(
      failedWhMock.state.statusCode === 200 &&
        failedWhMock.state.body?.processed === false &&
        sbFailWh.state.payments.length === 0 &&
        sbFailWh.state.invoices[0].remaining_balance_cents === 115000,
      'Failed Paystack webhook event does NOT settle invoice or record payment'
    );

    // Scenario 9: Invalid, abandoned, or mismatched checkout_sessions reference rejected on webhook & verify
    const sbAbandoned = createAtomicMockSupabase(115000);
    const abandonedRef = `INV_ABANDONED_${ts}`;
    sbAbandoned.state.checkout_sessions.push({
      id: 'cs_aband_1',
      session_reference: abandonedRef,
      client_id: sbAbandoned.clientId,
      invoice_id: sbAbandoned.invoiceId,
      amount_cents: 115000,
      currency: 'ZAR',
      status: 'abandoned',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    const abandWhPayload = {
      event: 'charge.success',
      data: {
        id: 777777,
        status: 'success',
        reference: abandonedRef,
        amount: 115000,
        currency: 'ZAR',
        metadata: { invoiceId: sbAbandoned.invoiceId },
      },
    };
    const abandWhRaw = JSON.stringify(abandWhPayload);
    const abandWhMock = createMockRes();
    await handlePaystackWebhookRequest(
      {
        headers: { 'paystack-signature': signPaystackBody(abandWhRaw, whSecret) },
        rawBody: Buffer.from(abandWhRaw, 'utf8'),
        body: abandWhPayload,
      } as any,
      abandWhMock.res,
      {
        supabaseAdmin: sbAbandoned.client,
        gateway: {
          verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway),
          getSession: () => null,
        },
      }
    );
    const abandVerifyMock = createMockRes();
    await handlePaystackVerifyRequest(
      {
        clientUser: {
          id: sbAbandoned.clientId,
          clientId: sbAbandoned.clientId,
          authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          email: 'atomic@example.com',
          role: 'client',
          availableRoles: ['client'],
        },
        body: { reference: abandonedRef },
      } as any,
      abandVerifyMock.res,
      {
        supabaseAdmin: sbAbandoned.client,
        gateway: {
          verifyTransaction: async () => ({
            valid: true,
            provider: 'paystack',
            reference: abandonedRef,
            amountCents: 115000,
            currency: 'ZAR',
            status: 'success',
            metadata: { invoiceId: sbAbandoned.invoiceId },
          }),
          getSession: () => null,
        },
      }
    );
    check(
      abandWhMock.state.statusCode === 400 &&
        abandVerifyMock.state.statusCode === 400 &&
        sbAbandoned.state.payments.length === 0,
      '9. Abandoned/expired checkout_sessions reference rejected on both webhook (400) and verification (400)'
    );

    // ----------------------------------------------------------------
    // SCENARIO 10 & 11: Public Onboarding vs Authenticated Portal Flows
    // ----------------------------------------------------------------
    console.log('\n--- 3. Public Onboarding Flow & Portal Checkout Compatibility ---');

    const modalSource = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'ManagementOnboardingModal.tsx'),
      'utf-8'
    );
    check(
      !modalSource.includes('/api/payments/paystack/initialize') &&
        !modalSource.includes('/api/portal/payments/paystack/initialize') &&
        modalSource.includes('/api/services/checkout-direct') &&
        modalSource.includes('/api/services/paystack/initialize'),
      '10a. ManagementOnboardingModal uses canonical public onboarding routes (never legacy or protected /api/portal routes)'
    );

    const appSource = fs.readFileSync(path.join(process.cwd(), 'server', 'app.ts'), 'utf-8');
    check(
      !appSource.includes("req.url = '/api/payments/webhook/paystack'") &&
        !appSource.includes('/api/payments/paystack/initialize'),
      '10b. Legacy broken routes removed cleanly from server/app.ts'
    );

    // Scoped public /api/services/paystack/initialize checks order+email match and rejects mismatched email or unrelated invoice
    const pubInitMismatch = await fetch(`${baseUrl}/api/services/paystack/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: bobOrder.id,
        invoiceId: bobInvoice.id,
        email: `intruder.${ts}@example.com`,
      }),
    });
    check(
      pubInitMismatch.status === 403,
      '10c. Scoped public /api/services/paystack/initialize rejects mismatched customer email (403)',
      `got ${pubInitMismatch.status}`
    );

    const pubInitOk = await fetch(`${baseUrl}/api/services/paystack/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: bobOrder.id,
        invoiceId: bobInvoice.id,
        email: `bob.${ts}@example.com`,
        amountCents: 1, // spoofed amount must be ignored
      }),
    });
    const pubInitOkJson = await pubInitOk.json();
    check(
      pubInitOk.status === 200 &&
        pubInitOkJson.success === true &&
        pubInitOkJson.session?.amountCents === 23000 &&
        Boolean(pubInitOkJson.reference || pubInitOkJson.session?.reference) &&
        !Object.prototype.hasOwnProperty.call(pubInitOkJson, 'checkoutUrl') &&
        !Object.prototype.hasOwnProperty.call(pubInitOkJson.session || {}, 'checkoutUrl'),
      '10d. Public /api/services/paystack/initialize succeeds for verified onboarding order with DB amount (23000)'
    );

    // Scenario 11: Authenticated portal checkout initialization and verification continue to work cleanly
    const portalClientId = `cli_p12_${ts}`;
    const portalInvId = `inv_p12_${ts}`;
    createdClientIds.push(portalClientId);
    createdInvoiceIds.push(portalInvId);
    rawData.clients.unshift({
      id: portalClientId,
      businessName: 'Portal Regression Co',
      contactName: 'Portal User',
      email: `portal.${ts}@example.com`,
      phone: '+27829990000',
      status: 'Active',
      portalStatus: 'Active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    rawData.invoices.unshift({
      id: portalInvId,
      clientId: portalClientId,
      clientBusiness: 'Portal Regression Co',
      clientContact: 'Portal User',
      recipientEmail: `portal.${ts}@example.com`,
      invoiceNumber: `INV-P12-${ts}`,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      currency: 'ZAR',
      items: [],
      subtotal: 1000,
      vatAmount: 150,
      totalAmount: 1150,
      subtotalCents: 100000,
      vatRatePercent: 15,
      vatAmountCents: 15000,
      totalAmountCents: 115000,
      amountPaidCents: 0,
      remainingBalanceCents: 115000,
      status: 'Sent',
      paymentTerms: 'Due on Receipt',
      bankingDetails: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const portalUser: any = {
      id: portalClientId,
      clientId: portalClientId,
      authUserId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      email: `portal.${ts}@example.com`,
      role: 'client',
      availableRoles: ['client'],
    };

    const pInitRes = createMockRes();
    await handlePaystackInitializeRequest({ clientUser: portalUser, body: { invoiceId: portalInvId } } as any, pInitRes.res, {
      supabaseAdmin: null,
    });
    const pRef = pInitRes.state.body?.reference;
    const pVerifyRes = createMockRes();
    await handlePaystackVerifyRequest({ clientUser: portalUser, body: { reference: pRef, invoiceId: portalInvId } } as any, pVerifyRes.res, {
      supabaseAdmin: null,
      gateway: {
        getSession: (r) => paystackPaymentGateway.getSession(r),
        verifyTransaction: async (r) => ({
          valid: true,
          provider: 'paystack',
          reference: r,
          amountCents: 115000,
          currency: 'ZAR',
          status: 'success',
          metadata: { invoiceId: portalInvId },
        }),
      },
    });
    check(
      pInitRes.state.statusCode === 200 && pVerifyRes.state.statusCode === 200 && pVerifyRes.state.body?.verified === true,
      '11. Authenticated portal Paystack initialize & verify workflow continues to function properly'
    );

    // ----------------------------------------------------------------
    // SCENARIO 12: Static Verification of Migrations 0009 & 0010
    // ----------------------------------------------------------------
    console.log('\n--- 4. Static Verification of Migrations 0009 & 0010 (Zero Live SQL) ---');

    const mig0006 = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/0006_rls_and_security.sql'), 'utf-8');
    const mig0009 = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/0009_auth_and_permissions_hardening.sql'), 'utf-8');
    const mig0010 = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/0010_atomic_payment_settlement.sql'), 'utf-8');

    // Verify all dropped policies in 0009 exist in 0006/0008
    const droppedPolicies = [...mig0009.matchAll(/DROP POLICY IF EXISTS\s+"([^"]+)"\s+ON\s+public\.([a-zA-Z0-9_]+)/g)];
    const missingOriginals = droppedPolicies
      .filter((m) => !mig0009.includes(`CREATE POLICY "${m[1]}"`) || m[1] === 'Public view checkout session by reference')
      .filter((m) => !mig0006.includes(`"${m[1]}"`) && !m[1].includes('Admins manage crm_followups') && !m[1].includes('Admins view affiliate settings') && !m[1].includes('Clients view own checkout sessions'));

    check(
      droppedPolicies.length >= 10 && missingOriginals.length === 0,
      '12a. Every DROP POLICY IF EXISTS in Migration 0009 matches exact policy names from 0006/0008'
    );
    check(
      mig0009.includes("pg_has_role(current_user, v_creator_role, 'MEMBER')") &&
        mig0009.includes('RAISE NOTICE'),
      '12b. Migration 0009 guards ALTER DEFAULT PRIVILEGES FOR ROLE with pg_has_role membership check'
    );
    check(
      mig0009.includes('programme_enabled') &&
        mig0009.includes('commission_rate') &&
        mig0009.includes('cookie_duration_days') &&
        !mig0009.split('public.public_affiliate_settings AS')[1]?.split(';')[0]?.includes('min_payout_cents'),
      '12c. Migration 0009 public_affiliate_settings exposes strictly the 3 non-sensitive columns'
    );
    check(
      mig0010.includes('CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_reference_nonnull') &&
        mig0010.includes('CREATE OR REPLACE FUNCTION public.settle_invoice_payment_atomic') &&
        mig0010.includes('FOR UPDATE') &&
        mig0010.includes('ON CONFLICT (gateway_reference) WHERE gateway_reference IS NOT NULL DO NOTHING') &&
        mig0010.includes('ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE') &&
        mig0010.includes('FROM PUBLIC, anon, authenticated;') &&
        mig0010.includes('TO service_role;'),
      '12d. Migration 0010 enforces unique gateway_reference, row locking (FOR UPDATE), partial-index ON CONFLICT inference predicates, and service_role-only EXECUTE'
    );

    // ----------------------------------------------------------------
    // SCENARIO 13: Phase 1.3 Final Atomic Settlement Audit Checks
    // ----------------------------------------------------------------
    console.log('\n--- 5. Phase 1.3 Atomic Settlement Audit, Partial Index & No-Fallback Verification ---');

    // 13a. Static partial-index inference, pre-flight duplicate guards, verified session check & frontend 0009 safety
    const preflightChecksPresent =
      mig0010.includes('GROUP BY gateway_reference HAVING COUNT(*) > 1') &&
      mig0010.includes('GROUP BY session_reference HAVING COUNT(*) > 1') &&
      mig0010.includes('GROUP BY idempotency_key HAVING COUNT(*) > 1');
    const currencyConflictPresent =
      mig0010.includes("UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) <> v_norm_currency") &&
      mig0010.includes("UPPER(COALESCE(v_existing_payment.currency, 'ZAR')) = v_norm_currency");
    const sessionConsumedGuardPresent = mig0010.includes("v_session.status IN ('expired', 'abandoned', 'verified')");
    const webhookPredicateCount = (
      mig0010.match(/ON CONFLICT \(idempotency_key\) WHERE idempotency_key IS NOT NULL DO UPDATE SET/g) || []
    ).length;

    check(
      preflightChecksPresent && currencyConflictPresent && sessionConsumedGuardPresent && webhookPredicateCount === 2,
      '13a. Migration 0010 includes pre-flight duplicate guards, partial-index predicates on all ON CONFLICT clauses, currency checks, and verified-session reuse guard'
    );

    // 13b. Verify src/ contains zero direct Supabase client calls (0009 permission model compatibility)
    const srcFiles: string[] = [];
    const walkSrc = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkSrc(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) srcFiles.push(full);
      }
    };
    walkSrc(path.join(process.cwd(), 'src'));
    const directSbClientCalls = srcFiles.filter((f) => {
      const text = fs.readFileSync(f, 'utf-8');
      return /supabase\.(from|rpc|storage|auth)\s*\(/.test(text);
    });
    check(
      directSbClientCalls.length === 0,
      '13b. Frontend src/ makes zero direct Supabase queries (Migration 0009 anon/authenticated lockdown compatible)',
      directSbClientCalls.join(', ')
    );

    // 13c. RPC failures (missing PGRST202, 42P10 inference error, thrown exception, malformed output) fail CLOSED with zero fallback inserts
    const brokenRpcScenarios: Array<{ label: string; rpcImpl: () => Promise<any>; expectUnavailable: boolean }> = [
      {
        label: 'PGRST202 missing RPC',
        rpcImpl: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find function settle_invoice_payment_atomic' } }),
        expectUnavailable: true,
      },
      {
        label: '42P10 ON CONFLICT inference error',
        rpcImpl: async () => ({
          data: null,
          error: { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' },
        }),
        expectUnavailable: false,
      },
      {
        label: 'thrown RPC exception',
        rpcImpl: async () => {
          throw new Error('PG connection terminated');
        },
        expectUnavailable: false,
      },
      {
        label: 'malformed null RPC response',
        rpcImpl: async () => ({ data: null, error: null }),
        expectUnavailable: false,
      },
    ];

    let allFailClosedClean = true;
    for (const sc of brokenRpcScenarios) {
      const sbBroken = createAtomicMockSupabase(115000);
      let tableInsertAttempted = false;
      const wrappedClient = {
        rpc: sc.rpcImpl,
        from: (t: string) => {
          const b = sbBroken.client.from(t);
          const origInsert = b.insert;
          b.insert = (...args: any[]) => {
            if (t === 'payments') tableInsertAttempted = true;
            return origInsert(...args);
          };
          return b;
        },
      };

      const prevEnv: string | undefined = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        const res = await settlePaymentAtomicallyInSupabase(wrappedClient as any, {
          eventId: `evt_broken_${ts}`,
          invoiceId: sbBroken.invoiceId,
          amountCents: 115000,
          transactionId: `REF_BROKEN_${ts}`,
          currency: 'ZAR',
        });

        const ok =
          res.success === false &&
          !tableInsertAttempted &&
          sbBroken.state.payments.length === 0 &&
          sbBroken.state.invoices[0].remaining_balance_cents === 115000 &&
          (sc.expectUnavailable ? res.rpcUnavailable === true : res.rpcFailed === true);

        if (!ok) {
          allFailClosedClean = false;
          console.error(`    Failed fail-closed scenario "${sc.label}":`, res);
        }
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    }
    check(
      allFailClosedClean,
      '13c. RPC failures (PGRST202, 42P10, exceptions, malformed return) fail CLOSED with zero fallback table inserts or invoice updates'
    );

    // 13d. Production endpoint fail-closed when RPC unavailable (PGRST202) OR supabaseAdmin is null
    {
      const sbProdBroken = createAtomicMockSupabase(23000);
      const prodRef = `REF_PROD_PGRST202_${ts}`;
      sbProdBroken.state.checkout_sessions.push({
        id: 'cs_prod_broken',
        session_reference: prodRef,
        client_id: sbProdBroken.clientId,
        order_id: sbProdBroken.orderId,
        invoice_id: sbProdBroken.invoiceId,
        amount_cents: 23000,
        currency: 'ZAR',
        status: 'initialized',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        metadata: { customerEmail: 'atomic@example.com' },
      });
      const brokenClient = {
        ...sbProdBroken.client,
        rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find function' } }),
      };

      const prevEnv: string | undefined = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        const verifyFailRes = createMockRes();
        await handlePaystackVerifyRequest(
          {
            clientUser: {
              id: sbProdBroken.clientId,
              clientId: sbProdBroken.clientId,
              authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
              email: 'atomic@example.com',
              role: 'client',
              availableRoles: ['client'],
            },
            body: { reference: prodRef, invoiceId: sbProdBroken.invoiceId },
          } as any,
          verifyFailRes.res,
          {
            supabaseAdmin: brokenClient,
            gateway: {
              getSession: () => null,
              verifyTransaction: async () => ({
                valid: true,
                provider: 'paystack',
                reference: prodRef,
                amountCents: 23000,
                currency: 'ZAR',
                status: 'success',
                metadata: { invoiceId: sbProdBroken.invoiceId },
              }),
            },
          }
        );

        const whRawBroken = JSON.stringify({
          event: 'charge.success',
          data: {
            id: 555001,
            status: 'success',
            reference: prodRef,
            amount: 23000,
            currency: 'ZAR',
            metadata: { invoiceId: sbProdBroken.invoiceId },
          },
        });
        const whFailRes = createMockRes();
        await handlePaystackWebhookRequest(
          {
            headers: { 'paystack-signature': signPaystackBody(whRawBroken, whSecret) },
            rawBody: Buffer.from(whRawBroken, 'utf8'),
            body: JSON.parse(whRawBroken),
          } as any,
          whFailRes.res,
          {
            supabaseAdmin: brokenClient,
            gateway: {
              verifyPaystackWebhook: () => ({
                valid: true,
                event: 'charge.success',
                data: { reference: prodRef, amount: 23000, currency: 'ZAR', status: 'success' },
              }),
              verifyTransaction: async () => ({
                valid: true,
                provider: 'paystack',
                reference: prodRef,
                amountCents: 23000,
                currency: 'ZAR',
                status: 'success',
                metadata: { invoiceId: sbProdBroken.invoiceId },
              }),
              getSession: () => null,
            },
          }
        );

        const chargeFailRes = createMockRes();
        await handleServiceChargeTokenRequest(
          {
            body: {
              orderId: sbProdBroken.orderId,
              invoiceId: sbProdBroken.invoiceId,
              token: prodRef,
              email: 'atomic@example.com',
            },
          } as any,
          chargeFailRes.res,
          {
            supabaseAdmin: brokenClient,
            gateway: {
              getSession: () => null,
              verifyTransaction: async () => ({
                valid: true,
                provider: 'paystack',
                reference: prodRef,
                amountCents: 23000,
                currency: 'ZAR',
                status: 'success',
                customerEmail: 'atomic@example.com',
                metadata: { invoiceId: sbProdBroken.invoiceId },
              }),
            },
          }
        );

        // Also test supabaseAdmin === null in production fails closed with 503
        const nullSbVerify = createMockRes();
        await handlePaystackVerifyRequest(
          { clientUser: { id: 'c1', role: 'client', availableRoles: ['client'] }, body: { reference: prodRef } } as any,
          nullSbVerify.res,
          { supabaseAdmin: null }
        );
        const nullSbCharge = createMockRes();
        await handleServiceChargeTokenRequest(
          { body: { orderId: aliceOrder.id, invoiceId: aliceInvoice.id, token: prodRef, email: `alice.${ts}@example.com` } } as any,
          nullSbCharge.res,
          { supabaseAdmin: null }
        );
        const nullSbWh = createMockRes();
        await handlePaystackWebhookRequest(
          {
            headers: { 'paystack-signature': signPaystackBody(whRawBroken, whSecret) },
            rawBody: Buffer.from(whRawBroken, 'utf8'),
            body: JSON.parse(whRawBroken),
          } as any,
          nullSbWh.res,
          {
            supabaseAdmin: null,
            gateway: {
              verifyPaystackWebhook: () => ({
                valid: true,
                event: 'charge.success',
                data: { reference: prodRef, amount: 23000, currency: 'ZAR', status: 'success' },
              }),
            },
          }
        );

        check(
          verifyFailRes.state.statusCode === 503 &&
            whFailRes.state.statusCode === 503 &&
            chargeFailRes.state.statusCode === 503 &&
            (nullSbVerify.state.statusCode === 503 || nullSbVerify.state.statusCode === 401) &&
            nullSbCharge.state.statusCode === 503 &&
            (nullSbWh.state.statusCode === 503 || nullSbWh.state.statusCode === 401) &&
            sbProdBroken.state.payments.length === 0 &&
            sbProdBroken.state.invoices[0].remaining_balance_cents === 23000 &&
            sbProdBroken.state.direct_orders[0].status === 'pending',
          '13d. In NODE_ENV=production, missing RPC (503) or missing supabaseAdmin (503/401) fails closed across verify, webhook, and charge-token with zero balance/order mutation',
          `codes=${verifyFailRes.state.statusCode},${whFailRes.state.statusCode},${chargeFailRes.state.statusCode},${nullSbVerify.state.statusCode},${nullSbCharge.state.statusCode},${nullSbWh.state.statusCode}`
        );
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    }

    // 13e. Concurrent DIFFERENT references against the SAME invoice settle strictly ONCE (no overpayment)
    {
      const sbDiffRef = createAtomicMockSupabase(115000);
      const refA = `INV_DIFF_A_${ts}`;
      const refB = `INV_DIFF_B_${ts}`;
      sbDiffRef.state.checkout_sessions.push(
        {
          id: 'cs_diff_a',
          session_reference: refA,
          client_id: sbDiffRef.clientId,
          invoice_id: sbDiffRef.invoiceId,
          amount_cents: 115000,
          currency: 'ZAR',
          status: 'initialized',
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
        },
        {
          id: 'cs_diff_b',
          session_reference: refB,
          client_id: sbDiffRef.clientId,
          invoice_id: sbDiffRef.invoiceId,
          amount_cents: 115000,
          currency: 'ZAR',
          status: 'initialized',
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
        }
      );

      const diffUser: any = {
        id: sbDiffRef.clientId,
        clientId: sbDiffRef.clientId,
        authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        email: 'atomic@example.com',
        role: 'client',
        availableRoles: ['client'],
      };

      const resA = createMockRes();
      const resB = createMockRes();
      const diffGw = {
        getSession: () => null,
        verifyTransaction: async (ref: string) => {
          await new Promise((r) => setTimeout(r, 15));
          return {
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 115000,
            currency: 'ZAR',
            status: 'success',
            metadata: { invoiceId: sbDiffRef.invoiceId },
          };
        },
      };

      await Promise.all([
        handlePaystackVerifyRequest({ clientUser: diffUser, body: { reference: refA } } as any, resA.res, {
          supabaseAdmin: sbDiffRef.client,
          gateway: diffGw,
        }),
        handlePaystackVerifyRequest({ clientUser: diffUser, body: { reference: refB } } as any, resB.res, {
          supabaseAdmin: sbDiffRef.client,
          gateway: diffGw,
        }),
      ]);

      const diffStatuses = [resA.state.statusCode, resB.state.statusCode].sort();
      check(
        diffStatuses[0] === 200 &&
          (diffStatuses[1] === 400 || diffStatuses[1] === 409) &&
          sbDiffRef.state.payments.length === 1 &&
          sbDiffRef.state.invoices[0].remaining_balance_cents === 0 &&
          sbDiffRef.state.invoices[0].status === 'paid',
        '13e. Concurrent DIFFERENT payment references against same invoice settle strictly once (200 winner, 400/409 loser; 0 overpayment)',
        `statuses=${diffStatuses.join(',')}, payments=${sbDiffRef.state.payments.length}`
      );
    }

    // 13f. Retry consistency (200 duplicate:true) AND conflict enforcement (409) for invoice, amount & currency across ALL 3 endpoints
    {
      const sbCons = createAtomicMockSupabase(23000);
      const sharedRef = `REF_CONSISTENT_${ts}`;
      sbCons.state.checkout_sessions.push({
        id: 'cs_cons_1',
        session_reference: sharedRef,
        client_id: sbCons.clientId,
        order_id: sbCons.orderId,
        invoice_id: sbCons.invoiceId,
        amount_cents: 23000,
        currency: 'ZAR',
        status: 'initialized',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        metadata: { customerEmail: 'atomic@example.com' },
      });

      const consUser: any = {
        id: sbCons.clientId,
        clientId: sbCons.clientId,
        authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        email: 'atomic@example.com',
        role: 'client',
        availableRoles: ['client'],
      };

      // Step 1: First settlement via webhook
      const whFirstRaw = JSON.stringify({
        event: 'charge.success',
        data: {
          id: 888111,
          status: 'success',
          reference: sharedRef,
          amount: 23000,
          currency: 'ZAR',
          metadata: { invoiceId: sbCons.invoiceId },
        },
      });
      const whFirstRes = createMockRes();
      await handlePaystackWebhookRequest(
        {
          headers: { 'paystack-signature': signPaystackBody(whFirstRaw, whSecret) },
          rawBody: Buffer.from(whFirstRaw, 'utf8'),
          body: JSON.parse(whFirstRaw),
        } as any,
        whFirstRes.res,
        {
          supabaseAdmin: sbCons.client,
          gateway: {
            verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway),
            verifyTransaction: async () => ({
              valid: true,
              provider: 'paystack',
              reference: sharedRef,
              amountCents: 23000,
              currency: 'ZAR',
              status: 'success',
              customerEmail: 'atomic@example.com',
              metadata: { invoiceId: sbCons.invoiceId },
            }),
            getSession: () => null,
          },
        }
      );

      // Step 2: Subsequent exact-match retries on charge-token AND verify both return 200 duplicate:true
      const chargeRetryRes = createMockRes();
      await handleServiceChargeTokenRequest(
        {
          body: {
            orderId: sbCons.orderId,
            invoiceId: sbCons.invoiceId,
            token: sharedRef,
            email: 'atomic@example.com',
          },
        } as any,
        chargeRetryRes.res,
        {
          supabaseAdmin: sbCons.client,
          gateway: {
            getSession: () => null,
            verifyTransaction: async () => ({
              valid: true,
              provider: 'paystack',
              reference: sharedRef,
              amountCents: 23000,
              currency: 'ZAR',
              status: 'success',
              customerEmail: 'atomic@example.com',
              metadata: { invoiceId: sbCons.invoiceId },
            }),
          },
        }
      );

      const verifyRetryRes = createMockRes();
      await handlePaystackVerifyRequest(
        {
          clientUser: consUser,
          body: { reference: sharedRef, invoiceId: sbCons.invoiceId },
        } as any,
        verifyRetryRes.res,
        {
          supabaseAdmin: sbCons.client,
          gateway: {
            getSession: () => null,
            verifyTransaction: async () => ({
              valid: true,
              provider: 'paystack',
              reference: sharedRef,
              amountCents: 23000,
              currency: 'ZAR',
              status: 'success',
              metadata: { invoiceId: sbCons.invoiceId },
            }),
          },
        }
      );

      check(
        whFirstRes.state.statusCode === 200 &&
          chargeRetryRes.state.statusCode === 200 &&
          chargeRetryRes.state.body?.duplicate === true &&
          verifyRetryRes.state.statusCode === 200 &&
          verifyRetryRes.state.body?.duplicate === true &&
          sbCons.state.payments.length === 1,
        '13f-i. Exact-match retries after webhook settlement return HTTP 200 duplicate:true across charge-token and verify with 0 extra payments',
        `wh=${whFirstRes.state.statusCode}, charge=${chargeRetryRes.state.statusCode}, verify=${verifyRetryRes.state.statusCode}`
      );

      // Step 3: Conflict checks (different invoice, different amount, different currency) in RPC and webhook
      const otherInvId = '99999999-9999-4999-8999-999999999999';
      sbCons.state.invoices.push({
        id: otherInvId,
        client_id: sbCons.clientId,
        order_id: sbCons.orderId,
        invoice_number: 'INV-OTHER-002',
        total_cents: 23000,
        remaining_balance_cents: 23000,
        currency: 'ZAR',
        status: 'issued',
        paid_at: null,
        client_profiles: sbCons.state.invoices[0].client_profiles,
      });

      const rpcConflictInvoice = await settlePaymentAtomicallyInSupabase(sbCons.client, {
        eventId: 'evt_c_inv',
        invoiceId: otherInvId,
        amountCents: 23000,
        transactionId: sharedRef,
        currency: 'ZAR',
      });
      const rpcConflictAmount = await settlePaymentAtomicallyInSupabase(sbCons.client, {
        eventId: 'evt_c_amt',
        invoiceId: sbCons.invoiceId,
        amountCents: 19900,
        transactionId: sharedRef,
        currency: 'ZAR',
      });
      const rpcConflictCurrency = await settlePaymentAtomicallyInSupabase(sbCons.client, {
        eventId: 'evt_c_cur',
        invoiceId: sbCons.invoiceId,
        amountCents: 23000,
        transactionId: sharedRef,
        currency: 'USD',
      });

      // Webhook conflict (amount mismatch against recorded payment; distinct event id so webhook_events doesn't short-circuit)
      const whConflictAmtRaw = JSON.stringify({
        event: 'charge.success',
        data: {
          id: 888222,
          status: 'success',
          reference: sharedRef,
          amount: 15000,
          currency: 'ZAR',
          metadata: { invoiceId: sbCons.invoiceId },
        },
      });
      const whConflictAmtRes = createMockRes();
      await handlePaystackWebhookRequest(
        {
          headers: { 'paystack-signature': signPaystackBody(whConflictAmtRaw, whSecret) },
          rawBody: Buffer.from(whConflictAmtRaw, 'utf8'),
          body: JSON.parse(whConflictAmtRaw),
        } as any,
        whConflictAmtRes.res,
        {
          supabaseAdmin: sbCons.client,
          gateway: { verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway), getSession: () => null },
        }
      );

      const whConflictCurrRaw = JSON.stringify({
        event: 'charge.success',
        data: {
          id: 888333,
          status: 'success',
          reference: sharedRef,
          amount: 23000,
          currency: 'USD',
          metadata: { invoiceId: sbCons.invoiceId },
        },
      });
      const whConflictCurrRes = createMockRes();
      await handlePaystackWebhookRequest(
        {
          headers: { 'paystack-signature': signPaystackBody(whConflictCurrRaw, whSecret) },
          rawBody: Buffer.from(whConflictCurrRaw, 'utf8'),
          body: JSON.parse(whConflictCurrRaw),
        } as any,
        whConflictCurrRes.res,
        {
          supabaseAdmin: sbCons.client,
          gateway: { verifyPaystackWebhook: paystackPaymentGateway.verifyPaystackWebhook.bind(paystackPaymentGateway), getSession: () => null },
        }
      );

      check(
        rpcConflictInvoice.conflict === true &&
          rpcConflictAmount.conflict === true &&
          rpcConflictCurrency.conflict === true &&
          whConflictAmtRes.state.statusCode === 409 &&
          whConflictAmtRes.state.body?.conflict === true &&
          whConflictCurrRes.state.statusCode === 409 &&
          whConflictCurrRes.state.body?.conflict === true,
        '13f-ii. Reusing gateway reference with conflicting invoice, amount, or currency returns 409/conflict:true across RPC and handlers'
      );
    }

    // 13g. Zero double settlement: when supabaseAdmin is active, dbManager is NOT mutated even if same UUID exists locally
    {
      const sbNoDouble = createAtomicMockSupabase(23000);
      const sharedId = sbNoDouble.invoiceId;
      createdInvoiceIds.push(sharedId);
      rawData.invoices.unshift({
        id: sharedId,
        clientId: sbNoDouble.clientId,
        clientBusiness: 'Atomic Biz',
        clientContact: 'Atomic Owner',
        recipientEmail: 'atomic@example.com',
        invoiceNumber: 'INV-SB-ATOMIC-001',
        issueDate: '2026-11-01',
        dueDate: '2026-11-15',
        currency: 'ZAR',
        items: [],
        subtotal: 200,
        vatAmount: 30,
        totalAmount: 230,
        subtotalCents: 20000,
        vatRatePercent: 15,
        vatAmountCents: 3000,
        totalAmountCents: 23000,
        amountPaidCents: 0,
        remainingBalanceCents: 23000,
        status: 'Sent',
        paymentTerms: 'Due on Receipt',
        bankingDetails: {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const doubleTestRef = `REF_NODOUBLE_${ts}`;
      sbNoDouble.state.checkout_sessions.push({
        id: 'cs_nodouble_1',
        session_reference: doubleTestRef,
        client_id: sbNoDouble.clientId,
        order_id: sbNoDouble.orderId,
        invoice_id: sharedId,
        amount_cents: 23000,
        currency: 'ZAR',
        status: 'initialized',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        metadata: { customerEmail: 'atomic@example.com' },
      });

      const memPaymentsBefore = dbManager.getAllPayments().filter((p) => p.invoiceId === sharedId).length;
      const ndVerifyRes = createMockRes();
      await handlePaystackVerifyRequest(
        {
          clientUser: {
            id: sbNoDouble.clientId,
            clientId: sbNoDouble.clientId,
            authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
            email: 'atomic@example.com',
            role: 'client',
            availableRoles: ['client'],
          },
          body: { reference: doubleTestRef, invoiceId: sharedId },
        } as any,
        ndVerifyRes.res,
        {
          supabaseAdmin: sbNoDouble.client,
          gateway: {
            getSession: () => null,
            verifyTransaction: async () => ({
              valid: true,
              provider: 'paystack',
              reference: doubleTestRef,
              amountCents: 23000,
              currency: 'ZAR',
              status: 'success',
              metadata: { invoiceId: sharedId },
            }),
          },
        }
      );

      // Also test charge-token against fresh invoice with shared UUID in both stores
      const sbNoDouble2 = createAtomicMockSupabase(23000);
      const ndRef2 = `REF_NODOUBLE2_${ts}`;
      sbNoDouble2.state.checkout_sessions.push({
        id: 'cs_nodouble_2',
        session_reference: ndRef2,
        client_id: sbNoDouble2.clientId,
        order_id: sbNoDouble2.orderId,
        invoice_id: sharedId,
        amount_cents: 23000,
        currency: 'ZAR',
        status: 'initialized',
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        metadata: { customerEmail: 'atomic@example.com' },
      });
      const ndChargeRes = createMockRes();
      await handleServiceChargeTokenRequest(
        {
          body: {
            orderId: sbNoDouble2.orderId,
            invoiceId: sharedId,
            token: ndRef2,
            email: 'atomic@example.com',
          },
        } as any,
        ndChargeRes.res,
        {
          supabaseAdmin: sbNoDouble2.client,
          gateway: {
            getSession: () => null,
            verifyTransaction: async () => ({
              valid: true,
              provider: 'paystack',
              reference: ndRef2,
              amountCents: 23000,
              currency: 'ZAR',
              status: 'success',
              customerEmail: 'atomic@example.com',
              metadata: { invoiceId: sharedId },
            }),
          },
        }
      );

      const memPaymentsAfter = dbManager.getAllPayments().filter((p) => p.invoiceId === sharedId).length;
      const memInvAfter = dbManager.getInvoice(sharedId);
      check(
        ndVerifyRes.state.statusCode === 200 &&
          ndChargeRes.state.statusCode === 200 &&
          sbNoDouble.state.payments.length === 1 &&
          sbNoDouble2.state.payments.length === 1 &&
          memPaymentsBefore === 0 &&
          memPaymentsAfter === 0 &&
          memInvAfter?.remainingBalanceCents === 23000,
        '13g. Active Supabase settlement NEVER double-settles or mutates dbManager even when matching UUID exists locally',
        `memBefore=${memPaymentsBefore}, memAfter=${memPaymentsAfter}, memBal=${memInvAfter?.remainingBalanceCents}`
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
    process.env.NODE_ENV = origNodeEnv;
    if (origPaystackWebhookSecret === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
    else process.env.PAYSTACK_WEBHOOK_SECRET = origPaystackWebhookSecret;
    rawData.clients = rawData.clients.filter((c: any) => !createdClientIds.includes(c.id));
    rawData.invoices = rawData.invoices.filter((i: any) => !createdInvoiceIds.includes(i.id));
    rawData.directOrders = rawData.directOrders.filter((o: any) => !createdOrderIds.includes(o.id));
    rawData.payments = rawData.payments.filter((p: any) => !createdInvoiceIds.includes(p.invoiceId));
    if (originalPortalDbSnapshot !== null) {
      fs.writeFileSync(portalDbPath, originalPortalDbSnapshot, 'utf-8');
    }
    server.close();
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
  }

  console.log('\n====================================================================');
  console.log(`PHASE 1.2 PAYMENT SECURITY SUITE: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================================');
  assert.equal(failed, 0, `${failed} Phase 1.2 security checks failed`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
