import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = readFileSync('server/portalRoutes.ts', 'utf8');
const start = routes.indexOf("portalRouter.post('/auth/forgot-password'");
const end = routes.indexOf('// Verify invitation token', start);
assert.ok(start >= 0 && end > start, 'Password recovery route exists');

const recoveryRoute = routes.slice(start, end);
assert.match(
  recoveryRoute,
  /idempotencyKey:\s*`password-recovery:\$\{crypto\.createHash\('sha256'\)\.update\(`\$\{cleanEmail\}:\$\{data\.properties\.hashed_token\}`\)\.digest\('hex'\)\}/,
  'Each generated recovery token receives a distinct hashed idempotency key'
);
assert.doesNotMatch(
  recoveryRoute,
  /Math\.floor\(Date\.now\(\)\s*\/\s*\(15\s*\*\s*60\s*\*\s*1000\)\)/,
  'Recovery emails no longer reuse a 15-minute bucket key that could suppress a fresh reset link'
);

console.log('PASSWORD RECOVERY IDEMPOTENCY REGRESSION: ALL TESTS PASSED');
