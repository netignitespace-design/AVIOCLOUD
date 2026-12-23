import assert from 'node:assert/strict';
import { calculateAffiliatePayoutPreview } from '../shared/affiliatePayoutMath.js';

const normal = calculateAffiliatePayoutPreview(240000, 20000, 100000);
assert.deepEqual(normal, {
  grossCommissionCents: 240000,
  clawbackOffsetCents: 20000,
  netPayoutCents: 220000,
  minimumPayoutCents: 100000,
  meetsMinimum: true,
});
console.log('[PASS] Gross commission less pending clawbacks produces the correct net EFT amount.');

const fullyOffset = calculateAffiliatePayoutPreview(20000, 20000, 0);
assert.equal(fullyOffset.netPayoutCents, 0);
assert.equal(fullyOffset.meetsMinimum, false);
console.log('[PASS] Fully offset commission balance cannot produce a payout.');

const negativeBalance = calculateAffiliatePayoutPreview(10000, 25000, 0);
assert.equal(negativeBalance.netPayoutCents, -15000);
assert.equal(negativeBalance.meetsMinimum, false);
console.log('[PASS] Clawbacks exceeding selected commissions produce a non-payable shortfall.');

const belowMinimum = calculateAffiliatePayoutPreview(90000, 10000, 100000);
assert.equal(belowMinimum.netPayoutCents, 80000);
assert.equal(belowMinimum.meetsMinimum, false);
console.log('[PASS] Net amount below the configured minimum cannot be recorded.');

const invalidInput = calculateAffiliatePayoutPreview(Number.NaN, -500, 1000);
assert.deepEqual(invalidInput, {
  grossCommissionCents: 0,
  clawbackOffsetCents: 0,
  netPayoutCents: 0,
  minimumPayoutCents: 1000,
  meetsMinimum: false,
});
console.log('[PASS] Invalid and negative cent inputs are normalized safely.');

console.log('AFFILIATE PAYOUT PREVIEW: 5 passed, 0 failed.');
