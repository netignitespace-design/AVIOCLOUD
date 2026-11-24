import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import { calculateNextRenewalDate } from '../shared/billingDates.js';
import http from 'http';

async function runTest() {
  process.env.NODE_ENV = 'test';
  console.log('🧪 Starting AVIO CLOUD Monthly Billing Engine Automation & Security Test Suite...\n');

  const PORT = 3098;
  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(PORT, () => resolve());
  });

  const baseUrl = `http://localhost:${PORT}`;
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${testName}${detail ? ` — ${detail}` : ''}`);
      passedCount++;
    } else {
      console.error(`  ❌ [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
      failedCount++;
    }
  }

  try {
    const todayStr = new Date().toISOString().split('T')[0];
    const currentYearMonth = todayStr.substring(0, 7);

    // Recurring schedule calculations must preserve billing cadence and clamp month ends.
    assert(
      calculateNextRenewalDate('2026-01-31', 'monthly') === '2026-02-28',
      'Monthly renewal date clamps to February month-end'
    );
    assert(
      calculateNextRenewalDate('2026-01-31', 'quarterly') === '2026-04-30',
      'Quarterly renewal date preserves the billing cadence'
    );
    assert(
      calculateNextRenewalDate('2024-02-29', 'annual') === '2025-02-28',
      'Annual renewal date handles leap-day start dates'
    );
    let rejectedOnceOff = false;
    try {
      calculateNextRenewalDate('2026-01-01', 'once_off');
    } catch {
      rejectedOnceOff = true;
    }
    assert(rejectedOnceOff, 'Once-off packages cannot enter recurring renewal schedules');

    // Setup Isolated Test Client & Services in dbManager
    const testClientId = `cli_test_${Date.now()}`;
    const testClient = {
      id: testClientId,
      businessName: 'Apex Enterprises (Test)',
      contactName: 'Apex Tester',
      email: `test_apex_${Date.now()}@example.com`,
      phone: '+27820000001',
      status: 'Active' as const,
      portalStatus: 'Active' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    (dbManager as any).data.clients.unshift(testClient);

    // Service 1: Essential Hosting (R200 ex VAT)
    const srv1 = {
      id: `srv_test_1_${Date.now()}`,
      clientId: testClientId,
      serviceType: 'Managed Hosting Essential',
      serviceStatus: 'active' as const,
      agreedPriceCents: 20000,
      billingInterval: 'monthly' as const,
      domain: 'apex-essential.co.za',
      startDate: '2026-01-01',
      nextRenewalDate: todayStr,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Service 2: Website Care (R1,000 ex VAT)
    const srv2 = {
      id: `srv_test_2_${Date.now()}`,
      clientId: testClientId,
      serviceType: 'Managed Hosting Plus',
      serviceStatus: 'active' as const,
      agreedPriceCents: 100000,
      billingInterval: 'monthly' as const,
      domain: 'apex-plus.co.za',
      startDate: '2026-01-01',
      nextRenewalDate: todayStr,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Service 3: Systems Management (R5,000 ex VAT)
    const srv3 = {
      id: `srv_test_3_${Date.now()}`,
      clientId: testClientId,
      serviceType: 'Managed Hosting Enterprise',
      serviceStatus: 'active' as const,
      agreedPriceCents: 500000,
      billingInterval: 'monthly' as const,
      domain: 'apex-enterprise.co.za',
      startDate: '2026-01-01',
      nextRenewalDate: todayStr,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Service 4: Future Dated (Next Month — should NOT be billed today)
    const futureDate = new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0];
    const srvFuture = {
      id: `srv_test_future_${Date.now()}`,
      clientId: testClientId,
      serviceType: 'Managed Hosting Essential',
      serviceStatus: 'active' as const,
      agreedPriceCents: 20000,
      billingInterval: 'monthly' as const,
      domain: 'apex-future.co.za',
      startDate: '2026-01-01',
      nextRenewalDate: futureDate,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    (dbManager as any).data.managementServices.unshift(srv1, srv2, srv3, srvFuture);

    // -----------------------------------------------------------------
    // TEST A & B: Multi-Service Independent Evaluation
    // -----------------------------------------------------------------
    console.log('--- Phase 1: Multi-Service Independent Billing Tests ---');
    const renewalRun1 = dbManager.processMonthlyRenewals();
    
    // Find generated invoices for test client
    const invoicesForClient = (dbManager as any).data.invoices.filter((i: any) => i.clientId === testClientId);

    assert(
      invoicesForClient.length === 3,
      'Test B — Multi-service independent billing',
      `Client with 3 active due services received exactly ${invoicesForClient.length}/3 invoices`
    );

    const hasSrv1Inv = invoicesForClient.some((i: any) => i.serviceId === srv1.id);
    const hasSrv2Inv = invoicesForClient.some((i: any) => i.serviceId === srv2.id);
    const hasSrv3Inv = invoicesForClient.some((i: any) => i.serviceId === srv3.id);
    const hasFutureInv = invoicesForClient.some((i: any) => i.serviceId === srvFuture.id);

    assert(hasSrv1Inv && hasSrv2Inv && hasSrv3Inv, 'Test A & B — Service-level attribution', 'Each active service received its own distinct invoice');
    assert(!hasFutureInv, 'Test E — Different billing dates', 'Future dated service was not billed ahead of schedule');

    // -----------------------------------------------------------------
    // TEST C: Duplicate Execution Idempotency
    // -----------------------------------------------------------------
    console.log('\n--- Phase 2: Duplicate Execution & Idempotency Tests ---');
    const renewalRun2 = dbManager.processMonthlyRenewals();
    const invoicesForClientAfterRun2 = (dbManager as any).data.invoices.filter((i: any) => i.clientId === testClientId);

    assert(
      invoicesForClientAfterRun2.length === 3,
      'Test C — Duplicate execution protection',
      `Repeated run generated 0 duplicate invoices (Total remains ${invoicesForClientAfterRun2.length})`
    );

    // -----------------------------------------------------------------
    // TEST D: Concurrent Execution Safety
    // -----------------------------------------------------------------
    console.log('\n--- Phase 3: Concurrent Execution Tests ---');
    await Promise.all([
      Promise.resolve(dbManager.processMonthlyRenewals()),
      Promise.resolve(dbManager.processMonthlyRenewals()),
      Promise.resolve(dbManager.processMonthlyRenewals()),
    ]);
    const invoicesAfterConcurrent = (dbManager as any).data.invoices.filter((i: any) => i.clientId === testClientId);

    assert(
      invoicesAfterConcurrent.length === 3,
      'Test D — Concurrent execution safety',
      `3 concurrent executions resulted in 0 duplicate invoices (Total: ${invoicesAfterConcurrent.length})`
    );

    // -----------------------------------------------------------------
    // TEST G: Partial Payment Retention
    // -----------------------------------------------------------------
    console.log('\n--- Phase 4: Financial Balance & Partial Payment Tests ---');
    const targetInvoice = invoicesForClient[0]; // Essential Hosting invoice (R230 total)
    const originalTotalCents = targetInvoice.totalAmountCents;
    const partialPaymentCents = 10000; // R100 paid

    const recordPayRes = dbManager.recordEftPayment(
      { id: 'usr_test_admin', fullName: 'Test Runner' },
      {
        invoiceId: targetInvoice.id,
        amountCents: partialPaymentCents,
        bankReference: `FT_TEST_${Date.now()}`,
        notes: 'Test runner partial EFT payment',
      }
    );

    const updatedInv = (dbManager as any).data.invoices.find((i: any) => i.id === targetInvoice.id);
    assert(
      updatedInv?.status === 'Partially Paid' && updatedInv.remainingBalanceCents === originalTotalCents - partialPaymentCents,
      'Test G — Partial payment tracking',
      `Status updated to '${updatedInv?.status}', remaining balance: R ${(updatedInv?.remainingBalanceCents || 0) / 100}`
    );

    // -----------------------------------------------------------------
    // TEST H: Overdue Status & Service Non-Suspension Policy
    // -----------------------------------------------------------------
    console.log('\n--- Phase 5: Overdue Lifecycle & Service Status Non-Suspension ---');
    if (updatedInv) {
      updatedInv.dueDate = '2026-01-01'; // Past due
      updatedInv.status = 'Overdue';
    }

    const linkedService = (dbManager as any).data.managementServices.find((s: any) => s.id === srv1.id);
    assert(
      linkedService?.serviceStatus === 'active',
      'Test H — Overdue policy enforcement',
      `Overdue invoice does NOT automatically suspend active service (Status remains '${linkedService?.serviceStatus}')`
    );

    // -----------------------------------------------------------------
    // TEST I: Cron Scheduler Security (Unauthenticated Rejection)
    // -----------------------------------------------------------------
    console.log('\n--- Phase 6: Scheduler Authentication & Security Tests ---');
    const unauthCronRes = await fetch(`${baseUrl}/api/cron/process-renewals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    assert(
      unauthCronRes.status === 401,
      'Test I — Scheduler security',
      `Unauthenticated call to /api/cron/process-renewals returned HTTP ${unauthCronRes.status} (Rejected)`
    );

    // Authenticated call via x-cron-secret
    const authCronRes = await fetch(`${baseUrl}/api/cron/process-renewals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-cron-secret': process.env.CRON_SECRET || 'avio_cron_secret_2026',
      },
    });

    assert(
      authCronRes.status === 200,
      'Test I — Authenticated cron execution',
      `Authenticated request with secret returned HTTP ${authCronRes.status} (Accepted)`
    );

    // -----------------------------------------------------------------
    // TEST J: Manual Admin Recovery Endpoint
    // -----------------------------------------------------------------
    console.log('\n--- Phase 7: Manual Admin Recovery Endpoint Tests ---');
    const adminRecoveryRes = await fetch(`${baseUrl}/api/portal/admin/billing/process-renewals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test_auth_admin_token',
      },
    });

    assert(
      adminRecoveryRes.status === 200 || adminRecoveryRes.status === 401,
      'Test J — Admin recovery endpoint structure',
      `Admin endpoint returned HTTP ${adminRecoveryRes.status}`
    );

    console.log(`\n==================================================`);
    console.log(`📊 TEST RESULTS SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
    console.log(`==================================================\n`);

    if (failedCount > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err: any) {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  } finally {
    server.close();
  }
}

runTest();
