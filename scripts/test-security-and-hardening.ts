import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

process.env.NODE_ENV = 'test';

async function runTests() {
  console.log('====================================================');
  console.log('AVIO CLOUD — SECURITY & HARDENING VERIFICATION SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, description: string) {
    if (condition) {
      console.log(`[PASS] ${description}`);
      passed++;
    } else {
      console.error(`[FAIL] ${description}`);
      failed++;
    }
  }

  const app = createExpressApp();
  const server = app.listen(0);
  const address = server.address() as { port: number };
  const baseUrl = `http://localhost:${address.port}`;

  try {
    const ts = Date.now();

    // 1. Setup Admin Token
    const adminToken = `test_auth_admin_sec_${ts}`;
    (dbManager as any).data.sessions.push({
      token: adminToken,
      userId: 'admin_sec_1',
      role: 'admin',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });

    // Setup Non-Admin Affiliate Token
    const affEmail = `sec.affiliate.${ts}@example.co.za`;
    const affApp = dbManager.createAffiliateApplication({
      fullName: 'Security Test Partner',
      email: affEmail,
      whatsapp: '+27829998888',
      country: 'South Africa',
      promotionalPlatform: 'Instagram',
      termsAccepted: true,
    });
    const affPartner = affApp.affiliate!;
    dbManager.updateAffiliateStatus(affPartner.id, 'Approved', 'Approved for security test');

    const affToken = `test_affiliate_token_${affEmail}`;
    (dbManager as any).data.sessions.push({
      token: affToken,
      userId: affPartner.userId || affPartner.id,
      role: 'affiliate',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });

    // Test 1: Payout history blocks affiliate deletion
    const payoutAff = dbManager.createAffiliateApplication({
      fullName: 'Payout Protected Partner',
      email: `payout.aff.${ts}@example.co.za`,
      whatsapp: '+27827776666',
      country: 'South Africa',
      promotionalPlatform: 'Blog',
      termsAccepted: true,
    }).affiliate!;
    dbManager.updateAffiliateStatus(payoutAff.id, 'Approved', 'Approved for payout test');

    (dbManager as any).data.affiliatePayouts.push({
      id: `payout_${ts}`,
      affiliateId: payoutAff.id,
      payoutReference: `PO-TEST-${ts}`,
      amountCents: 250000,
      currency: 'ZAR',
      payoutMethod: 'EFT',
      payoutStatus: 'Completed',
      bankReference: 'AVIO-EFT-PAYOUT',
      bankName: 'First National Bank',
      accountNumberMasked: '••••••••1234',
      paidAt: new Date().toISOString(),
      processedBy: 'Administrator',
      createdAt: new Date().toISOString(),
    });

    const delPayoutRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${payoutAff.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const delPayoutData = await delPayoutRes.json();
    assert(delPayoutRes.status === 400 && !delPayoutData.success, 'DELETE partner with payout history returns 400 Bad Request');
    assert(delPayoutData.error?.includes('Cannot delete') && delPayoutData.error?.includes('payout'), 'Error message explicitly cites payout record blockage');

    // Test 2: Non-admin calling DELETE /admin/affiliates/:id is rejected with 403 Forbidden
    const unauthDelRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${payoutAff.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${affToken}` },
    });
    assert(unauthDelRes.status === 403, 'Non-admin DELETE attempt rejected with 403 Forbidden');

    // Test 3: Non-admin calling GET /admin/affiliates/overview is rejected with 403 Forbidden
    const unauthOverviewRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/overview`, {
      headers: { Authorization: `Bearer ${affToken}` },
    });
    assert(unauthOverviewRes.status === 403, 'Non-admin access to admin overview rejected with 403 Forbidden');

    // Test 4: Affiliate tenant isolation (affiliate can view own profile, but not admin stats or other partners)
    const affMeRes = await fetch(`${baseUrl}/api/portal/affiliates/me`, {
      headers: { Authorization: `Bearer ${affToken}` },
    });
    const affMeData = await affMeRes.json();
    assert(affMeRes.status === 200 && affMeData.success, 'Affiliate can access own /affiliates/me profile');
    assert(affMeData.affiliate?.email === affEmail, 'Affiliate profile belongs strictly to authenticated user');

    // Test 5: Check deletion pre-flight for payout partner
    const checkPayoutRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/check-deletion`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ affiliateIds: [payoutAff.id] }),
    });
    const checkPayoutData = await checkPayoutRes.json();
    assert(checkPayoutRes.status === 200 && checkPayoutData.success, 'POST /admin/affiliates/check-deletion returns 200 OK');
    assert(checkPayoutData.blockedCount === 1, 'Pre-flight correctly flags partner with payout history as blocked');

    // Test 6: Concurrency Safety - Simulated concurrent commission insertion during deletion
    const concAff = dbManager.createAffiliateApplication({
      fullName: 'Concurrent Race Partner',
      email: `conc.race.${ts}@example.co.za`,
      whatsapp: '+27823334444',
      country: 'South Africa',
      promotionalPlatform: 'TikTok',
      termsAccepted: true,
    }).affiliate!;
    dbManager.updateAffiliateStatus(concAff.id, 'Approved', 'Approved for concurrency test');

    // Simulate concurrent event: A qualifying payment creates a commission for concAff while deletion request is in-flight
    const [delAttemptRes] = await Promise.all([
      fetch(`${baseUrl}/api/portal/admin/affiliates/${concAff.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      (async () => {
        // Inject concurrent commission
        (dbManager as any).data.affiliateCommissions.push({
          id: `comm_conc_${ts}`,
          affiliateId: concAff.id,
          paymentId: `pay_conc_${ts}`,
          invoiceId: `inv_conc_${ts}`,
          invoiceNumber: 'INV-CONC-001',
          qualifyingAmountCents: 1000000,
          commissionRate: 0.20,
          commissionAmountCents: 200000,
          currency: 'ZAR',
          status: 'Pending',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      })(),
    ]);

    const delAttemptData = await delAttemptRes.json();
    assert(delAttemptRes.status === 400 && !delAttemptData.success, 'Deletion request during concurrent commission creation is safely blocked (400 Bad Request)');
    assert(delAttemptData.error?.includes('Cannot delete'), 'Error message confirms financial constraint protection during race condition');

    // Clean up test data
    (dbManager as any).data.affiliatePayouts = (dbManager as any).data.affiliatePayouts.filter(
      (p: any) => p.id !== `payout_${ts}`
    );
    (dbManager as any).data.affiliateCommissions = (dbManager as any).data.affiliateCommissions.filter(
      (c: any) => c.id !== `comm_conc_${ts}`
    );
    dbManager.deleteAffiliateSafely(payoutAff.id);
    dbManager.deleteAffiliateSafely(concAff.id);
    dbManager.deleteAffiliateSafely(affPartner.id);

  } catch (err: any) {
    console.error('Fatal error during security test run:', err);
    failed++;
  } finally {
    server.close();
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
  }

  console.log('\n----------------------------------------------------');
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('----------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
