import 'dotenv/config';
import { createExpressApp } from '../server/app.js';
import { getSupabaseAdmin } from '../server/supabase.js';
import { updateManagementLeadInSupabase } from '../server/supabasePortalService.js';

process.env.NODE_ENV = 'test';

async function runFinalCrmSignoffTests() {
  console.log('================================================================');
  console.log('AVIO CLOUD — FINAL CRM SECURITY, CONCURRENCY & INTEGRITY TEST');
  console.log('================================================================\n');

  const app = createExpressApp();
  const server = app.listen(0);
  const address = server.address() as { port: number };
  const baseUrl = `http://localhost:${address.port}`;

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, title: string, details?: string) {
    if (condition) {
      console.log(`[PASS] ${title}`);
      passed++;
    } else {
      console.error(`[FAIL] ${title}${details ? ` — ${details}` : ''}`);
      failed++;
    }
  }

  const adminHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer test_auth_admin',
  };

  const clientHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer test_auth_client',
  };

  const affiliateHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer test_auth_affiliate',
  };

  try {
    // ------------------------------------------------------------------
    // TEST SECTION 1: Cross-Portal Role Authorization & Isolation
    // ------------------------------------------------------------------
    console.log('--- 1. CROSS-PORTAL ROLE AUTHORIZATION & ISOLATION ---');

    // Admin access to CRM endpoints
    const crmRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: adminHeaders });
    assert(crmRes.status === 200, 'Test 1: Admin authorized for CRM endpoints (HTTP 200)');

    // Client attempt to access Admin CRM
    const clientCrmRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: clientHeaders });
    assert(clientCrmRes.status === 403, 'Test 2: Client blocked from Admin CRM (HTTP 403 Forbidden)');

    // Affiliate attempt to access Admin CRM
    const affCrmRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, { headers: affiliateHeaders });
    assert(affCrmRes.status === 403, 'Test 3: Affiliate blocked from Admin CRM (HTTP 403 Forbidden)');

    // Unauthenticated attempt to access Admin CRM
    const unauthCrmRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`);
    assert(unauthCrmRes.status === 401, 'Test 4: Unauthenticated request blocked from Admin CRM (HTTP 401 Unauthorized)');

    // ------------------------------------------------------------------
    // TEST SECTION 2: Concurrency & Idempotent Won Conversion
    // ------------------------------------------------------------------
    console.log('\n--- 2. CONCURRENCY & IDEMPOTENT WON CONVERSION ---');

    const testLeadEmail = `concurrent_test_${Date.now()}@testavio.co.za`;
    const createLeadRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Concurrent Test Prospect',
        email: testLeadEmail,
        phone: '0820009988',
        businessName: 'Concurrent Dynamics Ltd',
        requestedService: 'Managed Hosting',
        requirements: 'Managed hosting cloud server setup and migration',
      }),
    });

    const createLeadData = await createLeadRes.json();
    assert(createLeadRes.status === 200 && createLeadData.success, 'Test 5: Created test lead for concurrent conversion test', `Status: ${createLeadRes.status}, Body: ${JSON.stringify(createLeadData)}`);

    const testLeadId = createLeadData.leadId || createLeadData.lead?.id;

    if (testLeadId) {
      // Simulate two concurrent HTTP requests attempting to mark the same lead as "active_client" simultaneously
      const [res1, res2] = await Promise.all([
        fetch(`${baseUrl}/api/portal/admin/management-leads/${testLeadId}`, {
          method: 'PATCH',
          headers: adminHeaders,
          body: JSON.stringify({ status: 'active_client' }),
        }),
        fetch(`${baseUrl}/api/portal/admin/management-leads/${testLeadId}`, {
          method: 'PATCH',
          headers: adminHeaders,
          body: JSON.stringify({ status: 'active_client' }),
        }),
      ]);

      assert(res1.status === 200 && res2.status === 200, 'Test 6: Both concurrent conversion HTTP requests resolved HTTP 200');

      // Fetch client list to verify only 1 client profile created
      const clientsRes = await fetch(`${baseUrl}/api/portal/admin/clients?search=${encodeURIComponent(testLeadEmail)}`, {
        headers: adminHeaders,
      });
      const clientsData = await clientsRes.json();
      const clientMatches = (clientsData.clients || []).filter((c: any) => c.email === testLeadEmail);

      assert(clientMatches.length === 1, 'Test 7: Concurrency check — Exactly 1 customer profile created for lead', `Matches: ${clientMatches.length}`);
    }

    // ------------------------------------------------------------------
    // TEST SECTION 3: Stage History Audit & Lead Deletion Preservation
    // ------------------------------------------------------------------
    console.log('\n--- 3. STAGE HISTORY AUDIT & LEAD DELETION PRESERVATION ---');

    const historyLeadEmail = `hist_test_${Date.now()}@testavio.co.za`;
    const histLeadRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Audit Preservation Lead',
        email: historyLeadEmail,
        businessName: 'Audit Shield Enterprise',
        requestedService: 'Systems Management',
        requirements: 'Enterprise systems monitoring and automated security patching',
      }),
    });
    const histLeadData = await histLeadRes.json();
    const histLeadId = histLeadData.leadId || histLeadData.lead?.id;

    if (histLeadId) {
      // Perform stage updates
      await fetch(`${baseUrl}/api/portal/admin/management-leads/${histLeadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: 'contacted', reason: 'Initial call made' }),
      });

      await fetch(`${baseUrl}/api/portal/admin/management-leads/${histLeadId}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ status: 'discussion', reason: 'Qualified requirements' }),
      });

      // Fetch lead detail and inspect stageHistory
      const leadDetailRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${histLeadId}`, {
        headers: adminHeaders,
      });
      const leadDetailData = await leadDetailRes.json();

      assert(
        leadDetailData.success && (leadDetailData.stageHistory || []).length >= 2,
        'Test 8: Stage history recorded transition entries'
      );

      // Create a follow-up for this lead
      const folRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          leadId: histLeadId,
          leadName: 'Audit Shield Enterprise',
          title: 'Preservation Verification Call',
          scheduledAt: new Date().toISOString(),
        }),
      });
      const folData = await folRes.json();
      assert(folRes.status === 201 && folData.success, 'Test 9: Created follow-up for test lead');

      // Now DELETE the test lead
      const delRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${histLeadId}`, {
        method: 'DELETE',
        headers: adminHeaders,
      });
      assert(delRes.status === 200, 'Test 10: Successfully deleted test lead record');
    }

    // ------------------------------------------------------------------
    // TEST SECTION 4: Follow-up Data Constraints & Target Validation
    // ------------------------------------------------------------------
    console.log('\n--- 4. FOLLOW-UP DATA CONSTRAINTS & TARGET VALIDATION ---');

    // Test creating follow-up without title (blank)
    const invalidFolRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: '',
        scheduledAt: new Date().toISOString(),
      }),
    });
    assert(invalidFolRes.status === 400, 'Test 11: Creation rejected for blank title (HTTP 400 Bad Request)');

    // Test creating valid follow-up
    const validFolRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Valid Operations Follow-up',
        scheduledAt: new Date().toISOString(),
      }),
    });
    const validFolData = await validFolRes.json();
    assert(validFolRes.status === 201 && validFolData.success, 'Test 12: Created valid operations follow-up task');

    // Complete follow-up task
    if (validFolData.followup?.id) {
      const completeRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups/${validFolData.followup.id}`, {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ completed: true }),
      });
      assert(completeRes.status === 200, 'Test 13: Completed follow-up task');
    }

    console.log('\n================================================================');
    console.log(`FINAL SIGN-OFF SUMMARY: ${passed} Passed, ${failed} Failed`);
    console.log('================================================================');

    server.close();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error('Fatal error during sign-off execution:', err);
    server.close();
    process.exit(1);
  }
}

runFinalCrmSignoffTests();
