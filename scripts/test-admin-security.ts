import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import http from 'http';
import fs from 'fs';
import path from 'path';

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

    // Create session tokens directly using dbManager
    const clientSession = dbManager.createDevPreviewSession('client@apexlaw.co.za', 'client');
    const adminSession = dbManager.createDevPreviewSession('admin@aviocloud.co.za', 'admin');

    if (!clientSession || !adminSession) {
      throw new Error('Failed to create test sessions');
    }

    const clientToken = clientSession.token;
    const adminToken = adminSession.token;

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

    // D. Authorized Administrator can access admin endpoints (200 OK)
    const resAdminOverview = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(resAdminOverview.status === 200, 'Admin token can access /api/portal/admin/overview');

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
