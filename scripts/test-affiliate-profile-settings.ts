import { normalizeAffiliateProfileUpdate } from '../server/portalRoutes.js';
function assert(condition: boolean, message: string) { if (!condition) { console.error(`FAIL: ${message}`); process.exit(1); } console.log(`PASS: ${message}`); }
console.log('AFFILIATE SELF-SERVICE PROFILE VALIDATION');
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
for (const field of [{email:'x'}, {user_id:'x'}, {status:'Approved'}, {referralCode:'x'}, {commission_rate:0.99}, {banking_details:{}}, {archived_at:null}]) {
 assert(Boolean(normalizeAffiliateProfileUpdate(field).error), `Rejects restricted field ${Object.keys(field)[0]}`);
}
console.log('Affiliate profile validation tests passed.');
