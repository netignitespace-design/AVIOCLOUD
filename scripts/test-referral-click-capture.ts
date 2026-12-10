import assert from 'node:assert/strict';
import { captureReferralCode } from '../src/lib/referral.js';

async function run() {
  const originalFetch = globalThis.fetch;
  const storage = new Map<string, string>();
  const sessionStorage = new Map<string, string>();
  const location = { pathname: '/managed-hosting', search: '?ref=AVIO-20' };
  const localStorageMock = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  };
  const sessionStorageMock = {
    getItem: (key: string) => sessionStorage.get(key) ?? null,
    setItem: (key: string, value: string) => { sessionStorage.set(key, value); },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: localStorageMock });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: sessionStorageMock });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { cookie: '' } });

  let fetchCalls = 0;
  let failFirstAttempt = false;
  globalThis.fetch = (async (_input: any, init?: any) => {
    fetchCalls += 1;
    const body = JSON.parse(String(init?.body || '{}'));
    assert.equal(body.referralCode, 'AVIO-20');
    if (failFirstAttempt) {
      failFirstAttempt = false;
      return new Response(JSON.stringify({ success: false }), { status: 503 });
    }
    return new Response(JSON.stringify({
      success: true,
      clickId: 'aaaaaaaa-1111-4111-8111-111111111111',
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const first = await captureReferralCode();
    assert.equal(first, 'AVIO-20');
    assert.equal(fetchCalls, 1);
    const stored = JSON.parse(storage.get('avio_affiliate_ref') || '{}');
    assert.equal(stored.clickId, 'aaaaaaaa-1111-4111-8111-111111111111');
    console.log('[PASS] Hyphenated referral codes are accepted and server-issued click IDs are stored.');

    location.search = '';
    const laterPage = await captureReferralCode();
    assert.equal(laterPage, 'AVIO-20');
    assert.equal(fetchCalls, 1);
    console.log('[PASS] A verified first-touch click is not tracked again on later pages.');

    storage.clear();
    (globalThis as any).document.cookie = '';
    location.search = '?ref=AVIO-20';
    failFirstAttempt = true;
    const failed = await captureReferralCode();
    assert.equal(failed, 'AVIO-20');
    const beforeRetry = JSON.parse(storage.get('avio_affiliate_ref') || '{}');
    assert.equal(beforeRetry.clickId, undefined);

    location.search = '';
    const retried = await captureReferralCode();
    assert.equal(retried, 'AVIO-20');
    assert.equal(fetchCalls, 3);
    const afterRetry = JSON.parse(storage.get('avio_affiliate_ref') || '{}');
    assert.equal(afterRetry.clickId, 'aaaaaaaa-1111-4111-8111-111111111111');
    assert.equal(afterRetry.trackedAt, beforeRetry.trackedAt);
    console.log('[PASS] A failed first-touch request retries without replacing or extending the original attribution window.');

    location.search = '?ref=SECOND-20';
    const preserved = await captureReferralCode();
    assert.equal(preserved, 'AVIO-20');
    assert.equal(fetchCalls, 3);
    console.log('[PASS] A later affiliate query cannot replace the existing first-touch attribution.');
  } finally {
    globalThis.fetch = originalFetch;
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
    delete (globalThis as any).sessionStorage;
    delete (globalThis as any).document;
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
