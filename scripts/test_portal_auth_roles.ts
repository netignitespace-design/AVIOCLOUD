import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3000';

async function runTests() {
  console.log('==================================================');
  console.log('AVIO CLOUD PORTAL AUTH & ROLE RESOLUTION TEST SUITE');
  console.log('==================================================\n');

  const testCases = [
    {
      name: 'Test 1: Active super_admin logs in -> Admin Portal',
      token: 'test_auth_super_admin',
      endpoint: '/api/portal/stats',
      expectedStatus: 200,
      validate: (data: any) => data.success === true,
    },
    {
      name: 'Test 2: Active client logs in -> Client Portal',
      token: 'test_auth_client',
      endpoint: '/api/portal/projects',
      expectedStatus: 200,
      validate: (data: any) => data.success === true,
    },
    {
      name: 'Test 3: Approved active affiliate logs in -> Affiliate Portal',
      token: 'test_affiliate_token_partner@aviocloud.space',
      endpoint: '/api/portal/affiliate/overview',
      expectedStatus: 200,
      validate: (data: any) => data.success === true,
    },
    {
      name: 'Test 4: Unapproved affiliate logs in -> Access Denied / 403',
      token: 'test_auth_unapproved_affiliate',
      endpoint: '/api/portal/affiliate/overview',
      expectedStatus: 403,
      validate: (data: any) => data.success === false,
    },
    {
      name: 'Test 5: Inactive administrator logs in -> Access Denied / 403',
      token: 'test_auth_inactive_admin',
      endpoint: '/api/portal/stats',
      expectedStatus: 403,
      validate: (data: any) => data.success === false,
    },
    {
      name: 'Test 6: User without valid portal record logs in -> Access Denied / 403',
      token: 'test_auth_no_portal',
      endpoint: '/api/portal/stats',
      expectedStatus: 403,
      validate: (data: any) => data.success === false,
    },
    {
      name: 'Test 7: Client opens Admin Portal API -> 403 Forbidden',
      token: 'test_auth_client',
      endpoint: '/api/portal/stats',
      expectedStatus: 403,
      validate: (data: any) => data.success === false,
    },
    {
      name: 'Test 8: Affiliate opens Client Portal API -> 403 Forbidden',
      token: 'test_affiliate_token_partner@aviocloud.space',
      endpoint: '/api/portal/projects',
      expectedStatus: 403,
      validate: (data: any) => data.success === false,
    },
    {
      name: 'Test 9: Dual Admin + Client user resolves both roles',
      token: 'test_auth_super_admin_dual',
      endpoint: '/api/portal/me',
      expectedStatus: 200,
      validate: (data: any) => data.success === true && data.user.availableRoles.includes('admin') && data.user.availableRoles.includes('client'),
    },
  ];

  let passed = 0;
  let failed = 0;

  for (const tc of testCases) {
    try {
      const res = await fetch(`${BASE_URL}${tc.endpoint}`, {
        headers: {
          'Authorization': `Bearer ${tc.token}`,
          'Content-Type': 'application/json',
        },
      });

      const json: any = await res.json().catch(() => ({}));
      const statusOk = res.status === tc.expectedStatus;
      const validOk = tc.validate(json);

      if (statusOk && validOk) {
        console.log(`[PASS] ${tc.name}`);
        passed++;
      } else {
        console.log(`[FAIL] ${tc.name}`);
        console.log(`       Expected HTTP ${tc.expectedStatus}, got ${res.status}`);
        console.log(`       Response body:`, JSON.stringify(json, null, 2));
        failed++;
      }
    } catch (err: any) {
      console.log(`[FAIL] ${tc.name}`);
      console.log(`       Error:`, err.message);
      failed++;
    }
  }

  console.log('\n==================================================');
  console.log(`TEST RUN COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
