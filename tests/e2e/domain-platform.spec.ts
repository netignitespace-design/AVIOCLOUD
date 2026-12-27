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
    if (path === '/domains/status' && request.method() === 'GET') return json(route, 200, { success: true, dnsReady: true, registrarConfigured: false, registrarReady: true });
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
      return json(route, 201, {
        success: true,
        domainId: '77777777-7777-4777-8777-777777777777',
        message: 'Add this TXT record at your current DNS provider, then verify ownership here.',
        challenge: { type: 'TXT', name: '_avio-verification.example.co.za', value: 'avio-verification=synthetic-domain-verification-token' },
      });
    }
    if (path === '/domains/77777777-7777-4777-8777-777777777777/verify' && request.method() === 'POST') {
      return json(route, 200, { success: true, message: 'Domain ownership verified. Add the assigned nameservers at your registrar to activate managed DNS.', nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'] });
    }
    if (path === '/domains/transfer' && request.method() === 'POST') {
      return json(route, 503, { success: false, error: 'Registrar transfers are not enabled until the reseller connection is configured. No registrar, DNS or nameserver request was sent.' });
    }
    return json(route, 200, { success: true });
  });

  await page.goto('/portal/domains');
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
  await expect(page.getByText('_avio-verification.example.co.za')).toBeVisible();
  await expect(page.getByText('avio-verification=synthetic-domain-verification-token')).toBeVisible();
  await page.getByRole('button', { name: 'Verify ownership' }).click();
  await expect(page.getByText('Domain ownership verified. Add the assigned nameservers at your registrar to activate managed DNS.')).toBeVisible();
  await expect(page.getByText('ns1.cloudflare.com')).toBeVisible();

  await page.getByRole('button', { name: /Transfer a domain/ }).click();
  await page.getByLabel('Domain to transfer').fill('example.co.za');
  await page.getByRole('button', { name: 'Check transfer readiness' }).click();
  await expect(page.getByRole('status')).toContainText('reseller connection is configured');

});

test('domain detail can list, create, update and delete DNS records and display assigned nameservers', async ({ page }) => {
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

  const domainId = '99999999-9999-4999-8999-999999999999';
  const records: Array<{ id: string; type: string; name: string; content: string; ttl: number; proxied: boolean; priority?: number }> = [
    { id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', type: 'A', name: 'existing.co.za', content: '192.0.2.10', ttl: 1, proxied: false },
  ];
  const scannedRecords = [{ id: 'cccccccccccccccccccccccccccccccc', type: 'TXT', name: '_dmarc.existing.co.za', content: 'v=DMARC1; p=reject', ttl: 1, proxied: false }];
  await page.route('**/api/portal/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/portal', '');
    if (path === '/domains/status' && request.method() === 'GET') return json(route, 200, { success: true, dnsReady: true, registrarConfigured: false, registrarReady: true });
    if (path === '/auth/me' && request.method() === 'GET') return json(route, 200, { success: true, user: profile });
    if (path === '/domains' && request.method() === 'GET') {
      return json(route, 200, {
        success: true,
        websites: [{ id: '33333333-3333-4333-8333-333333333333', name: 'Primary website' }],
        domains: [{ id: domainId, siteId: '33333333-3333-4333-8333-333333333333', siteName: 'Primary website', domain: 'existing.co.za', verificationStatus: 'verified', sslStatus: 'pending' }],
      });
    }
    if (path === `/domains/${domainId}/dns-records` && request.method() === 'GET') return json(route, 200, { success: true, records });
    if (path === `/domains/${domainId}/dns-scan` && request.method() === 'GET') return json(route, 200, { success: true, records: scannedRecords });
    if (path === `/domains/${domainId}/dns-scan/import` && request.method() === 'POST') {
      const ids = request.postDataJSON().acceptIds as string[];
      const accepted = scannedRecords.filter((record) => ids.includes(record.id));
      records.push(...accepted);
      for (const record of accepted) scannedRecords.splice(scannedRecords.indexOf(record), 1);
      return json(route, 200, { success: true, imported: accepted.length });
    }
    if (path === `/domains/${domainId}/dns-records` && request.method() === 'POST') {
      const body = request.postDataJSON();
      const record = { ...body, name: body.name === 'www' ? 'www.existing.co.za' : body.name, id: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' };
      records.push(record);
      return json(route, 201, { success: true, record });
    }
    if (path.startsWith(`/domains/${domainId}/dns-records/`) && request.method() === 'PATCH') {
      const id = path.split('/').pop()!;
      const index = records.findIndex((record) => record.id === id);
      if (index >= 0) records[index] = { ...records[index], ...request.postDataJSON() };
      return json(route, 200, { success: true, record: records[index] });
    }
    if (path.startsWith(`/domains/${domainId}/dns-records/`) && request.method() === 'DELETE') {
      const id = path.split('/').pop()!;
      const index = records.findIndex((record) => record.id === id);
      if (index >= 0) records.splice(index, 1);
      return json(route, 200, { success: true });
    }
    if (path === `/domains/${domainId}/nameservers` && request.method() === 'GET') {
      return json(route, 200, { success: true, status: 'active', nameservers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'] });
    }
    return json(route, 200, { success: true });
  });

  await page.goto('/portal/domains');
  await expect(page.getByRole('button', { name: /existing\.co\.za/ })).toBeVisible();
  await page.getByRole('button', { name: 'DNS records' }).click();
  await expect(page.getByText('192.0.2.10')).toBeVisible();
  await expect(page.getByText('Discovered DNS records')).toBeVisible();
  await page.getByLabel('Import _dmarc.existing.co.za TXT record').check();
  await page.getByRole('button', { name: 'Import selected (1)' }).click();
  await expect(page.getByText('v=DMARC1; p=reject')).toBeVisible();

  await page.getByRole('button', { name: 'Add DNS record' }).click();
  await page.getByLabel('Name', { exact: true }).fill('www');
  await page.getByLabel('Content / value').fill('192.0.2.20');
  await page.getByRole('button', { name: 'Create record' }).click();
  await expect(page.getByText('192.0.2.20')).toBeVisible();

  await page.getByRole('button', { name: 'Edit www.existing.co.za A record' }).click();
  await page.getByLabel('Content / value').fill('192.0.2.30');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('192.0.2.30')).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete www.existing.co.za A record' }).click();
  await expect(page.getByText('192.0.2.30')).toHaveCount(0);

  await page.getByRole('button', { name: 'Nameservers' }).click();
  await expect(page.getByText('ns1.cloudflare.com')).toBeVisible();
  await expect(page.getByText('ns2.cloudflare.com')).toBeVisible();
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
    if (path === '/domains/status' && request.method() === 'GET') return json(route, 200, { success: true, dnsReady: true, registrarConfigured: false, registrarReady: true });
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

  await page.goto('/admin/domains?clientId=' + clientB + '&siteId=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc&domainId=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbd');
  await page.reload();
  await expect(page.getByLabel('Client account')).toHaveValue(clientB);
  await expect(page.getByRole('button', { name: /beta\.example\.co\.za/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /alpha\.example\.co\.za/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'beta.example.co.za' })).toBeVisible();
});
