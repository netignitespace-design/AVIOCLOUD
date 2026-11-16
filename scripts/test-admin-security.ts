import { createExpressApp } from '../server/app.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import http from 'http';
import fs from 'fs';
import path from 'path';

function createOverviewMockSupabase() {
  const makeBuilder = () => {
    const res = { data: [], count: 0, error: null };
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      in: () => builder,
      not: () => builder,
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (val: any) => void) => resolve(res),
    };
    return builder;
  };
  return {
    from: () => makeBuilder(),
  };
}

async function runTests() {
  console.log('🧪 Starting AVIO CLOUD Private Admin Access & Security Test Suite...\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // --- 1. Static Audit of Public Links ---
  console.log('--- Phase 1: Static Public Surface Audit ---');
  const footerContent = fs.readFileSync(path.join(process.cwd(), 'src/components/Footer.tsx'), 'utf-8');
  assert(!footerContent.includes('/admin/login') && !footerContent.includes('/admin'), 'Footer contains zero administrator links');

  const clientLoginContent = fs.readFileSync(path.join(process.cwd(), 'src/pages/LoginPage.tsx'), 'utf-8');
  assert(!clientLoginContent.includes('/admin/login') && !clientLoginContent.includes('Sign in to Admin Console'), 'Client LoginPage contains zero administrator links or staff toggles');

  const appContent = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf-8');
  assert(!appContent.includes("path === '/admin/login'"), 'App.tsx does not mount public admin/login route with public layout');

  // --- 2. Live HTTP Route Protection & Role Verification ---
  console.log('\n--- Phase 2: Live Backend Authorization & Role Guards ---');
  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(3097, () => resolve());
  });

  const baseUrl = 'http://localhost:3097';

  try {
    // A. Unauthenticated request to protected admin endpoints must be rejected (401)
    const resNoAuth1 = await fetch(`${baseUrl}/api/portal/admin/overview`);
    assert(resNoAuth1.status === 401, 'Unauthenticated request to /api/portal/admin/overview is rejected (401)');

    const resNoAuth2 = await fetch(`${baseUrl}/api/portal/admin/management-leads`);
    assert(resNoAuth2.status === 401, 'Unauthenticated request to /api/portal/admin/management-leads is rejected (401)');

    const resNoAuth3 = await fetch(`${baseUrl}/api/portal/admin/clients`);
    assert(resNoAuth3.status === 401, 'Unauthenticated request to /api/portal/admin/clients is rejected (401)');

    // Use test tokens in isolated test environment (process.env.NODE_ENV = 'test')
    process.env.NODE_ENV = 'test';
    const clientToken = 'test_auth_client_token';
    const adminToken = 'test_auth_admin_token';

    // B. Authenticated Client attempting to access admin endpoints must be rejected (403 Forbidden)
    const resClientAdmin1 = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(resClientAdmin1.status === 403, 'Client token is denied access to /api/portal/admin/overview (403 Forbidden)');

    const resClientAdmin2 = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(resClientAdmin2.status === 403, 'Client token is denied access to /api/portal/admin/management-leads (403 Forbidden)');

    const resClientAdmin3 = await fetch(`${baseUrl}/api/portal/admin/clients`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(resClientAdmin3.status === 403, 'Client token is denied access to /api/portal/admin/clients (403 Forbidden)');

    // C. Client is still permitted to access their own client portal endpoints (200 OK)
    const resClientOverview = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(resClientOverview.status === 200, 'Client token can access /api/portal/overview for client portal');

    // D. Authorized Administrator access:
    //    1) In non-production (NODE_ENV=test), /api/portal/admin/overview falls back cleanly when Supabase is unconfigured (200 OK),
    //       while in NODE_ENV=production it MUST fail closed (401 for test tokens, 503 when Supabase is unavailable).
    const resAdminOverviewNonProd = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      resAdminOverviewNonProd.status === 200,
      'Non-production /api/portal/admin/overview uses isolated fallback (200 OK) when Supabase is absent',
      `Actual HTTP ${resAdminOverviewNonProd.status}`
    );

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const resProdTestToken = await fetch(`${baseUrl}/api/portal/admin/overview`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const resProdUnconfigured = await fetch(`${baseUrl}/api/portal/admin/overview`, {
        headers: { Authorization: 'Bearer prod_jwt_placeholder' },
      });
      assert(
        resProdTestToken.status === 401 && resProdUnconfigured.status === 503,
        'Production /api/portal/admin/overview rejects test tokens (401) and fails closed (503) when Supabase is absent',
        `Actual HTTP test=${resProdTestToken.status}, prod=${resProdUnconfigured.status}`
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }

    //    2) With privileged Supabase client configured (mocked), /api/portal/admin/overview returns 200 OK
    setSupabaseAdminOverrideForTests(createOverviewMockSupabase());
    const resAdminOverview = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminOverviewBody = await resAdminOverview.json();
    assert(
      resAdminOverview.status === 200 && adminOverviewBody.success === true,
      'Admin token can access /api/portal/admin/overview (200 OK) when Supabase is configured',
      `Actual HTTP ${resAdminOverview.status}`
    );

    //    3) Confirm role guards remain enforced even when Supabase is configured
    const resClientAdminOverviewWithSb = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(
      resClientAdminOverviewWithSb.status === 403,
      'Client token remains blocked from /api/portal/admin/overview (403 Forbidden) when Supabase is configured'
    );
    setSupabaseAdminOverrideForTests(null);

    const resAdminLeads = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(resAdminLeads.status === 200, 'Admin token can access /api/portal/admin/management-leads');

    const resAdminClients = await fetch(`${baseUrl}/api/portal/admin/clients`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(resAdminClients.status === 200, 'Admin token can access /api/portal/admin/clients');

    // E. Verify /api/portal/auth/me returns verified role
    const resClientMe = await fetch(`${baseUrl}/api/portal/auth/me`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    const clientMeData = await resClientMe.json();
    assert(clientMeData.user?.role === 'client', 'Server-verified role for client is client');

    const resAdminMe = await fetch(`${baseUrl}/api/portal/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminMeData = await resAdminMe.json();
    assert(adminMeData.user?.role === 'admin', 'Server-verified role for admin is admin');

  } catch (err: any) {
    console.error('Test execution error:', err);
    failed++;
  } finally {
    setSupabaseAdminOverrideForTests(null);
    server.close();
  }

  console.log('\n========================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('========================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
