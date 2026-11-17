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
assert.match(
  inviteService,
  /clientStatus === 'suspended' \|\| clientStatus === 'archived'/,
  'Suspended and archived client profiles remain ineligible for portal invitations'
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

const portalRoutes = fs.readFileSync('server/portalRoutes.ts', 'utf8');
assert.doesNotMatch(portalRoutes, /sb_session_token/, 'Server never returns a fabricated portal session token');
assert.match(portalRoutes, /sessionCreated:\s*false/, 'Invitation acceptance explicitly leaves browser session creation to the client');

const loginPage = fs.readFileSync('src/pages/LoginPage.tsx', 'utf8');
assert.match(
  loginPage,
  /await login\(invitedEmail, password\)/,
  'Client portal activation establishes a real browser Supabase session'
);
assert.doesNotMatch(
  loginPage,
  /localStorage\.setItem\(['"]avio_portal_token['"],\s*data\.token\)/,
  'Client does not persist a placeholder activation token'
);

console.log('ACTIVE CLIENT PORTAL INVITATION REGRESSION: ALL TESTS PASSED');
