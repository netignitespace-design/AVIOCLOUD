import { expect, test, type Route } from '@playwright/test';

const token = [
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  'eyJzdWIiOiI1NTU1NTU1NS01NTU1LTQ1NTUtODU1NS01NTU1NTU1NTU1NTUiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwicm9sZSI6ImF1dGhlbnRpY2F0ZWQiLCJleHAiOjQwMDAwMDAwMDB9',
  'playwright-only-signature',
].join('.');

const profile = {
  id: '44444444-4444-4444-8444-444444444444',
  clientId: '44444444-4444-4444-8444-444444444444',
  authUserId: '55555555-5555-4555-8555-555555555555',
  email: 'domain-test@example.invalid',
  fullName: 'Domain Test User',
  businessName: 'Domain Test Company',
  phone: '+27000000000',
  role: 'client',
  availableRoles: ['client'],
  portalAccess: { admin: false, client: true, affiliate: false },
  avatarInitials: 'DT',
  notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
  createdAt: new Date().toISOString(),
};

function json(route: Route, status: number, payload: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) });
}

test('domain workspace explains buy, connect, transfer and DNS setup without making provider changes', async ({ page }) => {
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'synthetic-domain-test-refresh-token',
    user: { id: profile.authUserId, aud: 'authenticated', role: 'authenticated', email: profile.email },
  };

  await page.addInitScript(({ storedSession, accessToken }) => {
    localStorage.setItem('sb-avio-playwright-auth-token', JSON.stringify(storedSession));
    localStorage.setItem('avio_portal_token', accessToken);
    localStorage.setItem('avio_portal_selected_role', 'client');
  }, { storedSession: session, accessToken: token });

  await page.route('**/api/portal/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/portal', '');
    if (path === '/auth/me' && request.method() === 'GET') {
      return json(route, 200, { success: true, user: profile });
    }
    if (path === '/domains' && request.method() === 'GET') {
      return json(route, 200, {
        success: true,
        domains: [],
        websites: [{ id: '33333333-3333-4333-8333-333333333333', name: 'Primary website' }],
      });
    }
    if (path === '/domains/search' && request.method() === 'POST') {
      return json(route, 503, { success: false, error: 'Domain availability search is not enabled because the registrar connection is not configured. No registrar, DNS or nameserver request was sent.' });
    }
    if (path === '/domains/connect' && request.method() === 'POST') {
      return json(route, 503, { success: false, error: 'Domain connection is not enabled until the domain inventory and provider credentials are configured. No registrar, DNS or nameserver request was sent.' });
    }
    if (path === '/domains/transfer' && request.method() === 'POST') {
      return json(route, 503, { success: false, error: 'Registrar transfers are not enabled until the reseller connection is configured. No registrar, DNS or nameserver request was sent.' });
    }
    return json(route, 200, { success: true });
  });

  await page.goto('/portal/website/platform');
  await page.getByRole('button', { name: 'Domains', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Domains, DNS and website connections.' })).toBeVisible();
  await expect(page.getByText('No domains connected yet')).toBeVisible();

  await page.getByRole('button', { name: /Find a new domain/ }).click();
  await page.getByLabel('Domain name').fill('example.co.za');
  await page.getByRole('button', { name: 'Check availability' }).click();
  await expect(page.getByRole('status')).toContainText('registrar connection is not configured');

  await page.getByRole('button', { name: /Connect an existing domain Bring a domain/ }).click();
  await page.getByLabel('Existing domain').fill('example.co.za');
  await page.getByLabel('Website to connect').selectOption('33333333-3333-4333-8333-333333333333');
  await page.getByRole('button', { name: 'Start connection' }).click();
  await expect(page.getByRole('status')).toContainText('provider credentials are configured');

  await page.getByRole('button', { name: /Transfer a domain/ }).click();
  await page.getByLabel('Domain to transfer').fill('example.co.za');
  await page.getByRole('button', { name: 'Check transfer readiness' }).click();
  await expect(page.getByRole('status')).toContainText('reseller connection is configured');

});

