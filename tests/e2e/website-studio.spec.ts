import { expect, test, type Page, type Route } from '@playwright/test';

const ids = {
  site: '33333333-3333-4333-8333-333333333333',
  client: '44444444-4444-4444-8444-444444444444',
  authUser: '55555555-5555-4555-8555-555555555555',
  home: '11111111-1111-4111-8111-111111111111',
  about: '22222222-2222-4222-8222-222222222222',
  contact: '66666666-6666-4666-8666-666666666666',
};

const accessToken = [
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
  'eyJzdWIiOiI1NTU1NTU1NS01NTU1LTQ1NTUtODU1NS01NTU1NTU1NTU1NTUiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwicm9sZSI6ImF1dGhlbnRpY2F0ZWQiLCJleHAiOjQwMDAwMDAwMDB9',
  'playwright-only-signature',
].join('.');

const homeData = {
  root: {
    props: {
      pageTitle: 'Home',
      seoDescription: 'Playwright fixture homepage',
      pageBackground: '#ffffff',
      pageTextColor: '#1e293b',
      pageLinkColor: '#e65a25',
      pageFont: 'Inter, ui-sans-serif, system-ui, sans-serif',
      pageContentWidth: '100%',
    },
  },
  content: [
    {
      type: 'HeroSection',
      props: {
        id: 'hero-home',
        eyebrow: 'TEST FIXTURE',
        title: 'A better space for your business.',
        description: 'A safe fixture for testing the AVIO Website Studio editor.',
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
      },
    },
  ],
};

const aboutData = {
  root: { props: { pageTitle: 'About', seoDescription: 'About fixture' } },
  content: [
    {
      type: 'TextSection',
      props: {
        id: 'about-intro',
        eyebrow: 'ABOUT',
        title: 'About this test site',
        body: 'This is a second page used to verify page navigation.',
      },
    },
  ],
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function jsonResponse(route: Route, status: number, payload: unknown) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(payload),
  });
}

