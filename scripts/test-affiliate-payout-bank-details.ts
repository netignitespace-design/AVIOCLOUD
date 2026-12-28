import assert from 'node:assert/strict';
import { encryptBankAccountNumber } from '../server/db.js';
import { processAffiliatePayoutEftInSupabase } from '../server/supabasePortalService.js';

process.env.NODE_ENV = 'test';

const AFFILIATE_ID = '11111111-1111-4111-8111-111111111111';
const COMMISSION_ID = '22222222-2222-4222-8222-222222222222';

function mockSupabase(affiliateResponse: { data: any; error: any }) {
  let rpcCalls = 0;
  const query: any = {
    select() { return query; },
    eq() { return query; },
    maybeSingle() { return Promise.resolve(affiliateResponse); },
  };
  return {
    client: {
      from(table: string) {
        assert.equal(table, 'affiliates');
        return query;
      },
      async rpc() {
        rpcCalls += 1;
        return { data: { success: false, error: 'Mock payout RPC stopped after validation.' }, error: null };
      },
    } as any,
    get rpcCalls() { return rpcCalls; },
  };
}

const payoutInput = {
  affiliateId: AFFILIATE_ID,
  commissionIds: [COMMISSION_ID],
  bankReference: 'TEST-EFT-REFERENCE',
  adminUser: undefined as any,
};

async function run() {
  const missingDetails = mockSupabase({
    data: { id: AFFILIATE_ID, banking_details: { bankName: 'FNB' } },
    error: null,
  });
  await assert.rejects(
    () => processAffiliatePayoutEftInSupabase(missingDetails.client, payoutInput),
    /Complete EFT banking details must be saved/,
  );
  assert.equal(missingDetails.rpcCalls, 0);
  console.log('[PASS] Missing account holder, account number and branch code block payout before the RPC.');

  const readFailure = mockSupabase({
    data: null,
    error: { message: 'database unavailable' },
  });
  await assert.rejects(
    () => processAffiliatePayoutEftInSupabase(readFailure.client, payoutInput),
    /banking details could not be verified/,
  );
  assert.equal(readFailure.rpcCalls, 0);
  console.log('[PASS] Banking-details read errors fail closed before the payout RPC.');

  const malformedEncrypted = mockSupabase({
    data: {
      id: AFFILIATE_ID,
      banking_details: {
        bankName: 'FNB',
        accountHolder: 'Test Account Holder',
        accountNumber: 'enc:invalid:envelope:payload',
        branchCode: '250655',
      },
    },
    error: null,
  });
  await assert.rejects(
    () => processAffiliatePayoutEftInSupabase(malformedEncrypted.client, payoutInput),
    /saved EFT account number could not be verified/,
  );
  assert.equal(malformedEncrypted.rpcCalls, 0);
  console.log('[PASS] An invalid encrypted account number blocks payout before the RPC.');

  const validDetails = mockSupabase({
    data: {
      id: AFFILIATE_ID,
      banking_details: {
        bankName: 'FNB',
        accountHolder: 'Test Account Holder',
        accountNumber: encryptBankAccountNumber('1234567890'),
        branchCode: '250655',
      },
    },
    error: null,
  });
  await assert.rejects(
    () => processAffiliatePayoutEftInSupabase(validDetails.client, payoutInput),
    /Mock payout RPC stopped after validation/,
  );
  assert.equal(validDetails.rpcCalls, 1);
  console.log('[PASS] Complete, decryptable banking details pass validation and reach the atomic payout RPC.');

  console.log('AFFILIATE PAYOUT BANK-DETAILS GATE: 4 passed, 0 failed.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
