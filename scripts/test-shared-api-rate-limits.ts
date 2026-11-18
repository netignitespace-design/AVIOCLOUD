import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

process.env.NODE_ENV = 'test';

const { setSupabaseAdminOverrideForTests } = await import('../server/supabase.js');
const { SupabaseRateLimitStore } = await import('../server/rateLimiter.js');

const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
let failRpc = false;
const fakeSupabase = {
  rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (failRpc) return { data: null, error: { message: 'simulated database outage' } };
    return {
      data: {
        total_hits: 3,
        reset_time: new Date(Date.now() + 60_000).toISOString(),
      },
      error: null,
    };
  },
};
setSupabaseAdminOverrideForTests(fakeSupabase as any);

try {
  const store = new SupabaseRateLimitStore();
  const rawKey = 'login:203.0.113.10:customer@example.com';
  const result = await store.increment(rawKey, 60_000);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'increment_api_rate_limit');
  assert.equal(
    calls[0].args.p_key_hash,
    createHash('sha256').update(rawKey, 'utf8').digest('hex'),
    'Only the SHA-256 hash of IP/email-derived keys is sent to Supabase'
  );
  assert.equal(JSON.stringify(calls[0].args).includes(rawKey), false);
  assert.equal(calls[0].args.p_window_ms, 60_000);
  assert.equal(result.totalHits, 3);
  assert.ok(result.resetTime > Date.now());

  failRpc = true;
  await assert.rejects(
    () => store.increment('contact:203.0.113.10', 15 * 60_000),
    /simulated database outage/,
    'Database failures must propagate to the rate-limit middleware for fail-closed handling'
  );

  console.log('SHARED API RATE LIMIT REGRESSION: ALL TESTS PASSED');
} finally {
  setSupabaseAdminOverrideForTests(null);
}
