import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import http from 'http';

async function runTests() {
  console.log('🧪 Starting AVIO CLOUD Design Services Inquiry Test Suite...\n');

  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(3099, () => resolve());
  });

  const baseUrl = 'http://localhost:3099';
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

  try {
    // 1. Validation: Missing Name
    const res1 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: '',
        email: 'test@example.com',
        phone: '+27 82 123 4567',
        requestedService: 'Website Design',
        requirements: 'We need a brand new website for our design studio.',
      }),
    });
    const data1 = await res1.json();
    assert(res1.status === 400 && data1.success === false, 'Rejects empty full name');

    // 2. Validation: Invalid Email
    const res2 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Doe',
        email: 'invalid-email',
        phone: '+27 82 123 4567',
        requestedService: 'Website Design',
        requirements: 'We need a brand new website for our design studio.',
      }),
    });
    const data2 = await res2.json();
    assert(res2.status === 400 && data2.success === false, 'Rejects invalid email format');

    // 3. Validation: Short / whitespace-only description
    const res3 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Doe',
        email: 'jane@example.co.za',
        phone: '+27 82 123 4567',
        requestedService: 'Website Design',
        requirements: '   too short   ',
      }),
    });
    const data3 = await res3.json();
    assert(res3.status === 400 && data3.success === false, 'Rejects project description with less than 10 chars');

    // 4. Validation: Malformed / dangerous website URL
    const res4 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Doe',
        email: 'jane@example.co.za',
        phone: '+27 82 123 4567',
        requestedService: 'Website Design',
        requirements: 'We need a brand new website for our architecture studio.',
        websiteUrl: 'javascript:alert(1)',
      }),
    });
    const data4 = await res4.json();
    assert(res4.status === 400 && data4.success === false, 'Rejects dangerous/malformed website URL');

    // 5. Successful submission with blank optional website URL
    const testIdemp1 = `test_idemp_${Date.now()}_1`;
    const res5 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Thabo Mthembu',
        email: 'thabo@mthembu-legal.co.za',
        phone: '+27 11 880 2345',
        requestedService: 'Website Design',
        requirements: 'Looking for a clean, modern corporate law firm website with practice area pages.',
        websiteUrl: '', // Blank allowed
        idempotencyKey: testIdemp1,
      }),
    });
    const data5 = await res5.json();
    assert(res5.status === 200 && data5.success === true, 'Accepts valid submission with blank optional website URL');

    // Check CRM database record
    const leadRecord1 = dbManager.getManagementLead(data5.leadId);
    assert(
      leadRecord1 !== null &&
      leadRecord1.lead.fullName === 'Thabo Mthembu' &&
      leadRecord1.lead.requestedService === 'Website Design' &&
      leadRecord1.lead.leadType === 'design' &&
      leadRecord1.lead.sourcePage === '/website-design' &&
      leadRecord1.lead.status === 'new',
      'Stores Design Lead with correct classification and new status in CRM'
    );
    assert(leadRecord1?.client === null, 'No client profile or portal account is created');
    assert(leadRecord1?.services.length === 0, 'No management service activated');

    // 6. Successful submission with valid website URL and Dashboards service
    const testIdemp2 = `test_idemp_${Date.now()}_2`;
    const res6 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nandi Khumalo',
        email: 'nandi@khumalo-ops.co.za',
        phone: '+27 83 555 9876',
        businessName: 'Khumalo Logistics Operations',
        requestedService: 'Dashboards & Internal Platforms',
        websiteUrl: 'https://khumalo-ops.co.za',
        requirements: 'We require a centralized dashboard to track delivery fleets and driver milestones.',
        idempotencyKey: testIdemp2,
      }),
    });
    const data6 = await res6.json();
    assert(res6.status === 200 && data6.success === true, 'Accepts valid submission with Dashboards & URL');

    // 7. Idempotency: Repeating exact same request with same key returns cached result
    const res7 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nandi Khumalo',
        email: 'nandi@khumalo-ops.co.za',
        phone: '+27 83 555 9876',
        requestedService: 'Dashboards & Internal Platforms',
        requirements: 'We require a centralized dashboard to track delivery fleets and driver milestones.',
        idempotencyKey: testIdemp2,
      }),
    });
    const data7 = await res7.json();
    assert(
      res7.status === 200 && data7.success === true && data7.leadId === data6.leadId,
      'Idempotency key prevents duplicate lead creation on repeated submissions'
    );

    // 8. Custom Development inquiry
    const res8 = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Liam Becker',
        email: 'liam@becker-tech.co.za',
        phone: '+27 21 400 9900',
        requestedService: 'Custom Development',
        requirements: 'We have a bespoke accounting API integration that needs custom webhook middleware.',
      }),
    });
    const data8 = await res8.json();
    assert(res8.status === 200 && data8.success === true, 'Accepts Custom Development inquiry');

    // 9. Existing Management Onboarding Funnel regression check
    const res9 = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Sipho Sithole',
        email: 'sipho@sithole-enterprises.co.za',
        phone: '+27 82 999 1111',
        requestedService: 'Managed Hosting',
        requirements: 'Need managed high-availability cloud hosting with backups.',
        sourcePage: '/managed-hosting',
      }),
    });
    const data9 = await res9.json();
    assert(res9.status === 200 && data9.success === true, 'Existing Management onboarding continues to function');

    // 10. General Contact route regression check
    const res10 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'General Inquirer',
        email: 'general@company.co.za',
        phone: '+27 82 444 3322',
        service: 'Something else',
        description: 'General question about enterprise partnership.',
      }),
    });
    const data10 = await res10.json();
    assert(res10.status === 200 && data10.success === true, 'General Contact route continues to function');

    console.log(`\n========================================`);
    console.log(`Results: ${passed} passed, ${failed} failed`);
    console.log(`========================================\n`);
  } finally {
    server.close();
  }

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
