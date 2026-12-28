process.env.NODE_ENV = 'test';

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

import { createExpressApp } from '../server/app.js';
import { dbManager, encryptBankAccountNumber } from '../server/db.js';
import {
  isUsablePaystackPublicKey,
  isUsablePaystackSecretKey,
  paystackConfigService,
} from '../server/paystackConfigService.js';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';
import {
  roundMulDivHalfUpBigInt,
  calculateVatCentsBigInt,
  parseVatBasisPoints,
  bpsToVatPercent,
  calculatePackageFinancialsBigInt,
  allocateVatAcrossInstallments,
  calculateCommissionBaseFromPayment,
  calculateCommissionAmountBigInt,
  parseRandsToCentsStrict,
} from '../shared/financialMath.js';
import {
  createVerifiedDefaultCompanySettings,
  mapCompanySettingsRow,
  getEffectiveTaxPolicy,
  toPublicTaxSettingsDTO,
  validateAndBuildCompanySettingsUpdate,
  updateCompanySettingsInSupabase,
} from '../server/companySettingsService.js';
import {
  createServicePackageInSupabase,
  updateServicePackageInSupabase,
} from '../server/packagesService.js';
import {
  voidInvoiceInSupabase,
  updateAffiliateCommissionStatusInSupabase,
  processAffiliatePayoutEftInSupabase,
  reverseAffiliateCommissionsForPaymentInSupabase,
  getAllClientsDirectoryFromSupabase,
  getClientDetailFromSupabase,
  getClientOverviewFromSupabase,
} from '../server/supabasePortalService.js';

let passed = 0;
let failed = 0;

