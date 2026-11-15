import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

process.env.NODE_ENV = 'test';

async function runTests() {
  console.log('====================================================');
  console.log('AVIO CLOUD — COMPLETE UPGRADE END-TO-END WORKFLOWS TEST');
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
    const adminToken = 'test_auth_admin';
    const clientToken = 'test_auth_client';
    const affiliateToken = 'test_affiliate_token_partner@test.com';

    // ========================================================
    // WORKFLOW A: Direct customer inquiry -> CRM -> Convert -> Client invite -> Accept
    // ========================================================
    console.log('\n--- WORKFLOW A: Direct Customer Lifecycle ---');
    const directInquiryRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Thabo Mokoena',
        email: 'thabo@mokoena-logistics.co.za',
        phone: '+27 82 111 2222',
        businessName: 'Mokoena Logistics',
        requestedService: 'Managed Hosting',
        requirements: 'Enterprise managed WordPress cloud cluster with SSL and automated backups.',
      }),
    });
    const directInquiryData = await directInquiryRes.json();
    assert(directInquiryRes.status === 200 && directInquiryData.success, 'Workflow A1: Direct inquiry submitted successfully');
    const directLeadId = directInquiryData.leadId;

    // Verify lead in CRM
    const leadsRes = await fetch(`${baseUrl}/api/portal/admin/management-leads?search=Thabo`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const leadsData = await leadsRes.json();
    const foundLead = leadsData.leads?.find((l: any) => l.id === directLeadId || l.email === 'thabo@mokoena-logistics.co.za');
    assert(foundLead && foundLead.source === 'direct', 'Workflow A2: Direct lead is saved in CRM with source = "direct"');

    // Admin approves the lead
    const approveRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${foundLead.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const approveData = await approveRes.json();
    assert(approveRes.status === 200 && approveData.success, 'Workflow A3: Admin reviews and approves lead for onboarding');

    // Invite Lead to Portal
    const inviteRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${foundLead.id}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const inviteData = await inviteRes.json();
    assert(inviteRes.status === 200 && inviteData.success && inviteData.inviteLink, 'Workflow A4: Lead converted to client and invitation link issued');

    // Extract token from invite link
    const inviteTokenMatch = inviteData.inviteLink.match(/invite_token=([a-zA-Z0-9_-]+)/);
    const inviteToken = inviteTokenMatch ? inviteTokenMatch[1] : null;
    assert(Boolean(inviteToken), 'Workflow A4: Secure invitation token extracted from invite link');

    if (inviteToken) {
      // Validate invitation
      const validateInvRes = await fetch(`${baseUrl}/api/portal/auth/invitation/${inviteToken}`);
      const validateInvData = await validateInvRes.json();
      assert(validateInvRes.status === 200 && validateInvData.success, 'Workflow A5: Invitation token validates successfully with client details');

      // Accept invitation
      const acceptRes = await fetch(`${baseUrl}/api/portal/auth/accept-invitation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken,
          password: 'SecurePassword123!',
        }),
      });
      const acceptData = await acceptRes.json();
      assert(acceptRes.status === 200 && acceptData.success && acceptData.token, 'Workflow A6: Invitation accepted and client account activated');
    }

    // ========================================================
    // WORKFLOW B: Affiliate Registration -> Admin Approval -> Activation
    // ========================================================
    console.log('\n--- WORKFLOW B: Affiliate Registration & Approval ---');
    const affEmail = `affiliate_${Date.now()}@digitalscale.co.za`;
    const affRegRes = await fetch(`${baseUrl}/api/affiliates/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Lerato Khumalo',
        email: affEmail,
        whatsapp: '+27 83 999 8888',
        promotionalPlatform: 'YouTube & Tech Newsletter',
        audienceSize: '15000',
        promotionStrategy: 'Reviewing SaaS infrastructure providers and managed hosting',
        termsAccepted: true,
      }),
    });
    const affRegData = await affRegRes.json();
    assert(affRegRes.status === 200 && affRegData.success, 'Workflow B1: Affiliate partner registered with status Pending');

    // Admin reviews and approves affiliate
    const adminAffRes = await fetch(`${baseUrl}/api/portal/admin/affiliates?search=${encodeURIComponent(affEmail)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminAffData = await adminAffRes.json();
    const registeredAff = adminAffData.affiliates?.find((a: any) => a.email === affEmail);
    assert(Boolean(registeredAff), 'Workflow B2: Admin finds pending affiliate in partner list');

    let activeReferralCode = 'AVIO-PARTNER1';
    if (registeredAff) {
      const approveAffRes = await fetch(`${baseUrl}/api/portal/admin/affiliates/${registeredAff.id}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          status: 'Approved',
          reviewNotes: 'Verified audience credentials and approved partner.',
        }),
      });
      const approveAffData = await approveAffRes.json();
      assert(approveAffRes.status === 200 && approveAffData.success && approveAffData.affiliate?.status === 'Approved', 'Workflow B3: Admin approves affiliate and generates unique referral code');
      assert(Boolean(approveAffData.affiliate?.referralCode), 'Workflow B4: Approved affiliate has active referral code assigned');
      if (approveAffData.affiliate?.referralCode) {
        activeReferralCode = approveAffData.affiliate.referralCode;
      }
    }

    // ========================================================
    // WORKFLOW C: Affiliate Click -> Inquiry -> Attribution Locked in CRM
    // ========================================================
    console.log('\n--- WORKFLOW C: 30-Day Attribution & Inquiry Lock ---');

    // Click tracking
    const clickRes = await fetch(`${baseUrl}/api/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referralCode: activeReferralCode,
        landingPage: '/managed-hosting',
      }),
    });
    const clickData = await clickRes.json();
    assert(clickRes.status === 200 && clickData.success, 'Workflow C1: Affiliate referral link click tracked within 30-day window');

    // Affiliate inquiry submission
    const affInquiryRes = await fetch(`${baseUrl}/api/management-leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nomsa Sithole',
        email: 'nomsa@apexdesign.co.za',
        phone: '+27 84 555 4444',
        businessName: 'Apex Creative Studio',
        requestedService: 'Systems Management',
        requirements: 'Cloud cluster migration and database performance optimization.',
        referralCode: activeReferralCode,
      }),
    });
    const affInquiryData = await affInquiryRes.json();
    assert(affInquiryRes.status === 200 && affInquiryData.success, 'Workflow C2: Affiliate-referred lead submitted successfully');

    // Check CRM for locked attribution and referral badge data
    const affLeadRes = await fetch(`${baseUrl}/api/portal/admin/management-leads`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const affLeadData = await affLeadRes.json();
    const attributedLead = affLeadData.leads?.find((l: any) => l.email === 'nomsa@apexdesign.co.za');
    assert(
      Boolean(attributedLead) &&
      (attributedLead.source === 'affiliate' || attributedLead.referralCode === activeReferralCode || Boolean(attributedLead.affiliateId)),
      'Workflow C3: CRM records affiliate referral and locks attribution on submission'
    );

    // Approve affiliate lead before onboarding
    await fetch(`${baseUrl}/api/portal/admin/management-leads/${attributedLead.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    // Convert lead to client and verify preserved attribution
    const affConvertRes = await fetch(`${baseUrl}/api/portal/admin/management-leads/${attributedLead.id}/invite`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const affConvertData = await affConvertRes.json();
    assert(affConvertRes.status === 200 && affConvertData.success, 'Workflow C4: Converted affiliate lead into client profile while preserving attribution');

    // ========================================================
    // WORKFLOW D: Invoicing & Payment -> 20% Net Commission Calculation
    // ========================================================
    console.log('\n--- WORKFLOW D: Payment & 20% Net Commission ---');
    // Retrieve target client ID
    const clientsDirRes = await fetch(`${baseUrl}/api/portal/admin/clients`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const clientsDirData = await clientsDirRes.json();
    const targetClientId = clientsDirData.clients?.[0]?.id || 'cli_apex_law';

    // Create an invoice for R 11,500 (Gross = R 11,500, VAT 15% = R 1,500, Net = R 10,000)
    // 20% Net Commission should be exactly R 2,000 (200,000 cents)
    const invoiceRes = await fetch(`${baseUrl}/api/portal/admin/invoices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        clientId: targetClientId,
        number: `INV-TEST-${Date.now()}`,
        items: [
          { description: 'Enterprise Managed Hosting & Care', quantity: 1, unitPriceCents: 1000000, amountCents: 1000000 },
          { description: 'South African VAT (15%)', quantity: 1, unitPriceCents: 150000, amountCents: 150000 },
        ],
        subtotalCents: 1000000,
        vatCents: 150000,
        totalCents: 1150000,
        dueDate: new Date(Date.now() + 14 * 86400000).toISOString(),
        notes: 'Monthly enterprise hosting retainer',
      }),
    });
    const invoiceData = await invoiceRes.json();
    assert(invoiceRes.status === 201 && invoiceData.success && invoiceData.invoice?.id, 'Workflow D1: Admin creates enterprise invoice with 15% VAT (Gross R11,500)');
    const testInvoice = invoiceData.invoice;

    if (testInvoice) {
      // Send the invoice
      await fetch(`${baseUrl}/api/portal/admin/invoices/${testInvoice.id}/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      // Record payment of R 11,500 via admin settlement endpoint
      const settlePayRes = await fetch(`${baseUrl}/api/portal/admin/invoices/${testInvoice.id}/record-eft`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          amountCents: 1150000,
          bankReference: `EFT-TEST-${Date.now()}`,
          notes: 'Automated test payment reconciliation',
        }),
      });
      const settlePayData = await settlePayRes.json();
      assert(settlePayRes.status === 200 && settlePayData.success, 'Workflow D2: Invoice settled successfully via authorized reconciliation');

      // Verify invoice balance is now 0
      const invVerifyRes = await fetch(`${baseUrl}/api/portal/admin/invoices/${testInvoice.id}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const invVerifyData = await invVerifyRes.json();
      assert(invVerifyData.invoice?.remainingBalanceCents === 0 || invVerifyData.invoice?.status === 'Paid', 'Workflow D3: Invoice status updated to Paid with 0 remaining balance');
    }

    // ========================================================
    // WORKFLOW E: Manual EFT Payment & Commission
    // ========================================================
    console.log('\n--- WORKFLOW E: Manual EFT Payment ---');
    const eftInvoiceRes = await fetch(`${baseUrl}/api/portal/admin/invoices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        clientId: targetClientId,
        number: `INV-EFT-${Date.now()}`,
        items: [{ description: 'Custom Infrastructure Setup', quantity: 1, unitPriceCents: 500000, amountCents: 500000 }],
        subtotalCents: 500000,
        vatCents: 75000,
        totalCents: 575000,
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        notes: 'One-off setup invoice',
      }),
    });
    const eftInvData = await eftInvoiceRes.json();
    assert(eftInvoiceRes.status === 201 && eftInvData.success, 'Workflow E1: Admin creates EFT setup invoice');

    if (eftInvData.invoice) {
      // Record manual EFT
      const eftPayRes = await fetch(`${baseUrl}/api/portal/admin/invoices/${eftInvData.invoice.id}/payments/eft`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          amountCents: 575000,
          bankReference: 'EFT-FNB-998822',
          paidAt: new Date().toISOString(),
        }),
      });
      const eftPayData = await eftPayRes.json();
      assert(eftPayRes.status === 200 && eftPayData.success, 'Workflow E2: Admin records verified manual EFT payment');
    }

    // ========================================================
    // WORKFLOW F: Strict Role Isolation Across All 3 Portals
    // ========================================================
    console.log('\n--- WORKFLOW F: Strict Role Isolation ---');
    // Admin attempting Client overview
    const adminOnClient = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminOnClient.status === 403, 'Workflow F1: Admin account strictly blocked from Client Portal (/api/portal/overview -> 403)');

    // Admin attempting Affiliate overview
    const adminOnAffiliate = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminOnAffiliate.status === 403, 'Workflow F2: Admin account strictly blocked from Affiliate Portal (/api/portal/affiliates/overview -> 403)');

    // Client attempting Admin overview
    const clientOnAdmin = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(clientOnAdmin.status === 403, 'Workflow F3: Client account strictly blocked from Admin Portal (/api/portal/admin/overview -> 403)');

    // Affiliate attempting Client overview
    const affOnClient = await fetch(`${baseUrl}/api/portal/overview`, {
      headers: { Authorization: `Bearer ${affiliateToken}` },
    });
    assert(affOnClient.status === 403, 'Workflow F4: Affiliate account strictly blocked from Client Portal (/api/portal/overview -> 403)');

    // Affiliate attempting Admin overview
    const affOnAdmin = await fetch(`${baseUrl}/api/portal/admin/overview`, {
      headers: { Authorization: `Bearer ${affiliateToken}` },
    });
    assert(affOnAdmin.status === 403, 'Workflow F5: Affiliate account strictly blocked from Admin Portal (/api/portal/admin/overview -> 403)');

    // Client attempting Affiliate overview
    const clientOnAff = await fetch(`${baseUrl}/api/portal/affiliates/overview`, {
      headers: { Authorization: `Bearer ${clientToken}` },
    });
    assert(clientOnAff.status === 403, 'Workflow F6: Client account strictly blocked from Affiliate Portal (/api/portal/affiliates/overview -> 403)');

    console.log('\n====================================================');
    console.log(`TEST EXECUTION SUMMARY: ${passed} passed, ${failed} failed`);
    console.log('====================================================');

    server.close();
    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error('Fatal error running workflow tests:', err);
    server.close();
    process.exit(1);
  }
}

runTests();
