import { expect, test, type Page, type Route } from '@playwright/test';

const ids = {
  client: '44444444-4444-4444-8444-444444444444',
  authUser: '55555555-5555-4555-8555-555555555555',
  firstSite: '33333333-3333-4333-8333-333333333333',
  secondSite: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  firstDomain: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac',
  pendingDomain: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  firstPage: '11111111-1111-4111-8111-111111111111',
  secondPage: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
};

const accessToken = [
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  'eyJzdWIiOiI1NTU1NTU1NS01NTU1LTQ1NTUtODU1NS01NTU1NTU1NTU1NTUiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwicm9sZSI6ImF1dGhlbnRpY2F0ZWQiLCJleHAiOjQwMDAwMDAwMDB9',
  'playwright-only-signature',
].join('.');

const profile = {
  id: ids.client,
  clientId: ids.client,
  authUserId: ids.authUser,
  email: 'client-workspace@example.invalid',
  fullName: 'Client Workspace Test',
  businessName: 'Client Workspace Test Ltd',
  role: 'client',
  availableRoles: ['client'],
  portalAccess: { admin: false, client: true, affiliate: false },
  avatarInitials: 'CW',
  notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
  createdAt: new Date().toISOString(),
};

const sites = [
  { id: ids.firstSite, client_id: ids.client, name: 'First website', status: 'published', primary_domain: 'first.example.co.za', manifest_revision: 1, updated_at: '2026-12-26T10:00:00.000Z' },
  { id: ids.secondSite, client_id: ids.client, name: 'Second website', status: 'draft', primary_domain: null, manifest_revision: 0, updated_at: '2026-12-25T10:00:00.000Z' },
];

const domains = [
  { id: ids.firstDomain, siteId: ids.firstSite, siteName: 'First website', domain: 'first.example.co.za', verificationStatus: 'verified', sslStatus: 'issued' },
  { id: ids.pendingDomain, siteId: ids.secondSite, siteName: 'Second website', domain: 'second.example.co.za', verificationStatus: 'pending', sslStatus: 'pending' },
];

async function installMocks(page: Page, options: { includePendingDomain?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'synthetic-client-workspace-refresh-token',
    user: { id: ids.authUser, aud: 'authenticated', role: 'authenticated', email: profile.email },
  };
  await page.addInitScript(({ storedSession, token }) => {
    localStorage.setItem('sb-avio-playwright-auth-token', JSON.stringify(storedSession));
    localStorage.setItem('avio_portal_token', token);
    localStorage.setItem('avio_portal_selected_role', 'client');
  }, { storedSession: session, token: accessToken });

  const requests: string[] = [];
  await page.route('**/api/portal/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/portal', '');
    requests.push(path);
    if (path === '/auth/me' && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, user: profile }) });
    }
    if (path === '/website-builder/sites' && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, sites }) });
    }
    if (path === '/website-builder/sites/' + ids.secondSite + '/enquiries' && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, enquiries: [{
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        site_id: ids.secondSite,
        contact_name: 'Alex Prospect',
        email: 'alex@example.invalid',
        phone: '+27000000000',
        subject: 'Second website enquiry subject',
        message: 'Please contact me about your services.',
        source_path: '/contact',
        status: 'new',
        created_at: '2026-12-27T09:30:00.000Z',
      }] }) });
    }
    if (path === '/website-builder/enquiries/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee/status' && request.method() === 'PATCH') {
      const body = request.postDataJSON() as { status?: string };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, enquiry: { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', status: body.status || 'read' } }) });
    }
    if (path === '/domains/status' && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, dnsReady: true, registrarConfigured: false, registrarReady: false }) });
    }
    if (path === '/domains' && request.method() === 'GET') {
      const listedDomains = options.includePendingDomain ? domains : [domains[0]];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, domains: listedDomains, websites: sites.map((site) => ({ id: site.id, name: site.name })) }) });
    }
    if (path.endsWith('/assets') && request.method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, assets: [] }) });
    }
    if (path.endsWith('/pages') && request.method() === 'GET') {
      const siteId = path.includes(ids.secondSite) ? ids.secondSite : ids.firstSite;
      const page = siteId === ids.secondSite
        ? { id: ids.secondPage, site_id: ids.secondSite, title: 'Home', slug: 'home', is_homepage: true, revision: 1, draft_data: { root: { props: { pageTitle: 'Second website page' } }, content: [{ type: 'HeroSection', props: { id: 'second-hero', title: 'SECOND WEBSITE CONTENT' } }] } }
        : { id: ids.firstPage, site_id: ids.firstSite, title: 'Home', slug: 'home', is_homepage: true, revision: 1, draft_data: { root: { props: { pageTitle: 'First website page' } }, content: [{ type: 'HeroSection', props: { id: 'first-hero', title: 'FIRST WEBSITE CONTENT' } }] } };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, pages: [page] }) });
    }
    if (path.startsWith('/website-builder/pages/') && request.method() === 'GET') {
      const second = path.includes(ids.secondPage);
      const page = second
        ? { id: ids.secondPage, site_id: ids.secondSite, title: 'Home', slug: 'home', is_homepage: true, revision: 1, draft_data: { root: { props: { pageTitle: 'Second website page' } }, content: [{ type: 'HeroSection', props: { id: 'second-hero', title: 'SECOND WEBSITE CONTENT' } }] } }
        : { id: ids.firstPage, site_id: ids.firstSite, title: 'Home', slug: 'home', is_homepage: true, revision: 1, draft_data: { root: { props: { pageTitle: 'First website page' } }, content: [{ type: 'HeroSection', props: { id: 'first-hero', title: 'FIRST WEBSITE CONTENT' } }] } };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, page }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
  });
  return requests;
}

