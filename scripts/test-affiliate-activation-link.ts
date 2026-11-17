import { readFileSync } from 'node:fs';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error('  FAIL: ' + message);
    process.exitCode = 1;
  } else {
    console.log('  PASS: ' + message);
  }
}

const routes = readFileSync('server/portalRoutes.ts', 'utf8');
const approvalStart = routes.indexOf("portalRouter.post('/admin/affiliates/:id/status'");
const approvalEnd = routes.indexOf("// POST /api/portal/admin/affiliates", approvalStart + 20);
const approval = routes.slice(approvalStart, approvalEnd > approvalStart ? approvalEnd : approvalStart + 12000);
assert(approval.includes('properties?.hashed_token'), 'Affiliate approval generates a one-time token hash');
assert(approval.includes('/affiliate-activate?token_hash='), 'Affiliate email points to the AVIO CLOUD activation route');
assert(!approval.includes('generated.properties.action_link'), 'Affiliate approval does not send the Supabase-hosted action link');

const activation = readFileSync('src/pages/AffiliateActivationPage.tsx', 'utf8');
assert(activation.includes('supabase.auth.verifyOtp'), 'Activation page exchanges the token hash with Supabase Auth');
assert(activation.includes("type: tokenType as 'invite' | 'recovery'"), 'Activation page supports invite and existing-account recovery tokens');
assert(activation.includes('supabase.auth.updateUser({ password })'), 'Activation page sets the affiliate password after token verification');
assert(activation.includes("navigate('/affiliate/dashboard')"), 'Successful activation proceeds to the affiliate dashboard');
assert(activation.includes("window.history.replaceState({}, document.title, '/affiliate-activate')"), 'Activation token is removed from the browser address bar');

const app = readFileSync('src/App.tsx', 'utf8');
assert(app.includes("path === '/affiliate-activate'"), 'First-party affiliate activation route is registered in the app');
if (process.exitCode) process.exit(process.exitCode);
