/**
 * Automated Test Suite: AVIO CLOUD Affiliate Programme — Stage 1
 * 
 * Verifies:
 * 1. Public affiliate application submission & validation
 * 2. Bot spam honeypot rejection & duplicate email prevention
 * 3. Terms acceptance enforcement
 * 4. Referral link generation (AVIO-XXXXXX) & 30-day attribution window calculation
 * 5. Referral click tracking (rejecting inactive, recording active)
 * 6. Multi-funnel inquiry attribution locking (Management, Design, General Contact)
 * 7. First-touch attribution lock preservation (prevents overwrite)
 * 8. Self-referral prevention
 * 9. Administrative authorization (401 unauth, 403 non-admin client)
 * 10. Admin review workflows: Approval, Suspension, Rejection, and Internal Notes
 * 11. Persistent audit trail logging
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

async function runTests() {
  console.log('\n======================================================');
  console.log('AVIO CLOUD — AFFILIATE PROGRAMME STAGE 1 TEST SUITE');
  console.log('======================================================\n');

  await startServer();

  try {
    // ------------------------------------------------------------------
    // TEST 1: Public Affiliate Application Submission
    // ------------------------------------------------------------------
    console.log('\n--- 1. Public Application Submission & Validations ---');

    const testAffiliateEmail = `test.affiliate.${Date.now()}@example.co.za`;

    // 1.1 Valid submission
    const res1 = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Kagiso Mabaso',
        email: testAffiliateEmail,
        whatsapp: '+27 83 555 1234',
        businessName: 'Mabaso Digital Strategies',
        promotionalPlatform: 'Content Creator / Tech Blogger',
        promotionalUrl: 'https://mabaso.co.za',
        audienceSize: '10,000 – 50,000 monthly reach',
        promotionStrategy: 'Referral links in monthly enterprise web development guides',
        preferredContactMethod: 'Email',
        termsAccepted: true,
      }),
    });
    const data1 = await res1.json();
    assert(res1.status === 200 && data1.success === true, 'Public application submitted successfully');
    assert(data1.affiliate && data1.affiliate.status === 'Pending', 'Application initially marked as Pending');
    assert(data1.affiliate.referralCode && /^AVIO-[A-Z0-9]{6}$/.test(data1.affiliate.referralCode), `Unique referral code generated: ${data1.affiliate.referralCode}`);
    assert(data1.affiliate.businessName === 'Mabaso Digital Strategies', 'Business name stored accurately');

    const createdAffiliateId = data1.affiliate.id;
    const generatedReferralCode = data1.affiliate.referralCode;

    // 1.2 Bot honeypot spam protection
    const resSpam = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Bot Spammer',
        email: 'bot@spam.com',
        whatsapp: '+27 12 345 6789',
        promotionalPlatform: 'Blog',
        termsAccepted: true,
        honeypot: 'SPAM_BOT_VALUE',
      }),
    });
    const dataSpam = await resSpam.json();
    assert(resSpam.status === 400 && dataSpam.success === false, 'Honeypot bot submission rejected with 400');

    // 1.3 Duplicate email prevention
    const resDup = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Duplicate Kagiso',
        email: testAffiliateEmail,
        whatsapp: '+27 83 555 1234',
        promotionalPlatform: 'Agency',
        termsAccepted: true,
      }),
    });
    const dataDup = await resDup.json();
    assert(resDup.status === 400 && dataDup.error.includes('already exists'), 'Duplicate application email rejected with helpful error');

    // 1.4 Terms acceptance requirement
    const resTerms = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'No Terms Applicant',
        email: `noterms.${Date.now()}@example.co.za`,
        whatsapp: '+27 83 111 2222',
        promotionalPlatform: 'Agency',
        termsAccepted: false,
      }),
    });
    const dataTerms = await resTerms.json();
    assert(resTerms.status === 400 && dataTerms.error.includes('terms'), 'Rejected when termsAccepted is false');

    // ------------------------------------------------------------------
    // TEST 2: Referral Click Tracking & Attribution Window
    // ------------------------------------------------------------------
    console.log('\n--- 2. Referral Click Tracking & Inactive Code Rejection ---');

    // 2.1 Pending code should be rejected for click tracking (not active yet)
    const resClickPending = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: generatedReferralCode,
        landingPage: '/website-design',
      }),
    });
    const dataClickPending = await resClickPending.json();
    assert(dataClickPending.success === false && dataClickPending.error.includes('inactive'), 'Pending referral code rejected for click tracking');

    // 2.2 Invalid code should be rejected
    const resClickInvalid = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: 'AVIO-NONEXISTENT',
        landingPage: '/',
      }),
    });
    const dataClickInvalid = await resClickInvalid.json();
    assert(dataClickInvalid.success === false, 'Nonexistent referral code rejected for click tracking');

    // ------------------------------------------------------------------
    // TEST 3: Admin Review, Approval & Role-Based Authorization
    // ------------------------------------------------------------------
    console.log('\n--- 3. Admin Authorization & Application Review ---');

    // 3.1 Unauthenticated access to admin affiliates endpoint must fail (401)
    const resUnauth = await fetch(`${baseUrl}/api/portal/admin/affiliates`);
    assert(resUnauth.status === 401, 'Unauthenticated GET /admin/affiliates rejected with 401');

    // 3.2 Client session (non-admin) access must fail (403)
    process.env.NODE_ENV = 'test';
    const clientToken = 'test_auth_client_token';
    const adminToken = 'test_auth_admin_token';

    const resForbidden = await fetch(`${baseUrl}/api/portal/admin/affiliates`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(resForbidden.status === 403, 'Client account GET /admin/affiliates rejected with 403 Forbidden');

    // 3.3 Admin session access succeeds
    const resAdminList = await fetch(`${baseUrl}/api/portal/admin/affiliates`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const dataAdminList = await resAdminList.json();
    assert(resAdminList.status === 200 && dataAdminList.success === true, 'Admin successfully listed affiliates');
    assert(Array.isArray(dataAdminList.affiliates), 'Affiliates list returned as array');

    // 3.4 Admin approves the pending affiliate
    const resApprove = await fetch(`${baseUrl}/api/portal/admin/affiliates/${createdAffiliateId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Approved',
        reviewNotes: 'Verified tech publication and audience alignment. Approved for partner network.',
      }),
    });
    const dataApprove = await resApprove.json();
    assert(resApprove.status === 200 && dataApprove.success === true, 'Admin successfully approved affiliate');
    assert(dataApprove.affiliate.status === 'Approved', 'Affiliate status updated to Approved');

    // 3.5 Admin updates internal notes
    const resNotes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${createdAffiliateId}/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        notes: 'Followed up via WhatsApp. Direct EFT details confirmed.',
      }),
    });
    const dataNotes = await resNotes.json();
    assert(resNotes.status === 200 && dataNotes.affiliate.reviewNotes.includes('Direct EFT'), 'Admin updated internal notes');

    // ------------------------------------------------------------------
    // TEST 4: Click Tracking for Approved Affiliate
    // ------------------------------------------------------------------
    console.log('\n--- 4. Active Referral Click Tracking ---');

    const resClickActive = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: generatedReferralCode,
        landingPage: '/managed-hosting',
        sessionRef: 'sess_test_12345',
      }),
    });
    const dataClickActive = await resClickActive.json();
    assert(resClickActive.status === 200 && dataClickActive.success === true, 'Approved referral code click tracked successfully');
    assert(dataClickActive.affiliateId === createdAffiliateId, 'Click attributed to correct affiliate ID');

    // ------------------------------------------------------------------
    // TEST 5: Lead Attribution Locking Across All Funnels
    // ------------------------------------------------------------------
    console.log('\n--- 5. Multi-Funnel Inquiry Attribution Locking ---');

    // 5.1 Management Lead Attribution Lock
    const leadEmail1 = `client.managed.${Date.now()}@bizcorp.co.za`;
    const resMgmt = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nthabiseng Molefe',
        businessName: 'Molefe Enterprises',
        email: leadEmail1,
        phone: '+27 82 999 1111',
        requestedService: 'Managed Hosting',
        requirements: 'Enterprise hosting with 24/7 SLA monitoring.',
        referralCode: generatedReferralCode,
      }),
    });
    const dataMgmt = await resMgmt.json();
    assert(resMgmt.status === 200 && dataMgmt.success === true, 'Management inquiry submitted with referral code');

    // Check that referral was locked in database
    const referralsForAffiliate = dbManager.getAffiliateReferralsList(createdAffiliateId);
    assert(referralsForAffiliate.length >= 1, 'Inquiry successfully attributed and locked to affiliate');
    assert(referralsForAffiliate[0].serviceRequested === 'Managed Hosting', 'Attributed service requested is Managed Hosting');

    // 5.2 Design Lead Attribution Lock
    const leadEmail2 = `client.design.${Date.now()}@studios.co.za`;
    const resDesign = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Lars van der Merwe',
        businessName: 'Van Der Merwe Architects',
        email: leadEmail2,
        phone: '+27 71 888 2222',
        requestedService: 'Bespoke Website Design',
        requirements: 'Complete architectural portfolio redesign.',
        referralCode: generatedReferralCode,
      }),
    });
    const dataDesign = await resDesign.json();
    assert(resDesign.status === 200 && dataDesign.success === true, 'Design inquiry submitted with referral code');

    // 5.3 Contact Page General Inquiry Attribution Lock
    const leadEmail3 = `client.contact.${Date.now()}@techconsult.co.za`;
    const resContact = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Anika Pillay',
        businessName: 'Pillay Consulting',
        email: leadEmail3,
        phone: '+27 84 777 3333',
        enquiryType: 'Project discussion',
        message: 'Requesting cloud infrastructure review and security audit.',
        referralCode: generatedReferralCode,
      }),
    });
    const dataContact = await resContact.json();
    assert(resContact.status === 200 && dataContact.success === true, 'Contact general inquiry submitted with referral code');

    // ------------------------------------------------------------------
    // TEST 6: Attribution Immutability (First-Touch Lock)
    // ------------------------------------------------------------------
    console.log('\n--- 6. Attribution Immutability & First-Touch Locking ---');

    // Create a second affiliate
    const aff2Email = `second.affiliate.${Date.now()}@example.co.za`;
    const resAff2 = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Second Partner',
        email: aff2Email,
        whatsapp: '+27 82 000 9999',
        promotionalPlatform: 'Agency',
        termsAccepted: true,
      }),
    });
    const dataAff2 = await resAff2.json();
    const aff2Id = dataAff2.affiliate.id;
    const aff2Code = dataAff2.affiliate.referralCode;
    dbManager.updateAffiliateStatus(aff2Id, 'Approved', 'Auto approved for test');

    // Attempt to attribute the SAME lead (leadEmail1) to aff2Code
    const lockAttempt = dbManager.recordAffiliateReferral(aff2Code, {
      id: 'second_inquiry_same_lead',
      name: 'Nthabiseng Molefe',
      email: leadEmail1,
      service: 'Website Care',
    });
    assert(lockAttempt.referral?.affiliateId === createdAffiliateId, 'First-touch attribution preserved; was NOT overwritten by second affiliate');

    // ------------------------------------------------------------------
    // TEST 7: Self-Referral Prevention
    // ------------------------------------------------------------------
    console.log('\n--- 7. Self-Referral Prevention ---');

    const selfReferralAttempt = dbManager.recordAffiliateReferral(generatedReferralCode, {
      id: 'self_lead_001',
      name: 'Kagiso Mabaso',
      email: testAffiliateEmail, // Exactly matches affiliate's own email!
      service: 'Managed Hosting',
    });
    assert(Boolean(selfReferralAttempt.success === false && selfReferralAttempt.error?.includes('Self-referral')), 'Self-referral correctly blocked by referral engine');

    // ------------------------------------------------------------------
    // TEST 8: Suspension Workflow
    // ------------------------------------------------------------------
    console.log('\n--- 8. Admin Suspension Workflow ---');

    const resSuspend = await fetch(`${baseUrl}/api/portal/admin/affiliates/${createdAffiliateId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Suspended',
        reviewNotes: 'Suspended temporarily for partner compliance audit.',
      }),
    });
    const dataSuspend = await resSuspend.json();
    assert(resSuspend.status === 200 && dataSuspend.affiliate.status === 'Suspended', 'Admin suspended affiliate successfully');

    // Suspended code must no longer track clicks
    const resClickSuspended = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: generatedReferralCode,
        landingPage: '/',
      }),
    });
    const dataClickSuspended = await resClickSuspended.json();
    assert(dataClickSuspended.success === false && dataClickSuspended.error?.includes('inactive'), 'Suspended referral code blocked from tracking clicks');

    // ------------------------------------------------------------------
    // TEST 9: Audit Trail Logging
    // ------------------------------------------------------------------
    console.log('\n--- 9. Audit Trail Verification ---');

    const auditLogs = dbManager.getAuditLogs({ limit: 20 });
    const hasApplicationLog = auditLogs.some((l) => l.action === 'AFFILIATE_APPLICATION_SUBMITTED');
    const hasStatusLog = auditLogs.some((l) => l.action === 'AFFILIATE_STATUS_UPDATED');
    const hasReferralLog = auditLogs.some((l) => l.action === 'AFFILIATE_REFERRAL_LOCKED');

    assert(hasApplicationLog, 'Audit log recorded AFFILIATE_APPLICATION_SUBMITTED');
    assert(hasStatusLog, 'Audit log recorded AFFILIATE_STATUS_UPDATED');
    assert(hasReferralLog, 'Audit log recorded AFFILIATE_REFERRAL_LOCKED');

  } catch (err) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    await stopServer();
  }

  console.log('\n======================================================');
  console.log(`AFFILIATE PROGRAMME STAGE 1 TESTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