async function installWebsiteStudioMocks(page: Page) {
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'synthetic-playwright-refresh-token',
    user: {
      id: ids.authUser,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'studio-test@example.invalid',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Studio Test User' },
      created_at: new Date().toISOString(),
    },
  };

  await page.addInitScript(({ storedSession, token }) => {
    localStorage.setItem('sb-avio-playwright-auth-token', JSON.stringify(storedSession));
    localStorage.setItem('avio_portal_token', token);
    localStorage.setItem('avio_portal_selected_role', 'client');
  }, { storedSession: session, token: accessToken });

  const profile = {
    id: ids.client,
    clientId: ids.client,
    authUserId: ids.authUser,
    email: 'studio-test@example.invalid',
    fullName: 'Studio Test User',
    businessName: 'Studio Test Company',
    phone: '+27000000000',
    role: 'client',
    availableRoles: ['client'],
    portalAccess: { admin: false, client: true, affiliate: false },
    avatarInitials: 'ST',
    notificationsEnabled: {
      projectMilestones: true,
      supportReplies: true,
      invoices: true,
      maintenanceNotices: true,
    },
    createdAt: new Date().toISOString(),
  };

  const site = {
    id: ids.site,
    client_id: ids.client,
    name: 'Studio Test Site',
    primary_domain: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const makePage = (id: string, title: string, slug: string, data: unknown, homepage = false) => ({
    id,
    site_id: ids.site,
    title,
    slug,
    is_homepage: homepage,
    sort_order: homepage ? 0 : 1,
    draft_data: clone(data),
    revision: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  let pages = [
    makePage(ids.home, 'Home', 'home', homeData, true),
    makePage(ids.about, 'About', 'about', aboutData),
  ];
  let revisions: Array<{ id: string; page_id: string; revision: number; data: any; change_note: string; created_at: string }> = [
    {
      id: '77777777-7777-4777-8777-777777777777',
      page_id: ids.home,
      revision: 1,
      data: clone(homeData),
      change_note: 'Initial page',
      created_at: new Date().toISOString(),
    },
  ];
  const requests: Array<{ method: string; path: string; body?: any }> = [];
  let forceConflictForPageId: string | null = null;

  await page.route('**/api/portal/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/portal', '');
    let body: any;
    if (method !== 'GET' && method !== 'HEAD') {
      try {
        body = request.postDataJSON();
      } catch {
        body = undefined;
      }
    }
    requests.push({ method, path, body });

    if (path === '/auth/me' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, user: profile });
    }

    if (path === '/website-builder/sites' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, sites: [site] });
    }

    if (path === '/website-builder/sites/' + ids.site + '/assets' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, assets: [] });
    }

    if (path === '/website-builder/sites/' + ids.site + '/pages' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, pages: clone(pages) });
    }

    if (path === '/website-builder/sites/' + ids.site + '/pages' && method === 'POST') {
      const created = makePage(ids.contact, body.title, body.slug, body.data);
      created.sort_order = body.sortOrder === undefined ? pages.length : body.sortOrder;
      pages = [...pages, created];
      revisions.push({
        id: '88888888-8888-4888-8888-888888888888',
        page_id: created.id,
        revision: 1,
        data: clone(created.draft_data),
        change_note: 'Page created',
        created_at: new Date().toISOString(),
      });
      return jsonResponse(route, 201, { success: true, page: clone(created) });
    }

    const pageMatch = path.match(/^\/website-builder\/pages\/([0-9a-f-]+)$/i);
    if (pageMatch && method === 'GET') {
      const found = pages.find((item) => item.id === pageMatch[1]);
      return found
        ? jsonResponse(route, 200, { success: true, page: clone(found) })
        : jsonResponse(route, 404, { success: false, error: 'Page not found' });
    }

    if (pageMatch && method === 'DELETE') {
      const found = pages.find((item) => item.id === pageMatch[1]);
      if (!found) return jsonResponse(route, 404, { success: false, error: 'Page not found' });
      if (found.is_homepage) return jsonResponse(route, 409, { success: false, error: 'The homepage cannot be deleted' });
      pages = pages.filter((item) => item.id !== pageMatch[1]);
      revisions = revisions.filter((item) => item.page_id !== pageMatch[1]);
      return jsonResponse(route, 200, { success: true, deletedPageId: pageMatch[1] });
    }

    if (pageMatch && method === 'PUT') {
      const found = pages.find((item) => item.id === pageMatch[1]);
      if (!found) return jsonResponse(route, 404, { success: false, error: 'Page not found' });
      if (forceConflictForPageId === pageMatch[1]) {
        forceConflictForPageId = null;
        return jsonResponse(route, 409, { success: false, error: 'Revision conflict in mock API' });
      }
      if (body.expectedRevision !== found.revision) {
        return jsonResponse(route, 409, { success: false, error: 'Revision conflict in mock API' });
      }
      found.draft_data = clone(body.data);
      found.revision += 1;
      found.updated_at = new Date().toISOString();
      revisions.push({
        id: 'revision-' + found.revision,
        page_id: found.id,
        revision: found.revision,
        data: clone(found.draft_data),
        change_note: body.changeNote || 'Saved page',
        created_at: new Date().toISOString(),
      });
      return jsonResponse(route, 200, { success: true, page: clone(found) });
    }

    const historyMatch = path.match(/^\/website-builder\/pages\/([0-9a-f-]+)\/revisions$/i);
    if (historyMatch && method === 'GET') {
      const items = revisions
        .filter((item) => item.page_id === historyMatch[1])
        .sort((a, b) => b.revision - a.revision)
        .map(({ data: _data, ...item }) => item);
      return jsonResponse(route, 200, { success: true, revisions: items });
    }

    if (path === '/website-builder/sites/' + ids.site + '/manifest' && method === 'PUT') {
      return jsonResponse(route, 503, { success: false, error: 'Site manifest storage is not installed.' });
    }

    const restoreMatch = path.match(/^\/website-builder\/pages\/([0-9a-f-]+)\/restore\/(\d+)$/i);
    if (restoreMatch && method === 'POST') {
      const found = pages.find((item) => item.id === restoreMatch[1]);
      const snapshot = revisions.find((item) => item.page_id === restoreMatch[1] && item.revision === Number(restoreMatch[2]));
      if (!found || !snapshot) return jsonResponse(route, 404, { success: false, error: 'Revision not found' });
      found.draft_data = clone(snapshot.data);
      found.revision += 1;
      found.updated_at = new Date().toISOString();
      revisions.push({
        id: 'revision-' + found.revision,
        page_id: found.id,
        revision: found.revision,
        data: clone(found.draft_data),
        change_note: 'Restored revision ' + restoreMatch[2],
        created_at: new Date().toISOString(),
      });
      return jsonResponse(route, 200, { success: true, page: clone(found) });
    }

    return route.continue();
  });

  return { requests, forceNextPageSaveConflict: (pageId = ids.home) => { forceConflictForPageId = pageId; } };
}

