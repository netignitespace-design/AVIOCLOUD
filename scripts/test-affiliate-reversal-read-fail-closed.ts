import assert from 'node:assert/strict';
import { getAffiliateCommissionsFromSupabase } from '../server/supabasePortalService.js';

const commission = {
  id: 'commission-1',
  affiliate_id: 'affiliate-1',
  qualifying_amount_cents: 11500,
  net_amount_cents: 10000,
  vat_rate: 15,
  commission_rate: 0.2,
  commission_amount_cents: 2000,
  currency: 'ZAR',
  status: 'Paid',
  payout_id: 'payout-1',
  created_at: '2026-12-23T00:00:00.000Z',
  updated_at: '2026-12-23T00:00:00.000Z',
  affiliates: { full_name: 'Test Affiliate', email: 'affiliate@example.invalid', referral_code: 'TEST123' },
};

function createMockSupabase(reversalResponse: { data: any[] | null; error: any | null }) {
  return {
    from(table: string) {
      const response = table === 'affiliate_commissions'
        ? { data: [commission], error: null }
        : reversalResponse;
      const query: any = {
        select() { return query; },
        order() { return query; },
        eq() { return query; },
        then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
          return Promise.resolve(response).then(resolve, reject);
        },
      };
      return query;
    },
  } as any;
}

async function run() {
  await assert.rejects(
    () => getAffiliateCommissionsFromSupabase(createMockSupabase({
      data: null,
      error: { message: 'permission denied for affiliate_commission_reversals' },
    }), 'affiliate-1'),
    /Affiliate commission reversal records could not be loaded safely/,
  );
  console.log('[PASS] Affiliate commissions fail closed when the reversal ledger cannot be read.');

  const commissions = await getAffiliateCommissionsFromSupabase(createMockSupabase({
    data: [{
      commission_id: 'commission-1',
      reversed_amount_cents: 2000,
      applied_to_payout_id: 'payout-2',
      reason: 'Refund recorded',
    }],
    error: null,
  }), 'affiliate-1');

  assert.equal(commissions.length, 1);
  assert.equal(commissions[0].hasClawback, true);
  assert.equal(commissions[0].clawbackAmountCents, 2000);
  assert.equal(commissions[0].clawbackAppliedToPayoutId, 'payout-2');
  console.log('[PASS] A successfully loaded reversal is reflected in affiliate commission history.');

  console.log('\nAffiliate reversal ledger read tests: 2 passed, 0 failed.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
