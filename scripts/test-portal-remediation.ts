import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const portalBilling = read('src/portal/views/PortalBilling.tsx');
const adminBilling = read('src/admin/AdminBilling.tsx');
const printableInvoice = read('src/admin/components/PrintableInvoiceModal.tsx');
const affiliates = read('src/admin/AdminAffiliates.tsx');
const adminOverview = read('src/admin/AdminOverview.tsx');
const selector = read('src/pages/SelectPortalPage.tsx');
const settings = read('src/admin/pages/AdminSettingsHub.tsx');
const portalLayout = read('src/portal/PortalLayout.tsx');
const adminLayout = read('src/admin/AdminLayout.tsx');
const portalApp = read('src/portal/PortalApp.tsx');
const passwordInput = read('src/components/PasswordInput.tsx');
const followupPanel = read('src/admin/components/RecordFollowupsPanel.tsx');
const portalRoutes = read('server/portalRoutes.ts');
const loginPage = read('src/pages/LoginPage.tsx');
const resetPasswordPage = read('src/pages/ResetPasswordPage.tsx');
const affiliateActivationPage = read('src/pages/AffiliateActivationPage.tsx');
const pendingActivationPage = read('src/pages/PendingActivationPage.tsx');
const accessDeniedPage = read('src/pages/AccessDeniedPage.tsx');
const authStyles = read('src/index.css');

assert.match(portalBilling, /remainingBalanceCents\s*\?\?/);
assert.match(portalBilling, /inv\.status === 'Paid'\s*\?\s*0/);
assert.match(portalBilling, /!\['Paid', 'Void', 'Refunded', 'Superseded'\]/);
assert.match(portalBilling, /preventClose=\{isVerifyingCheckout\}/);

assert.match(adminBilling, /remainingBalanceCents\s*\?\?/);
assert.match(adminBilling, /inv\.status === 'Paid'\s*\?\s*0/);
assert.match(adminBilling, /!\['Paid', 'Void', 'Refunded', 'Superseded'\]/);
assert.match(printableInvoice, /invoice\.status !== 'Paid'/);
assert.match(printableInvoice, /invoice\.status === 'Paid'\s*\?\s*0/);

assert.match(affiliates, /fetch\(\`\/api\/portal\/admin\/affiliates\/export\?/);
assert.match(affiliates, /Authorization: \`Bearer \$\{token\}\`/);
assert.match(affiliates, /link\.download = 'avio-affiliates\.csv'/);
assert.doesNotMatch(affiliates, /link\.target = '_blank'/);
assert.match(affiliates, /const fetchAffiliates = useCallback/);
assert.match(affiliates, /\[token, searchQuery, statusFilter\]/);
assert.match(affiliates, /cache: 'no-store'/);
assert.match(portalRoutes, /portalRouter\.get\('\/admin\/affiliates\/export', requirePortalAuth, requireAdminAuth/);

assert.match(adminOverview, /clearSessionDashboardCache\(token \|\| undefined, 'admin-dashboard-overview'\)/);
assert.match(adminOverview, /role="button"/);
assert.match(adminOverview, /onKeyDown=\{\(event\)/);
assert.match(adminOverview, /followupId=.*encodeURIComponent\(item\.id\)/);

assert.match(selector, /role="button"/);
assert.match(selector, /event\.key === 'Enter' \|\| event\.key === ' '/);
assert.doesNotMatch(selector, /user\.email/);

assert.doesNotMatch(settings, /Admin notification preferences saved\./);
assert.doesNotMatch(settings, /Security and session policy updated successfully\./);
assert.match(settings, /No changes were saved/);

assert.match(portalLayout, /if \(!response\.ok \|\| !data\?\.success\)/);
assert.match(adminLayout, /if \(!response\.ok \|\| !data\?\.success\)/);
assert.match(adminLayout, /void loadNotifications\(\)/);

assert.match(portalApp, /breadcrumb="Explore Services"/);
assert.match(passwordInput, /focus-visible:ring-\[#FF5A1F\]/);
assert.doesNotMatch(followupPanel, /key=\{fol\.id \|\| idx\}\s*onClick=/);

assert.match(authStyles, /\.auth-page\s*\{/);
assert.match(authStyles, /\.dark \.auth-page/);
assert.match(authStyles, /\.auth-page \.auth-card \.btn-mirage-primary/);
assert.match(authStyles, /public marketing pages are untouched/);
for (const page of [loginPage, resetPasswordPage, affiliateActivationPage, pendingActivationPage, accessDeniedPage]) {
  assert.match(page, /className="auth-page/);
  assert.match(page, /className="auth-card/);
}

console.log('Portal remediation regression checks passed.');