test.describe('AVIO Website Studio authenticated UI (isolated mocks)', () => {
  test('opens the AVIO-native editor, imports legacy pages, edits inline and saves the native document', async ({ page }) => {
    const { requests } = await installWebsiteStudioMocks(page);

    await page.goto('/portal/website/studio');
    await expect(page.getByText('AVIO Website Studio', { exact: true })).toBeVisible();
    await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Pages' }).click();
    await expect(page.getByRole('button', { name: 'Open page About' })).toBeVisible();
    await page.getByRole('button', { name: 'Open page About' }).click();
    await expect(page.getByText('About this test site', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Pages' }).click();
    await page.getByLabel('New page name').fill('Contact');
    await page.locator('.avio-native-page-create button').click();
    await expect(page.getByText('Studio Test Site / Contact')).toBeVisible();

    await page.getByRole('button', { name: 'Pages' }).click();
    await page.getByRole('button', { name: 'Open page Home' }).click();
    const heading = page.getByText('A better space for your business.', { exact: true });
    await expect(heading).toBeVisible();
    await heading.dblclick();
    const inlineEditor = page.locator('.avio-native-inline-editor');
    await expect(inlineEditor).toBeVisible();
    await inlineEditor.fill('A stronger AVIO-native headline');
    await inlineEditor.press('Enter');
    await expect(page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true })).toBeVisible();

    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true })).toHaveCount(2);
    await page.keyboard.press('Control+z');
    await expect(page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Copy selected element' })).toBeVisible();
    await page.keyboard.press('Control+y');
    await expect(page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true })).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Copy selected element' })).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Paste copied element' })).toBeVisible();

    await page.getByRole('heading', { name: 'A stronger AVIO-native headline', exact: true }).click();
    await page.getByRole('button', { name: 'tablet' }).click();
    const fontSize = page.getByLabel('Font size');
    await fontSize.fill('40px');
    await page.getByRole('button', { name: 'mobile' }).click();
    await expect(fontSize).toHaveValue('40px');
    await fontSize.fill('24px');
    await page.getByRole('button', { name: 'Reset Font size to inherited' }).click();
    await expect(fontSize).toHaveValue('40px');

    // The editor autosaves after the final style edit. By the time this flow
    // reaches the toolbar, Save may correctly be disabled because the change
    // has already been persisted.
    await expect.poll(() => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length).toBeGreaterThan(0);
    await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
    const nativeSave = requests.find((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home);
    expect(nativeSave?.body?.data?.schemaVersion).toBe(1);
    expect(nativeSave?.body?.data?.rootNodeId).toBeTruthy();
    expect(Object.keys(nativeSave?.body?.data?.nodes ?? {}).length).toBeGreaterThan(1);
    const savedHeading = Object.values(nativeSave?.body?.data?.nodes ?? {}).find((node: any) => node.type === 'Heading' && node.props.text === 'A stronger AVIO-native headline') as any;
    expect(savedHeading?.styles?.tablet?.fontSize).toBe('40px');
    expect(savedHeading?.styles?.mobile?.fontSize).toBeUndefined();
    expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toBeFalsy();

    await page.getByRole('button', { name: 'History', exact: true }).click();
    await expect(page.getByText('Version 2', { exact: true })).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Restore version 1' }).click();
    await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();
    // The parent workspace owns the save-status label and may normalize the restore message.
    await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
    expect(requests.some((item) => item.method === 'POST' && item.path === '/website-builder/pages/' + ids.home + '/restore/1')).toBeTruthy();

    await page.getByRole('button', { name: 'Pages' }).click();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Delete page Contact' }).click();
    await expect.poll(() => requests.some((item) => item.method === 'DELETE' && item.path === '/website-builder/pages/' + ids.contact)).toBe(true);
    await expect(page.locator('.avio-native-page-list')).not.toContainText('Contact');

    const pageSaveCount = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length;
    await page.getByRole('button', { name: 'Design' }).click();
    await expect(page.getByText('Global design tokens are waiting for the AVIO Website Builder schema extension', { exact: true })).toBeVisible();
    await expect(page.getByText('These controls remain safely disabled until the private site-management schema is installed and verified.', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Primary', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toHaveLength(0);
    expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toHaveLength(pageSaveCount);

  });

});


test('native page save keeps edits unsaved when another session wins the revision race', async ({ page }) => {
  const { requests, forceNextPageSaveConflict } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();

  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await heading.dblclick();
  const editor = page.locator('.avio-native-inline-editor');
  await expect(editor).toBeVisible();
  await editor.fill('An edit from a stale session');
  await editor.press('Enter');

  forceNextPageSaveConflict(ids.home);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Revision conflict in mock API');
  // The editor surfaces the failed save state while retaining the user's local edit.
  await expect(page.getByText('Save failed', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'An edit from a stale session', exact: true })).toBeVisible();
  expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toHaveLength(1);

  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.getByText('Version 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Version 2', { exact: true })).toHaveCount(0);
});

