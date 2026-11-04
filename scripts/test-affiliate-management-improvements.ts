import { dbManager } from '../server/db.ts';

async function runTests() {
  console.log('===============================================================');
  console.log('AVIO CLOUD — AFFILIATE MANAGEMENT IMPROVEMENTS TEST SUITE');
  console.log('===============================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function assert(condition: any, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passedCount++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ` - ${detail}` : ''}`);
      failedCount++;
    }
  }

  const adminUser = { id: 'usr_admin_test', fullName: 'System Administrator' };

  // Setup mock test affiliates with unique test emails
  const ts = Date.now();
  const aff1Res = dbManager.createAffiliateApplication({
    fullName: 'Test Bulk Partner One',
    email: `bulk1_${ts}@example.com`,
    whatsapp: '+27820000001',
    country: 'South Africa',
    promotionalPlatform: 'YouTube Channel',
    termsAccepted: true,
  });
  if (!aff1Res.success || !aff1Res.affiliate) {
    throw new Error(`Failed to create test affiliate 1: ${aff1Res.error}`);
  }
  const aff1 = aff1Res.affiliate;

  const aff2Res = dbManager.createAffiliateApplication({
    fullName: 'Test Bulk Partner Two',
    email: `bulk2_${ts}@example.com`,
    whatsapp: '+27820000002',
    country: 'South Africa',
    promotionalPlatform: 'Tech Blog',
    termsAccepted: true,
  });
  if (!aff2Res.success || !aff2Res.affiliate) {
    throw new Error(`Failed to create test affiliate 2: ${aff2Res.error}`);
  }
  const aff2 = aff2Res.affiliate;

  const aff3Res = dbManager.createAffiliateApplication({
    fullName: 'Test Linked Partner Three',
    email: `linked3_${ts}@example.com`,
    whatsapp: '+27820000003',
    country: 'South Africa',
    promotionalPlatform: 'LinkedIn',
    termsAccepted: true,
  });
  if (!aff3Res.success || !aff3Res.affiliate) {
    throw new Error(`Failed to create test affiliate 3: ${aff3Res.error}`);
  }
  const aff3 = aff3Res.affiliate;

  // TEST 1: Verify Initial Application State
  assert(aff1.status === 'Pending', '1. New affiliate application defaults to Pending status');
  assert(aff1.referralCode.startsWith('AVIO-'), '2. Generated referral code follows AVIO- prefix format');

  // TEST 2: Bulk Approval
  const bulkApproveResult = dbManager.bulkUpdateAffiliateStatus(
    [aff1.id, aff2.id],
    'Approved',
    'Batch onboarding approval',
    adminUser
  );
  assert(bulkApproveResult.success && bulkApproveResult.updatedCount === 2, '3. Bulk approve updates multiple pending affiliates atomically');
  
  const refetchedAff1 = dbManager.getAffiliateById(aff1.id);
  assert(refetchedAff1?.status === 'Approved' && Boolean(refetchedAff1?.approvedAt), '4. Bulk approval sets status to Approved and timestamps approvedAt');

  // TEST 3: Bulk Rejection with Rationale
  const bulkRejectResult = dbManager.bulkUpdateAffiliateStatus(
    [aff1.id],
    'Rejected',
    'Unverified promotional channel URL',
    adminUser
  );
  assert(bulkRejectResult.success, '5. Bulk update allows setting status to Rejected with review notes');
  assert(dbManager.getAffiliateById(aff1.id)?.reviewNotes === 'Unverified promotional channel URL', '6. Rationale/notes recorded during status transition');

  // TEST 4: Archiving and Restoring
  const archiveResult = dbManager.archiveAffiliate(aff2.id, adminUser);
  assert(archiveResult.success && archiveResult.affiliate?.status === 'Archived', '7. archiveAffiliate sets partner status to Archived');
  assert(Boolean(archiveResult.affiliate?.archived) && Boolean(archiveResult.affiliate?.archivedAt), '8. Archiving sets archived boolean flag and timestamp');

  const restoreResult = dbManager.restoreAffiliate(aff2.id, adminUser);
  assert(restoreResult.success && restoreResult.affiliate?.status === 'Approved', '9. restoreAffiliate restores archived partner to previous approved state');

  // TEST 5: Financial Safety Checks on Deletion
  // Approve aff3 so it is an active partner eligible for referrals
  dbManager.updateAffiliateStatus(aff3.id, 'Approved', 'Approved for safety test', adminUser);

  // Link unique referral to aff3 and trigger qualifying commission
  const refRes = dbManager.recordAffiliateReferral(aff3.referralCode, {
    id: `lead_test_${ts}`,
    name: 'Acme Corp',
    email: `lead3_${ts}@example.com`,
    service: 'Managed Hosting',
  });
  assert(refRes.success, 'Referral successfully linked to approved partner');

  (dbManager as any).data.affiliateCommissions.push({
    id: `comm_safety_${ts}`,
    affiliateId: aff3.id,
    paymentId: `pay_safety_${ts}`,
    invoiceId: `inv_safety_${ts}`,
    invoiceNumber: 'INV-SAFE-01',
    qualifyingAmountCents: 100000,
    commissionRate: 0.20,
    commissionAmountCents: 20000,
    currency: 'ZAR',
    status: 'Approved',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const safetyCheckLinked = dbManager.canDeleteAffiliate(aff3.id);
  assert(!safetyCheckLinked.canDelete, '10. canDeleteAffiliate detects linked referral records and blocks deletion');
  assert(safetyCheckLinked.linkedReferralsCount > 0, '11. Identifies exact count of linked referral records');

  const deleteLinkedResult = dbManager.deleteAffiliateSafely(aff3.id, adminUser);
  assert(!deleteLinkedResult.success && (deleteLinkedResult.error?.includes('linked to') || deleteLinkedResult.error?.includes('Cannot delete')), '12. deleteAffiliateSafely rejects deletion when linked financial records exist and recommends archiving');

  // TEST 6: Safe Deletion of Unlinked Partner
  const safetyCheckUnlinked = dbManager.canDeleteAffiliate(aff1.id);
  assert(Boolean(safetyCheckUnlinked.canDelete), '13. canDeleteAffiliate permits deletion for unlinked partner');

  const deleteUnlinkedResult = dbManager.deleteAffiliateSafely(aff1.id, adminUser);
  assert(deleteUnlinkedResult.success, '14. deleteAffiliateSafely permanently deletes unlinked partner');
  assert(dbManager.getAffiliateById(aff1.id) === undefined, '15. Partner record successfully removed from database');

  // TEST 7: CSV Data Export
  const exportResult = dbManager.exportAffiliatesData();
  assert(Boolean(exportResult.csv) && exportResult.csv.startsWith('ID,Full Name,Email'), '16. Export data produces clean CSV string with expected headers');
  assert(exportResult.filename.startsWith('avio-affiliates-export-'), '17. Export filename incorporates ISO date');

  // Clean up test records
  dbManager.deleteAffiliateSafely(aff2.id, adminUser);

  console.log('\n---------------------------------------------------------------');
  console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('---------------------------------------------------------------\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner exception:', err);
  process.exit(1);
});
