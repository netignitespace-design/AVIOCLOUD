import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = readFileSync('server/portalRoutes.ts', 'utf8');
const rateLimiter = readFileSync('server/rateLimiter.ts', 'utf8');

assert.match(rateLimiter, /export const invitationLimiter = createRateLimiter/);
assert.match(routes, /get\('\/auth\/invitation\/:token', invitationLimiter/);
assert.match(routes, /post\('\/auth\/accept-invitation', invitationLimiter/);
assert.match(routes, /token\.length > 256/);
assert.match(routes, /password\.length > 1024/);

const recoveryStart = routes.indexOf("portalRouter.post('/auth/forgot-password'");
const verifyStart = routes.indexOf("portalRouter.get('/auth/invitation/:token'");
const acceptStart = routes.indexOf("portalRouter.post('/auth/accept-invitation'");
assert.ok(recoveryStart >= 0 && verifyStart > recoveryStart && acceptStart > verifyStart);
const recovery = routes.slice(recoveryStart, verifyStart);
const verify = routes.slice(verifyStart, acceptStart);
const accept = routes.slice(acceptStart, acceptStart + 3500);
assert.match(recovery, /Password recovery is temporarily unavailable/);
assert.doesNotMatch(recovery, /err\.message \|\| 'Error processing password recovery'/);
assert.match(verify, /Unable to verify this invitation/);
assert.doesNotMatch(verify, /err\.message \|\| 'Error validating invitation'/);
assert.match(accept, /Unable to activate this account/);
assert.doesNotMatch(accept, /err\.message \|\| 'Error activating account'/);

console.log('INVITATION AND RECOVERY ENDPOINT HARDENING: ALL TESTS PASSED');
