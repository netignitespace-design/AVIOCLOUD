import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (file: string) => fs.readFileSync(file, 'utf8');

const deniedPage = read('src/pages/AccessDeniedPage.tsx');
for (const forbidden of [
  /accessDeniedReason/,
  /Authenticated User ID/i,
  /Session Details/i,
  /user\?\.id/,
  /user\?\.email/,
  /Authorized roles/i,
  /No active portal roles/i,
  /email address/i,
]) {
  assert.doesNotMatch(deniedPage, forbidden, `Access-denied UI must not expose internal account details: ${forbidden}`);
}
assert.match(deniedPage, /We Couldn't Open This Page/, 'Access-denied UI uses generic, user-safe copy');

const pendingPage = read('src/pages/PendingActivationPage.tsx');
assert.doesNotMatch(pendingPage, /Authenticated Email/i, 'Activation confirmation does not show authenticated email');
assert.doesNotMatch(pendingPage, /user\?\.email/, 'Activation confirmation does not render the signed-in email');

const affiliateLogin = read('src/affiliate/AffiliateLogin.tsx');
assert.doesNotMatch(affiliateLogin, /user\.email/, 'Affiliate restriction UI does not expose account email');
for (const statusText of ['Pending review', 'currently Suspended', 'was not approved', 'has been Archived']) {
  assert.ok(!affiliateLogin.includes(statusText), `Affiliate restriction UI does not expose internal state text: ${statusText}`);
}
assert.match(
  affiliateLogin,
  /We couldn't open the partner portal/,
  'Affiliate restriction uses generic portal-access guidance'
);

const passwordInput = read('src/components/PasswordInput.tsx');
assert.match(passwordInput, /type=\{isVisible \? 'text' : 'password'\}/, 'Shared password field toggles between hidden and visible');
assert.match(passwordInput, /aria-label=\{isVisible \? 'Hide password' : 'Show password'\}/, 'Visibility control has an accessible label');
assert.match(passwordInput, /aria-pressed=\{isVisible\}/, 'Visibility control exposes its current state accessibly');
assert.match(passwordInput, /type="button"/, 'Visibility control cannot submit its parent form');

const passwordUiFiles = [
  'src/admin/AdminLogin.tsx',
  'src/affiliate/AffiliateLogin.tsx',
  'src/pages/LoginPage.tsx',
  'src/pages/ResetPasswordPage.tsx',
  'src/pages/AffiliateActivationPage.tsx',
  'src/portal/views/PortalSettings.tsx',
  'src/admin/pages/AdminPaymentSettings.tsx',
];
for (const file of passwordUiFiles) {
  assert.match(read(file), /PasswordInput/, `${file} uses the shared show/hide password control`);
}

function listSourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(fullPath);
    return /\.(tsx|ts|jsx|js)$/.test(entry.name) ? [fullPath] : [];
  });
}

const rawPasswordInputs: string[] = [];
for (const file of listSourceFiles('src')) {
  const source = read(file);
  const inputTags = source.match(/<input\b[^>]*>/gs) || [];
  for (const tag of inputTags) {
    if (/\btype\s*=\s*(?:"password"|'password'|\{[^}]*["']password["'][^}]*\})/i.test(tag)) {
      rawPasswordInputs.push(file);
      break;
    }
  }
}
assert.deepEqual(
  rawPasswordInputs,
  ['src/components/PasswordInput.tsx'],
  'All password inputs across the frontend use the shared visibility control'
);


const dashboardCache = read('src/lib/sessionDashboardCache.ts');
assert.match(dashboardCache, /new Map<string, CacheEntry<unknown>>/, 'Dashboard cache is in-memory only');
assert.doesNotMatch(dashboardCache, /localStorage|sessionStorage/, 'Dashboard cache is never persisted in browser storage');
assert.match(dashboardCache, /token}:\$\{cacheName\}/, 'Dashboard cache is isolated by authenticated token and cache name');
assert.match(dashboardCache, /DEFAULT_TTL_MS = 10_000/, 'Dashboard cache has a short expiry');
assert.match(dashboardCache, /clearSessionDashboardCache/, 'Session dashboard cache can be cleared on logout');

const clientOverview = read('src/portal/views/PortalOverview.tsx');
assert.match(clientOverview, /dashboard\/bootstrap/, 'Client dashboard uses a consolidated bootstrap endpoint');
assert.doesNotMatch(clientOverview, /fetch\('\/api\/portal\/projects'/, 'Client dashboard no longer makes a separate projects request');
assert.doesNotMatch(clientOverview, /fetch\('\/api\/portal\/services'/, 'Client dashboard no longer makes a separate services request');

const affiliateOverview = read('src/affiliate/views/AffiliateOverviewView.tsx');
assert.match(affiliateOverview, /affiliates\/dashboard\/bootstrap/, 'Affiliate dashboard uses a consolidated bootstrap endpoint');
assert.doesNotMatch(affiliateOverview, /affiliates\/referrals'/, 'Affiliate dashboard no longer makes a separate referrals request');
assert.doesNotMatch(affiliateOverview, /affiliates\/commissions'/, 'Affiliate dashboard no longer makes a separate commissions request');

const portalRoutes = read('server/portalRoutes.ts');
assert.match(portalRoutes, /get\('\/dashboard\/bootstrap', requirePortalAuth, requireActiveClientAuth/, 'Client bootstrap endpoint enforces authenticated active-client access');
assert.match(portalRoutes, /get\('\/affiliates\/dashboard\/bootstrap', requirePortalAuth, requireAffiliateAuth/, 'Affiliate bootstrap endpoint enforces authenticated affiliate access');
assert.match(portalRoutes, /getClientOverviewFromSupabase\(supabase, clientId/, 'Client bootstrap scopes overview data to the authenticated client');
assert.match(portalRoutes, /getAffiliateOverviewFromSupabase\(supabase, affiliateId\)/, 'Affiliate bootstrap scopes data to the authenticated affiliate');

const adminOverview = read('src/admin/AdminOverview.tsx');
assert.match(adminOverview, /admin-dashboard-overview/, 'Admin overview uses the session-scoped dashboard cache');
assert.match(adminOverview, /cache: 'no-store'/, 'Dashboard requests explicitly bypass shared HTTP caches');

assert.match(portalRoutes, /Cache-Control', 'private, no-store/, 'Authenticated portal API responses cannot be cached by shared HTTP caches');
assert.match(portalRoutes, /Vary', 'Authorization'/, 'Authenticated responses vary by bearer authorization');

console.log('AUTH UI PRIVACY & PASSWORD VISIBILITY & DASHBOARD PERFORMANCE: ALL TESTS PASSED');