test('native workspace keeps tool panels and inspector reachable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await page.getByRole('button', { name: 'Pages', exact: true }).click();
  await expect(page.locator('.avio-native-left-panel')).toHaveClass(/is-open/);
  await expect(page.getByRole('button', { name: 'Close builder panel' })).toBeVisible();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await expect(page.locator('.avio-native-left-panel')).not.toHaveClass(/is-open/);

  await page.getByRole('button', { name: 'Layers', exact: true }).click();
  await expect(page.locator('.avio-native-left-panel')).toHaveClass(/is-open/);
  await page.locator('.avio-native-layer').nth(1).click();
  await expect(page.locator('.avio-native-inspector.is-open')).toBeVisible();

  await page.getByRole('button', { name: 'Close inspector' }).click();
  await expect(page.locator('.avio-native-inspector')).not.toHaveClass(/is-open/);
  await page.getByRole('button', { name: 'Inspector', exact: true }).click();
  await expect(page.locator('.avio-native-inspector')).toHaveClass(/is-open/);
});

test('native inspector exposes editable properties for layout and content components', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  const openAdd = () => page.getByRole('button', { name: 'Add', exact: true }).click();
  const addBlock = async (name: string) => {
    await openAdd();
    await page.locator('.avio-native-add-groups button').filter({ hasText: name }).click();
  };

  await addBlock('Section');
  await expect(page.getByLabel('Section background')).toBeVisible();
  await page.getByLabel('Section background').fill('#f7f8fa');
  await page.getByLabel('Content width').fill('1120px');

  await addBlock('Container');
  await expect(page.getByLabel('Maximum content width')).toBeVisible();
  await page.getByLabel('Maximum content width').fill('1080px');

  await addBlock('Spacer');
  await expect(page.getByLabel('Spacer size (px)')).toHaveValue('32');
  await page.getByLabel('Spacer size (px)').fill('48');

  await addBlock('Divider');
  await expect(page.getByLabel('Divider thickness (px)')).toHaveValue('1');
  await page.getByLabel('Divider thickness (px)').fill('3');

  await addBlock('Progress bar');
  await expect(page.getByLabel('Progress value (%)')).toHaveValue('75');
  await page.getByLabel('Progress label').fill('Project completion');
  await page.getByLabel('Progress value (%)').fill('60');
  await page.getByLabel('Progress colour').fill('#123456');

  await addBlock('Video');
  await expect(page.getByLabel('YouTube or Vimeo embed URL')).toHaveValue('');
  await page.getByLabel('YouTube or Vimeo embed URL').fill('https://www.youtube.com/embed/dQw4w9WgXcQ');

  await addBlock('Map');
  await expect(page.getByLabel('Google Maps embed URL')).toHaveValue('');
  await page.getByLabel('Google Maps embed URL').fill('https://www.google.com/maps?q=Johannesburg&output=embed');
});

test('native AVIO workspace manages pages, global parts, design tokens and media library', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await page.getByRole('button', { name: 'Pages' }).click();
  await page.getByLabel('New page name').fill('About');
  await page.locator('.avio-native-page-create button').click();
  await expect(page.locator('.avio-native-page-list')).toContainText('About');

  const homeRow = page.locator('.avio-native-page-row').filter({ hasText: 'Home' });
  await homeRow.locator('button').first().click();
  const aboutRow = page.locator('.avio-native-page-row').filter({ hasText: 'About' });
  await aboutRow.locator('button').first().click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete page About' }).click();
  await expect(page.locator('.avio-native-page-list')).not.toContainText('About');

  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Headers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Add' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide header');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await expect(page.getByText('Northstar Demo / Editing global header')).toBeVisible();
  await page.getByLabel('Navigation brand name').fill('AVIO Global Header');
  await page.getByRole('button', { name: 'Done editing header' }).click();
  await expect(page.locator('.avio-native-canvas')).toContainText('AVIO Global Header');
  await page.getByRole('button', { name: 'Footer' }).click();
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Footers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Add' }).click();
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await page.getByLabel('Footer brand name').fill('AVIO Global Footer');
  await page.getByRole('button', { name: 'Done editing footer' }).click();
  await expect(page.locator('.avio-native-canvas')).toContainText('AVIO Global Footer');

  await page.getByRole('button', { name: 'Assets' }).click();
  await expect(page.locator('.avio-native-coming-soon')).toContainText('No images yet');

  await page.getByRole('button', { name: 'Design' }).click();
  await expect(page.getByText('Brand colours')).toBeVisible();
  await expect(page.getByText('Typography')).toBeVisible();
});
