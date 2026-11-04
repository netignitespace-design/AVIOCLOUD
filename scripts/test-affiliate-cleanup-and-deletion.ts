import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

process.env.NODE_ENV = 'test';

async function runTests() {
  console.log('====================================================');
  console.log('AVIO CLOUD — AFFILIATE CLEANUP & DELETION TEST SUITE');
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
    // 1. Authenticate Admin User
    const adminUser = dbManager.getUsers().find((u) => u.role === 'admin');
    assert(!!adminUser, 'Admin user profile exists in database');

    const adminToken = 'test_auth_admin_cleanup_suite';
    (dbManager as any).data.sessions.push({
      token: adminToken,
      userId: adminUser?.id || 'admin_1',
      role: 'admin',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });

    // 2. Test GET /api/portal/admin/affiliates/overview
    const overviewRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const overviewData = await overviewRes.json();
    assert(overviewRes.status === 200 && overviewData.success, 'GET /admin/affiliates/overview returns 200 OK');
    assert(typeof overviewData.overview?.totalAffiliates === 'number', 'Overview contains totalAffiliates number');
    assert(typeof overviewData.overview?.activeAffiliates === 'number', 'Overview contains activeAffiliates number');
    assert(typeof overviewData.overview?.pendingApplications === 'number', 'Overview contains pendingApplications number');
    assert(typeof overviewData.overview?.totalRevenueAttributedCents === 'number', 'Overview contains totalRevenueAttributedCents number');

    // 3. Create dummy test affiliates: one with linked commission, one clean
    const ts = Date.now();
    const cleanAffRes = dbManager.createAffiliateApplication({
      fullName: 'Clean Test Partner',
      email: `clean.partner.${ts}@example.co.za`,
      whatsapp: '+27820000000',
      country: 'South Africa',
      promotionalPlatform: 'Blog',
      termsAccepted: true,
    });
    assert(cleanAffRes.success && !!cleanAffRes.affiliate, 'Clean test affiliate created successfully');
    const cleanAffId = cleanAffRes.affiliate!.id;

    const linkedAffRes = dbManager.createAffiliateApplication({
      fullName: 'Linked Financial Partner',
      email: `linked.partner.${ts}@example.co.za`,
      whatsapp: '+27821111111',
      country: 'South Africa',
      promotionalPlatform: 'Podcast',
      termsAccepted: true,
    });
    assert(linkedAffRes.success && !!linkedAffRes.affiliate, 'Linked test affiliate created successfully');
    const linkedAffId = linkedAffRes.affiliate!.id;

    // Approve both
    dbManager.updateAffiliateStatus(cleanAffId, 'Approved', 'Approved for cleanup test');
    dbManager.updateAffiliateStatus(linkedAffId, 'Approved', 'Approved for cleanup test');

    // Add financial record to linkedAffId
    (dbManager as any).data.affiliateCommissions.push({
      id: `comm_test_${ts}`,
      affiliateId: linkedAffId,
      paymentId: `pay_test_${ts}`,
      invoiceId: `inv_test_${ts}`,
      invoiceNumber: 'INV-TEST-001',
      qualifyingAmountCents: 500000,
      commissionRate: 0.20,
      commissionAmountCents: 100000,
      currency: 'ZAR',
      status: 'Approved',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // 4. Test POST /api/portal/admin/affiliates/check-deletion (Pre-flight check)
    const checkRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/check-deletion`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ affiliateIds: [cleanAffId, linkedAffId] }),
    });
    const checkData = await checkRes.json();
    assert(checkRes.status === 200 && checkData.success, 'POST /admin/affiliates/check-deletion returns 200 OK');
    assert(checkData.eligibleCount === 1, 'Pre-flight correctly identifies 1 eligible partner');
    assert(checkData.blockedCount === 1, 'Pre-flight correctly identifies 1 blocked partner');

    // 5. Test DELETE /api/portal/admin/affiliates/:id for linked partner (BLOCKED)
    const delLinkedRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${linkedAffId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const delLinkedData = await delLinkedRes.json();
    assert(delLinkedRes.status === 400 && !delLinkedData.success, 'DELETE linked partner returns 400 Bad Request');
    assert(delLinkedData.error?.includes('Cannot delete'), 'Deletion error clearly explains financial record blockage');

    // 6. Test DELETE /api/portal/admin/affiliates/:id for clean partner (ALLOWED)
    const delCleanRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${cleanAffId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const delCleanData = await delCleanRes.json();
    assert(delCleanRes.status === 200 && delCleanData.success, 'DELETE clean partner returns 200 OK');

    // 7. Test POST /api/portal/admin/affiliates/bulk-delete
    const bulkCleanRes = dbManager.createAffiliateApplication({
      fullName: 'Bulk Clean Partner',
      email: `bulk.clean.${ts}@example.co.za`,
      whatsapp: '+27822222222',
      country: 'South Africa',
      promotionalPlatform: 'YouTube',
      termsAccepted: true,
    });
    const bulkCleanId = bulkCleanRes.affiliate!.id;

    const bulkRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/bulk-delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ affiliateIds: [bulkCleanId, linkedAffId] }),
    });
    const bulkData = await bulkRes.json();
    assert(bulkRes.status === 200 && bulkData.success, 'POST /admin/affiliates/bulk-delete returns 200 OK');
    assert(bulkData.deletedCount === 1, 'Bulk delete removed 1 eligible partner');
    assert(bulkData.blockedCount === 1, 'Bulk delete safely blocked 1 partner with financial records');

    // Clean up created test commission to keep database pristine
    (dbManager as any).data.affiliateCommissions = (dbManager as any).data.affiliateCommissions.filter(
      (c: any) => c.id !== `comm_test_${ts}`
    );
    // Now delete linkedAffId
    dbManager.deleteAffiliateSafely(linkedAffId);

  } catch (err: any) {
    console.error('Fatal error during test run:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log('\n----------------------------------------------------');
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('----------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