test.describe('Client website and domain workspace', () => {
  test('lists real website records and carries the selected site into Studio and Domains & DNS', async ({ page }) => {
    await installMocks(page);
    await page.goto('/portal/website');

    await expect(page.getByRole('heading', { name: 'My Websites' }).last()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'First website' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Second website' })).toBeVisible();
    await expect(page.getByText('first.example.co.za')).toBeVisible();

    await page.getByRole('button', { name: 'Edit website' }).nth(1).click();
    await expect(page).toHaveURL(new RegExp('/portal/website/studio\\?siteId=' + ids.secondSite));

    await page.goto('/portal/website');
    await page.getByRole('button', { name: 'Manage domain' }).nth(1).click();
    await expect(page).toHaveURL(new RegExp('/portal/domains\\?siteId=' + ids.secondSite + '&action=connect'));
    await expect(page.getByRole('heading', { name: 'Connect an existing domain' })).toBeVisible();
    await expect(page.getByLabel('Website to connect')).toHaveValue(ids.secondSite);
    await expect(page.getByRole('heading', { name: 'first.example.co.za' })).toHaveCount(0);
  });

  test('Create website opens the Studio new-site flow instead of reopening an existing site', async ({ page }) => {
    await installMocks(page);
    await page.goto('/portal/website');
    await page.getByRole('button', { name: 'Create website' }).click();
    await expect(page).toHaveURL('/portal/website/studio?new=1');
    await expect(page.getByRole('heading', { name: 'Create your website workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create website' })).toBeVisible();
  });

  test('opens the linked website from a domain and blocks DNS calls until ownership is verified', async ({ page }) => {
    const requests = await installMocks(page, { includePendingDomain: true });
    await page.goto('/portal/domains?siteId=' + ids.secondSite + '&domainId=' + ids.pendingDomain);

    await expect(page.getByRole('heading', { name: 'second.example.co.za' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open website' })).toBeVisible();
    await page.getByRole('button', { name: 'DNS records' }).click();
    await expect(page.getByText('Complete domain ownership verification before managing DNS records.')).toBeVisible();
    expect(requests.some((path) => path.includes('/dns-records'))).toBeFalsy();
    await page.getByRole('button', { name: 'Open website' }).click();
    await expect(page).toHaveURL(new RegExp('/portal/website/studio\\?siteId=' + ids.secondSite));
  });

  test('website enquiries are managed from My Websites, outside the builder', async ({ page }) => {
    await installMocks(page);
    await page.goto('/portal/website');

    await page.getByRole('button', { name: 'Website enquiries' }).nth(1).click();
    await expect(page).toHaveURL(new RegExp('/portal/website/inquiries\\?siteId=' + ids.secondSite));
    await expect(page.getByText('Second website enquiry subject')).toBeVisible();
    await expect(page.getByText('Alex Prospect')).toBeVisible();

    const status = page.getByLabel('Status for Alex Prospect');
    await status.selectOption('read');
    await expect(status).toHaveValue('read');
    await expect(page.getByRole('status')).toContainText('Enquiry status updated.');
  });

  test('Studio honours the website selected from My Websites', async ({ page }) => {
    await installMocks(page);
    await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
    await expect(page.getByLabel('Select website')).toHaveCount(0);
    await expect(page.locator('.avio-native-canvas-scroll')).toContainText('SECOND WEBSITE CONTENT');
    await expect(page.locator('.avio-native-canvas-scroll')).not.toContainText('FIRST WEBSITE CONTENT');
  });
});
