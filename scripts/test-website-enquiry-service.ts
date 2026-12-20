import assert from 'node:assert/strict';
import {
  createTenantWebsiteEnquiry,
  normalizeWebsiteEnquiry,
  normalizeWebsiteOrigin,
} from '../server/websiteEnquiryService';

const valid = {
  fullName: 'Test Customer',
  email: 'TEST@example.co.za',
  phone: '+27 82 555 0101',
  subject: 'Website enquiry',
  message: 'Please contact me about your services.',
  sourcePage: '/contact',
  businessType: 'Property management',
  website: '',
};

function fakeDb(options: { site?: any; duplicate?: boolean; missingDomains?: boolean } = {}) {
  const inserts: any[] = [];
  const calls: string[] = [];
  const site = options.site ?? { id: 'site-1', client_id: 'client-1', status: 'published' };
  const db = {
    from(table: string) {
      calls.push('from:' + table);
      let filters: Record<string, any> = {};
      const query: any = {
        select(columns: string) { calls.push('select:' + columns); return query; },
        eq(key: string, value: any) { filters[key] = value; return query; },
        maybeSingle: async () => {
          if (table === 'website_site_domains') {
            if (options.missingDomains) return { data: null, error: { code: '42P01' } };
            return { data: { site_id: 'site-1', website_sites: site }, error: null };
          }
          if (table === 'website_enquiries') return { data: options.duplicate ? { id: 'existing-1' } : null, error: null };
          return { data: null, error: null };
        },
        insert(payload: any) { inserts.push(payload); return query; },
        single: async () => options.duplicate
          ? { data: null, error: { code: '23505' } }
          : { data: { id: 'enquiry-1' }, error: null },
      };
      return query;
    },
  };
  return { db, inserts, calls };
}

assert.equal(normalizeWebsiteOrigin('https://WWW.Example.co.za/contact'), 'www.example.co.za');
assert.equal(normalizeWebsiteOrigin('http://example.co.za'), null);
assert.equal(normalizeWebsiteOrigin('https://user:pass@example.co.za'), null);
assert.equal(normalizeWebsiteOrigin('https://example.co.za:8443'), null);
assert.equal(normalizeWebsiteEnquiry(valid)?.email, 'test@example.co.za');
assert.equal(normalizeWebsiteEnquiry({ ...valid, email: 'bad-email' }), null);
assert.equal(normalizeWebsiteEnquiry({ ...valid, message: '' }), null);
assert.equal(normalizeWebsiteEnquiry({ ...valid, message: 'x'.repeat(10001) }), null);

const invalidOriginDb = fakeDb();
const invalidOrigin = await createTenantWebsiteEnquiry(invalidOriginDb.db, { body: valid, origin: 'http://evil.example', referer: null });
assert.equal(invalidOrigin.ok, false);
assert.equal(invalidOriginDb.calls.length, 0, 'Untrusted origins must be rejected before database lookup.');

const invalidOriginWithRefererDb = fakeDb();
const invalidOriginWithReferer = await createTenantWebsiteEnquiry(invalidOriginWithRefererDb.db, { body: valid, origin: 'http://evil.example', referer: 'https://www.example.co.za/contact' });
assert.equal(invalidOriginWithReferer.ok, false, 'An invalid Origin must not be bypassed by a Referer fallback.');
assert.equal(invalidOriginWithRefererDb.calls.length, 0);

const spamDb = fakeDb();
const spam = await createTenantWebsiteEnquiry(spamDb.db, { body: { ...valid, website: 'bot-filled' }, origin: 'https://www.example.co.za', referer: null });
assert.equal(spam.ok, false);
assert.equal(spamDb.calls.length, 0, 'Honeypot submissions must not touch persistence.');

const unpublishedDb = fakeDb({ site: { id: 'site-1', client_id: 'client-1', status: 'draft' } });
const unpublished = await createTenantWebsiteEnquiry(unpublishedDb.db, { body: valid, origin: 'https://www.example.co.za', referer: null });
assert.equal(unpublished.ok, false);
assert.equal(unpublishedDb.inserts.length, 0, 'Draft sites must not accept public enquiries.');

const missingDb = fakeDb({ missingDomains: true });
const missing = await createTenantWebsiteEnquiry(missingDb.db, { body: valid, origin: 'https://www.example.co.za', referer: null });
assert.equal(missing.ok, false);
if (!missing.ok) assert.equal(missing.status, 503);

const goodDb = fakeDb();
const accepted = await createTenantWebsiteEnquiry(goodDb.db, {
  body: { ...valid, idempotencyKey: 'submission_key_123456' },
  origin: 'https://www.example.co.za',
  referer: null,
  nowIso: '2026-12-20T10:00:00.000Z',
});
assert.deepEqual(accepted, { ok: true, enquiryId: 'enquiry-1', duplicate: false });
assert.equal(goodDb.inserts.length, 1);
assert.equal(goodDb.inserts[0].client_id, 'client-1', 'Tenant identity must come from the verified domain/site record.');
assert.equal(goodDb.inserts[0].site_id, 'site-1');
assert.equal(goodDb.inserts[0].email, 'test@example.co.za');
assert.equal(goodDb.inserts[0].form_data.businessType, 'Property management');
assert.equal(goodDb.inserts[0].origin_host, 'www.example.co.za');
assert.match(goodDb.inserts[0].idempotency_key, /^[a-f0-9]{64}$/);
assert.equal('recipientEmail' in goodDb.inserts[0], false);

const duplicateDb = fakeDb({ duplicate: true });
const duplicate = await createTenantWebsiteEnquiry(duplicateDb.db, {
  body: { ...valid, idempotencyKey: 'submission_key_123456' },
  origin: 'https://www.example.co.za',
  referer: null,
});
assert.deepEqual(duplicate, { ok: true, enquiryId: 'existing-1', duplicate: true });

const nativeRetryDb = fakeDb({ duplicate: true });
const nativeRetry = await createTenantWebsiteEnquiry(nativeRetryDb.db, {
  body: valid,
  origin: 'https://www.example.co.za',
  referer: null,
  nowIso: '2026-12-20T10:00:00.000Z',
});
assert.deepEqual(nativeRetry, { ok: true, enquiryId: 'existing-1', duplicate: true },
  'Native form retries without a browser-provided key must deduplicate using a short server-side window.');

console.log('Tenant website enquiry validation, domain gate, tenant binding and idempotency checks passed.');
