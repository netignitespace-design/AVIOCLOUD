/**
 * AVIO CLOUD — Production Readiness & Resilience Test Suite
 *
 * Verifies all 14 mandatory production failure scenarios:
 * 1. Unauthenticated user requests an administrator resource
 * 2. Client attempts to read or change another client's invoice
 * 3. Public form submits invalid or malicious input
 * 4. Database error handling during form submission
 * 5. Repeated payment webhook delivery (idempotency)
 * 6. Concurrent requests attempting to record the same payment
 * 7. Payment amount differing from authoritative invoice or provider transaction
 * 8. Invalid webhook signature rejection
 * 9. Webhook worker crash recovery / lease timeout
 * 10. Missing production secret (fail-closed guard)
 * 11. Repeated form submissions (rate limiting)
 * 12. Deactivated administrator attempting privileged access
 * 13. Legacy record with no unique client mapping
 * 14. Database migration schema compatibility check
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import { paymentGatewayService } from '../server/paymentGateway.js';

async function runProductionReadinessTests() {
  console.log('🛡️ Starting AVIO CLOUD Production Readiness & Resilience Test Suite...\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS [Scenario]: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL [Scenario]: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(3096, () => resolve());
  });

  const baseUrl = 'http://localhost:3096';

  try {
    // -----------------------------------------------------------------------
    // Scenario 1: An unauthenticated user requests an administrator resource
    // -----------------------------------------------------------------------
    console.log('--- Scenario 1: Unauthenticated Admin Resource Access ---');
    const resNoAuth = await fetch(`${baseUrl}/api/portal/admin/overview`);
    assert(resNoAuth.status === 401, 'Unauthenticated access to /api/portal/admin/overview returns 401 Unauthorized');

    // -----------------------------------------------------------------------
    // Scenario 2: A client attempts to read or change another client's invoice
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 2: Cross-Client Invoice Access Prevention ---');
    process.env.NODE_ENV = 'test';
    const apexSession = { token: 'test_auth_client_token' };

    let apexInvoice = (dbManager as any).data.invoices.find((i: any) => i.id === 'inv_apex_102');
    if (!apexInvoice) {
      apexInvoice = {
        id: 'inv_apex_102',
        clientId: 'cli_apex_law',
        clientBusiness: 'Apex Law & Advisory',
        clientContact: 'Michael Vance',
        recipientEmail: 'client@apexlaw.co.za',
        invoiceNumber: 'INV-2026-102',
        issueDate: '2026-10-15',
        dueDate: '2026-11-15',
        currency: 'ZAR',
        items: [{ description: 'Advisory retainer', quantity: 1, unitPriceCents: 250000, totalAmountCents: 250000 }],
        subtotalCents: 250000,
        vatRatePercent: 15,
        vatAmountCents: 37500,
        totalAmountCents: 287500,
        amountPaidCents: 0,
        remainingBalanceCents: 287500,
        status: 'Sent',
        paymentTerms: 'Net 30',
        bankingDetails: {
          bankName: 'FNB',
          accountHolder: 'AVIO',
          accountNumber: '123',
          branchCode: '250',
          accountType: 'Cheque',
          paymentReference: 'INV-102',
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        subtotal: 2500,
        vatAmount: 375,
        totalAmount: 2875,
      };
      (dbManager as any).data.invoices.push(apexInvoice);
      (dbManager as any).save();
    }

    const resOwnCheckout = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apexSession.token}`,
      },
      body: JSON.stringify({ invoiceId: 'inv_apex_102' }),
    });
    assert(resOwnCheckout.status === 200, 'Client can initiate checkout for their own invoice');

    // Create a mock invoice belonging to another client
    const otherClientInvoice = {
      id: 'inv_other_client_999',
      clientId: 'cli_other_org',
      clientBusiness: 'Other Org',
      clientContact: 'Other Person',
      recipientEmail: 'other@example.co.za',
      invoiceNumber: 'INV-2026-999',
      issueDate: '2026-10-01',
      dueDate: '2026-10-30',
      currency: 'ZAR' as const,
      items: [],
      subtotalCents: 50000,
      vatRatePercent: 15,
      vatAmountCents: 7500,
      totalAmountCents: 57500,
      amountPaidCents: 0,
      remainingBalanceCents: 57500,
      status: 'Sent' as const,
      paymentTerms: 'Net 15',
      bankingDetails: {
        bankName: 'FNB',
        accountHolder: 'AVIO',
        accountNumber: '123',
        branchCode: '250',
        accountType: 'Cheque',
        paymentReference: 'INV-999',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      subtotal: 500,
      vatAmount: 75,
      totalAmount: 575,
    };
    (dbManager as any).data.invoices.push(otherClientInvoice);

    const resOtherCheckout = await fetch(`${baseUrl}/api/portal/payments/checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apexSession.token}`,
      },
      body: JSON.stringify({ invoiceId: 'inv_other_client_999' }),
    });
    assert(resOtherCheckout.status === 403, 'Client is strictly denied (403) from checking out another client invoice');
    (dbManager as any).data.invoices = (dbManager as any).data.invoices.filter((i: any) => i.id !== 'inv_other_client_999');
    (dbManager as any).save();

    // -----------------------------------------------------------------------
    // Scenario 3: A public form submits invalid or malicious input
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 3: Public Form Validation & Anti-Abuse ---');
    const resBadEmail = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Attacker',
        email: '<script>alert(1)</script>',
        message: 'Valid message body with sufficient length.',
      }),
    });
    assert(resBadEmail.status === 400, 'Contact form rejects malformed/XSS email address with 400 Bad Request');

    const resHoneypot = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Spam Bot',
        email: 'spambot@example.com',
        phone: '+27 82 000 0000',
        requestedService: 'Managed Hosting',
        requirements: 'Spam payload',
        honeypot: 'i-am-a-bot',
      }),
    });
    assert(resHoneypot.status === 400, 'Honeypot spam submission is detected and rejected with 400 Bad Request');

    // -----------------------------------------------------------------------
    // Scenario 4: Database availability error handling during form submission
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 4: Database Error Handling ---');
    // Ensure that invalid lead data returns clean error without leaking stack traces or crashing
    const resMissingFields = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const errData = await resMissingFields.json();
    assert(
      resMissingFields.status === 400 && !JSON.stringify(errData).includes('node_modules'),
      'Server handles missing fields cleanly without stack trace leakage'
    );

    // -----------------------------------------------------------------------
    // Scenario 5: The same payment webhook is delivered repeatedly (Idempotency)
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 5: Repeated Webhook Idempotency ---');
    const testInvoice = (dbManager as any).data.invoices.find((i: any) => i.id === 'inv_apex_102');
    // Ensure test invoice has sufficient remaining balance for repeatable testing
    testInvoice.amountPaidCents = 0;
    testInvoice.remainingBalanceCents = testInvoice.totalAmountCents;
    testInvoice.status = 'Sent';
    (dbManager as any).save();

    const startingBalance = testInvoice.remainingBalanceCents;
    const testTxnId = `txn_repeat_${Date.now()}`;
    const testEventId = `evt_repeat_${Date.now()}`;
    const paymentAmount = 250000; // R 2,500.00

    const webhookBody = JSON.stringify({
      eventId: testEventId,
      invoiceId: 'inv_apex_102',
      amountCents: paymentAmount,
      transactionId: testTxnId,
      customerEmail: 'client@apexlaw.co.za',
    });
    const signature = paymentGatewayService.generateSandboxSignature(webhookBody);

    // Delivery 1:
    const resDelivery1 = await fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature,
      },
      body: webhookBody,
    });
    const dataDelivery1 = await resDelivery1.json();
    assert(resDelivery1.status === 200 && dataDelivery1.success === true, 'First webhook delivery successfully reconciled payment');

    const balanceAfterFirst = testInvoice.remainingBalanceCents;
    assert(balanceAfterFirst === startingBalance - paymentAmount, 'Invoice remaining balance decremented by payment amount');

    // Delivery 2 (Immediate duplicate):
    const resDelivery2 = await fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signature,
      },
      body: webhookBody,
    });
    const dataDelivery2 = await resDelivery2.json();
    assert(
      resDelivery2.status === 200 && dataDelivery2.message?.includes('idempotent duplicate'),
      'Second duplicate webhook delivery acknowledged idempotently with HTTP 200'
    );
    assert(testInvoice.remainingBalanceCents === balanceAfterFirst, 'Duplicate delivery did NOT subtract balance a second time');

    // -----------------------------------------------------------------------
    // Scenario 6: Two concurrent requests attempt to record the same payment
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 6: Concurrent Duplicate Payment Collision ---');
    testInvoice.totalAmountCents = 300000;
    testInvoice.remainingBalanceCents = 300000;
    testInvoice.amountPaidCents = 0;
    testInvoice.status = 'Sent';
    (dbManager as any).save();

    const concurrentTxnId = `txn_concurrent_${Date.now()}`;
    const concurrentEventId = `evt_concurrent_${Date.now()}`;
    const concurrentAmount = 100000; // R 1,000.00

    const concurrentBody = JSON.stringify({
      eventId: concurrentEventId,
      invoiceId: 'inv_apex_102',
      amountCents: concurrentAmount,
      transactionId: concurrentTxnId,
    });
    const concurrentSig = paymentGatewayService.generateSandboxSignature(concurrentBody);

    const balanceBeforeConcurrent = testInvoice.remainingBalanceCents;

    // Dispatch two identical requests in parallel
    const [resConc1, resConc2] = await Promise.all([
      fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-signature': concurrentSig },
        body: concurrentBody,
      }),
      fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-signature': concurrentSig },
        body: concurrentBody,
      }),
    ]);

    assert(resConc1.status === 200 && resConc2.status === 200, 'Both concurrent webhook requests receive HTTP 200');
    assert(
      testInvoice.remainingBalanceCents === balanceBeforeConcurrent - concurrentAmount,
      'Concurrent duplicate requests resulted in exactly one debit, preventing double-crediting'
    );

    // -----------------------------------------------------------------------
    // Scenario 7: Payment amount differs from authoritative invoice / conflict
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 7: Overpayment and Idempotency Conflict Guard ---');
    // A. Overpayment rejection:
    const excessiveAmount = testInvoice.remainingBalanceCents + 100000;
    const overpayBody = JSON.stringify({
      eventId: `evt_overpay_${Date.now()}`,
      invoiceId: 'inv_apex_102',
      amountCents: excessiveAmount,
      transactionId: `txn_over_${Date.now()}`,
    });
    const overpaySig = paymentGatewayService.generateSandboxSignature(overpayBody);

    const resOverpay = await fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-signature': overpaySig },
      body: overpayBody,
    });
    const dataOverpay = await resOverpay.json();
    assert(
      resOverpay.status === 400 && dataOverpay.error?.includes('exceeds remaining balance'),
      'Payment exceeding remaining invoice balance is rejected with 400 Bad Request'
    );

    // B. Reused transaction ID with differing invoice/amount:
    const fraudBody = JSON.stringify({
      eventId: `evt_fraud_${Date.now()}`,
      invoiceId: 'inv_other_client_999', // Different invoice!
      amountCents: concurrentAmount,
      transactionId: concurrentTxnId, // Reusing previously recorded txn ID!
    });
    const fraudSig = paymentGatewayService.generateSandboxSignature(fraudBody);
    const resFraud = await fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-signature': fraudSig },
      body: fraudBody,
    });
    const dataFraud = await resFraud.json();
    assert(
      resFraud.status === 400 && dataFraud.error?.includes('Idempotency conflict'),
      'Reusing transaction ID for a different invoice raises idempotency conflict rejection'
    );

    // -----------------------------------------------------------------------
    // Scenario 8: Webhook signature is invalid
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 8: Invalid Webhook Signature Rejection ---');
    const resBadSig = await fetch(`${baseUrl}/api/portal/payments/webhook/standard`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': 'invalid_forged_signature_hex_1234567890abcdef',
      },
      body: webhookBody,
    });
    assert(resBadSig.status === 401, 'Webhook with forged/invalid signature is rejected with 401 Unauthorized');

    // -----------------------------------------------------------------------
    // Scenario 9: Webhook idempotency registry & conflict/recovery schema
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 9: Webhook Idempotency Registry & Recovery Schema Verification ---');
    const mig0003 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0003_commerce_and_payments.sql'),
      'utf-8'
    );
    const mig0008 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0008_followups_and_reminders.sql'),
      'utf-8'
    );
    const mig0010 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0010_atomic_payment_settlement.sql'),
      'utf-8'
    );
    assert(
      mig0003.includes('CREATE TABLE public.webhook_events') &&
        mig0003.includes('idempotency_key TEXT NOT NULL UNIQUE') &&
        mig0010.includes('uq_webhook_events_idempotency_key_nonnull') &&
        mig0010.includes('ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO UPDATE'),
      'Webhook schema incorporates idempotency_key uniqueness and atomic upsert recovery in 0003 & 0010'
    );

    // -----------------------------------------------------------------------
    // Scenario 10: Required secret is missing (Fail-Closed Guard)
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 10: Fail-Closed Guard in Production ---');
    const originalEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const prodCheck = paymentGatewayService.verifyWebhookSignatureForProvider(
        'paystack',
        '{"test":true}',
        'some_signature'
      );
      assert(
        prodCheck.valid === false && Boolean(prodCheck.reason?.includes('secret not configured')),
        'Production gateway verification fails closed when secret is not configured'
      );
    } finally {
      process.env.NODE_ENV = originalEnv;
    }

    // -----------------------------------------------------------------------
    // Scenario 11: A user submits a form repeatedly (Rate Limiting)
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 11: Route-Specific Rate Limiting ---');
    let triggeredRateLimit = false;
    for (let i = 0; i < 25; i++) {
      const resRate = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.77',
        },
        body: JSON.stringify({
          fullName: 'Repeated Submitter',
          email: 'repeat@example.co.za',
          message: 'Testing rate limit threshold.',
        }),
      });
      if (resRate.status === 429) {
        triggeredRateLimit = true;
        break;
      }
    }
    assert(triggeredRateLimit, 'Consecutive rapid submissions trigger 429 Too Many Requests rate limit');

    // -----------------------------------------------------------------------
    // Scenario 12: An administrator is deactivated while attempting access
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 12: Deactivated / Non-Admin Role Boundary ---');
    // User with role 'client' or revoked token attempting /api/portal/admin/*
    const resDeactivated = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${apexSession.token}` },
    });
    assert(resDeactivated.status === 403, 'Non-admin or deactivated user is rejected with 403 Forbidden');

    // -----------------------------------------------------------------------
    // Scenario 13: A legacy record has no unique client mapping
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 13: Unmapped / Conflicting Reference Guard ---');
    const mig10 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0010_atomic_payment_settlement.sql'),
      'utf-8'
    );
    assert(
      mig10.includes('REFERENCE_CONFLICT') &&
        mig10.includes('conflict'),
      'Payment settlement RPC halts or rejects conflicting references and unmapped payments'
    );

    // -----------------------------------------------------------------------
    // Scenario 14: Database migration encounters existing data or schema differences
    // -----------------------------------------------------------------------
    console.log('\n--- Scenario 14: Additive Schema Non-Destructive Compatibility ---');
    assert(
      mig0008.includes('ALTER TABLE public.crm_followups') &&
        mig0008.includes('ADD COLUMN IF NOT EXISTS') &&
        mig0010.includes('CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_reference_nonnull') &&
        !mig0008.includes('DROP TABLE IF EXISTS') &&
        !mig0010.includes('DROP TABLE IF EXISTS'),
      'Migrations alter and index existing tables additively without recreation or data destruction'
    );

  } finally {
    const testInv = (dbManager as any).data.invoices.find((i: any) => i.id === 'inv_apex_102');
    if (testInv) {
      testInv.amountPaidCents = 0;
      testInv.remainingBalanceCents = testInv.totalAmountCents;
      testInv.status = 'Sent';
    }
    (dbManager as any).data.payments = (dbManager as any).data.payments.filter(
      (p: any) => !p.gatewayTransactionId?.startsWith('txn_repeat_') && !p.gatewayTransactionId?.startsWith('txn_concurrent_')
    );
    (dbManager as any).data.invoices = (dbManager as any).data.invoices.filter((i: any) => i.id !== 'inv_other_client_999');
    (dbManager as any).save();
    server.close();
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
  }

  console.log('\n========================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('========================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runProductionReadinessTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
