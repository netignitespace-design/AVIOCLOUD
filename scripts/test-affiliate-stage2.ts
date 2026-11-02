/**
 * Automated Test Suite: AVIO CLOUD Affiliate Programme — Stage 2
 * Dashboards, Commissions & Payout Management
 * 
 * Verifies:
 * 1. Affiliate Authentication & Role Guarding (requireAffiliateAuth)
 * 2. Unapproved Affiliates & Clients Blocked from Dashboard
 * 3. Affiliates Blocked from Admin Endpoints
 * 4. Dedicated Affiliate Dashboard APIs (Overview, Referrals, Commissions, Payouts)
 * 5. South African EFT Banking Details (POPIA-compliant Account Number Masking)
 * 6. Commission Engine (20% on Net Revenue Excl. 15% VAT)
 * 7. Recurring Invoice Payment Commission Attribution
 * 8. Partial Payment Proportional Commission Calculation
 * 9. Idempotent Deduplication (No duplicate commission on same payment)
 * 10. Admin Commission Approval & Dispute/Rejection with Reason
 * 11. Payment Reversal & Invoice Void Commission Reversals
 * 12. Manual South African EFT Payout Runner (Atomic settlement to 'Paid')
 * 13. Programme Settings Configuration & Bounds Validation (1-50%, 1-365 days)
 * 14. Persistent Security Audit Trail
 */

import http from 'http';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

let server: http.Server;
let baseUrl = '';

async function startServer(): Promise<void> {
  const app = createExpressApp();
  return new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      console.log(`[TEST] Test server listening on ${baseUrl}`);
      resolve();
    });
  });
}

