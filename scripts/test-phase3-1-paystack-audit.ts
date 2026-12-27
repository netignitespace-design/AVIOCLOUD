import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paystackConfigService } from '../server/paystackConfigService.js';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';
import {
  handlePaystackInitializeRequest,
  handlePaystackVerifyRequest,
  handlePaystackWebhookRequest,
} from '../server/paystackRoutes.js';
import { settlePaymentAtomicallyInSupabase } from '../server/supabasePortalService.js';
import { dbManager } from '../server/db.js';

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

function signPaystackHmac(body: string | Buffer, secret: string, timestamp: number): string {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  const digest = crypto.createHmac('sha512', secret).update(`${timestamp}.`).update(buf).digest('hex');
  return `t=${timestamp},v1=whk_test_key:${digest}`;
}

function createMockSupabaseAdmin(initialTotalCents = 46000) {
  const clientAId = '11111111-aaaa-4111-8111-111111111111';
  const clientBId = '22222222-bbbb-4222-8222-222222222222';
  const invoiceAId = '33333333-aaaa-4333-8333-333333333333';
  const invoiceBId = '44444444-bbbb-4444-8444-444444444444';

  const state = {
    invoices: [
      {
        id: invoiceAId,
        client_id: clientAId,
        invoice_number: 'INV-2026-A01',
        total_cents: initialTotalCents,
        remaining_balance_cents: initialTotalCents,
        currency: 'ZAR',
        status: 'issued',
        client_profiles: {
          id: clientAId,
          business_name: 'Client Alpha Ltd',
          contact_name: 'Alpha Contact',
          email: 'alpha@example.com',
        },
      },
      {
        id: invoiceBId,
        client_id: clientBId,
        invoice_number: 'INV-2026-B01',
        total_cents: 25000,
        remaining_balance_cents: 25000,
        currency: 'ZAR',
        status: 'issued',
        client_profiles: {
          id: clientBId,
          business_name: 'Client Beta Ltd',
          contact_name: 'Beta Contact',
          email: 'beta@example.com',
        },
      },
    ],
    checkout_sessions: [] as any[],
    payments: [] as any[],
    webhook_events: [] as any[],
    rpcCalls: [] as { fnName: string; args: any }[],
    rpcFailClosed: false,
    rpcMissing: false,
  };

  const client: any = {
    from: (table: string) => {
      let selectedCols = '*';
      let filters: { col: string; val: any }[] = [];
      let insertRows: any[] = [];
      let updatePatch: any = null;

      const queryBuilder: any = {
        select: (cols: string) => {
          selectedCols = cols;
          return queryBuilder;
        },
        eq: (col: string, val: any) => {
          filters.push({ col, val });
          return queryBuilder;
        },
        insert: (data: any) => {
          insertRows = Array.isArray(data) ? data : [data];
          const target = (state as any)[table];
          if (target) {
            for (const r of insertRows) {
              const rowWithId = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r };
              target.push(rowWithId);
            }
          }
          return queryBuilder;
        },
        update: (patch: any) => {
          updatePatch = patch;
          const target = (state as any)[table];
          if (target) {
            for (const row of target) {
              const match = filters.every((f) => row[f.col] === f.val);
              if (match) {
                Object.assign(row, patch, { updated_at: new Date().toISOString() });
              }
            }
          }
          return queryBuilder;
        },
        upsert: (patch: any) => {
          const target = (state as any)[table];
          if (target) {
            const key = patch.idempotency_key;
            const existingIdx = target.findIndex((x: any) => x.idempotency_key === key);
            if (existingIdx >= 0) {
              target[existingIdx] = { ...target[existingIdx], ...patch, updated_at: new Date().toISOString() };
            } else {
              target.push({ id: crypto.randomUUID(), ...patch, created_at: new Date().toISOString() });
            }
          }
          return queryBuilder;
        },
        maybeSingle: async () => {
          const target = (state as any)[table] || [];
          const match = target.find((row: any) => filters.every((f) => row[f.col] === f.val));
          return { data: match || null, error: null };
        },
        single: async () => {
          const target = (state as any)[table] || [];
          const match = target.find((row: any) => filters.every((f) => row[f.col] === f.val));
          return { data: match || null, error: match ? null : { message: 'Row not found' } };
        },
      };

      return queryBuilder;
    },

    rpc: async (fnName: string, args: any) => {
      state.rpcCalls.push({ fnName, args });

      if (fnName === 'fulfill_direct_order_after_payment') {
        return {
          data: { success: true, has_direct_order: false, fulfilled: false, duplicate: false },
          error: null,
        };
      }

      if (fnName !== 'settle_invoice_payment_atomic') {
        return { data: null, error: { code: 'PGRST202', message: `Unknown RPC ${fnName}` } };
      }

      if (state.rpcMissing) {
        return {
          data: null,
          error: { code: 'PGRST202', message: 'Could not find function settle_invoice_payment_atomic' },
        };
      }

      if (state.rpcFailClosed) {
        return {
          data: null,
          error: { code: '500', message: 'Database connection error during settlement' },
        };
      }

      const inv = state.invoices.find((i) => i.id === args.p_invoice_id);
      if (!inv) {
        return { data: { success: false, code: 'INVOICE_NOT_FOUND', error: 'Invoice not found.' }, error: null };
      }

      const existingPayment = state.payments.find((p) => p.gateway_reference === args.p_gateway_reference);
      if (existingPayment) {
        if (
          existingPayment.invoice_id !== args.p_invoice_id ||
          existingPayment.amount_cents !== args.p_amount_cents ||
          existingPayment.currency !== args.p_currency
        ) {
          return {
            data: {
              success: false,
              conflict: true,
              code: 'REFERENCE_CONFLICT',
              error: 'Idempotency conflict: gateway reference already recorded against a different invoice, amount, or currency.',
            },
            error: null,
          };
        }
        return {
          data: {
            success: true,
            duplicate: true,
            payment_id: existingPayment.id,
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            client_id: inv.client_id,
            amount_cents: existingPayment.amount_cents,
            currency: existingPayment.currency,
            gateway_reference: existingPayment.gateway_reference,
            remaining_balance_cents: inv.remaining_balance_cents,
            invoice_status: inv.status,
          },
          error: null,
        };
      }

      if (args.p_amount_cents > inv.remaining_balance_cents) {
        return {
          data: {
            success: false,
            code: 'OVERPAYMENT',
            error: `Payment amount (${args.p_amount_cents} cents) exceeds remaining balance (${inv.remaining_balance_cents} cents).`,
          },
          error: null,
        };
      }

      if (inv.currency && args.p_currency && inv.currency !== args.p_currency) {
        return {
          data: { success: false, code: 'CURRENCY_MISMATCH', error: 'Payment currency does not match invoice currency.' },
          error: null,
        };
      }

      const newRemaining = inv.remaining_balance_cents - args.p_amount_cents;
      inv.remaining_balance_cents = newRemaining;
      inv.status = newRemaining === 0 ? 'paid' : 'partially_paid';

      const newPayment = {
        id: crypto.randomUUID(),
        invoice_id: inv.id,
        client_id: inv.client_id,
        amount_cents: args.p_amount_cents,
        currency: args.p_currency || 'ZAR',
        gateway: args.p_gateway,
        gateway_reference: args.p_gateway_reference,
        created_at: new Date().toISOString(),
      };
      state.payments.push(newPayment);

      if (args.p_session_reference) {
        const sess = state.checkout_sessions.find((s) => s.session_reference === args.p_session_reference);
        if (sess) {
          sess.status = 'verified';
        }
      }

      return {
        data: {
          success: true,
          duplicate: false,
          payment_id: newPayment.id,
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          client_id: inv.client_id,
          amount_cents: newPayment.amount_cents,
          currency: newPayment.currency,
          gateway_reference: newPayment.gateway_reference,
          remaining_balance_cents: inv.remaining_balance_cents,
          invoice_status: inv.status,
        },
        error: null,
      };
    },
  };

  return { client, state, clientAId, clientBId, invoiceAId, invoiceBId };
}

