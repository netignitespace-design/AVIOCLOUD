import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

process.env.NODE_ENV = 'test';

async function runTests() {
  console.log('====================================================');
  console.log('AVIO CLOUD — STRICT PORTAL AUTH & ROLE SEPARATION TEST');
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
    const adminToken = 'test_auth_admin_role_test';
    const clientToken = 'test_auth_client_role_test';
    const pendingToken = 'test_auth_pending_role_test';
    const affiliateToken = 'test_affiliate_token_partner@test.com';

    // 1. Admin login is rejected by Client Portal API endpoints
    const adminClientRes = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminClientRes.status === 403, '1. Admin login / access is strictly rejected by Client Portal (403)');

    // 2. Affiliate login is rejected by Client Portal API endpoints
    const affiliateClientRes = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${affiliateToken}` },
    });
    assert(affiliateClientRes.status === 403, '2. Affiliate login / access is strictly rejected by Client Portal (403)');

    // 3. Approved client login succeeds on Client Portal
    const clientRes = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(clientRes.status === 200, '3. Approved client login / access succeeds on Client Portal (200 OK)');

    // 4. Pending or inactive client login is rejected by Client Portal
    const pendingClientRes = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${pendingToken}` },
    });
    assert(pendingClientRes.status === 403, '4. Pending or inactive client account is rejected by Client Portal (403)');

    // 5. Existing admin sessions cannot enter client routes (cross-portal isolation)
    const adminSessionClientAccess = await fetch(`${baseUrl}/api/portal/projects`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminSessionClientAccess.status === 403, '5. Existing admin sessions cannot enter client routes (403 Forbidden)');

    // 6. Direct API requests without auth cannot bypass client authorization
    const unauthClientRes = await fetch(`${baseUrl}/api/portal/overview`);
    assert(unauthClientRes.status === 401, '6. Direct unauthenticated API requests to client portal are rejected with 401');

    // 7. Role verification persistence check (simulating session refresh/reopening)
    const refreshCheckRes = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(refreshCheckRes.status === 403, '7. Page refresh or session re-evaluation does not bypass role verification (403)');

  } catch (err: any) {
    console.error('Fatal error during strict auth test run:', err);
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
