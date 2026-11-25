process.env.NODE_ENV = 'test';

import http from 'http';
import { createExpressApp } from '../server/app.js';
import { normalizeAffiliateProfileUpdate, resolvePortalDisplayName } from '../server/portalRoutes.js';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`PASS: ${message}`);
}

async function runTests() {
  console.log('AFFILIATE SELF-SERVICE PROFILE VALIDATION');
  assert(
    resolvePortalDisplayName('affiliate', { admin: 'Thabo Admin', client: 'Thabo Client', affiliate: 'Kay Affiliate' }) === 'Kay Affiliate',
    'Affiliate portal prefers the authenticated affiliate profile name over admin/client names'
  );
  assert(
    resolvePortalDisplayName('client', { admin: 'Thabo Admin', client: 'Client Name', affiliate: 'Affiliate Name' }) === 'Client Name',
    'Client portal retains its own profile name'
  );
  assert(
    resolvePortalDisplayName('admin', { admin: 'Admin Name', client: 'Client Name', affiliate: 'Affiliate Name' }) === 'Admin Name',
    'Admin portal retains its own profile name'
  );
  assert(
    resolvePortalDisplayName('affiliate', { admin: 'Thabo Admin', client: 'Thabo Client', affiliate: '  ' , fallback: 'affiliate-user' }) === 'affiliate-user',
    'Affiliate display name falls back to account identifier, not another portal profile'
  );
  const valid = normalizeAffiliateProfileUpdate({ fullName: '  Kay Example  ', phone: ' +27 82 123 4567 ' });
  assert(Boolean(valid.updates), 'Accepts permitted profile fields');
  assert(valid.updates?.full_name === 'Kay Example', 'Trims full name');
  assert(valid.updates?.phone === '+27 82 123 4567', 'Trims phone number');
  assert(normalizeAffiliateProfileUpdate({ fullName: 'Affiliate Name' }).updates?.full_name === 'Affiliate Name', 'Allows name-only updates');
  assert(normalizeAffiliateProfileUpdate({ phone: '' }).updates?.phone === '', 'Allows clearing optional phone');
  assert(Boolean(normalizeAffiliateProfileUpdate({ fullName: '' }).error), 'Rejects empty full name');
  assert(Boolean(normalizeAffiliateProfileUpdate({ fullName: 'x'.repeat(121) }).error), 'Rejects overlong full name');
  assert(Boolean(normalizeAffiliateProfileUpdate({ phone: 'x'.repeat(41) }).error), 'Rejects overlong phone');
  assert(Boolean(normalizeAffiliateProfileUpdate({}).error), 'Rejects empty updates');
  assert(Boolean(normalizeAffiliateProfileUpdate(null).error), 'Rejects null payload');
  assert(Boolean(normalizeAffiliateProfileUpdate(['x']).error), 'Rejects array payloads');
  for (const field of [
    { email: 'x' }, { user_id: 'x' }, { status: 'Approved' }, { referralCode: 'x' },
    { commission_rate: 0.99 }, { banking_details: {} }, { archived_at: null },
  ]) {
    assert(Boolean(normalizeAffiliateProfileUpdate(field).error), `Rejects restricted field ${Object.keys(field)[0]}`);
  }

  const server = http.createServer(createExpressApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    const unauthenticated = await fetch(`${baseUrl}/api/portal/affiliates/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'New Name' }),
    });
    assert(unauthenticated.status === 401, 'Rejects unauthenticated profile updates');

    const restrictedField = await fetch(`${baseUrl}/api/portal/affiliates/profile`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer test_affiliate_token_settings-test@example.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'changed@example.com' }),
    });
    assert(restrictedField.status === 400, 'Authenticated affiliate cannot submit an email change');

    const protectedField = await fetch(`${baseUrl}/api/portal/affiliates/profile`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer test_affiliate_token_settings-test@example.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ commission_rate: 0.5 }),
    });
    assert(protectedField.status === 400, 'Authenticated affiliate cannot submit commission changes');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  console.log('Affiliate profile settings tests passed.');
}

runTests().catch((error) => {
  console.error('Affiliate profile settings tests failed:', error);
  process.exit(1);
});
