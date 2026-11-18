import assert from 'node:assert/strict';
import {
  requireActiveClientAuth,
  requireAdminAuth,
  requireAffiliateAuth,
} from '../server/portalRoutes.js';

type Middleware = (req: any, res: any, next: () => void) => unknown;

function makeResponse() {
  return {
    statusCode: 200,
    body: null as any,
    headers: {} as Record<string, unknown>,
    setHeader(name: string, value: unknown) {
      this.headers[name] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}

async function verifyLimit(name: string, middleware: Middleware, clientUser: any, max: number) {
  let allowed = 0;
  let blocked = 0;

  for (let i = 0; i < max + 1; i++) {
    const req = {
      ip: '198.51.100.44',
      socket: { remoteAddress: '198.51.100.44' },
      clientUser,
    };
    const res = makeResponse();
    await middleware(req, res, () => { allowed++; });

    if (res.statusCode === 429) {
      blocked++;
      assert.equal((res.body as any)?.code, 'RATE_LIMIT_EXCEEDED');
    }
  }

  assert.equal(allowed, max, `${name}: permits the configured request budget`);
  assert.equal(blocked, 1, `${name}: blocks the first request above the configured budget`);
}

async function run() {
  await verifyLimit(
    'Client portal',
    requireActiveClientAuth,
    { id: 'rate-test-client', role: 'client', availableRoles: ['client'] },
    120,
  );

  await verifyLimit(
    'Affiliate portal',
    requireAffiliateAuth,
    { id: 'rate-test-affiliate', authUserId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', affiliateId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', role: 'affiliate', availableRoles: ['affiliate'], isAffiliate: true, affiliateStatus: 'Approved' },
    120,
  );

  // Missing approval metadata must fail closed instead of receiving the affiliate request budget.
  const unverifiedResponse = makeResponse();
  let unverifiedNextCalled = false;
  requireAffiliateAuth(
    { clientUser: { id: 'unverified-affiliate', role: 'affiliate', availableRoles: ['affiliate'], isAffiliate: true } } as any,
    unverifiedResponse as any,
    () => { unverifiedNextCalled = true; },
  );
  assert.equal(unverifiedResponse.statusCode, 403, 'Affiliate portal rejects a missing approval status');
  assert.equal(unverifiedNextCalled, false, 'Unverified affiliate request never reaches the rate-limited route');

  for (const [label, clientUser] of [
    ['archived', { id: 'archived-affiliate', affiliateId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', role: 'affiliate', availableRoles: ['affiliate'], affiliateStatus: 'Archived' }],
    ['missing affiliate ID', { id: 'missing-affiliate-id', role: 'affiliate', availableRoles: ['affiliate'], affiliateStatus: 'Approved' }],
  ] as const) {
    const response = makeResponse();
    let nextCalled = false;
    requireAffiliateAuth(
      { clientUser } as any,
      response as any,
      () => { nextCalled = true; },
    );
    assert.equal(response.statusCode, 403, `Affiliate portal rejects ${label} account metadata`);
    assert.equal(nextCalled, false, `Rejected ${label} affiliate never reaches the protected route`);
  }

  await verifyLimit(
    'Admin portal',
    requireAdminAuth,
    { id: 'rate-test-admin', role: 'admin', availableRoles: ['admin'], portalAccess: { admin: true }, adminRole: 'super_admin' },
    300,
  );

  console.log('PORTAL RATE LIMIT REGRESSION: ALL TESTS PASSED');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
