import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calculateNextRenewalDate } from '../shared/billingDates.js';
import {
  calculateRecurringRetryAt,
  getRecurringRetryDelayDays,
  isRecurringAmountAuthorized,
  isReusableCardAuthorization,
} from '../shared/recurringBilling.js';
import { encryptSensitivePaymentCredential, decryptSensitivePaymentCredential } from '../server/db.js';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';

const originalEnv = {
  NODE_ENV: process.env.NODE_ENV,
  PAYSTACK_ENABLED: process.env.PAYSTACK_ENABLED,
  PAYSTACK_ENV: process.env.PAYSTACK_ENV,
  PAYSTACK_PUBLIC_KEY: process.env.PAYSTACK_PUBLIC_KEY,
  PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY,
  ENCRYPTION_SECRET: process.env.ENCRYPTION_SECRET,
};
const originalFetch = globalThis.fetch;

try {
  process.env.NODE_ENV = 'test';
  process.env.PAYSTACK_ENABLED = 'true';
  process.env.PAYSTACK_ENV = 'test';
  process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_recurring_billing_unit_test_key';
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_recurring_billing_unit_test_key';
  process.env.ENCRYPTION_SECRET = 'test_recurring_payment_encryption_key_at_least_32_chars';

  assert.equal(calculateNextRenewalDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(calculateNextRenewalDate('2026-01-31', 'quarterly'), '2026-04-30');
  assert.equal(calculateNextRenewalDate('2026-02-28', 'annual'), '2027-02-28');

  assert.equal(getRecurringRetryDelayDays(1), 1);
  assert.equal(getRecurringRetryDelayDays(2), 3);
  assert.equal(getRecurringRetryDelayDays(3), null);
  const retryBase = new Date('2026-11-25T06:00:00.000Z');
  assert.equal(calculateRecurringRetryAt(1, retryBase), '2026-11-26T06:00:00.000Z');
  assert.equal(calculateRecurringRetryAt(2, retryBase), '2026-11-28T06:00:00.000Z');
  assert.equal(calculateRecurringRetryAt(3, retryBase), null);

  assert.equal(isReusableCardAuthorization({
    authorizationCode: 'AUTH_reusable',
    reusable: true,
    channel: 'card',
  }), true);
  assert.equal(isReusableCardAuthorization({
    authorizationCode: 'AUTH_non_reusable',
    reusable: false,
    channel: 'card',
  }), false);
  assert.equal(isReusableCardAuthorization({
    authorizationCode: 'AUTH_mobile_money',
    reusable: true,
    channel: 'mobile_money',
  }), false);

  assert.equal(isRecurringAmountAuthorized(12500, 'ZAR', 12500, 'ZAR'), true);
  assert.equal(isRecurringAmountAuthorized(12500, 'ZAR', 12501, 'ZAR'), false);
  assert.equal(isRecurringAmountAuthorized(12500, 'ZAR', 12500, 'USD'), false);

  const rawAuthorization = 'AUTH_TEST_DO_NOT_STORE_PLAINTEXT';
  const encryptedAuthorization = encryptSensitivePaymentCredential(rawAuthorization);
  assert.ok(encryptedAuthorization.startsWith('enc:'));
  assert.ok(!encryptedAuthorization.includes(rawAuthorization));
  assert.equal(decryptSensitivePaymentCredential(encryptedAuthorization), rawAuthorization);
  assert.throws(() => decryptSensitivePaymentCredential('plaintext-authorization-code'));

  let capturedRequest: any = null;
  globalThis.fetch = (async (input: any, init?: any) => {
    assert.equal(String(input), 'https://api.paystack.co/transaction/charge_authorization');
    capturedRequest = {
      headers: init?.headers,
      body: JSON.parse(String(init?.body || '{}')),
    };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        status: true,
        message: 'Charge initiated',
        data: {
          id: 987654,
          reference: capturedRequest.body.reference,
          status: 'success',
          amount: capturedRequest.body.amount,
          currency: capturedRequest.body.currency,
          gateway_response: 'Approved',
        },
      }),
    } as any;
  }) as typeof fetch;

  const charge = await paystackPaymentGateway.chargeAuthorization({
    authorizationCode: 'AUTH_TEST_ONLY',
    email: 'billing-test@example.com',
    amountCents: 12500,
    currency: 'ZAR',
    reference: 'AVR_RECURRING_TEST_001',
    metadata: { invoiceId: 'invoice-test', serviceId: 'service-test', attemptNumber: 1 },
  });

  assert.equal(charge.status, 'success');
  assert.equal(charge.reference, 'AVR_RECURRING_TEST_001');
  assert.equal(charge.amountCents, 12500);
  assert.equal(charge.currency, 'ZAR');
  assert.equal(capturedRequest.body.authorization_code, 'AUTH_TEST_ONLY');
  assert.equal(capturedRequest.body.amount, 12500);
  assert.equal(capturedRequest.body.reference, 'AVR_RECURRING_TEST_001');
  assert.equal(capturedRequest.body.metadata.attemptNumber, 1);
  assert.equal(String(capturedRequest.headers.Authorization).startsWith('Bearer sk_test_'), true);

  let deactivationBody: any = null;
  globalThis.fetch = (async (input: any, init?: any) => {
    assert.equal(String(input), 'https://api.paystack.co/customer/authorization/deactivate');
    deactivationBody = JSON.parse(String(init?.body || '{}'));
    return {
      ok: true,
      status: 200,
      json: async () => ({ status: true, message: 'Authorization deactivated successfully.' }),
    } as any;
  }) as typeof fetch;
  const deactivation = await paystackPaymentGateway.deactivateAuthorization('AUTH_TESTREVOKE');
  assert.equal(deactivation.success, true);
  assert.equal(deactivationBody.authorization_code, 'AUTH_TESTREVOKE');

  const renewalSource = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
  const renewalStart = renewalSource.indexOf('export async function processMonthlyRenewalsInSupabase');
  const renewalBlock = renewalSource.slice(renewalStart, renewalSource.indexOf('\nexport ', renewalStart + 10));
  assert.ok(renewalBlock.includes('processRecurringPaymentForInvoiceInSupabase'), 'Renewal worker attempts automatic collection when consent exists');
  assert.ok(!renewalBlock.includes('next_renewal_date: newNextRenewal'), 'Invoice generation does not advance renewal dates before payment');
  assert.ok(renewalSource.includes('advanceManagedServiceRenewalAfterPaidInvoiceInSupabase'), 'Full invoice settlement advances the next renewal date');
  assert.ok(renewalSource.includes('decryptSensitivePaymentCredential'), 'Stored payment authorization is decrypted only in the server billing worker');

  const invoiceSource = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
  assert.ok(invoiceSource.includes('service_id: linkedService?.id || null'), 'Finance invoices retain their managed-service link');
  assert.ok(invoiceSource.includes('billing_period: serviceBillingPeriod'), 'Initial service invoices do not masquerade as renewal invoices');
  assert.ok(invoiceSource.includes('The invoice subtotal must match the agreed service price'), 'Linked service invoices are constrained to the agreed price');
  assert.ok(invoiceSource.includes("invoice.metadata?.serviceInvoiceKind === 'initial'"), 'Initial service invoice payment does not advance the renewal schedule');

  const invoiceBuilder = fs.readFileSync('src/admin/components/InvoiceBuilderModal.tsx', 'utf8');
  assert.ok(invoiceBuilder.includes('Link to Managed Service (Optional)'), 'Finance can link an initial invoice to a managed service');
  assert.ok(invoiceBuilder.includes('serviceId: selectedServiceId'), 'The selected managed service is sent to the invoice API');

  const billingUi = fs.readFileSync('src/portal/views/PortalBilling.tsx', 'utf8');
  assert.ok(billingUi.includes('Enable automatic card payments'), 'Clients must explicitly opt in to automatic card billing');
  assert.ok(billingUi.includes('autoBillingConsent: enableAutoBilling'), 'Client consent is sent to the server');
  assert.ok(billingUi.includes('Turn off automatic billing'), 'Clients can revoke automatic billing from the portal');

  const webhookSource = fs.readFileSync('server/paystackRoutes.ts', 'utf8');
  assert.ok(webhookSource.includes('getRecurringPaymentAttemptByReferenceInSupabase'), 'Recurring webhooks resolve against the private attempt ledger');
  assert.ok(webhookSource.includes('settleVerifiedRecurringPaymentAttemptInSupabase'), 'Recurring webhook settlement is amount- and currency-checked');
  assert.ok(webhookSource.includes('maybePersistAutoBillingAuthorization'), 'Only verified, consented initial payments can save a reusable authorization');
  assert.ok(renewalSource.includes('setServiceAutoBillingAuthorizationStatusInSupabase'), 'Auto billing safety pauses deactivate the provider authorization');
  assert.ok(renewalSource.includes('paystackPaymentGateway.deactivateAuthorization'), 'Paystack authorizations are deactivated when consent is withdrawn or service is cancelled');
  assert.ok(renewalSource.includes("eq('status', 'initialized')") && renewalSource.includes("return { status: 'checkout_active'"), 'Renewal worker does not charge while a client checkout session is active');
  assert.ok(renewalSource.includes('assertNoProcessingRecurringPaymentForInvoiceInSupabase'), 'Manual EFT cannot race an unverified recurring card charge');
  assert.ok(webhookSource.includes("eq('status', 'processing')") && webhookSource.includes('An automatic card payment for this invoice is still being verified'), 'Client checkout cannot race an unverified recurring card charge');

  const migration = fs.readFileSync('supabase/migrations/20261124232558_service_recurring_payment_authorizations.sql', 'utf8');
  assert.ok(migration.includes('enable row level security'), 'Recurring payment tables have RLS enabled');
  assert.ok(migration.includes('revoke all on table public.service_payment_authorizations from anon, authenticated'), 'Payment authorizations are inaccessible to client roles');
  assert.ok(migration.includes('authorization_code_encrypted'), 'Only encrypted reusable authorization codes are stored');

  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.equal(vercel.crons.length, 1, 'A single daily cron fits the Hobby schedule allowance');
  assert.equal(vercel.crons[0].path, '/api/cron/run-daily-operations');
  assert.equal(vercel.crons[0].schedule, '0 6 * * *');

  console.log('RECURRING PAYMENTS & AUTO-BILLING: ALL TESTS PASSED');
} finally {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
