process.env.NODE_ENV = 'test';

import http from 'http';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

let server: http.Server;
let port: number;
let baseUrl: string;

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    process.exit(1);
  } else {
    console.log(`  ✓ PASS: ${message}`);
  }
}

async function request(path: string, options: { method?: string; headers?: Record<string, string>; body?: any } = {}) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // not JSON
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('================================================================');
  console.log('AVIO CLOUD — AFFILIATE LOGIN & AUTHENTICATION INTEGRATION TEST');
  console.log('================================================================');

  const app = createExpressApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      port = (server.address() as any).port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`[TEST] Test server listening on ${baseUrl}`);
      resolve();
    });
  });

  try {
    // 1. Verify credential validation on POST /api/portal/auth/login
    console.log('\n--- 1. Credential Enforcement on Login API ---');
    const emptyLogin = await request('/api/portal/auth/login', {
      method: 'POST',
      body: {},
    });
    assert(emptyLogin.status === 400, 'Empty login payload rejected with 400 Bad Request');
    assert(emptyLogin.data.error.includes('Email and password are required'), 'Validation error message returned');

    const missingPass = await request('/api/portal/auth/login', {
      method: 'POST',
      body: { email: 'partner@example.com' },
    });
    assert(missingPass.status === 400, 'Missing password rejected with 400 Bad Request');

    // 2. Unauthenticated access to protected affiliate routes
    console.log('\n--- 2. Route Protection on Affiliate Endpoints ---');
    const unauthMe = await request('/api/portal/affiliates/me');
    assert(unauthMe.status === 401, 'Unauthenticated /affiliates/me rejected with 401 Unauthorized');

    const unauthOverview = await request('/api/portal/affiliates/overview');
    assert(unauthOverview.status === 401, 'Unauthenticated /affiliates/overview rejected with 401 Unauthorized');

    const unauthReferrals = await request('/api/portal/affiliates/referrals');
    assert(unauthReferrals.status === 401, 'Unauthenticated /affiliates/referrals rejected with 401 Unauthorized');

    // 3. Status restriction tests: Pending affiliate account
    console.log('\n--- 3. Status-Restricted Partner Accounts ---');
    const ts = Date.now();
    const pendingEmail = `pending_aff_${ts}@example.com`;
    const pendingAff = dbManager.createAffiliateApplication({
      fullName: 'Pending Applicant',
      email: pendingEmail,
      whatsapp: '+27 82 111 2222',
      promotionalPlatform: 'LinkedIn Tech Influencer',
      termsAccepted: true,
    });
    assert(pendingAff.success && pendingAff.affiliate?.status === 'Pending', 'Pending affiliate record created');

    const pendingAccess = await request('/api/portal/affiliates/overview', {
      headers: { Authorization: `Bearer test_affiliate_token_${pendingAff.affiliate!.email}` },
    });
    assert(pendingAccess.status === 403, 'Pending affiliate blocked from dashboard with 403 Forbidden');
    assert(pendingAccess.data.error.includes('Pending'), 'Informative status message explaining Pending review state returned');

    // 4. Status restriction tests: Suspended affiliate account
    dbManager.updateAffiliateStatus(pendingAff.affiliate!.id, 'Suspended', 'Policy violation');
    const suspendedAccess = await request('/api/portal/affiliates/overview', {
      headers: { Authorization: `Bearer test_affiliate_token_${pendingAff.affiliate!.email}` },
    });
    assert(suspendedAccess.status === 403, 'Suspended affiliate blocked from dashboard with 403 Forbidden');
    assert(suspendedAccess.data.error.includes('Suspended'), 'Informative status message explaining Suspended state returned');

    // 5. Approved affiliate access to dashboard and all views
    console.log('\n--- 4. Approved Partner Dashboard Access ---');
    const approvedEmail = `elena.partner_${ts}@aviocloud-affiliate.co.za`;
    const approvedAff = dbManager.createAffiliateApplication({
      fullName: 'Elena Rostova',
      email: approvedEmail,
      whatsapp: '+27 71 888 9999',
      promotionalPlatform: 'FinTech Newsletter',
      termsAccepted: true,
    });
    assert(approvedAff.success, 'New partner application submitted');
    dbManager.updateAffiliateStatus(approvedAff.affiliate!.id, 'Approved', 'Verified verified partner');

    const approvedOverview = await request('/api/portal/affiliates/overview', {
      headers: { Authorization: `Bearer test_affiliate_token_${approvedAff.affiliate!.email}` },
    });
    assert(approvedOverview.status === 200, 'Approved partner successfully accesses /affiliates/overview');
    assert(approvedOverview.data.success === true, 'Dashboard response returns success: true');
    assert(Boolean(approvedOverview.data.referralCode), 'Referral code returned in overview');

    const approvedReferrals = await request('/api/portal/affiliates/referrals', {
      headers: { Authorization: `Bearer test_affiliate_token_${approvedAff.affiliate!.email}` },
    });
    assert(approvedReferrals.status === 200, 'Approved partner accesses /affiliates/referrals');
    assert(Array.isArray(approvedReferrals.data.referrals), 'Referrals returned as array');

    const approvedCommissions = await request('/api/portal/affiliates/commissions', {
      headers: { Authorization: `Bearer test_affiliate_token_${approvedAff.affiliate!.email}` },
    });
    assert(approvedCommissions.status === 200, 'Approved partner accesses /affiliates/commissions');
    assert(Array.isArray(approvedCommissions.data.commissions), 'Commissions returned as array');

    // 6. Dual-role test (User is both a Client and an Affiliate)
    console.log('\n--- 5. Dual-Role (Client + Affiliate) Support ---');
    const dualEmail = `dual.partner.client_${ts}@apexlaw.co.za`;
    const dualAff = dbManager.createAffiliateApplication({
      fullName: 'Michael Vance Partner',
      email: dualEmail,
      whatsapp: '+27 11 000 0000',
      promotionalPlatform: 'Legal Tech Network',
      termsAccepted: true,
    });
    dbManager.updateAffiliateStatus(dualAff.affiliate!.id, 'Approved', 'Dual role approved');

    // Access affiliate routes with dual role token
    const dualAffAccess = await request('/api/portal/affiliates/overview', {
      headers: { Authorization: `Bearer test_affiliate_token_${dualEmail}` },
    });
    assert(dualAffAccess.status === 200, 'Dual-role user accesses Affiliate Portal overview');

    // 7. Supabase Auth UID linking verification
    console.log('\n--- 6. Auth UID Linking Verification ---');
    const testSbUid = 'usr_sb_auth_99182a';
    const linkResult = dbManager.linkAffiliateUserId(approvedAff.affiliate!.id, testSbUid);
    assert(linkResult === true, 'linkAffiliateUserId returns true when associating UID');
    const linkedAff = dbManager.getAffiliateByUserId(testSbUid);
    assert(linkedAff?.id === approvedAff.affiliate!.id, 'Affiliate retrieved by linked Supabase user_id');

    // 8. Regression Protection: Client and Admin Login & Portal Endpoints
    console.log('\n--- 7. Client & Admin Login Regression Protection ---');
    const clientAccess = await request('/api/portal/projects', {
      headers: { Authorization: 'Bearer test_auth_client' },
    });
    assert(clientAccess.status === 200, 'Client portal /api/portal/projects accessible to client role');

    const adminAccess = await request('/api/portal/admin/overview', {
      headers: { Authorization: 'Bearer test_auth_admin' },
    });
    assert(adminAccess.status === 200, 'Admin portal /api/portal/admin/overview accessible to admin role');

    console.log('\n================================================================');
    console.log('AFFILIATE LOGIN & AUTHENTICATION INTEGRATION: ALL TESTS PASSED!');
    console.log('================================================================');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
