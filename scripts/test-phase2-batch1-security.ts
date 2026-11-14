import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createExpressApp } from '../server/app.js';
import { getSupabaseAdmin, requireSupabaseAdmin, getSupabaseClient, isSupabasePrivilegedConfigured } from '../server/supabase.js';
import { paymentGatewayService } from '../server/paymentGateway.js';
import { MemoryRateLimitStore, createRateLimiter, getClientIp } from '../server/rateLimiter.js';

async function runBatch1SecurityTests() {
  console.log('🧪 Starting AVIO CLOUD Phase 2, Batch 1: Security & API Protection Test Suite...\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // =========================================================================
  // SECTION 1: Task A — Supabase Privileged Client & Fail-Closed Credentials
  // =========================================================================
  console.log('--- Task A: Privileged Supabase Credentials & Fail-Closed Guard ---');

  // Test 1: When SUPABASE_SERVICE_ROLE_KEY is absent, getSupabaseAdmin must NOT fallback to anon key
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  const originalUrl = process.env.SUPABASE_URL;

  try {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_URL = 'https://mock-test.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'mock-anon-key-12345';

    const adminClient = getSupabaseAdmin();
    assert(adminClient === null, 'getSupabaseAdmin() returns null when SUPABASE_SERVICE_ROLE_KEY is absent (never falls back to anon key)');

    let thrownError = false;
    try {
      requireSupabaseAdmin();
    } catch (err: any) {
      thrownError = err.message.includes('SUPABASE_SERVICE_ROLE_KEY is missing');
    }
    assert(thrownError, 'requireSupabaseAdmin() throws actionable error when service role key is missing');

    const privilegedConfigured = isSupabasePrivilegedConfigured();
    assert(privilegedConfigured === false, 'isSupabasePrivilegedConfigured() correctly reports false without service key');

    const publicClient = getSupabaseClient();
    assert(publicClient !== null, 'getSupabaseClient() continues to initialize with public/anon key');
  } finally {
    if (originalServiceKey) process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    if (originalAnonKey) process.env.SUPABASE_ANON_KEY = originalAnonKey;
    if (originalUrl) process.env.SUPABASE_URL = originalUrl;
  }

  // =========================================================================
  // SECTION 2: Task B — Secure Webhook Secret Handling
  // =========================================================================
  console.log('\n--- Task B: Secure Webhook Verification & Production Fail-Closed ---');

  const testPayload = JSON.stringify({
    eventId: 'evt_test_batch1',
    invoiceId: 'inv_test_001',
    amountCents: 50000,
    transactionId: 'txn_test_999',
    customerEmail: 'test@example.com',
  });

  // Test 2.1: Missing signature header must be rejected
  const resMissingSig = paymentGatewayService.verifyWebhookSignatureForProvider('paystack', testPayload, undefined);
  assert(!resMissingSig.valid && Boolean(resMissingSig.reason?.includes('Missing')), 'Webhook rejects missing signature header');

  // Test 2.2: Unsupported provider must be rejected
  const resUnsupported = paymentGatewayService.verifyWebhookSignatureForProvider('unsupported_gateway', testPayload, 'some_sig');
  assert(!resUnsupported.valid && Boolean(resUnsupported.reason?.includes('Unsupported')), 'Webhook rejects unsupported provider');

  // Test 2.3: In production environment without configured secret, verification fails closed
  const originalNodeEnv = process.env.NODE_ENV;
  const originalSecret = process.env.GATEWAY_WEBHOOK_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.GATEWAY_WEBHOOK_SECRET;
    delete process.env.PAYSTACK_WEBHOOK_SECRET;

    const resProdNoSecret = paymentGatewayService.verifyWebhookSignatureForProvider('paystack', testPayload, 'random_signature');
    assert(!resProdNoSecret.valid && Boolean(resProdNoSecret.reason?.includes('secret not configured')), 'Production webhook fails closed when secret is not configured');

    // Test 2.4: In production, hardcoded sandbox fallback secret is strictly rejected
    const sandboxSig = paymentGatewayService.generateSandboxSignature(testPayload, 'whsec_aviocloud_sandbox_key_2026');
    const resSandboxInProd = paymentGatewayService.verifyWebhookSignatureForProvider('standard', testPayload, sandboxSig);
    assert(!resSandboxInProd.valid, 'Production webhook strictly rejects hardcoded sandbox secret');
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalSecret) process.env.GATEWAY_WEBHOOK_SECRET = originalSecret;
  }

  // Test 2.5: Valid HMAC-SHA256 signature succeeds when secret is configured
  const mockWebhookSecret = 'whsec_configured_prod_secret_test_2026';
  try {
    process.env.GATEWAY_WEBHOOK_SECRET = mockWebhookSecret;
    const validHmac = crypto.createHmac('sha256', mockWebhookSecret).update(testPayload).digest('hex');
    const resValid = paymentGatewayService.verifyWebhookSignatureForProvider('standard', testPayload, validHmac);
    assert(resValid.valid === true, 'Webhook signature verification succeeds for matching HMAC-SHA256');

    const invalidHmac = crypto.createHmac('sha256', 'wrong_secret_123').update(testPayload).digest('hex');
    const resInvalid = paymentGatewayService.verifyWebhookSignatureForProvider('standard', testPayload, invalidHmac);
    assert(resInvalid.valid === false && Boolean(resInvalid.reason?.includes('failed')), 'Webhook signature verification rejects mismatched signature');
  } finally {
    delete process.env.GATEWAY_WEBHOOK_SECRET;
  }

  // =========================================================================
  // SECTION 3: Task C — Centralized Rate Limiting & Proxy IP Handling
  // =========================================================================
  console.log('\n--- Task C: Route-Specific Rate Limiting & Proxy Handling ---');

  // Test 3.1: MemoryRateLimitStore increments, resets, and cleans up
  const customStore = new MemoryRateLimitStore(5000);
  const info1 = await customStore.increment('ip_1', 10000);
  assert(info1.totalHits === 1, 'Rate limit store records initial hit');
  const info2 = await customStore.increment('ip_1', 10000);
  assert(info2.totalHits === 2, 'Rate limit store increments consecutive hits');
  await customStore.resetKey('ip_1');
  const info3 = await customStore.increment('ip_1', 10000);
  assert(info3.totalHits === 1, 'Rate limit store resets key successfully');
  customStore.destroy();

  // Test 3.2: Live HTTP endpoint rate limiting
  const app = createExpressApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(3099, () => resolve());
  });

  const baseUrl = 'http://localhost:3099';

  try {
    // Test 3.3: Normal request receives RFC rate limit headers
    const resNorm = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'A', email: 'test@example.co.za', message: 'Hello' }),
    });

    const limitHeader = resNorm.headers.get('RateLimit-Limit');
    const remainingHeader = resNorm.headers.get('RateLimit-Remaining');
    const resetHeader = resNorm.headers.get('RateLimit-Reset');
    assert(limitHeader !== null && remainingHeader !== null && resetHeader !== null, 'Contact endpoint returns standard RFC RateLimit headers');

    // Test 3.4: Dedicated limiter triggered when threshold exceeded
    const isolatedStore = new MemoryRateLimitStore();
    const testLimiter = createRateLimiter({
      windowMs: 5000,
      max: 2,
      store: isolatedStore,
      name: 'unit-test',
    });

    // Mock Express Request and Response
    let statusSet = 200;
    let jsonBody: any = null;
    let headersSet: Record<string, any> = {};

    const mockReq = { ip: '192.168.1.100', socket: { remoteAddress: '192.168.1.100' } } as any;
    const createMockRes = () => ({
      setHeader: (k: string, v: any) => { headersSet[k] = v; },
      status: (code: number) => { statusSet = code; return { json: (b: any) => { jsonBody = b; } }; },
    }) as any;

    let nextCalled = 0;
    await testLimiter(mockReq, createMockRes(), () => { nextCalled++; });
    await testLimiter(mockReq, createMockRes(), () => { nextCalled++; });
    await testLimiter(mockReq, createMockRes(), () => { nextCalled++; }); // 3rd request exceeds max: 2

    assert(nextCalled === 2, 'Rate limiter allows requests under max limit (2 allowed)');
    assert(statusSet === 429, 'Rate limiter returns HTTP 429 when max limit is exceeded');
    assert(jsonBody?.code === 'RATE_LIMIT_EXCEEDED', 'Rate limit response includes standardized code');
    assert(typeof jsonBody?.retryAfterSeconds === 'number', 'Rate limit response includes retryAfterSeconds number');
    assert(headersSet['Retry-After'] !== undefined, 'Rate limit response includes Retry-After header');

    isolatedStore.destroy();

    // Test 3.5: Client IP extractor handles IPv4, IPv6 mapped, and proxy
    const mockIpv6Req = { ip: '::ffff:196.25.1.1' } as any;
    const resolvedIp = getClientIp(mockIpv6Req);
    assert(resolvedIp === '196.25.1.1', 'getClientIp correctly strips IPv6 mapping prefix');
  } finally {
    server.close();
    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }
  }

  // =========================================================================
  // SECTION 4: Task D — Lead Table Access & Migration Audit
  // =========================================================================
  console.log('\n--- Task D: Lead Table Access & Migration Audit ---');

  const migrationPath = path.join(process.cwd(), 'supabase/migrations/0009_auth_and_permissions_hardening.sql');
  const migrationExists = fs.existsSync(migrationPath);
  assert(migrationExists, 'Canonical migration file 0009_auth_and_permissions_hardening.sql exists');

  if (migrationExists) {
    const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
    assert(
      migrationSql.includes('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;'),
      'Migration 0009 revokes table privileges from PUBLIC, anon, and authenticated'
    );
    assert(
      migrationSql.includes('DROP POLICY IF EXISTS "Public can submit enquiries into management_leads" ON public.management_leads;'),
      'Migration 0009 drops overly permissive anon insert policy on management_leads'
    );
    assert(
      !/GRANT\s+.*INSERT.*\bmanagement_leads\b.*TO\s+.*anon/i.test(migrationSql) &&
        !/GRANT\s+.*SELECT.*\bmanagement_leads\b.*TO\s+.*anon/i.test(migrationSql),
      'Migration 0009 leaves zero anon privileges on management_leads'
    );
    const rls0006Sql = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/0006_rls_and_security.sql'), 'utf-8');
    assert(
      rls0006Sql.includes('CREATE POLICY "Admins manage management_leads"') &&
        migrationSql.includes('GRANT SELECT ON public.management_leads TO authenticated;'),
      'Admin-only management_leads RLS and authenticated admin SELECT grant are preserved'
    );
  }

  // =========================================================================
  // SECTION 5: Task E — Non-Negotiable Preservation Check
  // =========================================================================
  console.log('\n--- Task E: Non-Negotiable State Preservation Check ---');
  const dbTs = fs.readFileSync(path.join(process.cwd(), 'server/db.ts'), 'utf-8');
  assert(dbTs.includes('portal-db.json'), 'server/db.ts persistence mechanism preserved for future migration batch');
  assert(dbTs.includes('processGatewayPayment'), 'Payment processing in dbManager preserved');

  console.log('\n========================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('========================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runBatch1SecurityTests();