async function runPhase31Tests() {
  console.log('====================================================================');
  console.log('AVIO CLOUD — Phase 3.1 Paystack Payment Integration Audit & Tests');
  console.log('====================================================================\n');

  // --- SECTION 1: PAYSTACK SECURITY & CREDENTIAL HYGIENE ---
  console.log('--- 1. Paystack Security & Credential Hygiene ---');
  const creds = paystackConfigService.getActiveCredentials();

  // Test 1.1: Secret key never exposed via public key endpoint
  check(!creds.publicKey.includes('sk_'), 'Public key does NOT contain secret key prefix (sk_)');
  check(
    creds.secretKey === 'sk_test_aviocloud_placeholder' || creds.secretKey.startsWith('sk_test_'),
    'Active secret key is strictly in test mode (never live)'
  );
  check(creds.environment === 'test', 'Environment is configured as "test" mode');

  // Test 1.2: Webhook signature verification passes with valid HMAC-SHA512
  const testPayload = JSON.stringify({
    event: 'charge.success',
    data: { id: 12345, reference: 'INV_TEST_REF_001', amount: 46000, currency: 'ZAR', status: 'success' },
  });
  const testSecret = 'whsec_test_secret_key_123';
  const testTimestamp = Math.floor(Date.now() / 1000);
  const validSig = signPaystackHmac(testPayload, testSecret, testTimestamp);

  // Use injected verifier or test directly
  const origSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  process.env.PAYSTACK_WEBHOOK_SECRET = testSecret;

  const validResult = paystackPaymentGateway.verifyPaystackWebhook(testPayload, validSig, undefined, testTimestamp);
  check(validResult.valid === true, 'HMAC-SHA512 webhook signature verification succeeds with correct secret');

  // Test 1.3: Webhook signature verification fails with tampered body
  const tamperedPayload = JSON.stringify({
    event: 'charge.success',
    data: { id: 12345, reference: 'INV_TEST_REF_001', amount: 100, currency: 'ZAR', status: 'success' },
  });
  const tamperedResult = paystackPaymentGateway.verifyPaystackWebhook(tamperedPayload, validSig, undefined, testTimestamp);
  check(tamperedResult.valid === false, 'Tampered webhook payload rejected with invalid signature');

  // Test 1.4: Webhook signature verification fails with wrong secret
  const invalidSig = signPaystackHmac(testPayload, 'whsec_wrong_attacker_secret', testTimestamp);
  const wrongSecretResult = paystackPaymentGateway.verifyPaystackWebhook(testPayload, invalidSig, undefined, testTimestamp);
  check(wrongSecretResult.valid === false, 'Webhook signed with unknown key rejected');

  // Test 1.5: Missing signature header rejected
  const missingSigResult = paystackPaymentGateway.verifyPaystackWebhook(testPayload, undefined);
  check(missingSigResult.valid === false, 'Missing signature header rejected');

  // Test 1.6: Key rotation support with comma-separated secrets
  process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_old_key,whsec_new_key';
  const rotatedSig = signPaystackHmac(testPayload, 'whsec_new_key', testTimestamp);
  const rotatedResult = paystackPaymentGateway.verifyPaystackWebhook(testPayload, rotatedSig, undefined, testTimestamp);
  check(rotatedResult.valid === true, 'Webhook signed with rotated active key passes');

  // Restore env
  process.env.PAYSTACK_WEBHOOK_SECRET = origSecret;

  // --- SECTION 2: WEBHOOK LIFECYCLE & ATOMIC SETTLEMENT ---
  console.log('\n--- 2. Webhook Lifecycle & Atomic Settlement ---');

  const { client: sbAdmin, state: sbState, invoiceAId, clientAId, clientBId } = createMockSupabaseAdmin(46000);

  // The webhook route must pass the exact captured Buffer to the verifier and
  // must never reconstruct signed bytes from the parsed request body.
  const rawBodyProbe = Buffer.from('{  "event" : "probe" }', 'utf8');
  let verifierRawBody: Buffer | string | undefined;
  const rawBodyProbeRes = createMockRes();
  await handlePaystackWebhookRequest(
    { body: { event: 'probe' }, rawBody: rawBodyProbe, headers: {} },
    rawBodyProbeRes.res,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyPaystackWebhook: (receivedBody) => {
          verifierRawBody = receivedBody;
          return { valid: false, reason: 'probe rejected' };
        },
      },
    },
  );
  check(
    rawBodyProbeRes.state.statusCode === 401 &&
      Buffer.isBuffer(verifierRawBody) &&
      verifierRawBody.equals(rawBodyProbe),
    'Webhook verifier receives the exact original raw request bytes',
  );

  let verifierCalledWithoutRawBody = false;
  const missingRawBodyRes = createMockRes();
  await handlePaystackWebhookRequest(
    { body: { event: 'probe' }, rawBody: '{"event":"probe"}', headers: {} },
    missingRawBodyRes.res,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyPaystackWebhook: () => {
          verifierCalledWithoutRawBody = true;
          return { valid: true, event: 'probe', data: {} };
        },
      },
    },
  );
  check(
    missingRawBodyRes.state.statusCode === 400 && !verifierCalledWithoutRawBody,
    'Webhook rejects reconstructed/non-Buffer bodies before signature verification',
  );

  // Setup a valid initialized checkout session
  const testRef = 'INV_TEST_REF_2026_001';
  sbState.checkout_sessions.push({
    id: crypto.randomUUID(),
    session_reference: testRef,
    invoice_id: invoiceAId,
    client_id: clientAId,
    amount_cents: 46000,
    currency: 'ZAR',
    status: 'initialized',
    expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    created_at: new Date().toISOString(),
  });

  // Test 2.1: Non-success event (charge.failed) acknowledged safely without settling invoice
  const failedEventPayload = {
    event: 'charge.failed',
    data: { id: 99991, reference: testRef, amount: 46000, status: 'failed' },
  };
  const { res: failRes, state: failResState } = createMockRes();
  await handlePaystackWebhookRequest(
    {
      body: failedEventPayload,
      rawBody: Buffer.from(JSON.stringify(failedEventPayload), 'utf8'),
      headers: { 'x-paystack-signature': 'mock' },
    },
    failRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: { verifyPaystackWebhook: () => ({ valid: true, event: 'charge.failed', data: failedEventPayload.data }) },
    }
  );
  check(
    failResState.statusCode === 200 && failResState.body.processed === false,
    'Non-success event (charge.failed) acknowledged with 200 without settling invoice'
  );
  check(sbState.payments.length === 0, 'No payment ledger entry created for failed event');
  check(sbState.invoices[0].remaining_balance_cents === 46000, 'Invoice balance remains unchanged after failed event');

  // Test 2.2: Unbound reference rejected
  const unboundPayload = {
    event: 'charge.success',
    data: { id: 99992, reference: 'INV_UNBOUND_RANDOM', amount: 46000, status: 'success' },
  };
  const { res: unboundRes, state: unboundResState } = createMockRes();
  await handlePaystackWebhookRequest(
    {
      body: unboundPayload,
      rawBody: Buffer.from(JSON.stringify(unboundPayload), 'utf8'),
      headers: { 'x-paystack-signature': 'mock' },
    },
    unboundRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: { verifyPaystackWebhook: () => ({ valid: true, event: 'charge.success', data: unboundPayload.data }) },
    }
  );
  check(unboundResState.statusCode === 400, 'Unbound webhook reference rejected with 400');

  // Test 2.3: Valid webhook triggers atomic settlement and records payment
  const successPayload = {
    event: 'charge.success',
    data: { id: 99993, reference: testRef, amount: 46000, currency: 'ZAR', status: 'success', channel: 'card' },
  };
  const { res: succRes, state: succResState } = createMockRes();
  await handlePaystackWebhookRequest(
    {
      body: successPayload,
      rawBody: Buffer.from(JSON.stringify(successPayload), 'utf8'),
      headers: { 'x-paystack-signature': 'mock' },
    },
    succRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyPaystackWebhook: () => ({ valid: true, event: 'charge.success', data: successPayload.data }),
        verifyTransaction: async () => ({ valid: true, provider: 'paystack', reference: testRef, amountCents: 46000, currency: 'ZAR', status: 'success' }),
      },
    }
  );
  check(succResState.statusCode === 200 && succResState.body.processed === true, 'Valid charge.success webhook settles payment (200)');
  check(sbState.payments.length === 1, 'Payment recorded strictly once in database');
  check(sbState.invoices[0].remaining_balance_cents === 0, 'Invoice remaining balance reconciled to 0');
  check(sbState.invoices[0].status === 'paid', 'Invoice status updated to "paid"');
  check(sbState.checkout_sessions[0].status === 'verified', 'Checkout session marked verified');

  // Test 2.4: Duplicate webhook delivery is idempotent (duplicate: true, no extra payment)
  const { res: dupRes, state: dupResState } = createMockRes();
  await handlePaystackWebhookRequest(
    {
      body: successPayload,
      rawBody: Buffer.from(JSON.stringify(successPayload), 'utf8'),
      headers: { 'x-paystack-signature': 'mock' },
    },
    dupRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyPaystackWebhook: () => ({ valid: true, event: 'charge.success', data: successPayload.data }),
        verifyTransaction: async () => ({ valid: true, provider: 'paystack', reference: testRef, amountCents: 46000, currency: 'ZAR', status: 'success' }),
      },
    }
  );
  check(
    dupResState.statusCode === 200 && dupResState.body.duplicate === true,
    'Duplicate webhook delivery returns 200 with duplicate:true'
  );
  check(sbState.payments.length === 1, 'Zero additional payments created on duplicate webhook');

  // Test 2.5: Reference conflict (same reference with different amount) returns 409
  const conflictPayload = {
    event: 'charge.success',
    data: { id: 99994, reference: testRef, amount: 20000, currency: 'ZAR', status: 'success' },
  };
  const { res: confRes, state: confResState } = createMockRes();
  await handlePaystackWebhookRequest(
    {
      body: conflictPayload,
      rawBody: Buffer.from(JSON.stringify(conflictPayload), 'utf8'),
      headers: { 'x-paystack-signature': 'mock' },
    },
    confRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyPaystackWebhook: () => ({ valid: true, event: 'charge.success', data: conflictPayload.data }),
        verifyTransaction: async () => ({ valid: true, provider: 'paystack', reference: testRef, amountCents: 20000, currency: 'ZAR', status: 'success' }),
      },
    }
  );
  check(confResState.statusCode === 409, 'Reusing gateway reference with conflicting amount rejected with 409 conflict');

  // Test 2.6: Provider-side verification must match the signed webhook on reference, currency and status.
  for (const [mismatchIndex, mismatch] of [
    { label: 'reference', verified: { reference: 'DIFFERENT_PROVIDER_REFERENCE', amountCents: 46000, currency: 'ZAR', status: 'success' } },
    { label: 'currency', verified: { reference: 'INV_PROVIDER_CURRENCY', amountCents: 46000, currency: 'USD', status: 'success' } },
    { label: 'status', verified: { reference: 'INV_PROVIDER_STATUS', amountCents: 46000, currency: 'ZAR', status: 'pending' } },
  ].entries()) {
    const isolated = createMockSupabaseAdmin(46000);
    const mismatchRef = `INV_PROVIDER_${mismatch.label.toUpperCase()}_${mismatchIndex + 1}`;
    isolated.state.checkout_sessions.push({
      id: crypto.randomUUID(),
      session_reference: mismatchRef,
      client_id: isolated.clientAId,
      invoice_id: isolated.invoiceAId,
      amount_cents: 46000,
      currency: 'ZAR',
      status: 'initialized',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
    const payload = {
      event: 'charge.success',
      data: {
        id: 999930 + mismatchIndex,
        reference: mismatchRef,
        amount: 46000,
        currency: 'ZAR',
        status: 'success',
        metadata: { invoiceId: isolated.invoiceAId },
      },
    };
    const mismatchRes = createMockRes();
    await handlePaystackWebhookRequest(
      { body: payload, rawBody: Buffer.from(JSON.stringify(payload), 'utf8'), headers: { 'x-paystack-signature': 'mock' } },
      mismatchRes.res,
      {
        supabaseAdmin: isolated.client,
        gateway: {
          verifyPaystackWebhook: () => ({ valid: true, event: 'charge.success', data: payload.data }),
          verifyTransaction: async () => ({
            valid: true,
            provider: 'paystack',
            reference: mismatch.label === 'reference' ? mismatch.verified.reference : mismatchRef,
            amountCents: mismatch.verified.amountCents,
            currency: mismatch.verified.currency,
            status: mismatch.verified.status,
          }),
        },
      }
    );
    check(
      mismatchRes.state.statusCode === 400 && isolated.state.payments.length === 0,
      `Provider-verified ${mismatch.label} mismatch is rejected without settling the invoice`
    );
  }

  // --- SECTION 3: CLIENT VERIFICATION ENDPOINT RBAC & SECURITY ---
  console.log('\n--- 3. Client Verification Endpoint RBAC & Security ---');

  // Setup invoice B
  const testRefB = 'INV_TEST_REF_2026_002';
  sbState.checkout_sessions.push({
    id: crypto.randomUUID(),
    session_reference: testRefB,
    invoice_id: sbState.invoices[1].id,
    client_id: clientBId,
    amount_cents: 25000,
    currency: 'ZAR',
    status: 'initialized',
    expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    created_at: new Date().toISOString(),
  });

  // Test 3.1: Unauthenticated request rejected
  const { res: unauthRes, state: unauthResState } = createMockRes();
  await handlePaystackVerifyRequest({ body: { reference: testRefB } } as any, unauthRes);
  check(unauthResState.statusCode === 401, 'Unauthenticated verification request rejected with 401');

  // Test 3.2: Cross-client verification rejected (Client A tries to verify Client B invoice)
  const { res: crossRes, state: crossResState } = createMockRes();
  await handlePaystackVerifyRequest(
    {
      clientUser: { id: clientAId, authUserId: clientAId, email: 'alpha@example.com', role: 'client' },
      body: { reference: testRefB },
    } as any,
    crossRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyTransaction: async () => ({
          valid: true,
          provider: 'paystack',
          reference: testRefB,
          amountCents: 25000,
          currency: 'ZAR',
          metadata: { invoiceId: sbState.invoices[1].id },
        }),
        getSession: () => ({ invoiceId: sbState.invoices[1].id } as any),
      },
    }
  );
  check(crossResState.statusCode === 403, 'Cross-client verification attempt rejected with 403 Access Denied');

  // Test 3.3: Authorized client verification succeeds and invokes atomic settlement
  const { res: clientBRes, state: clientBResState } = createMockRes();
  await handlePaystackVerifyRequest(
    {
      clientUser: { id: clientBId, authUserId: clientBId, email: 'beta@example.com', role: 'client' },
      body: { reference: testRefB },
    } as any,
    clientBRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyTransaction: async () => ({
          valid: true,
          provider: 'paystack',
          reference: testRefB,
          amountCents: 25000,
          currency: 'ZAR',
          metadata: { invoiceId: sbState.invoices[1].id },
        }),
        getSession: () => ({ invoiceId: sbState.invoices[1].id } as any),
      },
    }
  );
  check(clientBResState.statusCode === 200 && clientBResState.body.success === true, 'Authorized client successfully verifies payment');
  check(sbState.invoices[1].status === 'paid', 'Invoice B status updated to "paid"');
  check(sbState.payments.length === 2, 'Ledger payment recorded for Invoice B');

  // Test 3.4: Replay verification returns duplicate: true
  const { res: replayRes, state: replayResState } = createMockRes();
  await handlePaystackVerifyRequest(
    {
      clientUser: { id: clientBId, authUserId: clientBId, email: 'beta@example.com', role: 'client' },
      body: { reference: testRefB },
    } as any,
    replayRes,
    {
      supabaseAdmin: sbAdmin,
      gateway: {
        verifyTransaction: async () => ({
          valid: true,
          provider: 'paystack',
          reference: testRefB,
          amountCents: 25000,
          currency: 'ZAR',
          metadata: { invoiceId: sbState.invoices[1].id },
        }),
        getSession: () => ({ invoiceId: sbState.invoices[1].id } as any),
      },
    }
  );
  check(replayResState.statusCode === 200 && replayResState.body.duplicate === true, 'Replay verification is idempotent (duplicate: true)');
  check(sbState.payments.length === 2, 'No redundant payment record created on replay');

  // --- SECTION 4: RPC SIGNATURE & FAIL-CLOSED INTEGRITY ---
  console.log('\n--- 4. RPC Signature & Fail-Closed Integrity ---');

  // Verify parameters passed to RPC
  const settlementRpcCalls = sbState.rpcCalls.filter((call) => call.fnName === 'settle_invoice_payment_atomic');
  const lastRpcCall = settlementRpcCalls[settlementRpcCalls.length - 1];
  check(lastRpcCall?.fnName === 'settle_invoice_payment_atomic', 'RPC name is "settle_invoice_payment_atomic"');

  const expectedArgs = [
    'p_invoice_id',
    'p_amount_cents',
    'p_gateway',
    'p_gateway_reference',
    'p_currency',
    'p_gateway_channel',
    'p_raw_payload',
    'p_session_reference',
    'p_idempotency_key',
    'p_event_type',
    'p_event_id',
  ];
  const allArgsPresent = expectedArgs.every((arg) => Object.prototype.hasOwnProperty.call(lastRpcCall.args, arg));
  check(allArgsPresent, 'All 11 RPC arguments match migration 0010 function signature');

  // Test 4.1: Missing RPC fails closed (returns 503, does not mark invoice paid in JS)
  sbState.rpcMissing = true;
  const failRef = 'INV_FAIL_CLOSED_REF';
  const settleFailResult = await settlePaymentAtomicallyInSupabase(sbAdmin, {
    eventId: 'evt_fail_closed_001',
    invoiceId: invoiceAId,
    amountCents: 1000,
    transactionId: failRef,
    gateway: 'paystack',
    currency: 'ZAR',
  });
  check(
    settleFailResult.success === false && settleFailResult.rpcUnavailable === true,
    'Missing RPC fails closed with rpcUnavailable: true (503)'
  );
  sbState.rpcMissing = false;

  // Test 4.2: RPC Database Error fails closed
  sbState.rpcFailClosed = true;
  const settleErrResult = await settlePaymentAtomicallyInSupabase(sbAdmin, {
    eventId: 'evt_fail_closed_002',
    invoiceId: invoiceAId,
    amountCents: 1000,
    transactionId: failRef,
    gateway: 'paystack',
    currency: 'ZAR',
  });
  check(
    settleErrResult.success === false && settleErrResult.rpcFailed === true,
    'RPC execution exception fails closed with rpcFailed: true (500)'
  );
  sbState.rpcFailClosed = false;

  // --- SECTION 5: FRONTEND PORTAL BILLING ALIGNMENT ---
  console.log('\n--- 5. Frontend Portal Billing Alignment ---');
  const portalBillingPath = path.resolve(process.cwd(), 'src/portal/views/PortalBilling.tsx');
  const portalBillingContent = fs.readFileSync(portalBillingPath, 'utf8');

  check(
    portalBillingContent.includes("params.get('paystack_checkout')"),
    'PortalBilling reads paystack_checkout URL parameter'
  );
  check(
    portalBillingContent.includes('/api/portal/payments/paystack/verify'),
    'PortalBilling calls /api/portal/payments/paystack/verify for server-side payment confirmation'
  );
  check(
    portalBillingContent.includes('resumeTransaction(activeCheckout.accessCode,'),
    'PortalBilling resumes the server-initialized Paystack transaction in an embedded checkout'
  );
  check(
    !portalBillingContent.includes('window.location.href = checkoutUrl'),
    'PortalBilling does not redirect customers to an external Paystack checkout URL'
  );
  const serverAppContent = fs.readFileSync(path.resolve(process.cwd(), 'server/app.ts'), 'utf8');
  const paystackGatewayContent = fs.readFileSync(path.resolve(process.cwd(), 'server/paystackPaymentGateway.ts'), 'utf8');
  const paystackRoutesContent = fs.readFileSync(path.resolve(process.cwd(), 'server/paystackRoutes.ts'), 'utf8');
  check(
    !serverAppContent.includes('checkoutUrl: session.checkoutUrl') &&
      !paystackRoutesContent.includes('checkoutUrl: session.checkoutUrl'),
    'Public onboarding and portal initialization APIs do not return hosted Paystack authorization URLs'
  );
  check(
    !paystackGatewayContent.includes('callback_url: callbackUrl'),
    'Server-side transaction initialization does not configure a redirect callback URL for the embedded flow'
  );
  const onboardingContent = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ManagementOnboardingModal.tsx'), 'utf8');
  check(
    onboardingContent.includes('resumeTransaction(checkoutSession.accessCode,'),
    'Managed-service onboarding resumes the server-initialized transaction in the embedded Paystack popup'
  );
  check(
    !onboardingContent.includes('window.location.href ='),
    'Managed-service onboarding never redirects customers to the hosted Paystack checkout URL'
  );
  check(
    !onboardingContent.includes('checkoutUrl?: string'),
    'Managed-service onboarding stores an access code, not a customer-facing hosted checkout URL'
  );
  check(
    portalBillingContent.includes("I've completed payment — check status"),
    'PortalBilling provides a manual server-side payment status confirmation action'
  );
  check(
    portalBillingContent.includes('/api/portal/payments/paystack/initialize'),
    'PortalBilling calls /api/portal/payments/paystack/initialize in handlePayOnline'
  );
  check(
    portalBillingContent.includes('Pay Online — Paystack'),
    'PortalBilling button label updated to "Pay Online — Paystack"'
  );
  check(
    !portalBillingContent.includes('Pay Online — Yoco'),
    'Legacy "Pay Online — Yoco" button label completely removed'
  );

  console.log('\n====================================================================');
  console.log(`PHASE 3.1 PAYSTACK AUDIT SUITE: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase31Tests().catch((err) => {
  console.error('Test suite failed with unexpected error:', err);
  process.exit(1);
});