function check(condition: boolean, name: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

async function runTestSuite() {
  console.log('\n============================================================');
  console.log('AVIO CLOUD Phase 3.6: Comprehensive Financial Integrity Suite');
  console.log('============================================================\n');

  // ---------------------------------------------------------------------------
  // 1. Safe BigInt Integer Math & Anti-Floating Point Drift Verification
  // ---------------------------------------------------------------------------
  console.log('--- 1. Safe BigInt Math & Rounding Invariants ---');
  {
    // Exact half-up rounding checks
    check(roundMulDivHalfUpBigInt(100n, 15n, 100n) === 15, 'roundMulDivHalfUpBigInt(100, 15, 100) === 15');
    // Boundary check: 5 / 2 = 2.5 -> rounds UP to 3
    check(roundMulDivHalfUpBigInt(5n, 1n, 2n) === 3, 'roundMulDivHalfUpBigInt(5, 1, 2) === 3 (half-up)');
    // Boundary check: 1 / 4 = 0.25 -> rounds DOWN to 0
    check(roundMulDivHalfUpBigInt(1n, 1n, 4n) === 0, 'roundMulDivHalfUpBigInt(1, 1, 4) === 0');
    // Boundary check: 3 / 4 = 0.75 -> rounds UP to 1
    check(roundMulDivHalfUpBigInt(3n, 1n, 4n) === 1, 'roundMulDivHalfUpBigInt(3, 1, 4) === 1');

    // Massive values without overflow: 10^14 cents
    const hugeGross = 100_000_000_000_000n; // R 1 trillion
    const hugeVat = roundMulDivHalfUpBigInt(hugeGross, 1500n, 10000n);
    check(hugeVat === 15_000_000_000_000, 'BigInt calculation scales safely to R 1 trillion without overflow');

    // Floating point trap prevention: 19.99 input
    check(parseRandsToCentsStrict('19.99') === 1999, 'parseRandsToCentsStrict("19.99") === 1999 cents');
    check(parseRandsToCentsStrict(19.99) === 1999, 'parseRandsToCentsStrict(19.99) === 1999 cents (no 1998.999999)');
    check(parseRandsToCentsStrict('R 1,250.50') === 125050, 'parseRandsToCentsStrict handles comma separators and currency prefix');
    check(parseRandsToCentsStrict('invalid') === null, 'parseRandsToCentsStrict rejects invalid text');
    check(parseRandsToCentsStrict(-50) === null, 'parseRandsToCentsStrict rejects negative amounts');

    // parseVatBasisPoints
    check(parseVatBasisPoints(15).bps === 1500, 'parseVatBasisPoints(15) -> 1500 bps');
    check(parseVatBasisPoints(15.5).bps === 1550, 'parseVatBasisPoints(15.5) -> 1550 bps');
    check(parseVatBasisPoints(0).bps === 0, 'parseVatBasisPoints(0) -> 0 bps');
    check(!parseVatBasisPoints(-1).valid, 'parseVatBasisPoints(-1) is invalid');
    check(!parseVatBasisPoints(101).valid, 'parseVatBasisPoints(101) is invalid');

    // calculateVatCentsBigInt: R 199.99 subtotal @ 15% VAT
    // 19999 * 1500 / 10000 = 2999.85 -> 3000 cents
    check(calculateVatCentsBigInt(19999, 1500) === 3000, 'calculateVatCentsBigInt(19999, 1500) === 3000 cents exact');

    // calculatePackageFinancialsBigInt
    const pkgFin = calculatePackageFinancialsBigInt(100000, 15);
    check(
      pkgFin.subtotalCents === 100000 && pkgFin.vatCents === 15000 && pkgFin.totalCents === 115000,
      'calculatePackageFinancialsBigInt computes R1,000 + 15% VAT = R1,150'
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Verified Company Settings Defaults & Masked Public Tax DTO
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Verified Company Defaults & Public DTO Privacy ---');
  {
    const defaults = createVerifiedDefaultCompanySettings();
    check(defaults.companyName === 'AVIO CLOUD', 'Default companyName is "AVIO CLOUD"');
    check(defaults.supportPhone === '0692410916', 'Default supportPhone is verified "0692410916"');
    check(defaults.supportEmail === 'hello@aviocloud.space', 'Default supportEmail is "hello@aviocloud.space"');
    check(defaults.vatEnabled === false, 'Default vatEnabled is false');
    check(defaults.legalEntityName === null, 'Default legalEntityName is null (unverified)');
    check(defaults.companyRegistrationNumber === null, 'Default CIPC reg is null (unverified)');
    check(defaults.vatRegistrationNumber === null, 'Default VAT reg is null (unverified)');
    check(defaults.vatEffectiveDate === null, 'Default VAT effective date is null (unverified)');
    check(defaults.bankName === null, 'Default bankName is null (unverified)');
    check(defaults.bankAccountNumber === null, 'Default bankAccountNumber is null (unverified)');
    check(defaults.physicalAddress === null, 'Default physicalAddress is null (unverified)');

    // Public tax settings DTO must NEVER expose banking or unverified company private details
    const publicDto = toPublicTaxSettingsDTO(defaults);
    check(!('bankName' in publicDto) && !('bankAccountNumber' in publicDto), 'Public tax settings strips all banking details');
    check(!('physicalAddress' in publicDto) && !('postalAddress' in publicDto), 'Public tax settings strips addresses');
    check(publicDto.vatActive === false, 'Public tax settings exposes vatActive: false when disabled');
    check(publicDto.effectiveVatRatePercent === 0, 'Public tax settings exposes 0% effective VAT when inactive');
  }

  // ---------------------------------------------------------------------------
  // 3. Central VAT Activation Logic (5 Condition Matrix)
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Central VAT Activation Rule Matrix ---');
  {
    const base = createVerifiedDefaultCompanySettings();

    // Condition 1: vatEnabled = false -> VAT_DISABLED
    const pol1 = getEffectiveTaxPolicy(base, '2026-11-16');
    check(!pol1.vatActive && pol1.reason === 'VAT_DISABLED', 'Gate 1: vatEnabled=false -> VAT_DISABLED');

    // Condition 2: vatEnabled = true, but missing reg number -> MISSING_VAT_REGISTRATION
    const pol2 = getEffectiveTaxPolicy({ ...base, vatEnabled: true }, '2026-11-16');
    check(!pol2.vatActive && pol2.reason === 'MISSING_VAT_REGISTRATION', 'Gate 2: Missing VAT reg -> MISSING_VAT_REGISTRATION');

    // Condition 3: vatEnabled = true, reg present, missing effective date -> MISSING_EFFECTIVE_DATE
    const pol3 = getEffectiveTaxPolicy(
      { ...base, vatEnabled: true, vatRegistrationNumber: '4999999999' },
      '2026-11-16'
    );
    check(!pol3.vatActive && pol3.reason === 'MISSING_EFFECTIVE_DATE', 'Gate 3: Missing effective date -> MISSING_EFFECTIVE_DATE');

    // Condition 4: vatEnabled = true, reg present, effective date in future -> BEFORE_EFFECTIVE_DATE
    const pol4 = getEffectiveTaxPolicy(
      { ...base, vatEnabled: true, vatRegistrationNumber: '4999999999', vatEffectiveDate: '2026-12-01' },
      '2026-11-16'
    );
    check(!pol4.vatActive && pol4.reason === 'BEFORE_EFFECTIVE_DATE', 'Gate 4: Future effective date -> BEFORE_EFFECTIVE_DATE');

    // Condition 5: All criteria met and date is on or after effective date -> ACTIVE (15%)
    const pol5 = getEffectiveTaxPolicy(
      { ...base, vatEnabled: true, vatRegistrationNumber: '4999999999', vatEffectiveDate: '2026-11-01' },
      '2026-11-16'
    );
    check(
      pol5.vatActive && pol5.reason === 'ACTIVE' && pol5.effectiveVatRateBps === 1500,
      'Gate 5: Enabled + Reg + Effective Date past/today -> ACTIVE (15% / 1500 bps)'
    );

    // Validation guard: cannot enable VAT via update without registration number
    let updateErr: string | null = null;
    try {
      validateAndBuildCompanySettingsUpdate(base, { vatEnabled: true });
    } catch (e: any) {
      updateErr = e.message;
    }
    check(
      Boolean(updateErr) && updateErr!.includes('registration number'),
      'Settings validator blocks enabling VAT toggle when registration number is missing'
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Deterministic Cumulative VAT Allocation Across Installments
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Deterministic Cumulative VAT Installment Allocation ---');
  {
    // Scenario A: Invoice R230 total with R30 VAT.
    // Three payments: R100, R100, R30.
    // Payment 1 (R100): cumGross = 100, cumTargetVat = round(100 * 30 / 230) = round(13.043) = 13. prevVat = 0 -> alloc = 13.
    // Payment 2 (R100): cumGross = 200, cumTargetVat = round(200 * 30 / 230) = round(26.086) = 26. prevVat = 13 -> alloc = 13.
    // Payment 3 (R30, final settlement): cumGross = 230 == total -> alloc = totalVat (30) - prevVat (26) = 4.
    // Sum of allocated VAT: 13 + 13 + 4 = 30 exact!
    const allocResA = allocateVatAcrossInstallments(23000, 3000, [
      { id: 'p1', amountCents: 10000, paymentStatus: 'success' },
      { id: 'p2', amountCents: 10000, paymentStatus: 'success' },
      { id: 'p3', amountCents: 3000, paymentStatus: 'success' },
    ]);
    check(allocResA.allocatedVatByPaymentId.p1 === 1304, 'Installment 1 allocated R 13.04 VAT (1304 cents)');
    check(allocResA.allocatedVatByPaymentId.p2 === 1305, 'Installment 2 allocated R 13.05 VAT (1305 cents)');
    check(allocResA.allocatedVatByPaymentId.p3 === 391, 'Installment 3 (final) allocated exact residual R 3.91 VAT (391 cents)');
    check(allocResA.totalAllocatedVatCents === 3000, 'Cumulative allocated VAT exactly equals invoice VAT R 30.00');

    // Scenario B: 1-cent residual adjustment test where simple proportional rounding would under/overflow
    // Invoice: R 115 total with R 15 VAT.
    // Two equal payments of R 57.50 (5750 cents each).
    // Payment 1: cumGross = 5750, cumTargetVat = round(5750 * 1500 / 11500) = 750 cents.
    // Payment 2: final -> 1500 - 750 = 750 cents.
    const allocResB = allocateVatAcrossInstallments(11500, 1500, [
      { id: 'p1', amountCents: 5750, paymentStatus: 'success' },
      { id: 'p2', amountCents: 5750, paymentStatus: 'success' },
    ]);
    check(
      allocResB.allocatedVatByPaymentId.p1 === 750 && allocResB.allocatedVatByPaymentId.p2 === 750,
      'Split payment allocates 750 + 750 = 1500 cents VAT'
    );

    // Scenario C: Zero VAT invoice
    const allocResC = allocateVatAcrossInstallments(20000, 0, [
      { id: 'p1', amountCents: 10000, paymentStatus: 'success' },
      { id: 'p2', amountCents: 10000, paymentStatus: 'success' },
    ]);
    check(
      allocResC.allocatedVatByPaymentId.p1 === 0 && allocResC.allocatedVatByPaymentId.p2 === 0,
      '0% VAT invoice allocates 0 cents VAT to all payments'
    );

    // Scenario D: Preserves existing historical non-null allocations within 1c rounding boundary
    const allocResD = allocateVatAcrossInstallments(23000, 3000, [
      { id: 'p1', amountCents: 10000, paymentStatus: 'success', persistedAllocatedVatCents: 1304 },
      { id: 'p2', amountCents: 13000, paymentStatus: 'success' },
    ]);
    check(
      allocResD.allocatedVatByPaymentId.p1 === 1304 && allocResD.allocatedVatByPaymentId.p2 === 1696,
      'Preserves historical allocation and adjusts remaining balance on final payment'
    );

    // Scenario E: Rejects inconsistent persisted allocation (> 1c deviation)
    let badPersistErr: string | null = null;
    try {
      allocateVatAcrossInstallments(23000, 3000, [
        { id: 'p1', amountCents: 10000, paymentStatus: 'success', persistedAllocatedVatCents: 2500 }, // way off expected 1300
      ]);
    } catch (e: any) {
      badPersistErr = e.message;
    }
    check(Boolean(badPersistErr) && badPersistErr!.includes('diverges'), 'Fails closed on divergent historical allocation');

    // Scenario F: Overpayment rejected
    let overpayErr: string | null = null;
    try {
      allocateVatAcrossInstallments(10000, 1500, [
        { id: 'p1', amountCents: 8000, paymentStatus: 'success' },
        { id: 'p2', amountCents: 3000, paymentStatus: 'success' }, // 8000 + 3000 = 11000 > 10000
      ]);
    } catch (e: any) {
      overpayErr = e.message;
    }
    check(Boolean(overpayErr) && overpayErr!.includes('exceeds invoice total'), 'Fails closed on overpayment');

    // Scenario G: Non-success payments (refunded, disputed, failed) excluded from cumulative active settlement
    const allocResG = allocateVatAcrossInstallments(23000, 3000, [
      { id: 'p1_refunded', amountCents: 23000, paymentStatus: 'refunded', persistedAllocatedVatCents: 3000 },
      { id: 'p2_replacement', amountCents: 23000, paymentStatus: 'success' },
    ]);
    check(
      allocResG.allocatedVatByPaymentId.p1_refunded === 3000 && allocResG.allocatedVatByPaymentId.p2_replacement === 3000,
      'Refunded payment keeps historical VAT allocation while replacement payment receives fresh active allocation'
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Ex-VAT Affiliate Commission & Clawback Offsetting
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Affiliate 20% Ex-VAT Commission & Clawback Ledger ---');
  {
    // Net commission base calculation:
    // With allocated VAT: R 11,500 gross - R 1,500 allocated VAT = R 10,000 net base
    const baseWithAlloc = calculateCommissionBaseFromPayment({
      grossPaymentCents: 1150000,
      allocatedVatCents: 150000,
    });
    check(
      baseWithAlloc.netAmountCents === 1000000 && baseWithAlloc.deductedVatCents === 150000,
      'Direct allocated VAT deduction yields exact R 10,000.00 net base'
    );

    // 20% commission on R 10,000 net = R 2,000 (200000 cents)
    const commAmt = calculateCommissionAmountBigInt(baseWithAlloc.netAmountCents, 0.20);
    check(commAmt === 200000, '20% commission on R 10,000.00 net is R 2,000.00 (200000 cents)');

    // Fallback extraction when basis points provided without allocated VAT:
    const baseWithBps = calculateCommissionBaseFromPayment({
      grossPaymentCents: 1150000,
      vatRateBps: 1500,
    });
    check(
      baseWithBps.netAmountCents === 1000000 && baseWithBps.deductedVatCents === 150000,
      'Bps extraction from R 11,500 @ 15% yields exact R 10,000.00 net base'
    );

    // Zero VAT invoice: net equals gross
    const baseZeroVat = calculateCommissionBaseFromPayment({
      grossPaymentCents: 1000000,
      vatRateBps: 0,
    });
    check(
      baseZeroVat.netAmountCents === 1000000 && baseZeroVat.deductedVatCents === 0,
      'Zero-VAT invoice uses full gross payment as commission base'
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Fallback dbManager Workflows: Refund, Dispute, Reissue, Renewals & Payouts
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Fallback dbManager Workflows (Refund, Dispute, Reissue) ---');
  {
    const adminActor = { id: 'usr_admin_fin_test', fullName: 'Fin Admin' };
    const testClientId = `cli_fin_${Date.now()}`;
    const testClient = {
      id: testClientId,
      businessName: 'Fintech Solar',
      contactName: 'Solar Tech',
      email: `solar.${Date.now()}@example.co.za`,
      phone: '+27829990001',
      status: 'Active' as const,
      portalStatus: 'Active' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    (dbManager as any).data.clients.unshift(testClient);

    // Enable VAT for this test scenario
    (dbManager as any).data.companySettings = {
      ...createVerifiedDefaultCompanySettings(),
      vatEnabled: true,
      vatRegistrationNumber: '4999999999',
      vatEffectiveDate: '2020-01-01',
      defaultVatRateBps: 1500,
    };

    // Create invoice: R 1,000 subtotal + 15% VAT = R 1,150
    const invRes = dbManager.createInvoice(adminActor, {
      clientId: testClientId,
      items: [{ description: 'Managed Cloud Retainer', quantity: 1, unitPriceCents: 100000 }],
      vatRatePercent: 15,
      status: 'Sent',
    });
    check(invRes.success && invRes.invoice?.totalAmountCents === 115000, 'Created test invoice for R 1,150.00 incl VAT');
    const originalInv = invRes.invoice!;

    // Settle invoice in full with EFT payment
    const payRes = dbManager.recordEftPayment(adminActor, {
      invoiceId: originalInv.id,
      amountCents: 115000,
      bankReference: `EFT_ORIG_${Date.now()}`,
    });
    check(payRes.success && payRes.invoice?.status === 'Paid', 'Invoice settled in full via EFT (status = Paid)');
    const paymentRecord = payRes.payment!;
    check(paymentRecord.allocatedVatCents === 15000, 'Payment received allocated VAT of R 150.00 (15000 cents)');

    // 6.1 Refund payment -> invoice transitions to Refunded, payment marked refunded
    const refundRes = dbManager.refundOrDisputePayment(
      paymentRecord.id,
      'Refunded',
      'Client requested full refund',
      adminActor
    );
    check(refundRes.success && refundRes.payment?.status === 'Refunded', 'Payment status transitioned to refunded');
    const invAfterRefund = dbManager.getInvoice(originalInv.id);
    check(invAfterRefund?.status === 'Refunded', 'Invoice status transitioned canonically to Refunded');
    check(paymentRecord.allocatedVatCents === 15000, 'Refunded payment preserves its historical allocated VAT record');

    // 6.2 Cannot settle payment on Refunded invoice (must fail closed)
    const blockedPayRes = dbManager.recordEftPayment(adminActor, {
      invoiceId: originalInv.id,
      amountCents: 115000,
      bankReference: 'SHOULD_FAIL',
    });
    check(!blockedPayRes.success, 'Direct payment on Refunded invoice is rejected cleanly (fails closed)');

    // 6.3 Reissue replacement invoice
    const reissueRes = dbManager.reissueReplacementInvoice(adminActor, originalInv.id, {
      notes: 'Replacement invoice following bank reversal',
    });
    check(reissueRes.success && Boolean(reissueRes.invoice), 'reissueReplacementInvoice created replacement invoice');
    const replacementInv = reissueRes.invoice!;
    check(
      replacementInv.supersedesInvoiceId === originalInv.id,
      'Replacement invoice contains supersedesInvoiceId pointing to original'
    );
    const updatedOriginalInv = dbManager.getInvoice(originalInv.id);
    check(
      updatedOriginalInv?.supersededByInvoiceId === replacementInv.id,
      'Original invoice contains supersededByInvoiceId pointing to replacement'
    );

    // Settle replacement invoice
    const replacePayRes = dbManager.recordEftPayment(adminActor, {
      invoiceId: replacementInv.id,
      amountCents: 115000,
      bankReference: `EFT_REPLACE_${Date.now()}`,
    });
    check(
      replacePayRes.success && replacePayRes.invoice?.status === 'Paid',
      'Replacement invoice accepts payment and settles cleanly to Paid'
    );

    // 6.4 Monthly renewals engine excludes Refunded & Superseded invoices when deduplicating
    const renewalService = {
      id: `srv_renew_${Date.now()}`,
      clientId: testClientId,
      serviceType: 'Managed Hosting Essential',
      serviceStatus: 'active' as const,
      agreedPriceCents: 20000,
      billingInterval: 'monthly' as const,
      domain: 'solar-renew.co.za',
      startDate: '2026-01-01',
      nextRenewalDate: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    (dbManager as any).data.managementServices.unshift(renewalService);

    const renewalRun = dbManager.processMonthlyRenewals();
    const renewalInv = (dbManager as any).data.invoices.find((i: any) => i.serviceId === renewalService.id);
    check(Boolean(renewalInv), 'Renewals engine generates invoice for active due service');

    // Void and refund renewal invoice
    renewalInv.status = 'Refunded';
    renewalInv.supersededByInvoiceId = 'inv_some_replacement';

    // Second run should recognize superseded invoice does NOT block re-issuance
    const renewalRun2 = dbManager.processMonthlyRenewals();
    check(renewalRun2.success === true, 'Renewals engine handles superseded invoices safely');
  }

  // ---------------------------------------------------------------------------
  // 7. Express API Endpoints & RBAC Security Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- 7. Express API Endpoints, Public Tax Route & RBAC ---');
  {
    const app = createExpressApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 7.1 Public tax settings endpoint is unauthenticated and safe
      const pubTaxRes = await fetch(`${baseUrl}/api/public/tax-settings`);
      const pubTaxJson = await pubTaxRes.json();
      check(pubTaxRes.status === 200 && pubTaxJson.success === true, 'GET /api/public/tax-settings returns 200');
      const taxData = pubTaxJson.taxSettings || pubTaxJson;
      check(
        taxData.supportEmail === 'hello@aviocloud.space' &&
          taxData.supportPhone === '0692410916',
        'Public tax settings exposes verified brand contacts only'
      );
      check(
        !('bankName' in pubTaxJson) && !('bankAccountNumber' in pubTaxJson),
        'Public tax settings contains zero bank details'
      );

      // 7.2 Admin company settings endpoints require authorization
      const unauthSettings = await fetch(`${baseUrl}/api/portal/admin/company-settings`);
      check(unauthSettings.status === 401, 'Unauthenticated GET /api/portal/admin/company-settings returns 401');

      const clientSettings = await fetch(`${baseUrl}/api/portal/admin/company-settings`, {
        headers: { Authorization: 'Bearer test_auth_client' },
      });
      check(clientSettings.status === 403, 'Client role blocked from GET /api/portal/admin/company-settings with 403');

      // Admin access succeeds
      const adminSettings = await fetch(`${baseUrl}/api/portal/admin/company-settings`, {
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      const adminJson = await adminSettings.json();
      check(adminSettings.status === 200 && adminJson.success === true, 'Admin role accesses company settings with 200');

      // 7.3 Admin update company settings
      const updateRes = await fetch(`${baseUrl}/api/portal/admin/company-settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_auth_admin',
        },
        body: JSON.stringify({
          defaultPaymentTerms: 'Due in 7 Days',
          websiteUrl: 'https://aviocloud.space',
        }),
      });
      const updateJson = await updateRes.json();
      check(
        updateRes.status === 200 && updateJson.settings?.defaultPaymentTerms === 'Due in 7 Days',
        'PUT /api/portal/admin/company-settings updates settings and returns updated DTO'
      );

      // 7.4 Client blocked from refund / dispute / reissue endpoints
      const clientRefund = await fetch(`${baseUrl}/api/portal/admin/payments/pay_test/refund`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_client', 'Content-Type': 'application/json' },
      });
      check(clientRefund.status === 403, 'Client blocked from refund endpoint (403)');

      const clientReissue = await fetch(`${baseUrl}/api/portal/admin/invoices/inv_test/reissue`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_client', 'Content-Type': 'application/json' },
      });
      check(clientReissue.status === 403, 'Client blocked from reissue endpoint (403)');
    } finally {
      server.close();
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Static Codebase Grep Hygiene: Zero Fabricated Placeholders
  // ---------------------------------------------------------------------------
  console.log('\n--- 8. Static Codebase Grep Hygiene & Prohibited Placeholders ---');
  {
    // Search source directories for fabricated banking placeholders, unverified entity names, fake addresses
    const forbiddenPatterns = [
      'First National Bank \\(FNB\\)',
      '62849102914',
      '62891234567',
      '250655',
      'ZA4829104928',
      '4890283741',
      '2024/849102/07',
      '2024/859421/07',
      'Alexander Wright',
      'enquiries@aviocloud.co.za',
      'billing@aviocloud.co.za',
      '074 815 0816',
      'Fourways',
    ];

    let foundForbiddenCount = 0;
    const scanDir = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
          scanDir(full);
        } else if (e.isFile() && (full.endsWith('.ts') || full.endsWith('.tsx'))) {
          // Exempt partner bank dropdown and info copy as explicitly allowed by user prompt
          if (
            full.includes('AffiliateBankingView.tsx') ||
            full.includes('AffiliatePage.tsx') ||
            full.includes('test-affiliate-stage2.ts') ||
            full.includes('test-phase3-6-financial-integrity.ts')
          ) {
            continue;
          }
          const content = fs.readFileSync(full, 'utf-8');
          for (const pattern of forbiddenPatterns) {
            const re = new RegExp(pattern, 'i');
            if (re.test(content)) {
              console.error(`  [FORBIDDEN FOUND] ${full} matches forbidden pattern "${pattern}"`);
              foundForbiddenCount++;
            }
          }
        }
      }
    };

    scanDir(path.join(process.cwd(), 'src'));
    scanDir(path.join(process.cwd(), 'server'));
    scanDir(path.join(process.cwd(), 'shared'));

    check(
      foundForbiddenCount === 0,
      `Codebase static scan: zero fabricated placeholders across src/, server/, shared/ (found: ${foundForbiddenCount})`
    );
  }

  // =========================================================================
  // 9. Deployment Gate Regression Checks (Actor FK, Package Tax DTO, Queries)
  // =========================================================================
  console.log('\n--- 9. Deployment Gate Regression Checks (Actor FK, Package Tax DTO, Queries) ---');
  {
    const ADMIN_ROW_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const AUTH_USER_UUID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
    const INVOICE_UUID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
    const COMMISSION_UUID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4';
    const PAYMENT_UUID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5';
    const AFFILIATE_UUID = 'ffffffff-ffff-4fff-8fff-fffffffffff6';
    const CLIENT_UUID = '11111111-1111-4111-8111-111111111119';

    const recordedAuditActors: Array<string | null> = [];
    const recordedRpcActorArgs: Array<string | null> = [];
    let includeUserIdOnAdmin = true;

    const createGateMockSupabase = () => {
      const makeBuilder = (table: string): any => {
        let mode: 'select' | 'insert' | 'update' | 'upsert' = 'select';
        let payload: any = null;
        const filters: Record<string, any> = {};

        const execute = async () => {
          if (table === 'admin_users') {
            return {
              data: {
                id: ADMIN_ROW_UUID,
                user_id: includeUserIdOnAdmin ? AUTH_USER_UUID : null,
                email: 'admin@aviocloud.space',
                full_name: 'Gate Admin',
                role: 'super_admin',
                is_active: true,
              },
              error: null,
            };
          }
          if (table === 'company_settings') {
            if (mode === 'upsert') {
              return { data: { ...payload, id: 1, updated_at: new Date().toISOString() }, error: null };
            }
            return {
              data: {
                id: 1,
                company_name: 'AVIO CLOUD',
                vat_enabled: false,
                default_vat_rate_bps: 1500,
                default_currency: 'ZAR',
                support_phone: '0692410916',
                support_email: 'hello@aviocloud.space',
                invoice_prefix: 'INV',
                default_payment_terms: 'Due on Receipt',
              },
              error: null,
            };
          }
          if (table === 'audit_logs' && mode === 'insert') {
            recordedAuditActors.push(payload?.actor_id ?? null);
            return { data: { id: 'audit-1', ...payload, created_at: new Date().toISOString() }, error: null };
          }
          if (table === 'service_packages') {
            if (mode === 'insert' || mode === 'update') {
              return {
                data: {
                  id: payload?.id || 'gate-pkg',
                  name: payload?.name || 'Gate Pkg',
                  category: payload?.category || 'hosting',
                  description: payload?.description || 'Gate test package',
                  subtotal_cents: payload?.subtotal_cents ?? 100000,
                  vat_rate: payload?.vat_rate ?? 15,
                  total_cents: payload?.total_cents ?? 115000,
                  billing_interval: payload?.billing_interval || 'monthly',
                  features: payload?.features || ['Test'],
                  is_active: payload?.is_active ?? true,
                  display_order: payload?.display_order ?? 1,
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
                error: null,
              };
            }
            if (filters.id === 'gate-pkg-update') {
              return {
                data: {
                  id: 'gate-pkg-update',
                  name: 'Old Pkg',
                  category: 'hosting',
                  description: 'Old description text',
                  subtotal_cents: 100000,
                  vat_rate: 15,
                  total_cents: 115000,
                  billing_interval: 'monthly',
                  features: ['Test'],
                  is_active: true,
                  display_order: 1,
                },
                error: null,
              };
            }
            return { data: null, error: null };
          }
          if (table === 'invoices') {
            if (mode === 'select' && filters.id === INVOICE_UUID) {
              return {
                data: {
                  id: INVOICE_UUID,
                  invoice_number: 'INV-GATE-001',
                  status: 'issued',
                  total_cents: 100000,
                  remaining_balance_cents: 100000,
                  superseded_by_invoice_id: null,
                  metadata: {},
                },
                error: null,
              };
            }
            if (mode === 'update') {
              return {
                data: {
                  id: INVOICE_UUID,
                  invoice_number: 'INV-GATE-001',
                  client_id: CLIENT_UUID,
                  status: 'cancelled',
                  subtotal_cents: 100000,
                  vat_cents: 0,
                  total_cents: 100000,
                  paid_cents: 0,
                  remaining_balance_cents: 0,
                  invoice_items: [],
                  client_profiles: { business_name: 'Gate Biz', contact_name: 'Jane', email: 'jane@example.com' },
                },
                error: null,
              };
            }
            return {
              data: [
                {
                  id: INVOICE_UUID,
                  invoice_number: 'INV-GATE-PAID',
                  client_id: CLIENT_UUID,
                  status: 'paid',
                  subtotal_cents: 100000,
                  vat_cents: 0,
                  total_cents: 100000,
                  remaining_balance_cents: 0,
                  superseded_by_invoice_id: null,
                  metadata: {},
                  created_at: new Date().toISOString(),
                  invoice_items: [],
                },
                {
                  id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc9',
                  invoice_number: 'INV-GATE-CANCELLED',
                  client_id: CLIENT_UUID,
                  status: 'cancelled',
                  subtotal_cents: 50000,
                  vat_cents: 0,
                  total_cents: 50000,
                  remaining_balance_cents: 50000,
                  superseded_by_invoice_id: null,
                  metadata: {},
                  created_at: new Date().toISOString(),
                  invoice_items: [],
                },
              ],
              error: null,
            };
          }
          if (table === 'payments') {
            return { data: filters.eqPaymentStatus === 'success' ? [] : { payment_status: 'success' }, error: null };
          }
          if (table === 'affiliates') {
            return {
              data: {
                id: AFFILIATE_UUID,
                full_name: 'Gate Affiliate',
                banking_details: {
                  bankName: 'FNB',
                  accountHolder: 'Gate Account Holder',
                  accountNumber: encryptBankAccountNumber('1234567890'),
                  branchCode: '250655',
                  accountType: 'Cheque',
                },
              },
              error: null,
            };
          }
          if (table === 'affiliate_commissions') {
            if (mode === 'update') {
              return { data: { id: COMMISSION_UUID, status: 'Approved' }, error: null };
            }
            return { data: { id: COMMISSION_UUID, status: 'Pending', payment_id: PAYMENT_UUID, payout_id: null }, error: null };
          }
          if (table === 'client_profiles') {
            const profile = {
              id: CLIENT_UUID,
              user_id: null,
              business_name: 'Gate Client Pty',
              contact_name: 'Gate Contact',
              email: 'client@example.com',
              status: 'active',
              created_at: new Date().toISOString(),
            };
            return { data: mode === 'select' && filters.id ? profile : [profile], count: 1, error: null };
          }
          return { data: [], error: null };
        };

        const b: any = {
          select: () => b,
          insert: (row: any) => { mode = 'insert'; payload = row; return b; },
          update: (row: any) => { mode = 'update'; payload = row; return b; },
          upsert: (row: any) => { mode = 'upsert'; payload = row; return b; },
          eq: (col: string, val: any) => {
            if (col === 'payment_status') filters.eqPaymentStatus = val;
            else filters[col] = val;
            return b;
          },
          in: () => b,
          or: () => b,
          ilike: () => b,
          order: () => b,
          range: () => b,
          limit: () => b,
          maybeSingle: () => execute(),
          single: () => execute(),
          then: (resolve: any, reject: any) => execute().then(resolve, reject),
        };
        return b;
      };

      return {
        from: (table: string) => makeBuilder(table),
        rpc: async (_fn: string, args: any) => {
          recordedRpcActorArgs.push(args?.p_actor_auth_user_id ?? null);
          return {
            data: {
              success: true,
              payout_id: 'payout-1',
              payout_reference: 'PAY-1',
              total_amount_cents: 20000,
              count: 1,
              reversed_amount_cents: 20000,
              reversals: [],
            },
            error: null,
          };
        },
      } as any;
    };

    const gateSb = createGateMockSupabase();

    // Test 9a: When admin_users.user_id is absent, companySettingsService NEVER falls back to admin_users.id
    includeUserIdOnAdmin = false;
    await updateCompanySettingsInSupabase(
      gateSb,
      { supportPhone: '0692410916' },
      { id: ADMIN_ROW_UUID, fullName: 'Gate Admin' }
    );
    check(
      recordedAuditActors[recordedAuditActors.length - 1] === null,
      'companySettingsService sets audit_logs.actor_id to null (never admin_users.id) when user_id is null'
    );

    // Test 9b: When admin_users.user_id exists, voidInvoice / commission approval / payout / reversal resolve auth.users.id even if called with admin_users.id
    includeUserIdOnAdmin = true;
    await voidInvoiceInSupabase(gateSb, INVOICE_UUID, { id: ADMIN_ROW_UUID, fullName: 'Gate Admin' }, 'Gate verification');
    check(
      recordedAuditActors[recordedAuditActors.length - 1] === AUTH_USER_UUID,
      'voidInvoiceInSupabase resolves admin_users.user_id for audit_logs.actor_id (prevents FK violation)'
    );

    await updateAffiliateCommissionStatusInSupabase(
      gateSb,
      COMMISSION_UUID,
      'Approved',
      { id: ADMIN_ROW_UUID, fullName: 'Gate Admin' },
      'Verified'
    );
    check(
      recordedAuditActors[recordedAuditActors.length - 1] === AUTH_USER_UUID,
      'updateAffiliateCommissionStatusInSupabase resolves auth.users.id for audit_logs.actor_id'
    );

    await processAffiliatePayoutEftInSupabase(gateSb, {
      affiliateId: AFFILIATE_UUID,
      commissionIds: [COMMISSION_UUID],
      bankReference: 'EFT-GATE-1',
      adminUser: { id: ADMIN_ROW_UUID, fullName: 'Gate Admin' },
    });
    check(
      recordedRpcActorArgs[recordedRpcActorArgs.length - 1] === AUTH_USER_UUID,
      'processAffiliatePayoutEftInSupabase resolves auth.users.id for p_actor_auth_user_id'
    );

    await reverseAffiliateCommissionsForPaymentInSupabase(
      gateSb,
      PAYMENT_UUID,
      { id: ADMIN_ROW_UUID, fullName: 'Gate Admin' },
      'Chargeback'
    );
    check(
      recordedRpcActorArgs[recordedRpcActorArgs.length - 1] === AUTH_USER_UUID,
      'reverseAffiliateCommissionsForPaymentInSupabase resolves auth.users.id for p_actor_auth_user_id'
    );

    // Test 9c: create/updateServicePackageInSupabase return 0% effective VAT immediately when vatActive === false
    const createdPkg = await createServicePackageInSupabase(
      gateSb,
      {
        id: 'gate-pkg-create',
        name: 'Gate Starter',
        category: 'hosting',
        description: 'Gate create DTO VAT test package',
        subtotalCents: 100000,
        billingInterval: 'monthly',
      },
      { id: ADMIN_ROW_UUID, authUserId: AUTH_USER_UUID, fullName: 'Gate Admin' }
    );
    const updatedPkg = await updateServicePackageInSupabase(
      gateSb,
      'gate-pkg-update',
      { name: 'Updated Pkg' },
      { id: ADMIN_ROW_UUID, authUserId: AUTH_USER_UUID, fullName: 'Gate Admin' }
    );
    check(
      createdPkg.vatRate === 0 && createdPkg.vatCents === 0 && createdPkg.totalCents === 100000,
      'createServicePackageInSupabase applies taxPolicy (0% VAT when inactive) to returned DTO'
    );
    check(
      updatedPkg.vatRate === 0 && updatedPkg.vatCents === 0 && updatedPkg.totalCents === 100000,
      'updateServicePackageInSupabase applies taxPolicy (0% VAT when inactive) to returned DTO'
    );

    // Test 9d: Client directory / detail / overview respect lowercase statuses and total_cents
    const dirRes = await getAllClientsDirectoryFromSupabase(gateSb, {});
    const detailRes = await getClientDetailFromSupabase(gateSb, CLIENT_UUID);
    const overviewRes = await getClientOverviewFromSupabase(gateSb, CLIENT_UUID, 'Gate Contact', 'Gate Client Pty');
    check(
      dirRes.clients[0].outstandingBalanceCents === 0,
      'getAllClientsDirectoryFromSupabase treats lowercase paid & cancelled invoices as non-outstanding'
    );
    check(
      detailRes?.metrics.totalInvoicedCents === 100000 && detailRes?.metrics.outstandingBalanceCents === 0,
      'getClientDetailFromSupabase excludes cancelled invoices and counts paid lowercase invoices accurately'
    );
    check(
      overviewRes.recentActivity.some(
        (a: any) => a.action === 'Payment Completed' && a.description.includes('1,000')
      ),
      'getClientOverviewFromSupabase recognizes lowercase paid status and total_cents'
    );
  }

  // =========================================================================
  // 10. Production Rollout Hardening Checks (Live Keys, Cron Auth, Fail-Closed)
  // =========================================================================
  console.log('\n--- Section 10: Production Rollout Security & Live Config Checks ---');
  {
    check(
      !isUsablePaystackPublicKey('pk_test_aviocloud_placeholder') &&
        !isUsablePaystackSecretKey('sk_test_aviocloud_placeholder'),
      'Placeholder Paystack keys are rejected as usable gateway credentials'
    );
    check(
      isUsablePaystackPublicKey('pk_live_1234567890abcdef') &&
        isUsablePaystackSecretKey('sk_live_1234567890abcdef'),
      'Genuine Paystack pk_live_/sk_live_ keys pass usability check'
    );

    const prevNodeEnv = process.env.NODE_ENV;
    const prevPub = process.env.PAYSTACK_PUBLIC_KEY;
    const prevSec = process.env.PAYSTACK_SECRET_KEY;
    const prevWh = process.env.PAYSTACK_WEBHOOK_SECRET;
    const prevPsEnv = process.env.PAYSTACK_ENV;
    const prevCron = process.env.CRON_SECRET;
    const prevSched = process.env.SCHEDULE_SECRET;
    const prevEnc = process.env.ENCRYPTION_SECRET;
    const prevSbRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevSbUrl = process.env.SUPABASE_URL;
    const prevViteSbUrl = process.env.VITE_SUPABASE_URL;

    let prodServer: http.Server | null = null;
    try {
      process.env.NODE_ENV = 'production';
      process.env.PAYSTACK_PUBLIC_KEY = 'pk_live_prod_key_check_999';
      process.env.PAYSTACK_SECRET_KEY = 'sk_live_prod_key_check_999';
      process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_live_prod_check_999';
      delete process.env.PAYSTACK_ENV;

      const liveCreds = paystackConfigService.getActiveCredentials('https://aviocloud.space');
      check(
        liveCreds.environment === 'live' &&
          liveCreds.enabled === true &&
          liveCreds.publicKey === 'pk_live_prod_key_check_999' &&
          liveCreds.webhookUrl === 'https://aviocloud.space/api/payments/webhook/paystack',
        'paystackConfigService infers environment=live when live keys are set in production'
      );

      // Missing keys in production fail closed instead of exposing placeholder keys
      delete process.env.PAYSTACK_PUBLIC_KEY;
      delete process.env.PAYSTACK_SECRET_KEY;
      delete process.env.PAYSTACK_WEBHOOK_SECRET;
      const missingCreds = paystackConfigService.getActiveCredentials('https://aviocloud.space');
      check(
        missingCreds.publicKey === '' && missingCreds.secretKey === '' && missingCreds.enabled === false,
        'paystackConfigService strips placeholder keys and disables gateway when live/test keys are absent in production'
      );

      const prodVerifyRes = await paystackPaymentGateway.verifyTransaction('INV_TEST_REF');
      check(
        prodVerifyRes.valid === false,
        'paystackPaymentGateway.verifyTransaction fails closed in production when secret key is unconfigured'
      );

      // Encryption key guard in production: service-role credentials must never be used as an encryption-key fallback.
      delete process.env.ENCRYPTION_SECRET;
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service_role_key_for_encryption_fallback_regression';
      delete process.env.SUPABASE_URL;
      delete process.env.VITE_SUPABASE_URL;
      let encThrew = false;
      try {
        encryptBankAccountNumber('1234567890');
      } catch {
        encThrew = true;
      }
      check(
        encThrew,
        'encryptBankAccountNumber requires a dedicated ENCRYPTION_SECRET even when SUPABASE_SERVICE_ROLE_KEY is present'
      );

      // Cron auth in production: missing CRON_SECRET => 503; spoofed User-Agent / default secret => 401; real CRON_SECRET => 200
      delete process.env.CRON_SECRET;
      delete process.env.SCHEDULE_SECRET;
      const prodApp = createExpressApp();
      prodServer = await new Promise<http.Server>((resolve) => {
        const s = prodApp.listen(0, '127.0.0.1', () => resolve(s));
      });
      const port = (prodServer.address() as AddressInfo).port;
      const baseUrl = `http://127.0.0.1:${port}`;

      const unsetCronRes = await fetch(`${baseUrl}/api/cron/process-renewals`, {
        method: 'POST',
        headers: {
          'x-cron-secret': 'avio_cron_secret_2026',
          'user-agent': 'vercel-cron/1.0',
        },
      });
      check(
        unsetCronRes.status === 503,
        `Production cron fails closed (503) when CRON_SECRET is unset even with legacy/spoofed headers (got ${unsetCronRes.status})`
      );

      process.env.CRON_SECRET = 'prod_super_secret_cron_token_2026';
      const spoofedCronRes = await fetch(`${baseUrl}/api/cron/process-renewals`, {
        method: 'POST',
        headers: {
          'x-vercel-cron': '1',
          'user-agent': 'vercel-cron/1.0',
          'x-cron-secret': 'avio_cron_secret_2026',
        },
      });
      check(
        spoofedCronRes.status === 401,
        `Production cron rejects spoofed x-vercel-cron/user-agent and legacy fallback secret (401, got ${spoofedCronRes.status})`
      );

      const validCronRes = await fetch(`${baseUrl}/api/cron/process-renewals`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer prod_super_secret_cron_token_2026',
        },
      });
      const validCronJson = await validCronRes.json();
      check(
        validCronRes.status === 503 &&
          validCronJson.success === false &&
          String(validCronJson.error || '').includes('production renewals require the Supabase service-role client'),
        `Production cron accepts valid Authorization Bearer CRON_SECRET but fails closed without Supabase (503, got ${validCronRes.status})`
      );

      const pubKeyMissingRes = await fetch(`${baseUrl}/api/payments/paystack/public-key`);
      const pubKeyMissingJson = await pubKeyMissingRes.json();
      check(
        pubKeyMissingRes.status === 200 &&
          pubKeyMissingJson.publicKey === '' &&
          pubKeyMissingJson.enabled === false,
        'Production /api/payments/paystack/public-key never leaks placeholder public key when unset'
      );
    } finally {
      if (prodServer) {
        await new Promise<void>((resolve) => prodServer!.close(() => resolve()));
      }
      process.env.NODE_ENV = prevNodeEnv;
      if (prevPub === undefined) delete process.env.PAYSTACK_PUBLIC_KEY;
      else process.env.PAYSTACK_PUBLIC_KEY = prevPub;
      if (prevSec === undefined) delete process.env.PAYSTACK_SECRET_KEY;
      else process.env.PAYSTACK_SECRET_KEY = prevSec;
      if (prevWh === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
      else process.env.PAYSTACK_WEBHOOK_SECRET = prevWh;
      if (prevPsEnv === undefined) delete process.env.PAYSTACK_ENV;
      else process.env.PAYSTACK_ENV = prevPsEnv;
      if (prevCron === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevCron;
      if (prevSched === undefined) delete process.env.SCHEDULE_SECRET;
      else process.env.SCHEDULE_SECRET = prevSched;
      if (prevEnc === undefined) delete process.env.ENCRYPTION_SECRET;
      else process.env.ENCRYPTION_SECRET = prevEnc;
      if (prevSbRole === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSbRole;
      if (prevSbUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevSbUrl;
      if (prevViteSbUrl === undefined) delete process.env.VITE_SUPABASE_URL;
      else process.env.VITE_SUPABASE_URL = prevViteSbUrl;
    }
  }

  console.log('\n============================================================');
  console.log(`PHASE 3.6 SUITE SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('============================================================\n');

  assert.equal(failed, 0, `${failed} assertion(s) failed in Phase 3.6 test suite`);
}

runTestSuite().catch((err) => {
  console.error('Fatal error in Phase 3.6 test suite:', err);
  process.exit(1);
});