test('domain detail keeps DNS and nameserver controls disabled until providers are connected', async ({ page }) => {
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'synthetic-domain-test-refresh-token',
    user: { id: profile.authUserId, aud: 'authenticated', role: 'authenticated', email: profile.email },
  };
  await page.addInitScript(({ storedSession, accessToken }) => {
    localStorage.setItem('sb-avio-playwright-auth-token', JSON.stringify(storedSession));
    localStorage.setItem('avio_portal_token', accessToken);
    localStorage.setItem('avio_portal_selected_role', 'client');
  }, { storedSession: session, accessToken: token });

  await page.route('**/api/portal/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/portal', '');
    if (path === '/auth/me' && request.method() === 'GET') return json(route, 200, { success: true, user: profile });
    if (path === '/domains' && request.method() === 'GET') {
      return json(route, 200, {
        success: true,
        websites: [{ id: '33333333-3333-4333-8333-333333333333', name: 'Primary website' }],
        domains: [{
          id: '99999999-9999-4999-8999-999999999999',
          siteId: '33333333-3333-4333-8333-333333333333',
          siteName: 'Primary website',
          domain: 'existing.co.za',
          verificationStatus: 'verified',
          sslStatus: 'pending',
          verifiedAt: new Date().toISOString(),
        }],
      });
    }
    return json(route, 200, { success: true });
  });

  await page.goto('/portal/website/platform');
  await page.getByRole('button', { name: 'Domains', exact: true }).click();
  await expect(page.getByRole('button', { name: /existing\.co\.za/ })).toBeVisible();
  await page.getByRole('button', { name: 'DNS records' }).click();
  await expect(page.getByRole('button', { name: 'Add DNS record' })).toBeDisabled();
  await expect(page.getByText('No DNS changes can be made from this workspace yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Nameservers' }).click();
  await expect(page.getByText('No managed DNS zone connected')).toBeVisible();
});


test('admin domain workspace scopes inventory to the selected client account', async ({ page }) => {
  const adminProfile = {
    ...profile,
    id: '66666666-6666-4666-8666-666666666666',
    clientId: undefined,
    role: 'admin',
    availableRoles: ['admin'],
    portalAccess: { admin: true, client: false, affiliate: false },
    fullName: 'Domain Admin',
  };
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'synthetic-domain-admin-refresh-token',
    user: { id: adminProfile.authUserId, aud: 'authenticated', role: 'authenticated', email: adminProfile.email },
  };
  await page.addInitScript(({ storedSession, accessToken }) => {
    localStorage.setItem('sb-avio-playwright-auth-token', JSON.stringify(storedSession));
    localStorage.setItem('avio_portal_token', accessToken);
    localStorage.setItem('avio_portal_selected_role', 'admin');
  }, { storedSession: session, accessToken: token });

  const clientA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const clientB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await page.route('**/api/portal/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/portal', '');
    if (path === '/auth/me' && request.method() === 'GET') return json(route, 200, { success: true, user: adminProfile });
    if (path === '/domains/clients' && request.method() === 'GET') {
      return json(route, 200, { success: true, clients: [
        { id: clientA, businessName: 'Alpha Client', status: 'active' },
        { id: clientB, businessName: 'Beta Client', status: 'active' },
      ] });
    }
    if (path === '/domains' && request.method() === 'GET') {
      const selected = url.searchParams.get('clientId');
      return json(route, 200, {
        success: true,
        websites: [{ id: selected === clientB ? 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc' : 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab', name: selected === clientB ? 'Beta website' : 'Alpha website' }],
        domains: selected === clientB ? [{
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbd',
          siteId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc',
          siteName: 'Beta website',
          domain: 'beta.example.co.za',
          verificationStatus: 'pending',
          sslStatus: 'pending',
        }] : [{
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac',
          siteId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab',
          siteName: 'Alpha website',
          domain: 'alpha.example.co.za',
          verificationStatus: 'verified',
          sslStatus: 'issued',
        }],
      });
    }
    return json(route, 200, { success: true });
  });

  await page.goto('/admin/domains');
  await expect(page.getByRole('heading', { name: 'Domains, DNS and website connections.' })).toBeVisible();
  await expect(page.getByRole('button', { name: /alpha\.example\.co\.za/ })).toBeVisible();
  await page.getByLabel('Client account').selectOption(clientB);
  await expect(page.getByRole('button', { name: /beta\.example\.co\.za/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /alpha\.example\.co\.za/ })).toHaveCount(0);
});
