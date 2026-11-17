import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fulfillDirectOrderOnPaymentInSupabase,
  processPendingDirectOrderFulfillments,
} from '../server/supabasePortalService.js';

async function main() {
  const calls: Array<{ name: string; args: any }> = [];
  const mockSupabase: any = {
    rpc: async (name: string, args: any) => {
      calls.push({ name, args });
      if (name === 'fulfill_direct_order_after_payment') {
        return {
          data: {
            success: true,
            has_direct_order: true,
            fulfilled: false,
            duplicate: false,
            awaiting_full_payment: true,
          },
          error: null,
        };
      }
      if (name === 'process_pending_direct_order_fulfillments') {
        return { data: { processed: 3, completed: 2, failed: 1, completed_orders: [] }, error: null };
      }
      return { data: null, error: { message: 'Unexpected RPC' } };
    },
  };

  const awaiting = await fulfillDirectOrderOnPaymentInSupabase(
    mockSupabase,
    '11111111-1111-4111-8111-111111111111',
    null
  );
  assert.equal(awaiting.hasDirectOrder, true);
  assert.equal(awaiting.fulfilled, false);
  assert.equal(awaiting.awaitingFullPayment, true);
  assert.deepEqual(calls[0], {
    name: 'fulfill_direct_order_after_payment',
    args: { p_invoice_id: '11111111-1111-4111-8111-111111111111' },
  });

  const batch = await processPendingDirectOrderFulfillments(mockSupabase, 999);
  assert.deepEqual(batch, { processed: 3, completed: 2, failed: 1 });
  assert.deepEqual(calls[1], {
    name: 'process_pending_direct_order_fulfillments',
    args: { p_limit: 20 },
  });

  const source = readFileSync('server/supabasePortalService.ts', 'utf8');
  const start = source.indexOf('export async function settlePaymentAtomicallyInSupabase(');
  const end = source.indexOf('// ==========================================\n// 8. Authoritative Supabase Affiliate Services', start);
  assert.ok(start >= 0 && end > start);
  const settlement = source.slice(start, end);
  const fulfillmentCall = settlement.indexOf('fulfillDirectOrderOnPaymentInSupabase');
  const duplicateBranch = settlement.indexOf('if (rpcRes.duplicate)');
  assert.ok(fulfillmentCall >= 0 && fulfillmentCall < duplicateBranch);

  const appSource = readFileSync('server/app.ts', 'utf8');
  assert.match(appSource, /processPendingDirectOrderFulfillments\(supabase, 5\)/);
  const paystackSource = readFileSync('server/paystackRoutes.ts', 'utf8');
  assert.match(paystackSource, /fulfillDirectOrderOnPaymentInSupabase\(supabaseAdmin, invoice\.id, recordedPayment\)/);
  assert.match(paystackSource, /fulfillDirectOrderOnPaymentInSupabase\(supabaseAdmin, authoritativeInvoiceId, rec\)/);

  const migration = readFileSync('supabase/migrations/20261117053615_retryable_direct_order_fulfillment.sql', 'utf8');
  assert.match(migration, /management_services_direct_order_id_uidx/);
  assert.equal((migration.match(/SECURITY INVOKER/g) || []).length, 2,
    'Both provisioning functions execute with the caller service_role privileges, not SECURITY DEFINER');
  assert.match(migration, /direct_order_id uuid/);
  assert.match(migration, /FOR UPDATE/);
  assert.match(migration, /remaining_balance_cents[\s\S]{0,40}> 0/);
  assert.match(migration, /fulfillment_attempts\s*=\s*fulfillment_attempts\s*\+\s*1/);
  assert.match(migration, /process_pending_direct_order_fulfillments/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.fulfill_direct_order_after_payment\(uuid\) FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.fulfill_direct_order_after_payment\(uuid\) TO service_role/);

  console.log('DIRECT-ORDER FULFILLMENT RETRY REGRESSION: ALL TESTS PASSED');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
