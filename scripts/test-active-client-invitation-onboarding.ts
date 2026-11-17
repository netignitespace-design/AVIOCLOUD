import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getSafePortalDestination } from '../src/lib/portalDestination.js';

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

const redirectStart = loginPage.indexOf('// Only redirect an existing session during ordinary sign-in');
const redirectEnd = loginPage.indexOf('const handleActivateAccount', redirectStart);
assert.ok(redirectStart >= 0 && redirectEnd > redirectStart, 'Authenticated-session redirect block exists');
const redirectBlock = loginPage.slice(redirectStart, redirectEnd);
assert.match(
  redirectBlock,
  /if\s*\(inviteToken\)\s*return;/,
  'An invitation link takes priority over an unrelated existing browser session'
);
assert.match(
  redirectBlock,
  /\[user,\s*authLoading,\s*navigate,\s*inviteToken,\s*returnUrl\]/,
  'Invitation and return-path changes are included in redirect effect dependencies'
);
assert.match(
  loginPage,
  /Completing this invitation will switch this browser to the invited client account/,
  'The inviter is warned that successful activation switches the current browser session'
);

assert.equal(
  getSafePortalDestination('admin', ['admin']),
  '/admin/dashboard',
  'Existing administrators are routed to the admin portal, not a false access-denied page'
);
assert.equal(
  getSafePortalDestination('affiliate', ['affiliate']),
  '/affiliate/dashboard',
  'Existing affiliates are routed to the affiliate portal'
);
assert.equal(
  getSafePortalDestination('admin', ['admin', 'client']),
  '/select-portal',
  'Multi-role accounts are routed to the role selector'
);
assert.equal(
  getSafePortalDestination('client', ['client'], '/portal/billing'),
  '/portal/billing',
  'Authorized client return paths are preserved'
);
assert.equal(
  getSafePortalDestination('none', []),
  '/access-denied',
  'Accounts with no provisioned portal role remain denied'
);
assert.equal(
  getSafePortalDestination('admin', []),
  '/access-denied',
  'An explicit empty server role list cannot be bypassed by a conflicting primary role'
);
assert.match(
  loginPage,
  /const token = inviteToken;[\s\S]*?encodeURIComponent\(token\)/,
  'The guarded invitation token is captured and encoded before being placed in the verification API path'
);

const accessDeniedPage = fs.readFileSync('src/pages/AccessDeniedPage.tsx', 'utf8');
assert.doesNotMatch(accessDeniedPage, /Authenticated User ID:/, 'Access-denied page does not expose internal user IDs');
assert.doesNotMatch(accessDeniedPage, /user\?\.email/, 'Access-denied page does not expose the signed-in email address');
assert.match(accessDeniedPage, /activeRoles\.length > 1/, 'Access-denied page can recover multi-role users to the portal selector');

console.log('ACTIVE CLIENT PORTAL INVITATION REGRESSION: ALL TESTS PASSED');