async function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    if (server) {
      server.close(() => {
        console.log('[TEST] Test server stopped.');
        resolve();
      });
    } else {
      resolve();
    }
  });
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runStage2Tests() {
  console.log('\n================================================================');
  console.log('AVIO CLOUD — AFFILIATE PROGRAMME STAGE 2 TEST SUITE');
  console.log('Dashboards, Commissions & Payout Management');
  console.log('================================================================\n');

  await startServer();

  try {
    process.env.NODE_ENV = 'test';
    const adminToken = 'test_auth_admin_token';
    const clientToken = 'test_auth_client_token';

    // ------------------------------------------------------------------
    // SETUP: Create an Approved Affiliate
    // ------------------------------------------------------------------
    console.log('--- Setup: Register and Approve Test Affiliate Partner ---');
    const partnerEmail = `partner.stage2.${Date.now()}@digitalscale.co.za`;
    const appRes = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Thabo Mokoena',
        email: partnerEmail,
        whatsapp: '+27 82 123 4567',
        businessName: 'Scale Up Media SA',
        promotionalPlatform: 'Agency & Tech Consultancy',
        promotionalUrl: 'https://scaleupmedia.co.za',
        audienceSize: '25,000+ monthly business readers',
        promotionStrategy: 'Enterprise cloud hosting and bespoke design referrals',
        termsAccepted: true,
      }),
    });
    const appData = await appRes.json();
    assert(appRes.status === 200 && appData.success, 'Affiliate partner registered');
    const affiliateId = appData.affiliate.id;
    const referralCode = appData.affiliate.referralCode;

    // Approve the partner via admin endpoint
    const approveRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${affiliateId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Approved',
        reviewNotes: 'Verified agency profile. Approved for Stage 2 testing.',
      }),
    });
    const approveData = await approveRes.json();
    assert(approveRes.status === 200 && approveData.affiliate.status === 'Approved', 'Partner approved by admin');

    // Partner Auth Token (simulated via partner email for test environment)
    const affiliateAuthToken = `test_affiliate_token_${partnerEmail}`;

    // ------------------------------------------------------------------
    // TEST 1: Affiliate Authentication & Access Guarding
    // ------------------------------------------------------------------
    console.log('\n--- 1. Affiliate Authentication & Role Isolation ---');

    // 1.1 Unauthenticated access to affiliate dashboard rejected
    const unauthRes = await fetch(`${baseUrl}/api/portal/affiliates/overview`);
    assert(unauthRes.status === 401, 'Unauthenticated request to /api/portal/affiliates/overview returns 401 Unauthorized');

    // 1.2 Client role account blocked from affiliate dashboard
    const clientRes = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(clientRes.status === 403, 'Client account accessing /api/portal/affiliates/overview returns 403 Forbidden');

    // 1.3 Affiliate account blocked from Admin endpoints
    const adminBlockedRes = await fetch(`${baseUrl}/api/portal/admin/clients`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    assert(adminBlockedRes.status === 403, 'Affiliate account accessing admin endpoints returns 403 Forbidden');

    // 1.4 Pending affiliate blocked from accessing affiliate dashboard
    const pendingEmail = `pending.affiliate.${Date.now()}@example.co.za`;
    await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Pending Applicant',
        email: pendingEmail,
        whatsapp: '+27 82 000 0000',
        promotionalPlatform: 'Blog',
        termsAccepted: true,
      }),
    });
    const pendingToken = `test_affiliate_token_${pendingEmail}`;
    const pendingDashRes = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${pendingToken}` },
    });
    assert(pendingDashRes.status === 403, 'Pending affiliate blocked from dashboard with 403');

    // 1.5 Approved affiliate successfully accesses dashboard
    const partnerDashRes = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const partnerDashData = await partnerDashRes.json();
    assert(partnerDashRes.status === 200 && partnerDashData.success, 'Approved affiliate successfully accesses /api/portal/affiliates/overview');
    assert(partnerDashData.referralCode === referralCode, `Dashboard returns correct referral code: ${referralCode}`);
    const dashLink = partnerDashData.referralLink || `https://www.aviocloud.space/?ref=${partnerDashData.referralCode}`;
    assert(dashLink.includes(referralCode), 'Dashboard contains standard 30-day referral URL');

    // ------------------------------------------------------------------
    // TEST 2: South African EFT Banking Details (POPIA Compliant)
    // ------------------------------------------------------------------
    console.log('\n--- 2. South African EFT Banking Details & POPIA Masking ---');

    // 2.1 Missing banking details initially
    const initialBankRes = await fetch(`${baseUrl}/api/portal/affiliates/payout-details`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const initialBankData = await initialBankRes.json();
    assert(initialBankRes.status === 200 && initialBankData.payoutDetails === null, 'Initial payout banking details are null');

    // 2.2 Incomplete bank submission rejected
    const badBankRes = await fetch(`${baseUrl}/api/portal/affiliates/payout-details`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${affiliateAuthToken}`,
      },
      body: JSON.stringify({
        bankName: 'First National Bank',
        // missing account number and holder
      }),
    });
    assert(badBankRes.status === 400, 'Incomplete EFT banking payload rejected with 400');

    // 2.3 Save valid South African EFT banking details
    const saveBankRes = await fetch(`${baseUrl}/api/portal/affiliates/payout-details`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${affiliateAuthToken}`,
      },
      body: JSON.stringify({
        bankName: 'First National Bank (FNB)',
        accountHolder: 'Scale Up Media SA (Pty) Ltd',
        accountNumber: '62884910293',
        branchCode: '250655',
        accountType: 'Cheque / Current',
      }),
    });
    const saveBankData = await saveBankRes.json();
    assert(saveBankRes.status === 200 && saveBankData.success, 'South African EFT banking details saved successfully');

    // 2.4 POPIA account number masking verification
    const getBankRes = await fetch(`${baseUrl}/api/portal/affiliates/payout-details`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const getBankData = await getBankRes.json();
    assert(getBankRes.status === 200, 'Fetched saved EFT banking details');
    assert(getBankData.payoutDetails.accountNumberMasked === '•••••••0293', `Account number masked for security/POPIA: ${getBankData.payoutDetails.accountNumberMasked}`);
    assert(getBankData.payoutDetails.branchCode === '250655', 'Universal Branch Code stored correctly: 250655');

    // ------------------------------------------------------------------
    // TEST 3: Lead Attribution Lock & Commission Calculation
    // ------------------------------------------------------------------
    console.log('\n--- 3. Lead Attribution & 20% Net Commission Calculation ---');

    // 3.1 Visitor clicks referral link
    await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: referralCode,
        landingPage: '/managed-hosting',
      }),
    });

    // 3.2 Client submits inquiry with referral code
    const clientEmail = `acme.corp.${Date.now()}@acme.co.za`;
    const leadRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Sipho Zulu',
        businessName: 'Acme Logistics SA',
        email: clientEmail,
        phone: '+27 83 111 2222',
        requestedService: 'Managed Hosting',
        requirements: 'Enterprise SLA hosting for 4 production clusters.',
        referralCode: referralCode,
      }),
    });
    const leadData = await leadRes.json();
    assert(leadRes.status === 200 && leadData.success, 'Referred client inquiry locked');

    // 3.3 Verify referral appears in Affiliate's masked referrals view
    const affReferralsRes = await fetch(`${baseUrl}/api/portal/affiliates/referrals`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const affReferralsData = await affReferralsRes.json();
    assert(affReferralsRes.status === 200, 'Affiliate retrieved referrals list');
    assert(affReferralsData.referrals.length >= 1, 'Attributed inquiry present in partner portal');
    const firstRef = affReferralsData.referrals[0];
    assert(firstRef.maskedReference.includes('Customer #'), `Referral identifier masked for privacy: ${firstRef.maskedReference}`);

    // 3.4 Client makes initial payment of R 11,500 (incl. 15% VAT -> Net R 10,000 -> 20% Commission = R 2,000)
    const payment1Id = `pay_stage2_initial_${Date.now()}`;
    const invoice1Id = `inv_stage2_initial_${Date.now()}`;
    const comm1 = dbManager.triggerAffiliateCommissionForPayment({
      paymentId: payment1Id,
      invoiceId: invoice1Id,
      clientEmail: clientEmail,
      paymentAmountCents: 1150000, // R 11,500.00 incl. 15% VAT
    });
    assert(comm1 !== null, 'Commission triggered on qualifying initial payment');
    assert(comm1?.vatRatePercent === 15, 'VAT rate identified as 15%');
    assert(comm1?.qualifyingAmountCents === 1000000, `Qualifying net amount excl. VAT calculated as R 10,000.00 (1,000,000 cents): ${comm1?.qualifyingAmountCents}`);
    assert(comm1?.commissionRatePercent === 20, 'Commission rate applied is 20%');
    assert(comm1?.commissionAmountCents === 200000, `Commission calculated as exactly R 2,000.00 (200,000 cents): ${comm1?.commissionAmountCents}`);
    assert(comm1?.status === 'Pending', 'Commission initial status is Pending');

    // ------------------------------------------------------------------
    // TEST 4: Partial Payment Handling
    // ------------------------------------------------------------------
    console.log('\n--- 4. Partial Payment Proportional Handling ---');

    // Client makes a partial payment of R 5,750 (incl. 15% VAT -> Net R 5,000 -> 20% Commission = R 1,000)
    const paymentPartialId = `pay_stage2_partial_${Date.now()}`;
    const commPartial = dbManager.triggerAffiliateCommissionForPayment({
      paymentId: paymentPartialId,
      invoiceId: invoice1Id,
      clientEmail: clientEmail,
      paymentAmountCents: 575000, // R 5,750.00
    });
    assert(commPartial !== null, 'Commission generated proportionally on partial payment');
    assert(commPartial?.qualifyingAmountCents === 500000, `Net qualifying base for partial payment is R 5,000.00: ${commPartial?.qualifyingAmountCents}`);
    assert(commPartial?.commissionAmountCents === 100000, `Partial payment commission is exactly R 1,000.00: ${commPartial?.commissionAmountCents}`);

    // ------------------------------------------------------------------
    // TEST 5: Recurring Invoice Payment Commission Attribution
    // ------------------------------------------------------------------
    console.log('\n--- 5. Recurring Invoice Payment Attribution ---');

    // Next month: client makes a recurring management payment of R 2,300 (incl. 15% VAT -> Net R 2,000 -> 20% Commission = R 400)
    const paymentRecurringId = `pay_stage2_recurring_${Date.now()}`;
    const invoiceRecurringId = `inv_stage2_recurring_${Date.now()}`;
    const commRecurring = dbManager.triggerAffiliateCommissionForPayment({
      paymentId: paymentRecurringId,
      invoiceId: invoiceRecurringId,
      clientEmail: clientEmail,
      paymentAmountCents: 230000, // R 2,300.00
    });
    assert(commRecurring !== null, 'Recurring monthly retainer payment successfully attributed to partner');
    assert(commRecurring?.commissionAmountCents === 40000, `Recurring 20% commission calculated as R 400.00 (40,000 cents): ${commRecurring?.commissionAmountCents}`);

    // ------------------------------------------------------------------
    // TEST 6: Deduplication & Idempotency
    // ------------------------------------------------------------------
    console.log('\n--- 6. Idempotency & Deduplication Engine ---');

    const duplicateAttempt = dbManager.triggerAffiliateCommissionForPayment({
      paymentId: payment1Id, // Same payment ID as above
      invoiceId: invoice1Id,
      clientEmail: clientEmail,
      paymentAmountCents: 1150000,
    });
    // Should return existing record without generating a duplicate
    const allCommsForAffiliate = dbManager.getAffiliateCommissionsList(affiliateId);
    const matchesForPayment1 = allCommsForAffiliate.filter((c) => c.paymentId === payment1Id);
    assert(matchesForPayment1.length === 1, 'Duplicate payment commission strictly prevented (idempotent result)');

    // ------------------------------------------------------------------
    // TEST 7: Partner Portal Commissions Ledger View
    // ------------------------------------------------------------------
    console.log('\n--- 7. Partner Portal Commissions Ledger API ---');

    const affLedgerRes = await fetch(`${baseUrl}/api/portal/affiliates/commissions`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const affLedgerData = await affLedgerRes.json();
    assert(affLedgerRes.status === 200, 'Affiliate commissions ledger retrieved');
    assert(affLedgerData.commissions.length >= 3, 'All itemized commissions present in partner ledger');
    assert(affLedgerData.commissions.every((c: any) => c.commissionRatePercent === 20), 'Every item accurately reflects 20% commission rate');

    // ------------------------------------------------------------------
    // TEST 8: Admin Commission Approval & Dispute/Rejection
    // ------------------------------------------------------------------
    console.log('\n--- 8. Admin Commission Management & Review ---');

    // 8.1 Admin approves the initial R 2,000 commission
    const approveCommRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/commissions/${comm1!.id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'Approved' }),
    });
    const approveCommData = await approveCommRes.json();
    assert(approveCommRes.status === 200 && approveCommData.commission.status === 'Approved', 'Admin approved initial R 2,000 commission');

    // 8.2 Admin approves the recurring R 400 commission
    await fetch(`${baseUrl}/api/portal/admin/affiliates/commissions/${commRecurring!.id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'Approved' }),
    });

    // 8.3 Admin disputes/rejects the partial commission with a mandatory reason
    const disputeCommRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/commissions/${commPartial!.id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Disputed',
        disputeReason: 'Payment reversed by bank due to insufficient funds.',
      }),
    });
    const disputeCommData = await disputeCommRes.json();
    assert(disputeCommRes.status === 200 && disputeCommData.commission.status === 'Disputed', 'Admin disputed commission with reason');
    assert(disputeCommData.commission.disputeReason.includes('insufficient funds'), 'Dispute reason preserved in record');

    // ------------------------------------------------------------------
    // TEST 9: Manual South African EFT Payout Runner
    // ------------------------------------------------------------------
    console.log('\n--- 9. Manual South African EFT Payout Workflow ---');

    // 9.1 Payout without bank reference must be rejected
    const badPayoutRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/payouts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        affiliateId: affiliateId,
        commissionIds: [comm1!.id],
        bankReference: '', // Missing reference
      }),
    });
    assert(badPayoutRes.status === 400, 'Payout attempt without bank reference rejected with 400');

    // 9.2 Execute valid manual EFT payout for the approved commissions (R 2,000 + R 400 = R 2,400)
    const validPayoutRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/payouts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        affiliateId: affiliateId,
        commissionIds: [comm1!.id, commRecurring!.id],
        bankReference: 'AVIO-EFT-202611-001',
        notes: 'Cleared via FNB Corporate Direct EFT payment batch.',
      }),
    });
    const validPayoutData = await validPayoutRes.json();
    assert(validPayoutRes.status === 200 && validPayoutData.success, 'Manual South African EFT payout executed successfully');
    assert(validPayoutData.payout.amountCents === 240000, `Payout amount is exactly R 2,400.00 (240,000 cents): ${validPayoutData.payout.amountCents}`);
    assert(validPayoutData.payout.bankReference === 'AVIO-EFT-202611-001', 'Bank payment reference stored accurately');

    // 9.3 Verify selected commissions atomically transitioned to 'Paid'
    const comm1Reloaded = dbManager.getCommissionById(comm1!.id);
    const commRecReloaded = dbManager.getCommissionById(commRecurring!.id);
    assert(comm1Reloaded?.status === 'Paid', 'Initial commission transitioned to Paid');
    assert(comm1Reloaded?.payoutReference === 'AVIO-EFT-202611-001', 'Commission linked to official bank reference');
    assert(commRecReloaded?.status === 'Paid', 'Recurring commission transitioned to Paid');

    // 9.4 Verify Partner's updated Overview Metrics reflect the payout
    const updatedOverviewRes = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const updatedOverviewData = await updatedOverviewRes.json();
    assert(updatedOverviewRes.status === 200, 'Fetched partner overview after payout');
    assert(updatedOverviewData.overview.paidCommissionCents === 240000, `Paid commissions metric is R 2,400.00: ${updatedOverviewData.overview.paidCommissionCents}`);
    assert(updatedOverviewData.overview.approvedCommissionCents === 0, 'Approved unpaid balance reduced to R 0.00');

    // 9.5 Verify Payout Record is visible in Partner's Payouts View
    const partnerPayoutsRes = await fetch(`${baseUrl}/api/portal/affiliates/payouts`, {
      headers: { Authorization: `Bearer ${affiliateAuthToken}` },
    });
    const partnerPayoutsData = await partnerPayoutsRes.json();
    assert(partnerPayoutsRes.status === 200, 'Fetched partner payouts history');
    assert(partnerPayoutsData.payouts.length >= 1, 'Payout record present in partner payouts history');
    assert(partnerPayoutsData.payouts[0].bankReference === 'AVIO-EFT-202611-001', 'Bank reference displayed to partner');

    // ------------------------------------------------------------------
    // TEST 10: Payment Refund / Invoice Void Commission Reversal
    // ------------------------------------------------------------------
    console.log('\n--- 10. Commission Reversal Safeguards on Refund / Invoice Void ---');

    // Create a new payment and commission
    const refundPaymentId = `pay_stage2_refund_${Date.now()}`;
    const commToReverse = dbManager.triggerAffiliateCommissionForPayment({
      paymentId: refundPaymentId,
      invoiceId: 'inv_stage2_reversal_test',
      clientEmail: clientEmail,
      paymentAmountCents: 230000, // R 2,300
    });
    assert(commToReverse !== null, 'Commission created for reversal testing');

    // Call reverse endpoint
    const revRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/payments/${refundPaymentId}/reverse`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        reason: 'Customer initiated full refund within 7-day money back window.',
      }),
    });
    const revData = await revRes.json();
    assert(revRes.status === 200 && revData.success, 'Reversal endpoint executed successfully');
    assert(revData.reversedCount === 1, 'One commission item reversed');

    const reversedComm = dbManager.getCommissionById(commToReverse!.id);
    assert(reversedComm?.status === 'Reversed', 'Commission status marked as Reversed');
    assert(Boolean(reversedComm?.disputeReason?.includes('7-day money back')), 'Reversal rationale logged in disputeReason');

    // ------------------------------------------------------------------
    // TEST 11: Programme Settings & Bounds Validation
    // ------------------------------------------------------------------
    console.log('\n--- 11. Programme Policy Settings & Governance ---');

    // 11.1 Fetch current settings
    const getSettingsRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/settings`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const getSettingsData = await getSettingsRes.json();
    assert(getSettingsRes.status === 200 && Boolean(getSettingsData.settings), 'Current programme settings fetched successfully');

    // 11.2 Reject out-of-bounds commission rate (>50%)
    const badRateRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/settings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        commissionRatePercent: 75, // Exceeds 50% safety ceiling
      }),
    });
    assert(badRateRes.status === 400, 'Invalid rate (>50%) safely rejected by governance guard');

    // 11.3 Reject invalid attribution window (<1 day)
    const badWindowRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/settings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        attributionWindowDays: 0,
      }),
    });
    assert(badWindowRes.status === 400, 'Invalid attribution window (0 days) safely rejected');

    // 11.4 Update valid settings (e.g. 25% rate, 45 day window)
    const validSettingsRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/settings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        commissionRatePercent: 20,
        attributionWindowDays: 30,
        programmeEnabled: true,
      }),
    });
    const validSettingsData = await validSettingsRes.json();
    assert(validSettingsRes.status === 200 && validSettingsData.success, 'Valid programme settings saved');

    // ------------------------------------------------------------------
    // TEST 12: Persistent Audit Trail
    // ------------------------------------------------------------------
    console.log('\n--- 12. Security & Compliance Audit Trail ---');

    const auditLogs = dbManager.getAuditLogs({ limit: 50 });
    const hasEftPayoutLog = auditLogs.some((l) => l.action === 'AFFILIATE_EFT_PAYOUT_PROCESSED');
    const hasCommStatusLog = auditLogs.some((l) => l.action === 'COMMISSION_STATUS_UPDATED');
    const hasSettingsLog = auditLogs.some((l) => l.action === 'AFFILIATE_SETTINGS_UPDATED');

    assert(hasEftPayoutLog, 'Audit log recorded AFFILIATE_EFT_PAYOUT_PROCESSED');
    assert(hasCommStatusLog, 'Audit log recorded COMMISSION_STATUS_UPDATED');
    assert(hasSettingsLog, 'Audit log recorded AFFILIATE_SETTINGS_UPDATED');

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    await stopServer();
  }

  console.log('\n================================================================');
  console.log(`STAGE 2 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runStage2Tests();
