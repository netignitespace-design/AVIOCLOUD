import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('server/supabasePortalService.ts', 'utf8');
const start = source.indexOf('export async function inviteClientRecordInSupabase(');
const end = source.indexOf('\nexport async function getClientDetailFromSupabase', start);
assert.ok(start >= 0 && end > start, 'Client invitation service exists');

const inviteService = source.slice(start, end);
assert.match(
  inviteService,
  /if\s*\(client\.user_id\)\s*\{[\s\S]*?already has a linked portal account/,
  'Only a linked Supabase Auth user blocks a new client portal invitation'
);
assert.doesNotMatch(
  inviteService,
  /client\.user_id\s*\|\|\s*String\(client\.status/,
  'An active business profile without an Auth user remains eligible for portal onboarding'
);

const lookupStart = source.indexOf('export async function getInvitationByTokenInSupabase(');
const lookupEnd = source.indexOf('\nexport async function acceptInvitationInSupabase', lookupStart);
assert.ok(lookupStart >= 0 && lookupEnd > lookupStart, 'Invitation token validation service exists');
const lookupService = source.slice(lookupStart, lookupEnd);
assert.match(
  lookupService,
  /clientProfile\.email[\s\S]*?invRecord\.email[\s\S]*?no longer current/,
  'Invitation token is rejected when the client email has changed'
);

console.log('ACTIVE CLIENT PORTAL INVITATION REGRESSION: ALL TESTS PASSED');
