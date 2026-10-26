import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';
import http from 'http';

async function runTests() {
  console.log('🧪 Starting AVIO CLOUD Contact Page & General Enquiry Test Suite...\n');

  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(3098, () => resolve());
  });

  const baseUrl = 'http://localhost:3098';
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
    const res1 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: '',
        email: 'test@example.com',
        enquiryType: 'General enquiry',
        message: 'Hello, this is a test general question.',
      }),
    });
    const data1 = await res1.json();
    assert(res1.status === 400 && data1.success === false, 'Rejects empty full name');

    // 2. Validation: Invalid Email
    const res2 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Contact',
        email: 'invalid-email',
        enquiryType: 'General enquiry',
        message: 'Hello, this is a test general question.',
      }),
    });
    const data2 = await res2.json();
    assert(res2.status === 400 && data2.success === false, 'Rejects invalid email format');

    // 3. Validation: Empty Message
    const res3 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Contact',
        email: 'jane@example.co.za',
        enquiryType: 'General enquiry',
        message: '   ',
      }),
    });
    const data3 = await res3.json();
    assert(res3.status === 400 && data3.success === false, 'Rejects empty / whitespace-only message');

    // 4. Validation: Honeypot Spam
    const res4 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Bot User',
        email: 'bot@example.com',
        enquiryType: 'Other',
        message: 'Spam message text',
        honeypot: 'spam_bot_filled',
      }),
    });
    const data4 = await res4.json();
    assert(res4.status === 400 && data4.success === false, 'Rejects honeypot spam submission');

    // 5. Successful submission WITHOUT phone (phone is optional)
    const res5 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Thandeka Mthembu',
        email: 'thandeka@example.org',
        enquiryType: 'General enquiry',
        message: 'We would like some information about AVIO CLOUD digital capabilities.',
      }),
    });
    const data5 = await res5.json();
    assert(res5.status === 200 && data5.success === true, 'Accepts valid submission without phone number');

    // 6. Successful submission WITH phone number
    const res6 = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'David Zuma',
        email: 'david@example.co.za',
        phone: '+27 74 815 0816',
        enquiryType: 'Partnership opportunity',
        message: 'We are looking to partner with AVIO CLOUD for regional clients in Gauteng.',
      }),
    });
    const data6 = await res6.json();
    assert(res6.status === 200 && data6.success === true, 'Accepts valid submission with phone number');

    // 7. Verify General Enquiry is saved in CRM as 'general' lead with status 'new'
    const allLeads = dbManager.getAllManagementLeads({ limit: 10 }).leads;
    const generalLead = allLeads.find((l) => l.normalizedEmail === 'thandeka@example.org');
    assert(
      generalLead !== undefined &&
        generalLead.leadType === 'general' &&
        generalLead.status === 'new' &&
        generalLead.sourcePage === '/contact',
      'Stored in CRM with leadType: general and status: new'
    );

    // 8. Verify NO client portal account was activated
    const clients = dbManager.getAllClients();
    const rogueClient = clients.find((c) => c.email.toLowerCase() === 'thandeka@example.org');
    assert(rogueClient === undefined, 'Does not create unauthorized client portal account');

    // 9. Verify NO management service was activated
    const activeServices = (dbManager as any).data.clientServices || [];
    const rogueService = activeServices.find((s: any) => s.clientId === (generalLead?.id || ''));
    assert(rogueService === undefined, 'Does not activate services automatically');

    // 10. Verify Design lead creation still works independently
    const resDesign = await fetch(`${baseUrl}/api/design-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Design Tester',
        email: 'designtester@example.com',
        phone: '+27 82 999 1111',
        requestedService: 'Website Design',
        requirements: 'We need an e-commerce website designed and developed.',
      }),
    });
    const dataDesign = await resDesign.json();
    assert(resDesign.status === 200 && dataDesign.success === true, 'Design lead endpoint continues to work independently');

    // 11. Verify Management lead creation still works independently
    const resMgmt = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Mgmt Tester',
        email: 'mgmttester@example.com',
        phone: '+27 83 999 2222',
        requestedService: 'Managed Hosting',
        requirements: 'Need our WordPress blog transferred and managed.',
      }),
    });
    const dataMgmt = await resMgmt.json();
    assert(resMgmt.status === 200 && dataMgmt.success === true, 'Management lead endpoint continues to work independently');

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
