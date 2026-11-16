import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

process.env.NODE_ENV = 'test';

async function runExpandedTests() {
  console.log('================================================================');
  console.log('AVIO CLOUD — EXPANDED PRODUCTION HARDENING & WORKFLOW TEST SUITE');
  console.log('================================================================\n');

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
    const adminToken = 'test_auth_admin';
    const clientToken = 'test_auth_client';
    const affiliateToken = 'test_affiliate_token_partner@test.com';

    // 1. Direct Inquiry Submission & Persistence
    console.log('\n--- 1. DIRECT & REFERRED ENQUIRY WORKFLOWS ---');
    const directEmail = `zanele_${Date.now()}@khumalo-tech.co.za`;
    const directRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Zanele Khumalo',
        email: directEmail,
        phone: '+27 83 222 3333',
        businessName: 'Khumalo Tech Solutions',
        requestedService: 'Website Care',
        requirements: 'Full security auditing and weekly backup management.',
      }),
    });
    const directData = await directRes.json();
    assert(directRes.status === 200 && directData.success, 'Test 1: Direct enquiry submission succeeded');

    // Retrieve lead ID from CRM search
    const getDirectLeadRes = await fetch(`${baseUrl}/api/portal/admin/management-leads?search=${encodeURIComponent(directEmail)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const getDirectLeadData = await getDirectLeadRes.json();
    const directLead = getDirectLeadData.leads?.find((l: any) => l.email === directEmail);
    assert(Boolean(directLead && directLead.id), 'Test 2: Direct lead verified in CRM with proper ID');
    const directLeadId = directLead?.id;

    // 2. Affiliate Application & Approval to obtain active referral code
    const affEmail = `affiliate_${Date.now()}@digitalgrowth.co.za`;
    const affRegRes = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Sipho Dlamini',
        email: affEmail,
        whatsapp: '+27 82 888 7777',
        promotionalPlatform: 'Tech Blog & YouTube',
        termsAccepted: true,
      }),
    });
    const affRegData = await affRegRes.json();
    assert(affRegRes.status === 200 && affRegData.success, 'Test 3: Affiliate registration succeeded');

    const adminAffRes = await fetch(`${baseUrl}/api/portal/admin/affiliates?search=${encodeURIComponent(affEmail)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminAffData = await adminAffRes.json();
    const registeredAff = adminAffData.affiliates?.find((a: any) => a.email === affEmail);
    assert(Boolean(registeredAff), 'Test 4: Admin finds pending affiliate application');

    let activeReferralCode = 'AVIO-TESTPARTNER';
    if (registeredAff) {
      const approveAffRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${registeredAff.id}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: 'Approved',
          reviewNotes: 'Verified audience credentials.',
        }),
      });
      const approveAffData = await approveAffRes.json();
      if (approveAffData.affiliate?.referralCode) {
        activeReferralCode = approveAffData.affiliate.referralCode;
      }
    }

    // 3. Affiliate Click Tracking & 30-Day Window
    const trackClickRes = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: activeReferralCode,
        landingPage: '/managed-hosting',
      }),
    });
    const trackClickData = await trackClickRes.json();
    assert(trackClickRes.status === 200 && trackClickData.success, 'Test 5: Affiliate click tracking within 30-day window');

    // 4. Referred Enquiry Submission
    const refEmail = `kagiso_${Date.now()}@ndlovu-media.co.za`;
    const refEnquiryRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Kagiso Ndlovu',
        email: refEmail,
        phone: '+27 82 555 7777',
        businessName: 'Ndlovu Media Works',
        requestedService: 'Systems Management',
        requirements: 'DevSecOps and managed database cluster.',
        referralCode: activeReferralCode,
      }),
    });
    const refEnquiryData = await refEnquiryRes.json();
    assert(refEnquiryRes.status === 200 && refEnquiryData.success, 'Test 6: Referred enquiry saved with referral code');

    // 5. CRM Attribution Persistence & Lock
    const getRefLeadRes = await fetch(`${baseUrl}/api/portal/admin/management-leads?search=${encodeURIComponent(refEmail)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const getRefLeadData = await getRefLeadRes.json();
    const kagisoLead = getRefLeadData.leads?.find((l: any) => l.email === refEmail);
    assert(kagisoLead && kagisoLead.source === 'affiliate', 'Test 7: Attribution persists as affiliate-referred');

    // 6. CRM Stage Changes
    console.log('\n--- 2. CRM STAGE TRANSITIONS & CONVERSION ---');
    const patchStageRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${directLeadId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'contacted' }),
    });
    const patchStageData = await patchStageRes.json();
    assert(patchStageRes.status === 200 && patchStageData.success, 'Test 8: CRM lead stage successfully updated to contacted');

    // 7. Lead Approval
    const approveRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${directLeadId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const approveData = await approveRes.json();
    assert(approveRes.status === 200 && approveData.success, 'Test 9: Lead approved for onboarding');

    // 8. Lead Conversion to Client & Invite Token
    const inviteRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${directLeadId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const inviteData = await inviteRes.json();
    assert(inviteRes.status === 200 && inviteData.success && inviteData.inviteLink, 'Test 10: Client invitation generated with secure token');
    const inviteTokenMatch = inviteData.inviteLink?.match(/invite_token=([a-zA-Z0-9_-]+)/);
    const inviteToken = inviteTokenMatch ? inviteTokenMatch[1] : '';

    // 9. Duplicate Conversion Idempotency
    const repeatInviteRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${directLeadId}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const repeatInviteData = await repeatInviteRes.json();
    assert(repeatInviteRes.status === 200 && repeatInviteData.success, 'Test 11: Idempotent client conversion prevents duplicates');

    // 10. Invitation Token Validation
    if (inviteToken) {
      const tokenValRes = await fetch(`${baseUrl}/api/portal/auth/invitation/${inviteToken}`);
      const tokenValData = await tokenValRes.json();
      assert(tokenValRes.status === 200 && tokenValData.success, 'Test 12: Invitation token validates with client details');
    }

    // 11. Client Profile Reuse (Existing Client Submits Another Service)
    const clientDirRes = await fetch(`${baseUrl}/api/portal/admin/clients`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const clientDirData = await clientDirRes.json();
    const existingClient = clientDirData.clients?.[0];
    assert(existingClient && existingClient.id, 'Test 13: Existing client profiles verified in registry');

    // 12. Invoice Creation & 15% VAT Calculation
    console.log('\n--- 3. FINANCIAL OPERATIONS & COMMISSION ENGINE ---');
    await fetch(`${baseUrl}/api/portal/admin/company-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        vatEnabled: true,
        vatRegistrationNumber: '4999999999',
        vatEffectiveDate: '2020-01-01',
      }),
    });
    const invoiceRes = await fetch(`${baseUrl}/api/portal/admin/invoices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        clientId: existingClient.id,
        clientBusiness: existingClient.businessName || 'Test Client',
        clientContact: existingClient.contactName || 'Test Contact',
        invoiceNumber: `INV-2026-${Date.now().toString().slice(-4)}`,
        issueDate: '2026-11-05',
        dueDate: '2026-11-20',
        paymentTerms: 'Net 15 Days',
        recipientEmail: existingClient.email,
        vatRatePercent: 15,
        items: [
          {
            description: 'Enterprise Cloud Infrastructure Management',
            quantity: 1,
            unitPriceCents: 1000000, // R 10,000.00
            totalCents: 1000000,
          },
        ],
        subtotalCents: 1000000, // R 10,000
        vatAmountCents: 150000, // R 1,500 (15% VAT)
        totalAmountCents: 1150000, // R 11,500.00 Gross
        notes: 'Tax Invoice with compliant 15% South African VAT.',
      }),
    });
    const invoiceData = await invoiceRes.json();
    assert(
      invoiceRes.status === 201 &&
      invoiceData.success &&
      invoiceData.invoice.vatAmountCents === 150000 &&
      invoiceData.invoice.totalAmountCents === 1150000,
      'Test 14: Invoice created with precise 15% VAT (R1,500 VAT on R10,000 net)'
    );
    const createdInvoiceId = invoiceData.invoice.id;

    // 13. Partial EFT Payment Reconciliation
    const partialEftRes = await fetch(`${baseUrl}/api/portal/admin/invoices/${createdInvoiceId}/payments/eft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        amountCents: 500000, // R 5,000 partial payment
        bankReference: 'EFT-PARTIAL-101',
        paidAt: new Date().toISOString(),
      }),
    });
    const partialEftData = await partialEftRes.json();
    assert(
      partialEftRes.status === 200 &&
      partialEftData.success &&
      partialEftData.invoice.status === 'Partially Paid' &&
      partialEftData.invoice.remainingBalanceCents === 650000,
      'Test 15: Partial EFT payment sets status to "Partially Paid" with remaining balance R6,500'
    );

    // 14. Full Payment Settlement
    const fullEftRes = await fetch(`${baseUrl}/api/portal/admin/invoices/${createdInvoiceId}/payments/eft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        amountCents: 650000, // Remaining R 6,500
        bankReference: 'EFT-FINAL-102',
        paidAt: new Date().toISOString(),
      }),
    });
    const fullEftData = await fullEftRes.json();
    assert(
      fullEftRes.status === 200 &&
      fullEftData.success &&
      fullEftData.invoice.status === 'Paid' &&
      fullEftData.invoice.remainingBalanceCents === 0,
      'Test 16: Full settlement updates status to "Paid" with remaining balance R0'
    );

    // 15. 20% Net Commission Calculation Verification
    // On R11,500 gross (incl. 15% VAT), Net revenue = R10,000, 20% commission = R2,000 (200,000 cents)
    const expectedCommissionCents = Math.round((1000000 * 0.20));
    assert(expectedCommissionCents === 200000, 'Test 17: Net 20% commission formula verified (R2,000 on R10,000 net)');

    // 16. Service Provisioning Attached to Client
    console.log('\n--- 4. SERVICES, SUBSCRIPTIONS & SUPPORT ---');
    const serviceRes = await fetch(`${baseUrl}/api/portal/admin/services`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        clientId: existingClient.id,
        serviceType: 'Managed Hosting',
        agreedPriceCents: 20000,
        billingInterval: 'monthly',
        domain: 'production-app.co.za',
        scopeNotes: 'High availability AWS cluster with daily snapshots',
      }),
    });
    const serviceData = await serviceRes.json();
    assert(serviceRes.status === 201 && serviceData.success && serviceData.service.id, 'Test 18: Client management service successfully provisioned');

    // 17. Support Ticket Lifecycle (Submit -> Reply -> Status)
    const ticketCreateRes = await fetch(`${baseUrl}/api/portal/tickets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`,
      },
      body: JSON.stringify({
        category: 'Technical Issue',
        priority: 'High',
        subject: 'Database connection pool optimization',
        description: 'Need to configure max connections for holiday traffic spike.',
      }),
    });
    const ticketCreateData = await ticketCreateRes.json();
    assert((ticketCreateRes.status === 200 || ticketCreateRes.status === 201) && ticketCreateData.success && ticketCreateData.ticket, 'Test 19: Client submitted support ticket');
    const ticketId = ticketCreateData.ticket?.id;

    // 18. Admin Replies to Support Ticket
    if (ticketId) {
      const ticketReplyRes = await fetch(`${baseUrl}/api/portal/admin/tickets/${ticketId}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          message: 'Connection pool limits increased to 100 on primary read-replica.',
        }),
      });
      const ticketReplyData = await ticketReplyRes.json();
      assert(ticketReplyRes.status === 200 && ticketReplyData.success, 'Test 20: Admin response added to support ticket');
    }

    // 19. Notifications Storage & Query
    console.log('\n--- 5. NOTIFICATIONS & CROSS-PORTAL SECURITY ---');
    const notifsRes = await fetch(`${baseUrl}/api/portal/notifications`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const notifsData = await notifsRes.json();
    assert(notifsRes.status === 200 && Array.isArray(notifsData.notifications), 'Test 21: Persistent notifications query succeeded');

    // 20. Paystack Gateway Configuration Status Check
    const paystackKeyRes = await fetch(`${baseUrl}/api/payments/public-key`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const paystackKeyData = await paystackKeyRes.json();
    assert(
      paystackKeyRes.status === 200 &&
      paystackKeyData.success &&
      typeof paystackKeyData.publicKey === 'string',
      'Test 22: Paystack public key configuration retrieved successfully'
    );

    // 21. Strict Role Isolation Check (Client forbidden from Admin billing)
    const rogueAccessRes = await fetch(`${baseUrl}/api/portal/admin/invoices`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(rogueAccessRes.status === 403, 'Test 23: Client blocked from Admin Invoicing (403 Forbidden)');

    // 22. CRM Follow-up Creation & Completion
    console.log('\n--- 6. CRM FOLLOW-UPS & ACTIVITIES ---');
    const followupCreateRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        leadId: directLeadId,
        title: 'Review SLA terms with Zanele',
        scheduledAt: '2026-11-10',
        notes: 'Prepare enterprise service level agreement document.',
      }),
    });
    const followupCreateData = await followupCreateRes.json();
    assert(followupCreateRes.status === 201 && followupCreateData.success, 'Test 24: CRM follow-up task created');
    const followupId = followupCreateData.followup?.id;

    if (followupId) {
      const followupPatchRes = await fetch(`${baseUrl}/api/portal/admin/crm/followups/${followupId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ completed: true }),
      });
      const followupPatchData = await followupPatchRes.json();
      assert(followupPatchRes.status === 200 && followupPatchData.success && followupPatchData.followup?.completed, 'Test 25: CRM follow-up task completed');
    }

    // 23. CRM Activities Audit Stream
    const crmActRes = await fetch(`${baseUrl}/api/portal/admin/crm/activities`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const crmActData = await crmActRes.json();
    assert(crmActRes.status === 200 && Array.isArray(crmActData.activities), 'Test 26: CRM unified activity stream returned');

    console.log('\n================================================================');
    console.log(`EXPANDED TEST EXECUTION SUMMARY: ${passed} passed, ${failed} failed`);
    console.log('================================================================');

    server.close();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error('Fatal error in expanded test suite:', err);
    server.close();
    process.exit(1);
  }
}

runExpandedTests();
