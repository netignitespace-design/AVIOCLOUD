import assert from 'node:assert/strict';
import { isPaystackKeyPairConsistent } from '../server/paystackConfigService.js';

assert.equal(isPaystackKeyPairConsistent('pk_test_public', 'sk_test_secret'), true);
assert.equal(isPaystackKeyPairConsistent('pk_live_public', 'sk_live_secret'), true);
assert.equal(isPaystackKeyPairConsistent('pk_test_public', 'sk_live_secret'), false);
assert.equal(isPaystackKeyPairConsistent('pk_live_public', 'sk_test_secret'), false);
assert.equal(isPaystackKeyPairConsistent('pk_test_public', 'sk_test_secret', 'live'), false);
assert.equal(isPaystackKeyPairConsistent('pk_live_public', 'sk_live_secret', 'test'), false);
assert.equal(isPaystackKeyPairConsistent('pk_test_public', 'sk_test_placeholder'), false);
assert.equal(isPaystackKeyPairConsistent('', 'sk_test_secret'), false);

console.log('Paystack key-environment consistency checks passed.');
