import { expect, test, type Page, type Route } from '@playwright/test';

const ids = {
  site: '33333333-3333-4333-8333-333333333333',
  client: '44444444-4444-4444-8444-444444444444',
  authUser: '55555555-5555-4555-8555-555555555555',
  home: '11111111-1111-4111-8111-111111111111',
  about: '22222222-2222-4222-8222-222222222222',
  contact: '66666666-6666-4666-8666-666666666666',
  starterHome: '77777777-7777-4777-8777-777777777777',
  starterAbout: '88888888-8888-4888-8888-888888888888',
  starterServices: '99999999-9999-4999-8999-999999999999',
  starterContact: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  secondSite: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  secondHome: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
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

async function installWebsiteStudioMocks(page: Page, manifestEnabled = true, multiSite = false) {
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

  let site: any = {
    id: ids.site,
    client_id: ids.client,
    name: 'Studio Test Site',
    primary_domain: null,
    ...(manifestEnabled ? { manifest_revision: 0 } : {}),
    manifest: undefined,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  let secondSite: any = {
    id: ids.secondSite,
    client_id: ids.client,
    name: 'Second Studio Site',
    primary_domain: null,
    ...(manifestEnabled ? { manifest_revision: 0 } : {}),
    manifest: undefined,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const makePage = (id: string, title: string, slug: string, data: unknown, homepage = false, siteId = ids.site) => ({
    id,
    site_id: siteId,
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
  const secondPages = [makePage(ids.secondHome, 'Second Home', 'home', {
    root: { props: { pageTitle: 'Second Home', seoDescription: 'Second website fixture' } },
    content: [{ type: 'HeroSection', props: { id: 'hero-second-site', eyebrow: 'SECOND SITE', title: 'Second website content stays separate.', description: 'This content belongs only to the second website.' } }],
  }, true, ids.secondSite)];
  const createdPageIds = [ids.contact, ids.starterHome, ids.starterAbout, ids.starterServices, ids.starterContact];
  let createdPageCount = 0;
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
  let failNextAssetList = false;
  let pageSaveDelayMs = 0;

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
      return jsonResponse(route, 200, { success: true, sites: multiSite ? [site, secondSite] : [site] });
    }

    if ((path === '/website-builder/sites/' + ids.site + '/assets' || path === '/website-builder/sites/' + ids.secondSite + '/assets') && method === 'GET') {
      if (failNextAssetList) {
        failNextAssetList = false;
        return jsonResponse(route, 503, { success: false, error: 'Media library temporarily unavailable.' });
      }
      return jsonResponse(route, 200, { success: true, assets: [] });
    }

    if (path === '/website-builder/sites/' + ids.site + '/pages' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, pages: clone(pages) });
    }

    if (path === '/website-builder/sites/' + ids.secondSite + '/pages' && method === 'GET') {
      return jsonResponse(route, 200, { success: true, pages: clone(secondPages) });
    }

    if (path === '/website-builder/sites/' + ids.site + '/pages' && method === 'POST') {
      const createdId = createdPageIds[createdPageCount++] ?? ids.starterContact;
      const created = makePage(createdId, body.title, body.slug, body.data);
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

    const homepageMatch = path.match(/^\/website-builder\/pages\/([0-9a-f-]+)\/homepage$/i);
    if (homepageMatch && method === 'POST') {
      pages = pages.map((item) => ({ ...item, is_homepage: item.id === homepageMatch[1] }));
      const selected = pages.find((item) => item.id === homepageMatch[1]);
      return selected
        ? jsonResponse(route, 200, { success: true, page: clone(selected) })
        : jsonResponse(route, 404, { success: false, error: 'Page not found' });
    }

    if (path === '/website-builder/sites/' + ids.site + '/pages/reorder' && method === 'POST') {
      const orderedIds = Array.isArray(body.pageIds) ? body.pageIds as string[] : [];
      pages = orderedIds
        .map((id, index) => {
          const found = pages.find((item) => item.id === id);
          return found ? { ...found, sort_order: index } : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
      return jsonResponse(route, 200, { success: true, pages: clone(pages) });
    }

    const pageMatch = path.match(/^\/website-builder\/pages\/([0-9a-f-]+)$/i);
    if (pageMatch && method === 'GET') {
      const found = [...pages, ...secondPages].find((item) => item.id === pageMatch[1]);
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
      if (pageSaveDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, pageSaveDelayMs));
      const found = [...pages, ...secondPages].find((item) => item.id === pageMatch[1]);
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

    const manifestMatch = path.match(/^\/website-builder\/sites\/([0-9a-f-]+)\/manifest$/i);
    if (manifestMatch && method === 'PUT') {
      const targetSite = manifestMatch[1] === ids.site ? site : manifestMatch[1] === ids.secondSite ? secondSite : null;
      if (!targetSite) return jsonResponse(route, 404, { success: false, error: 'Site not found' });
      const updatedSite = {
        ...targetSite,
        manifest: clone(body.manifest),
        manifest_revision: (targetSite.manifest_revision ?? 0) + 1,
        updated_at: new Date().toISOString(),
      };
      if (manifestMatch[1] === ids.site) site = updatedSite;
      else secondSite = updatedSite;
      return jsonResponse(route, 200, { success: true, site: clone(updatedSite) });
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

  return { requests, getSite: () => clone(site), getSites: () => clone([site, secondSite]), getPages: () => clone(pages), forceNextPageSaveConflict: (pageId = ids.home) => { forceConflictForPageId = pageId; }, failNextAssetList: () => { failNextAssetList = true; }, setPageSaveDelay: (milliseconds: number) => { pageSaveDelayMs = Math.max(0, milliseconds); } };
}

async function setRangeValue(locator: import('@playwright/test').Locator, value: string) {
  await locator.evaluate((element, nextValue) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, nextValue);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function openStudioTool(page: Page, label: string) {
  // Advanced-only workspaces stay hidden in Simple mode by design.
  const advancedOnly = ['Site parts', 'Accessibility', 'Performance', 'Version history', 'Website settings'];
  if (advancedOnly.includes(label)) {
    const advancedMode = page.locator('.avio-native-mode-switch button').filter({ hasText: /^Advanced$/ });
    await expect(advancedMode).toHaveCount(1);
    if (await advancedMode.getAttribute('aria-pressed') !== 'true') {
      await advancedMode.click({ force: true });
      await expect(advancedMode).toHaveAttribute('aria-pressed', 'true');
    }
  }

  const railLabel: Record<string, string> = {
    'Content blocks': 'Add',
    'Start & templates': 'Library',
    'Media library': 'Media',
    'Site design': 'Design',
    'Pages': 'Pages',
    'Layers': 'Layers',
  };
  const directLabel = railLabel[label];
  if (directLabel) {
    const directButton = page.getByRole('button', { name: directLabel, exact: true });
    if (await directButton.count() && await directButton.isVisible()) {
      await directButton.click();
      return;
    }
  }
  await page.getByRole('button', { name: 'More', exact: true }).click();
  const menuLabel: Record<string, string> = {
    'Content blocks': 'Add anything',
    'Version history': 'Version history',
    'Site parts': 'Site parts',
    'Design assistant': 'Design assistant',
    'Accessibility': 'Accessibility',
    'Performance': 'Performance',
  };
  await page.getByRole('menuitem', { name: menuLabel[label] ?? label, exact: true }).click();
}

test.describe('AVIO Website Studio authenticated UI (isolated mocks)', () => {
  test('applies section and container sizing properties to the rendered layout', async ({ page }) => {
    await installWebsiteStudioMocks(page);
    await page.goto('/portal/website/studio/native-lab');
    await expect(page.locator('.avio-native-editor')).toBeVisible();

    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups').getByRole('button', { name: /^Section\s*＋?$/ }).click();
    const section = page.locator('.avio-native-canvas-scroll .avio-native-section').last();
    await page.getByRole('tab', { name: 'Style' }).click();
    await expect(page.getByRole('textbox', { name: 'Section background', exact: true })).toBeVisible();
    await expect(page.getByLabel('Section background color picker')).toBeVisible();
    await page.getByRole('textbox', { name: 'Section background', exact: true }).fill('#0f172a');
    await page.getByRole('tab', { name: 'Layout' }).click();
    const sectionWidth = page.getByRole('textbox', { name: 'Content width' });
    const sectionWidthSlider = page.getByRole('slider', { name: 'Content width slider' });
    await setRangeValue(sectionWidthSlider, '960');
    await expect(sectionWidth).toHaveValue('960px');
    await expect(section).toHaveCSS('background-color', 'rgb(15, 23, 42)');
    await expect(section.locator('.avio-native-section__inner')).toHaveCSS('max-width', '960px');

    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: 'Container' }).click();
    const container = page.locator('.avio-native-canvas-scroll .avio-native-container').last();
    await page.getByRole('tab', { name: 'Layout' }).click();
    await expect(page.getByRole('textbox', { name: 'Maximum content width', exact: true })).toBeVisible();
    const containerWidth = page.getByRole('textbox', { name: 'Maximum content width' });
    await setRangeValue(page.getByRole('slider', { name: 'Maximum content width slider' }), '720');
    await expect(containerWidth).toHaveValue('720px');
    await expect(container).toHaveCSS('max-width', '720px');

    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: 'Grid' }).click();
    await page.getByRole('tab', { name: 'Layout' }).click();
    await page.getByRole('combobox', { name: /Grid columns/ }).last().selectOption('2');
    const gridGap = page.getByRole('textbox', { name: 'Grid gap' });
    await setRangeValue(page.getByRole('slider', { name: 'Grid gap slider' }), '32');
    await expect(gridGap).toHaveValue('32px');
    const grid = page.locator('.avio-native-grid').last();
    await expect(grid).toHaveCSS('gap', '32px');
    await page.getByRole('tab', { name: 'Advanced' }).click();
    await page.getByRole('textbox', { name: 'Grid columns', exact: true }).fill('repeat(2, minmax(0, 1fr))');
    await expect.poll(() => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2);

    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: 'Flex' }).click();
    await page.getByRole('tab', { name: 'Layout' }).click();
    await page.getByRole('group', { name: 'Direction' }).getByRole('button', { name: 'Vertical', exact: true }).click();
    await expect(page.locator('.avio-native-flex').last()).toHaveCSS('flex-direction', 'column');

    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups').getByRole('button', { name: /^Heading\s*＋?$/ }).click();
    await page.getByRole('tab', { name: 'Layout' }).click();
    const elementWidth = page.getByRole('textbox', { name: 'Width', exact: true });
    await setRangeValue(page.getByRole('slider', { name: 'Width slider', exact: true }), '640');
    await expect(elementWidth).toHaveValue('640px');
    await page.getByRole('tab', { name: 'Style' }).click();
    const cornerRadius = page.getByRole('textbox', { name: 'Corner radius', exact: true });
    await setRangeValue(page.getByRole('slider', { name: 'Corner radius slider' }), '18');
    await expect(cornerRadius).toHaveValue('18px');
  });

  test('renders draft contact forms without a submit-capable form element', async ({ page }) => {
    const { requests } = await installWebsiteStudioMocks(page);
    await page.goto('/portal/website/studio/native-lab');
    await expect(page.locator('.avio-native-editor')).toBeVisible();

    await page.locator('.avio-native-canvas-scroll .avio-native-section').first().click();
    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: /^Row/ }).click();
    await openStudioTool(page, 'Content blocks');
    await page.getByRole('button', { name: 'Column ＋', exact: true }).click();
    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: 'Contact form' }).click();
    await expect(page.locator('.avio-native-canvas-scroll .avio-native-row')).toHaveCount(1);
    await expect(page.locator('.avio-native-canvas-scroll .avio-native-column')).toHaveCount(1);

    const editorForm = page.locator('.avio-native-canvas-scroll .avio-native-contact-form');
    await expect(editorForm.locator('form')).toHaveCount(0);
    await expect(editorForm.getByRole('group', { name: 'Contact form preview' })).toBeVisible();
    await expect(editorForm.getByRole('button')).toBeDisabled();
    await expect(editorForm.getByRole('note')).toContainText('disabled in the editor');

    await page.getByRole('button', { name: 'Preview website' }).click();
    const previewForm = page.locator('.avio-native-preview-body .avio-native-contact-form');
    await expect(previewForm.locator('form')).toHaveCount(0);
    const previewGroup = previewForm.getByRole('group', { name: 'Contact form preview' });
    await expect(previewGroup).toBeVisible();
    await expect(previewGroup.getByRole('button')).toBeDisabled();
    await expect(previewGroup.getByRole('note')).toContainText('disabled in draft preview');
    await previewGroup.locator('input[name="fullName"]').fill('Preview Test');
    await previewGroup.locator('input[name="email"]').fill('preview@example.com');
    await previewGroup.locator('input[name="phone"]').fill('0123456789');
    await previewGroup.locator('textarea[name="message"]').fill('This must not be submitted.');

    expect(requests.some((item) => item.method === 'POST' && item.path === '/api/website-builder/enquiries')).toBeFalsy();
  });
  test('supports section anchors and safe button destinations', async ({ page }) => {
    await installWebsiteStudioMocks(page);
    await page.goto('/portal/website/studio/native-lab');
    await expect(page.locator('.avio-native-editor')).toBeVisible();

    // The native-lab fixture is not guaranteed to contain a standalone Section node;
    // create one explicitly so this test exercises the Section anchor inspector.
    await page.getByRole('button', { name: 'Add section at top' }).click();
    await page.getByRole('button', { name: 'Blank section' }).click();
    await page.locator('.avio-native-canvas-scroll .avio-native-section').first().click();
    await expect(page.getByLabel('HTML anchor ID')).toBeVisible();
    await page.getByLabel('HTML anchor ID').fill('contact');
    await openStudioTool(page, 'Content blocks');
    await page.locator('.avio-native-add-groups button').filter({ hasText: 'Button' }).click();
    await page.getByLabel('Button label').fill('Jump to contact');
    const destination = page.getByLabel('Button destination');
    await expect(destination).toHaveValue('#contact');
    await destination.fill('mailto:hello@example.com');
    await expect(destination).toHaveValue('mailto:hello@example.com');
    await destination.fill('#contact');

    await page.getByRole('button', { name: 'Preview website' }).click();
    const anchorButton = page.getByRole('dialog', { name: 'Website draft preview' }).getByRole('link', { name: 'Jump to contact', exact: true });
    await expect(anchorButton).toHaveAttribute('href', '#contact');
    await anchorButton.click();
    await expect(page.locator('.avio-native-preview-notice')).toHaveCount(0);
    await expect(page.locator('.avio-native-preview-body #contact')).toHaveCount(1);
  });
  test('opens the AVIO-native editor, imports legacy pages, edits inline and saves the native document', async ({ page }) => {
    const { requests, getPages } = await installWebsiteStudioMocks(page, false);

    await page.goto('/portal/website/studio');
    await expect(page.getByText('AVIO Website Studio', { exact: true })).toBeVisible();
    await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

    await openStudioTool(page, 'Pages');
    await expect(page.getByRole('button', { name: 'Open page About' })).toBeVisible();
    await page.getByRole('button', { name: 'Open page About' }).click();
    await expect(page.getByText('About this test site', { exact: true })).toBeVisible();

    await openStudioTool(page, 'Pages');
    await page.getByRole('button', { name: /New page/ }).click();
    await page.getByLabel('New page name').fill('Contact');
    await page.getByRole('button', { name: 'Create page' }).click();
    await expect(page.locator('.avio-native-context-label')).toContainText('Contact');

    // Delete the newly created page while it is still the active, clean page.
    // This isolates the destructive workflow from the later history-restore flow.
    await openStudioTool(page, 'Pages');
    await expect(page.getByRole('button', { name: 'Delete page Contact' })).toBeEnabled();
    let deleteDialogSeen = false;
    page.once('dialog', (dialog) => {
      deleteDialogSeen = dialog.type() === 'confirm';
      void dialog.accept();
    });
    await page.getByRole('button', { name: 'Delete page Contact' }).click();
    await expect.poll(
      () => requests.some((item) => item.method === 'DELETE' && item.path === '/website-builder/pages/' + ids.contact),
      { timeout: 5_000 },
    ).toBeTruthy();
    expect(deleteDialogSeen).toBeTruthy();
    await openStudioTool(page, 'Pages');
    // Deleting the active page closes the Pages panel; assert against the mock API state.
    await expect.poll(() => getPages().some((item) => item.title === 'Contact')).toBe(false);

    await openStudioTool(page, 'Pages');
    const homePageButton = page.getByRole('button', { name: 'Open page Home' });
    if (!(await homePageButton.getAttribute('class'))?.includes('is-active')) await homePageButton.click();
    await page.getByRole('button', { name: 'Close builder panel' }).click();
    const heading = page.getByText('A better space for your business.', { exact: true });
    await expect(heading).toBeVisible();
    await heading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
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
    await page.getByRole('tab', { name: 'Style' }).click();
    await page.getByRole('button', { name: 'tablet' }).click();
    const fontSize = page.getByRole('textbox', { name: 'Font size' });
    const fontSizeSlider = page.getByRole('slider', { name: 'Font size slider' });
    await setRangeValue(fontSizeSlider, '40');
    await expect(fontSize).toHaveValue('40px');
    await fontSize.fill('40px');
    await page.getByRole('button', { name: 'mobile' }).click();
    await expect(fontSize).toHaveValue('40px');
    await fontSize.fill('24px');
    await page.getByRole('button', { name: 'Reset Font size to inherited' }).click();
    await expect(fontSize).toHaveValue('40px');
    await page.getByRole('tab', { name: 'Advanced' }).click();
    const mobileMinWidth = page.getByRole('textbox', { name: 'Minimum width' });
    await mobileMinWidth.fill('320px');
    await expect(mobileMinWidth).toHaveValue('320px');

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
    const nativeSave = requests.find((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home);
    expect(nativeSave?.body?.data?.schemaVersion).toBe(1);
    expect(nativeSave?.body?.data?.rootNodeId).toBeTruthy();
    expect(Object.keys(nativeSave?.body?.data?.nodes ?? {}).length).toBeGreaterThan(1);
    const savedHeading = Object.values(nativeSave?.body?.data?.nodes ?? {}).find((node: any) => node.type === 'Heading' && node.props.text === 'A stronger AVIO-native headline') as any;
    expect(savedHeading?.styles?.tablet?.fontSize).toBe('40px');
    expect(savedHeading?.styles?.mobile?.fontSize).toBeUndefined();
    expect(savedHeading?.styles?.mobile?.minWidth).toBe('320px');
    expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toBeFalsy();

    await openStudioTool(page, 'Version history');
    await expect(page.getByText('Version 2', { exact: true })).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Restore version 1' }).click();
    await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();
    expect(requests.some((item) => item.method === 'POST' && item.path === '/website-builder/pages/' + ids.home + '/restore/1')).toBeTruthy();

    const pageSaveCount = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length;
    await openStudioTool(page, 'Site design');
    await expect(page.getByText('Global design tokens are waiting for the AVIO Website Builder schema extension', { exact: true })).toBeVisible();
    await expect(page.getByText('These controls remain safely disabled until the private site-management schema is installed and verified.', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Primary', exact: true })).toHaveCount(0);
    expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toHaveLength(0);
    expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toHaveLength(pageSaveCount);

  });

});


test('canvas text can be edited from the contextual toolbar and nodes drag only from a handle', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await expect(heading).toBeVisible();

  await heading.hover();
  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar).toBeVisible();
  await expect(heading).not.toHaveAttribute('draggable', 'true');
  await expect(toolbar.getByRole('button', { name: 'Drag element' })).toHaveAttribute('draggable', 'true');

  await toolbar.getByRole('button', { name: 'Edit text' }).click();
  const inlineEditor = page.locator('.avio-native-inline-editor');
  await expect(inlineEditor).toBeVisible();
  await inlineEditor.fill('Edit directly from the canvas');
  await inlineEditor.press('Enter');
  await expect(page.getByRole('heading', { name: 'Edit directly from the canvas', exact: true })).toBeVisible();
});

test('selected canvas element keeps its contextual toolbar available when the pointer leaves the canvas', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await expect(heading).toBeVisible();
  await heading.click();

  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar).toBeVisible();
  await expect(toolbar).toHaveAttribute('aria-label', 'Heading controls');
  await page.locator('.avio-native-inspector').hover();
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Edit element' })).toBeEnabled();
});

test('selected contextual toolbar stays anchored while the editor scrolls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await heading.click();

  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar).toBeVisible();
  const scrollContainer = page.locator('.avio-native-canvas-scroll');
  const scrollBefore = await scrollContainer.evaluate((element) => element.scrollTop);
  await scrollContainer.evaluate((element) => { element.scrollTop = Math.min(160, element.scrollHeight - element.clientHeight); });
  await expect.poll(() => scrollContainer.evaluate((element) => element.scrollTop)).toBeGreaterThan(scrollBefore);

  await expect.poll(() => toolbar.evaluate((element) => {
    const selected = document.querySelector('[data-avio-node-id][data-avio-selected="true"]');
    if (!selected) return false;
    const toolbarRect = element.getBoundingClientRect();
    const selectedRect = selected.getBoundingClientRect();
    const canvas = element.closest('.avio-native-canvas');
    if (!canvas) return false;
    const canvasRect = canvas.getBoundingClientRect();
    const scaleY = canvas.offsetHeight > 0 ? canvasRect.height / canvas.offsetHeight : 1;
    const above = Math.abs(toolbarRect.top - selectedRect.top + 38 * scaleY) < 12;
    const below = Math.abs(toolbarRect.top - selectedRect.bottom - 8 * scaleY) < 12;
    return above || below;
  })).toBe(true);
  });

test('selecting a layer scrolls its element back into the canvas viewport', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const scrollContainer = page.locator('.avio-native-canvas-scroll');
  await scrollContainer.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  const scrollBefore = await scrollContainer.evaluate((element) => element.scrollTop);
  expect(scrollBefore).toBeGreaterThan(0);

  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Hero Section', exact: true }).click();
  await expect.poll(() => scrollContainer.evaluate((element) => element.scrollTop)).toBeLessThan(scrollBefore);
  await expect(page.locator('.avio-native-node-toolbar')).toHaveAttribute('aria-label', 'Hero Section controls');
});

test('contextual toolbar follows element selection from Layers', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await openStudioTool(page, 'Layers');

  const toolbar = page.locator('.avio-native-node-toolbar');
  await page.getByRole('button', { name: 'Select layer Hero Section', exact: true }).click();
  await expect(toolbar).toHaveAttribute('aria-label', 'Hero Section controls');

  await page.getByRole('button', { name: 'Select layer Heading' }).first().click();
  await expect(toolbar).toHaveAttribute('aria-label', 'Heading controls');

  await page.getByRole('group', { name: 'Device preview' }).getByRole('button', { name: 'mobile' }).click();
  await expect(toolbar).toBeVisible();
  await expect.poll(() => toolbar.evaluate((element) => {
    const canvas = element.closest('.avio-native-canvas');
    if (!canvas) return false;
    const toolbarRect = element.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    return toolbarRect.left >= canvasRect.left - 1 && toolbarRect.right <= canvasRect.right + 1;
  })).toBe(true);
});

test('contextual add action opens Blocks with the canvas element as its insertion context', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await expect(heading).toBeVisible();
  await heading.hover();

  const toolbar = page.locator('.avio-native-node-toolbar');
  await toolbar.getByRole('button', { name: 'Add element' }).click();
  await expect(page.locator('.avio-native-left-panel.is-open')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add anything', exact: true })).toBeVisible();

  const headingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  await headingBlock.click();
  const insertedHeading = page.locator('.avio-native-canvas-scroll [data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' }).last();
  await expect(insertedHeading).toBeVisible();
  await expect.poll(() => heading.evaluate((element) => element.nextElementSibling?.getAttribute('data-avio-inline-prop'))).toBe('text');
});

test('media library reports load failures and supports retry without blocking page editing', async ({ page }) => {
  const { failNextAssetList } = await installWebsiteStudioMocks(page);
  failNextAssetList();
  await page.goto('/portal/website/studio');
  await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();

  await openStudioTool(page, 'Media library');
  await expect(page.getByRole('alert')).toContainText('Media library temporarily unavailable.');
  await expect(page.getByRole('button', { name: 'Retry loading images' })).toBeEnabled();
  await page.getByRole('button', { name: 'Retry loading images' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('No images yet', { exact: true })).toBeVisible();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await expect(page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').filter({ hasText: 'Your heading' }).last()).toBeVisible();
});


test('autosave saves a single edit once and stays idle without repeating requests', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await heading.scrollIntoViewIfNeeded();
  await heading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const editor = page.locator('.avio-native-inline-editor');
  await editor.fill('One intentional edit');
  await editor.press('Enter');

  await expect.poll(() => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length).toBe(1);
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  await page.waitForTimeout(2500);
  expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toHaveLength(1);
});

test('autosave queues a second save when an edit happens during an in-flight save', async ({ page }) => {
  const { requests, getPages, setPageSaveDelay } = await installWebsiteStudioMocks(page);
  setPageSaveDelay(1200);
  await page.goto('/portal/website/studio');

  const firstHeading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await firstHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  let editor = page.locator('.avio-native-inline-editor');
  await editor.fill('First edit');
  await editor.press('Enter');

  const pageSaveCount = () => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length;
  await expect.poll(pageSaveCount).toBe(1);
  await expect(page.locator('.avio-native-save-state')).toContainText('Saving');

  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  editor = page.locator('.avio-native-inline-editor');
  await editor.fill('Second edit during save');
  await editor.press('Enter');

  await expect.poll(pageSaveCount, { timeout: 10000 }).toBe(2);
  await expect.poll(() => JSON.stringify(getPages().find((item) => item.id === ids.home)?.draft_data ?? {})).toContain('Second edit during save');
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  expect(pageSaveCount()).toBe(2);
});

test('native page save keeps edits unsaved when another session wins the revision race', async ({ page }) => {
  const { requests, forceNextPageSaveConflict } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();

  const heading = page.getByRole('heading', { name: 'A better space for your business.', exact: true });
  await heading.scrollIntoViewIfNeeded();
  await heading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const editor = page.locator('.avio-native-inline-editor');
  await expect(editor).toBeVisible();
  await editor.fill('An edit from a stale session');
  await editor.press('Enter');

  forceNextPageSaveConflict(ids.home);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Revision conflict in mock API');
  // A failed revision write is surfaced distinctly while the user's local edit remains visible.
  await expect(page.getByText(/^(Save failed|Unsaved changes)$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'An edit from a stale session', exact: true })).toBeVisible();
  expect(requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toHaveLength(1);

  await openStudioTool(page, 'Version history');
  await expect(page.getByText('Version 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Version 2', { exact: true })).toHaveCount(0);
});

test('homepage and page-order actions refuse unsaved changes and run after save', async ({ page }) => {
  const { requests, getPages } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByLabel('Heading text').fill('Unsaved page-management guard test');

  await openStudioTool(page, 'Pages');
  await expect(page.getByRole('button', { name: 'Open page About' })).toBeVisible();
  const aboutRow = page.locator('.avio-native-page-row').nth(1);
  await expect(aboutRow).toContainText('About');
  const makeHomepage = aboutRow.locator('button[title="Make homepage"]');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await expect(makeHomepage).toBeEnabled();
  await makeHomepage.click();
  await expect(page.getByText('Save your current page before changing the homepage.')).toBeVisible();
  expect(requests.filter((request) => request.method === 'POST' && request.path.endsWith('/homepage'))).toHaveLength(0);

  await aboutRow.locator('button[title="Move up"]').click();
  await expect(page.getByText('Save your current page before reordering pages.')).toBeVisible();
  expect(requests.filter((request) => request.method === 'POST' && request.path.endsWith('/pages/reorder'))).toHaveLength(0);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('All changes saved')).toBeVisible();
  await aboutRow.locator('button[title="Make homepage"]').click();
  await expect(page.getByText('Homepage updated')).toBeVisible();
  await aboutRow.locator('button[title="Move up"]').click();
  await expect(page.getByText('Page order updated')).toBeVisible();

  expect(getPages()[0].id).toBe(ids.about);
  expect(getPages()[0].is_homepage).toBe(true);
});

test('native workspace keeps utility tools and contextual inspector reachable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await expect(page.locator('.avio-native-left-panel')).not.toBeVisible();
  await expect(page.locator('.avio-native-inspector')).not.toBeVisible();
  await openStudioTool(page, 'Pages');
  await expect(page.locator('.avio-native-left-panel.is-open')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close builder panel' })).toBeVisible();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await expect(page.locator('.avio-native-left-panel')).not.toBeVisible();

  await page.getByRole('heading', { name: 'Make your next move a better one.', exact: true }).click();
  await expect(page.locator('.avio-native-inspector.is-open')).toBeVisible();
  await expect(page.locator('.avio-native-inspector')).toBeInViewport();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await expect(page.locator('.avio-native-inspector')).not.toBeVisible();
});

test('canvas insertion points open a section picker and insert a blank section in place', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await expect(page.locator('.avio-native-section')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add section here' }).last().click();
  await expect(page.getByRole('dialog', { name: 'Add a section' })).toBeVisible();
  await page.getByRole('button', { name: /Blank section/ }).click();
  await expect(page.locator('.avio-native-section')).toHaveCount(2);
  await expect(page.locator('.avio-native-section-picker')).not.toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).length).toBe(1);
});



test('keeps layers hidden by default and allows collapsing layer branches', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-left-panel')).not.toHaveClass(/is-open/);

  await openStudioTool(page, 'Layers');
  const collapse = page.locator('.avio-native-layer-collapse').first();
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  await collapse.click();
  await expect(collapse).toHaveAttribute('aria-expanded', 'false');
  await collapse.click();
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
});

test('More menu supports keyboard navigation and restores focus when dismissed', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  const trigger = page.getByRole('button', { name: 'More', exact: true });
  await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
  await expect(page.locator('.avio-native-save-state')).toHaveAttribute('aria-live', 'polite');
  await trigger.click();

  const items = page.getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('menu', { name: 'Website tools' })).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test('opens accessibility, design assistant and performance review panels', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Accessibility');
  await expect(page.getByRole('heading', { name: 'Accessibility' })).toBeVisible();
  await expect(page.getByText(/automated checks are helpful indicators/i)).toBeVisible();

  await openStudioTool(page, 'Design assistant');
  await expect(page.getByRole('heading', { name: 'Design assistant' })).toBeVisible();
  await expect(page.getByText(/choose a specific improvement/i)).toBeVisible();

  await openStudioTool(page, 'Performance');
  await expect(page.getByRole('heading', { name: 'Performance' })).toBeVisible();
  await expect(page.getByText(/not a live Lighthouse score/i)).toBeVisible();
});

test('creates responsive row and column layouts from the section insertion control', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();

  await section.getByRole('button', { name: 'Add columns to section' }).click();
  await expect(page.getByRole('dialog', { name: 'Choose a column layout' })).toBeVisible();
  await page.getByRole('button', { name: 'Two equal columns' }).click();

  const row = section.locator(':scope > .avio-native-section__inner > .avio-native-row').last();
  await expect(row.locator(':scope > .avio-native-column')).toHaveCount(2);
  await expect(row).toHaveCSS('flex-direction', 'row');

  await row.locator('.avio-native-column').first().click();
  await page.getByRole('tab', { name: 'Layout' }).click();
  const width = page.getByRole('textbox', { name: 'Column width' });
  await expect(width).toBeVisible();
  await width.fill('35%');
  await expect(row.locator('.avio-native-column').first()).toHaveCSS('flex-basis', '35%');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(row).toHaveCSS('flex-direction', 'column');
  await expect.poll(async () => {
    const columnWidth = await row.locator('.avio-native-column').first().evaluate((element) => element.getBoundingClientRect().width);
    const rowWidth = await row.evaluate((element) => element.getBoundingClientRect().width);
    return Math.abs(columnWidth - rowWidth);
  }).toBeLessThan(1);
  await expect.poll(async () => {
    const columnWidth = await row.locator('.avio-native-column').nth(1).evaluate((element) => element.getBoundingClientRect().width);
    const rowWidth = await row.evaluate((element) => element.getBoundingClientRect().width);
    return Math.abs(columnWidth - rowWidth);
  }).toBeLessThan(1);

  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Two equal columns', exact: true }).click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.locator('.avio-native-inspector').getByRole('tab', { name: 'Layout' }).click();
  await expect(page.locator('.avio-native-inspector').getByRole('tab', { name: 'Layout' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: '＋ Add column', exact: true }).click();
  await expect(row.locator(':scope > .avio-native-column')).toHaveCount(3);
});

test('resizes columns directly on the canvas and supports keyboard precision', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();

  await section.getByRole('button', { name: 'Add columns to section' }).click();
  await page.getByRole('button', { name: 'Two equal columns' }).click();
  const row = section.locator('.avio-native-row').last();
  const columns = row.locator(':scope > .avio-native-column');
  await expect(columns).toHaveCount(2);

  const handle = row.locator('.avio-native-column-resize').first();
  await expect(handle).toHaveAttribute('aria-label', 'Resize column boundary');
  await expect(handle).toHaveAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight');
  const before = await columns.first().evaluate((element) => getComputedStyle(element).flexBasis);
  await handle.scrollIntoViewIfNeeded();
  const handleBounds = await handle.boundingBox();
  expect(handleBounds).not.toBeNull();
  await page.mouse.move((handleBounds?.x ?? 0) + (handleBounds?.width ?? 12) / 2, (handleBounds?.y ?? 0) + (handleBounds?.height ?? 40) / 2);
  await page.mouse.down();
  await page.mouse.move((handleBounds?.x ?? 0) + (handleBounds?.width ?? 12) / 2 + 48, (handleBounds?.y ?? 0) + (handleBounds?.height ?? 40) / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => columns.first().evaluate((element) => getComputedStyle(element).flexBasis)).not.toBe(before);
  await expect.poll(() => columns.nth(1).evaluate((element) => getComputedStyle(element).flexBasis)).not.toBe(before);

  await handle.focus();
  const beforeKeyboard = await columns.first().evaluate((element) => getComputedStyle(element).flexBasis);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => columns.first().evaluate((element) => getComputedStyle(element).flexBasis)).not.toBe(beforeKeyboard);

  await expect(handle).toHaveCSS('opacity', '1');
  await expect(page.locator('.avio-native-inspector.is-open')).toBeVisible();
  await expect(page.locator('.avio-native-inspector').getByRole('tab', { name: 'Layout' })).toHaveAttribute('aria-selected', 'true');
  const savedWidth = page.locator('.avio-native-inspector').getByRole('textbox', { name: 'Width', exact: true });
  await expect(savedWidth).toHaveValue(/%$/);
});

test('resizes grid tracks directly on the canvas and through keyboard controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Grid/ }).click();

  const grid = page.locator('.avio-native-canvas-scroll .avio-native-grid').last();
  const handles = grid.locator('.avio-native-grid-resize');
  await expect(handles).toHaveCount(2);
  const handle = handles.first();
  await expect(handle).toHaveAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight');
  await expect(handle).toHaveCSS('opacity', '1');
  const before = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  await handle.scrollIntoViewIfNeeded();
  const bounds = await handle.boundingBox();
  expect(bounds).not.toBeNull();

  await page.mouse.move((bounds?.x ?? 0) + (bounds?.width ?? 14) / 2, (bounds?.y ?? 0) + (bounds?.height ?? 48) / 2);
  await page.mouse.down();
  await page.mouse.move((bounds?.x ?? 0) + (bounds?.width ?? 14) / 2 + 44, (bounds?.y ?? 0) + (bounds?.height ?? 48) / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).not.toBe(before);

  await handle.focus();
  const beforeKeyboard = await grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns)).not.toBe(beforeKeyboard);

  await page.getByRole('tab', { name: 'Layout' }).click();
  await expect(page.getByRole('textbox', { name: 'Custom grid tracks' })).not.toHaveValue('');
});

test('provides visual text alignment, edge spacing and reusable responsive style presets', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();

  const alignment = page.getByRole('group', { name: 'Text alignment' });
  await alignment.getByRole('button', { name: 'Right' }).click();
  const firstHeading = page.locator('.avio-native-canvas-scroll h2').last();
  await expect(firstHeading).toHaveCSS('text-align', 'right');

  await page.getByLabel('Use site colour').nth(1).selectOption('secondary');
  await expect(firstHeading).toHaveCSS('color', 'rgb(230, 90, 37)');
  await page.getByRole('textbox', { name: 'Padding top' }).fill('24px');
  await expect(firstHeading).toHaveCSS('padding-top', '24px');
  await page.getByLabel('Padding top site spacing token').selectOption('section');
  await expect(firstHeading).toHaveCSS('padding-top', '72px');
  await page.getByRole('textbox', { name: 'Margin left' }).fill('auto');
  await expect.poll(() => firstHeading.evaluate((element) => (element as HTMLElement).style.marginLeft)).toBe('auto');

  await page.getByRole('textbox', { name: 'Preset name' }).fill('Hero heading');
  await page.getByRole('button', { name: 'Save as reusable preset' }).click();
  const preset = page.getByRole('button', { name: 'Hero heading', exact: true });
  await expect(preset).toBeVisible();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();
  await page.getByRole('button', { name: 'Hero heading', exact: true }).click();

  const secondHeading = page.locator('.avio-native-canvas-scroll h2').last();
  await expect(secondHeading).toHaveCSS('text-align', 'right');
  await expect(secondHeading).toHaveCSS('padding-top', '72px');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const manifestSave = requests.find((item) => item.method === 'PUT' && item.path.includes('/website-builder/sites/'));
  expect(JSON.stringify(manifestSave?.body ?? {})).toContain('Hero heading');
});

test('positions selected elements with one-click horizontal placement controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups').getByRole('button', { name: /^Heading\s*＋?$/ }).click();

  const heading = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').last();
  await page.getByRole('tab', { name: 'Layout' }).click();
  const placement = page.getByRole('group', { name: 'Horizontal placement' });
  await placement.getByRole('button', { name: 'Centre' }).click();
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginLeft)).toBe('auto');
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginRight)).toBe('auto');

  await placement.getByRole('button', { name: 'Right' }).click();
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginLeft)).toBe('auto');
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginRight)).toBe('0px');

  await placement.getByRole('button', { name: 'Left' }).click();
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginLeft)).toBe('0px');
  await expect.poll(() => heading.evaluate((element) => (element as HTMLElement).style.marginRight)).toBe('auto');
});

test('native inspector exposes editable properties for layout and content components', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  const openAdd = async () => {
    await openStudioTool(page, 'Content blocks');
    await expect(page.locator('.avio-native-add-groups')).toBeVisible();
  };
  const addBlock = async (name: string) => {
    await openAdd();
    await page.locator('.avio-native-add-groups').getByRole('button', { name: new RegExp('^' + name + '\\s*＋?$') }).click();
  };

  await addBlock('Section');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Section background', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Section background color picker')).toBeVisible();
  await page.getByRole('button', { name: 'Select Section background #2563EB' }).click();
  await expect(page.getByLabel('Section background', { exact: true })).toHaveValue('#2563EB');
  await page.getByLabel('Section background', { exact: true }).fill('#f7f8fa');
  await expect(page.getByLabel('Section background color picker')).toHaveValue('#f7f8fa');
  await page.getByRole('tab', { name: 'Layout' }).click();
  const sectionWidth = page.getByRole('textbox', { name: 'Content width' });
  const sectionWidthSlider = page.getByRole('slider', { name: 'Content width slider' });
  await setRangeValue(sectionWidthSlider, '1120');
  await expect(sectionWidth).toHaveValue('1120px');
  await sectionWidth.fill('90%');
  await expect(sectionWidthSlider).toHaveValue('0');

  await addBlock('Container');
  await page.getByRole('tab', { name: 'Layout' }).click();
  await expect(page.getByRole('textbox', { name: 'Maximum content width', exact: true })).toBeVisible();
  const containerWidth = page.getByRole('textbox', { name: 'Maximum content width' });
  const containerWidthSlider = page.getByRole('slider', { name: 'Maximum content width slider' });
  await setRangeValue(containerWidthSlider, '1080');
  await expect(containerWidth).toHaveValue('1080px');
  await containerWidth.fill('72rem');

  await addBlock('Spacer');
  await page.getByRole('tab', { name: 'Layout' }).click();
  const spacerSize = page.getByRole('spinbutton', { name: 'Spacer size (px)' });
  const spacerSlider = page.getByRole('slider', { name: 'Spacer size (px) slider' });
  await expect(spacerSize).toHaveValue('32');
  await setRangeValue(spacerSlider, '48');
  await expect(spacerSize).toHaveValue('48');
  await spacerSize.fill('64');
  await expect(spacerSlider).toHaveValue('64');

  await addBlock('Divider');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Divider colour', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Divider colour color picker')).toBeVisible();
  await page.getByLabel('Divider colour', { exact: true }).fill('#334455');
  await expect(page.getByLabel('Divider colour color picker')).toHaveValue('#334455');
  const dividerThickness = page.getByRole('spinbutton', { name: 'Divider thickness (px)' });
  const dividerThicknessSlider = page.getByRole('slider', { name: 'Divider thickness (px) slider' });
  await expect(dividerThickness).toHaveValue('1');
  await setRangeValue(dividerThicknessSlider, '3');
  await expect(dividerThickness).toHaveValue('3');

  await addBlock('Progress bar');
  await expect(page.getByRole('tab', { name: 'Content' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Progress value (%)')).toHaveValue('75');
  await page.getByLabel('Progress label').fill('Project completion');
  await page.getByLabel('Progress value (%)').fill('60');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Progress colour color picker')).toBeVisible();
  await page.getByLabel('Progress colour', { exact: true }).fill('#123456');
  await expect(page.getByLabel('Progress colour color picker')).toHaveValue('#123456');
  const progressThickness = page.getByRole('spinbutton', { name: 'Progress thickness (px)' });
  const progressThicknessSlider = page.getByRole('slider', { name: 'Progress thickness (px) slider' });
  await setRangeValue(progressThicknessSlider, '12');
  await expect(progressThickness).toHaveValue('12');

  await addBlock('Video');
  await expect(page.getByLabel('YouTube or Vimeo embed URL')).toHaveValue('');
  await page.getByLabel('YouTube or Vimeo embed URL').fill('https://www.youtube.com/embed/dQw4w9WgXcQ');

  await addBlock('Map');
  await expect(page.getByLabel('Google Maps embed URL')).toHaveValue('');
  await page.getByLabel('Google Maps embed URL').fill('https://www.google.com/maps?q=Johannesburg&output=embed');
});

test('builder stays focused on editing and keeps theme switching available', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('A better space for your business.');
  await expect(page.getByLabel('Select website')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /New website/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Website enquiries/i })).toHaveCount(0);

  const switchToLight = page.getByRole('button', { name: 'Switch to light mode' });
  await expect(switchToLight).toBeVisible();
  await switchToLight.click();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('light'))).toBeTruthy();
  await expect.poll(() => page.locator('.avio-native-editor').evaluate((element) => getComputedStyle(element).colorScheme)).toBe('light');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('avio_theme'))).toBe('light');

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBeTruthy();
  await expect.poll(() => page.locator('.avio-native-editor').evaluate((element) => getComputedStyle(element).colorScheme)).toBe('dark');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('avio_theme'))).toBe('dark');
});

test('guides an empty page with editable page layouts and draggable section templates', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await openStudioTool(page, 'Start & templates');
  await expect(page.getByRole('region', { name: 'Complete page layouts' })).toBeVisible();
  await page.getByLabel('Search templates').fill('Landing page');
  await expect(page.locator('.avio-native-page-layout-card')).toHaveCount(1);
  await page.getByLabel('Search templates').clear();
  await page.getByLabel('New page name').fill('Landing');
  await page.getByRole('button', { name: 'Create page' }).click();
  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await openStudioTool(page, 'Pages');
  await expect(page.locator('.avio-native-page-list')).toContainText('Landing');
  await openStudioTool(page, 'Start & templates');

  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.locator('.avio-native-page-layout-card')).toHaveCount(4);
  await expect(page.locator('.avio-native-page-layout-card .avio-native-template-live-preview .avio-native-page-root')).toHaveCount(4);
  await expect(page.locator('.avio-native-page-layout-card').first()).toContainText('A better way to move your business forward.');

  await page.getByRole('button', { name: 'Import full page' }).first().click();
  await expect(page.locator('.avio-native-section')).toHaveCount(5);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  const sectionTemplate = page.locator('.avio-native-template-card').first();
  await expect(sectionTemplate).toHaveAttribute('draggable', 'true');
  await expect(sectionTemplate.locator('.avio-native-template-live-preview .avio-native-page-root')).toBeVisible();
  await expect(sectionTemplate).toContainText('Make a strong first impression.');
  await sectionTemplate.getByRole('button', { name: 'Add section' }).click();
  await expect(page.locator('.avio-native-section')).toHaveCount(6);
});

test('adds a content block by dragging it from Blocks onto a compatible canvas section', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await openStudioTool(page, 'Layers');
  const initialLayerCount = await page.locator('.avio-native-layer-row').count();

  await openStudioTool(page, 'Content blocks');
  const headingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  await expect(headingBlock).toHaveAttribute('draggable', 'true');
  await headingBlock.dragTo(page.locator('.avio-native-section').first());

  await openStudioTool(page, 'Layers');
  await expect(page.locator('.avio-native-layer-row')).toHaveCount(initialLayerCount + 1);
});

test('allows section insertion at both page-root canvas edges', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');

  const root = page.locator('.avio-native-canvas-scroll .avio-native-page-root');
  const rootBox = await root.boundingBox();
  expect(rootBox).not.toBeNull();
  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  const initialCount = await sections.count();
  const sectionBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Section/ }).first();

  await sectionBlock.dragTo(root, {
    targetPosition: { x: Math.max(4, Math.floor((rootBox?.width ?? 20) / 2)), y: 2 },
  });
  await expect(sections).toHaveCount(initialCount + 1);

  const updatedRootBox = await root.boundingBox();
  await sectionBlock.dragTo(root, {
    targetPosition: { x: Math.max(4, Math.floor((updatedRootBox?.width ?? 20) / 2)), y: Math.max(2, (updatedRootBox?.height ?? 20) - 2) },
  });
  await expect(sections).toHaveCount(initialCount + 2);
});

test('canvas drag only previews compatible insertion positions', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await page.locator('.avio-native-canvas-scroll .avio-native-section').first().click();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Row/ }).click();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Column/ }).click();

  const column = page.locator('.avio-native-canvas-scroll .avio-native-column').last();
  const box = await column.boundingBox();
  expect(box).not.toBeNull();
  const headingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  const initialHeadingCount = await page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').count();

  await headingBlock.dragTo(column, {
    targetPosition: { x: 2, y: Math.max(4, Math.floor((box?.height ?? 20) / 2)) },
  });
  await expect(page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]')).toHaveCount(initialHeadingCount);

  await headingBlock.dragTo(column);
  await expect(page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]')).toHaveCount(initialHeadingCount + 1);
});

test('reorders sections by dragging them in the collapsible Layers navigator', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Section' }).click();
  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const before = await sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')));

  await openStudioTool(page, 'Layers');
  const sourceLayer = page.getByRole('button', { name: 'Select layer Hero Section' });
  const targetLayer = page.getByRole('button', { name: 'Select layer Section' });
  await expect(sourceLayer).toBeVisible();
  await expect(targetLayer).toBeVisible();
  const targetBox = await targetLayer.boundingBox();
  expect(targetBox).not.toBeNull();
  await sourceLayer.dragTo(targetLayer, {
    targetPosition: { x: Math.max(4, Math.floor((targetBox?.width ?? 20) / 2)), y: Math.max(4, Math.floor((targetBox?.height ?? 20) - 2)) },
  });

  await expect.poll(async () => sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')))).toEqual([...before].reverse());
  await expect(sourceLayer).toHaveAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
  await sourceLayer.click();
  await sourceLayer.press('Alt+ArrowUp');
  await expect.poll(async () => sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')))).toEqual(before);
});

test('copies and pastes responsive styles between selected elements', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByRole('textbox', { name: 'Font size' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Font size' }).fill('42px');
  await page.getByRole('button', { name: 'Copy styles' }).click();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('button', { name: 'Paste styles' }).click();
  const headings = page.locator('.avio-native-canvas-scroll h2');
  await expect(headings.last()).toHaveCSS('font-size', '42px');
});

test('saves reusable sections and independent blocks across pages and exposes the complete global design token set', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Layers');
  const sectionLayer = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await expect(sectionLayer).toBeVisible();
  await sectionLayer.locator('.avio-native-layer').click();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  await page.getByRole('textbox', { name: 'Saved section name' }).fill('Reusable hero');
  await page.getByRole('button', { name: 'Save selected section' }).click();
  await expect(page.locator('.avio-native-saved-section-card').filter({ hasText: 'Reusable hero' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');

  await openStudioTool(page, 'Pages');
  await page.getByRole('button', { name: 'Open page About' }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  const savedCard = page.locator('.avio-native-saved-section-card').filter({ hasText: 'Reusable hero' });
  await expect(savedCard).toBeVisible();
  const beforePreview = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await savedCard.getByRole('button', { name: 'Preview' }).click();
  const savedPreview = page.getByRole('dialog', { name: 'Reusable hero' });
  await expect(savedPreview).toBeVisible();
  const savedPreviewViewport = savedPreview.locator('.avio-native-template-live-preview__viewport');
  await savedPreview.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(savedPreviewViewport).toHaveAttribute('style', /width: 390px/);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(beforePreview);
  await savedPreview.getByRole('button', { name: 'Keep browsing' }).click();
  await expect(savedPreview).toHaveCount(0);
  const before = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await savedCard.getByRole('button', { name: 'Add section' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(before + 1);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await page.getByLabel('Block name').fill('Reusable hero component');
  await page.getByRole('button', { name: 'Save as block' }).click();
  const componentCard = page.locator('.avio-native-saved-component-card').filter({ hasText: 'Reusable hero component' });
  await expect(componentCard).toBeVisible();
  const sectionsBeforeComponentPreview = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await componentCard.getByRole('button', { name: 'Preview' }).click();
  const componentPreview = page.getByRole('dialog', { name: 'Reusable hero component' });
  await expect(componentPreview).toBeVisible();
  await expect(componentPreview).toContainText(/fresh editable copy/i);
  await expect(componentCard).toContainText(/independent copy/i);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionsBeforeComponentPreview);
  await componentPreview.getByRole('button', { name: 'Keep browsing' }).click();
  await componentCard.getByRole('button', { name: 'Insert copy' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionsBeforeComponentPreview + 1);

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('textbox', { name: 'Card radius' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Card shadow' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Narrow content width' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Wide content width' })).toBeVisible();
});


test('updates a saved reusable component from a selected element without changing existing copies', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Layers');
  const sourceSection = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await expect(sourceSection).toBeVisible();
  await sourceSection.locator('.avio-native-layer').click();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await page.getByLabel('Block name').fill('Reusable component to update');
  await page.getByRole('button', { name: 'Save as block' }).click();
  const componentCard = page.locator('.avio-native-saved-component-card').filter({ hasText: 'Reusable component to update' });
  await expect(componentCard).toBeVisible();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();
  const sourceHeading = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').last();
  await expect(sourceHeading).toBeVisible();
  await sourceHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const inlineEditor = page.locator('.avio-native-inline-editor');
  await inlineEditor.fill('Library snapshot heading');
  await inlineEditor.press('Enter');
  await expect(page.getByRole('heading', { name: 'Library snapshot heading', exact: true })).toBeVisible();

  await openStudioTool(page, 'Layers');
  const updatedSection = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await updatedSection.locator('.avio-native-layer').click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();

  page.once('dialog', (dialog) => dialog.accept());
  await componentCard.getByRole('button', { name: 'Update from selected', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');

  await sourceHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  await inlineEditor.fill('Live copy diverged');
  await inlineEditor.press('Enter');
  await expect(page.getByRole('heading', { name: 'Live copy diverged', exact: true })).toBeVisible();

  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Page', exact: true }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await componentCard.getByRole('button', { name: 'Insert copy', exact: true }).click();

  const canvasHeadings = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]');
  await expect(canvasHeadings.filter({ hasText: 'Library snapshot heading' })).toHaveCount(1);
  await expect(canvasHeadings.filter({ hasText: 'Live copy diverged' })).toHaveCount(1);
});

test('native AVIO workspace manages pages, global parts, design tokens and media library', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await openStudioTool(page, 'Pages');
  await page.getByRole('button', { name: /New page/ }).click();
  await page.getByLabel('New page name').fill('About');
  await page.getByRole('button', { name: 'Create page' }).click();
  // New blank pages open the guided Start panel; reopen Pages to manage the list.
  await openStudioTool(page, 'Pages');
  await expect(page.locator('.avio-native-page-list')).toContainText('About');

  const homeRow = page.locator('.avio-native-page-row').filter({ hasText: 'Home' });
  await homeRow.locator('button').first().click();
  await openStudioTool(page, 'Pages');
  const aboutRow = page.locator('.avio-native-page-row').filter({ hasText: 'About' });
  await aboutRow.locator('button').first().click();
  await openStudioTool(page, 'Pages');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete page About' }).click();
  await expect(page.locator('.avio-native-page-list')).not.toContainText('About');

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Header & footer' }).click();
  await page.getByRole('button', { name: 'Headers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide header');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await expect(page.getByRole('button', { name: 'Done editing header' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Element hierarchy' })).toContainText('Global header');
  await expect(page.locator('.avio-native-inspector.is-open')).toBeVisible();
  await openStudioTool(page, 'Content blocks');
  await expect(page.locator('.avio-native-add-groups')).toContainText('Navigation link');
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: '＋ Add section or layout' }).click();
  await expect(page.getByRole('dialog', { name: 'Add a section' })).toBeVisible();
  await page.locator('.avio-native-section-template-grid button').first().click();
  const headerSection = page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section').last();
  await expect(headerSection).toHaveCount(1);
  await headerSection.click({ position: { x: 2, y: 2 } });
  await headerSection.hover({ position: { x: 4, y: 4 } });
  const headerSpacingHandle = headerSection.locator('.avio-native-section-spacing-handle--top');
  await expect(headerSpacingHandle).toBeVisible();
  const headerSpacingBefore = await headerSection.evaluate((element) => getComputedStyle(element).paddingTop);
  await headerSpacingHandle.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => headerSection.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(headerSpacingBefore);
  await expect(page.locator('.avio-native-inspector')).toContainText('Section');
  await page.locator('.avio-native-inspector').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section')).toHaveCount(1);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation__brand')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section')).toHaveCount(2);
  await headerSection.locator('.avio-native-layout-insert').click();
  await page.locator('.avio-native-layout-preset-grid button').filter({ hasText: 'Two equal columns' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-row')).toHaveCount(2);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-column')).toHaveCount(5);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link')).toHaveCount(4);
  await page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first().click();
  await expect(page.getByLabel('Link label')).toHaveValue('Home');
  await page.getByLabel('Link label').fill('Start');
  await page.getByLabel('Destination').fill('/start');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first()).toHaveText('Start');
  await page.getByRole('button', { name: 'Done editing header' }).click();
  await expect(page.getByRole('button', { name: 'Done editing header' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Element hierarchy' })).toBeVisible();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section-spacing-handle')).toHaveCount(0);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first()).toHaveAttribute('href', '/start');

  // Global site parts use the same nested layout tree and insertion commands as pages.
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  const sectionsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Section' }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-section').count()).toBe(sectionsBeforePageInsert + 1);
  const rowsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-row').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Row ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-row').count()).toBe(rowsBeforePageInsert + 1);
  const columnsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-column').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Column ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-column').count()).toBe(columnsBeforePageInsert + 1);
  await openStudioTool(page, 'Content blocks');
  const globalHeadingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  await globalHeadingBlock.dragTo(page.locator('.avio-native-column').last());
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('Your heading');
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  const insertedGlobalHeading = page.getByRole('heading', { name: 'Your heading', exact: true });
  await insertedGlobalHeading.scrollIntoViewIfNeeded();
  await insertedGlobalHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const globalHeadingEditor = page.locator('.avio-native-inline-editor');
  await expect(globalHeadingEditor).toBeVisible();
  await globalHeadingEditor.fill('AVIO Global Header');
  await globalHeadingEditor.press('Enter');
  await page.getByRole('button', { name: 'Done editing header' }).click();
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('href', '/start');
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('AVIO Global Header');
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).not.toHaveValue('');
  await page.getByLabel('Global header name').fill('AVIO Main Header');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await page.getByRole('button', { name: 'Header', exact: true }).click();
  await expect(page.getByLabel('Global header name')).toHaveValue('AVIO Main Header');
  await page.getByRole('button', { name: 'Replace template' }).click();
  page.once('dialog', (dialog) => { void dialog.dismiss(); });
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).toHaveValue('AVIO Main Header');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Header & footer' }).click();
  await page.getByRole('button', { name: 'Footers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await page.locator('.avio-native-canvas-scroll .avio-native-footer').hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit element' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link')).toHaveCount(3);
  await page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link').first().click();
  await expect(page.getByLabel('Link label')).toHaveValue('Privacy');
  await page.getByLabel('Link label').fill('Privacy policy');
  await page.getByLabel('Destination').fill('/privacy-policy');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link').first()).toHaveText('Privacy policy');
  const footerSectionsBefore = await page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Section ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').count()).toBe(footerSectionsBefore + 1);
  const footerSection = page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').last();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await footerSection.hover();
  const footerSpacingHandle = footerSection.locator('.avio-native-section-spacing-handle--bottom');
  await expect(footerSpacingHandle).toBeVisible();
  const footerSpacingBefore = await footerSection.evaluate((element) => getComputedStyle(element).paddingBottom);
  await footerSpacingHandle.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => footerSection.evaluate((element) => getComputedStyle(element).paddingBottom)).not.toBe(footerSpacingBefore);
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Row ＋', exact: true }).click();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Column ＋', exact: true }).click();
  const footerHeading = page.locator('.avio-native-canvas-scroll .avio-native-footer [data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' }).last();
  const footerColumn = page.locator('.avio-native-canvas-scroll .avio-native-column').last();
  await expect(footerHeading).not.toHaveAttribute('draggable', 'true');
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Heading', exact: true }).last().click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  const footerDragHandle = page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Drag element' });
  await expect(footerDragHandle).toHaveAttribute('draggable', 'true');
  await footerDragHandle.scrollIntoViewIfNeeded();
  await footerColumn.scrollIntoViewIfNeeded();
  const footerDragStart = await footerDragHandle.boundingBox();
  const footerDropTarget = await footerColumn.boundingBox();
  expect(footerDragStart).not.toBeNull();
  expect(footerDropTarget).not.toBeNull();
  await page.mouse.move(footerDragStart!.x + footerDragStart!.width / 2, footerDragStart!.y + footerDragStart!.height / 2);
  await page.mouse.down();
  await page.mouse.move(footerDropTarget!.x + footerDropTarget!.width / 2, footerDropTarget!.y + footerDropTarget!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(1);

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Contact form' }).click();
  const footerContactForm = page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-contact-form');
  await expect(footerContactForm.locator('form')).toHaveCount(0);
  await expect(footerContactForm.getByRole('group', { name: 'Contact form preview' })).toBeVisible();
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Footer brand name', exact: true }).click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.locator('.avio-native-inspector').getByRole('tab', { name: 'Content' }).click();
  await page.getByLabel('Heading text').fill('AVIO Global Footer');
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Global footer', exact: true }).click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.locator('.avio-native-inspector').getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Background color picker')).toBeVisible();
  await page.locator('.avio-native-inspector').getByLabel('Text colour', { exact: true }).last().fill('#334455');
  await expect(page.locator('.avio-native-inspector').getByLabel('Text colour color picker').last()).toHaveValue('#334455');
  await page.getByRole('button', { name: 'Done editing footer' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer a').filter({ hasText: 'Privacy policy' })).toHaveAttribute('href', '/privacy-policy');
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('AVIO Global Footer');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');

  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  const footerGlobalName = page.getByLabel('Global footer name');
  await footerGlobalName.fill('AVIO Global Footer');
  await footerGlobalName.press('Tab');
  await expect(footerGlobalName).toHaveValue('AVIO Global Footer');
  page.once('dialog', (dialog) => { void dialog.dismiss(); });
  await page.getByRole('button', { name: 'Remove site-wide footer' }).click();
  await expect(page.getByLabel('Global footer name')).toHaveValue('AVIO Global Footer');
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await page.getByRole('button', { name: 'Remove site-wide footer' }).click();
  await expect(page.getByText('No global footer yet')).toBeVisible();
  await page.getByRole('button', { name: '＋ Start from scratch' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide footer');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');
  await page.getByRole('button', { name: 'Done editing footer' }).click();

  await openStudioTool(page, 'Media library');
  await expect(page.locator('.avio-native-coming-soon')).toContainText('No images yet');

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('heading', { name: 'Brand colours', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Typography', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Preview website' }).click();
  const footerPreviewForm = page.getByRole('group', { name: 'Contact form preview' }).last();
  await expect(footerPreviewForm.locator('form')).toHaveCount(0);
  await expect(footerPreviewForm).toBeVisible();
  await expect(footerPreviewForm.getByRole('note')).toContainText('disabled in draft preview');
});

test('builds a complete multi-page native website from a starter pack', async ({ page }) => {
  const { requests, getSite, getPages } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Full website' }).click();
  await expect(page.getByText('Start with a complete website')).toBeVisible();
  const starterCard = page.locator('.avio-native-site-starter-card').first();
  const starterPageCount = Number((await starterCard.locator('.avio-native-template-card__copy small').textContent())?.match(/(\d+) pages/)?.[1] ?? 0);
  await expect(starterCard.locator('.avio-native-template-live-preview .avio-native-page-root')).toHaveCount(starterPageCount);
  await expect(page.locator('.avio-native-site-starter-card').first()).toContainText('A better way to move your business forward.');
  const buildSiteButton = page.getByRole('button', { name: 'Build website' }).first();
  const disabledReason = await buildSiteButton.getAttribute('title');
  expect(disabledReason, 'Site starter action is disabled: ' + (disabledReason || 'no reason supplied')).toBeFalsy();
  await expect(buildSiteButton).toBeEnabled();
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await buildSiteButton.click({ timeout: 5_000 });

  await expect.poll(() => getPages().length).toBe(6);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/sites/' + ids.site + '/pages').length).toBe(4);
  await expect.poll(() => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest').length).toBe(1);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/sites/' + ids.site + '/pages/reorder').length).toBe(1);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/pages/' + ids.contact + '/homepage').length).toBe(1);

  const createdPages = getPages().slice(0, 4);
  expect(createdPages.map((item) => item.title)).toEqual(['Home', 'About', 'Services', 'Contact']);
  expect(getPages().filter((item) => item.is_homepage).map((item) => item.id)).toEqual([ids.contact]);
  expect(createdPages.every((item) => item.draft_data && typeof item.draft_data === 'object' && 'schemaVersion' in item.draft_data)).toBeTruthy();
  expect(getSite().manifest.globalParts.header?.enabled).toBe(true);
  expect(getSite().manifest.globalParts.footer?.enabled).toBe(true);
});

test('section spacing handles support direct pointer and keyboard adjustments', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.hover();
  const topHandle = page.getByRole('slider', { name: 'Section top spacing' }).first();
  await expect(topHandle).toBeVisible();
  const beforeDrag = await section.evaluate((element) => getComputedStyle(element).paddingTop);
  await expect.poll(() => topHandle.getAttribute('aria-valuenow')).toBe(String(Number.parseFloat(beforeDrag)));
  const bounds = await topHandle.boundingBox();
  if (!bounds) throw new Error('Top spacing handle is missing its canvas position.');
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 - 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(beforeDrag);
  const afterDrag = await section.evaluate((element) => getComputedStyle(element).paddingTop);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(beforeDrag);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(afterDrag);
  await topHandle.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(afterDrag);
  const bottomHandle = page.getByRole('slider', { name: 'Section bottom spacing' }).first();
  await bottomHandle.focus();
  const beforeBottom = await section.evaluate((element) => getComputedStyle(element).paddingBottom);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingBottom)).not.toBe(beforeBottom);
  const afterArrow = Number.parseFloat(await section.evaluate((element) => getComputedStyle(element).paddingBottom));
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(afterArrow + 16);
  await page.keyboard.press('PageUp');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(afterArrow + 48);
  await page.keyboard.press('Home');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(0);
  await page.keyboard.press('End');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(480);
  await expect(bottomHandle).toHaveAttribute('aria-valuemax', '480');
  await expect(bottomHandle).toHaveAttribute('aria-valuetext', '480 pixels');
});

test('section spacing saves and reloads the selected responsive breakpoint', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  let section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  const sectionId = await section.getAttribute('data-avio-node-id');
  if (!sectionId) throw new Error('The section node ID is missing.');

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const initial = Number.parseFloat(await section.evaluate((element) => getComputedStyle(element).paddingTop));
  const topHandle = page.getByRole('slider', { name: 'Section top spacing' }).first();
  await expect(topHandle).toHaveAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Shift+ArrowUp Shift+ArrowDown PageUp PageDown Home End');
  await topHandle.focus();
  await page.keyboard.press('ArrowUp');
  const expected = initial + 4;
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingTop))).toBe(expected);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const pageSaves = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home);
  const saved = pageSaves[pageSaves.length - 1];
  expect(saved?.body?.data?.nodes?.[sectionId]?.styles?.mobile?.paddingTop).toBe(expected + 'px');

  await page.reload();
  section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(expected + 'px');
});

test('simple mode guides first-time editing and keeps advanced tools tucked away', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toBeVisible();
  await expect(quickStart.getByText('Build your page one step at a time')).toBeVisible();

  await page.getByRole('button', { name: '2. Add content' }).click();
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await page.getByRole('button', { name: 'Business' }).click();
  await expect(page.getByRole('button', { name: /Contact form/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Heading/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'More' }).click();
  const toolsMenu = page.getByRole('menu', { name: 'Website tools' });
  await expect(toolsMenu.getByRole('menuitem', { name: 'Accessibility' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toolsMenu).toHaveCount(0);

  await page.getByRole('button', { name: 'More' }).click();
  await expect(toolsMenu).toBeVisible();
  await page.getByRole('button', { name: 'Simple' }).click();
  await expect(toolsMenu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(toolsMenu.getByRole('menuitem', { name: 'Layers' })).toBeVisible();
  await toolsMenu.getByRole('menuitem', { name: 'Layers' }).click();
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);
});

test('design assistant applies balanced spacing as one undoable edit', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await openStudioTool(page, 'Design assistant');
  const action = page.getByRole('button', { name: 'Apply to selected area' });
  await expect(action).toBeVisible();
  await action.click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
});


test('responsive visibility and image focal-point controls save per breakpoint', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Media' }).click();
  await page.locator('.avio-native-add-groups').getByRole('button', { name: /^Image\s*＋?$/ }).click();

  await page.getByLabel('Image URL').fill('https://example.com/avio-test-image.jpg');
  await page.getByLabel('Alternative text').fill('A modern workspace with natural light');
  await page.getByLabel('Caption').fill('A workspace designed for focus');
  await page.getByLabel('Image link', { exact: true }).fill('https://example.com/workspaces');
  await page.getByLabel('Open image link').selectOption('_blank');
  const image = page.locator('.avio-native-canvas-scroll .avio-native-image').last();
  const imageNode = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Image"]').last();
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('alt', 'A modern workspace with natural light');
  await expect(page.locator('.avio-native-image-figure figcaption')).toHaveText('A workspace designed for focus');
  await expect(image.locator('xpath=..')).toHaveAttribute('target', '_blank');
  await expect(image.locator('xpath=..')).toHaveAttribute('rel', 'noopener noreferrer');
  await image.click();
  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar).toBeVisible();
  await expect(toolbar).toHaveAttribute('aria-label', 'Image controls');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByRole('group', { name: 'Image fit' })).toBeVisible();
  await page.getByRole('group', { name: 'Focal point' }).getByRole('button', { name: 'Top right' }).click();
  await expect(image).toHaveCSS('object-position', '100% 0%');

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Layout' }).click();
  await page.getByRole('group', { name: 'Visibility on this device' }).getByRole('button', { name: 'Hide' }).click();
  await expect.poll(() => imageNode.evaluate((element) => getComputedStyle(element).display)).toBe('none');
  await expect(toolbar).toBeHidden();
  await expect(page.getByRole('button', { name: 'mobile' }).locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'desktop' }).click();
  await expect(imageNode).toBeVisible();
  await imageNode.hover({ position: { x: 2, y: 2 } });
  await expect(toolbar).toBeVisible();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const saved = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).at(-1);
  const nodeId = await imageNode.getAttribute('data-avio-node-id');
  expect(nodeId).toBeTruthy();
  expect(saved?.body?.data?.nodes?.[nodeId!]?.styles?.mobile?.display).toBe('none');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.styles?.base?.objectPosition).toBe('right top');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.alt).toBe('A modern workspace with natural light');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.caption).toBe('A workspace designed for focus');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.target).toBe('_blank');
});

test('sections expose flex and responsive grid layout controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Layout' }).click();

  const layoutMode = page.getByRole('group', { name: 'Layout mode' });
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();
  await expect(section).toHaveCSS('display', 'grid');
  await layoutMode.getByRole('button', { name: 'Flex layout' }).click();
  await expect(section).toHaveCSS('display', 'flex');
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();

  const gridColumns = page.getByRole('group', { name: 'Grid columns' });
  await gridColumns.getByRole('button', { name: 'Three columns' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(3);

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await gridColumns.getByRole('button', { name: 'One column' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(1);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
});

test('row column layouts can be changed directly without losing their columns', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Three equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  await expect(row).toBeVisible();
  await expect(row.locator('.avio-native-column')).toHaveCount(3);

  await page.getByRole('tab', { name: 'Layout' }).click();
  const layoutMode = page.getByRole('group', { name: 'Layout mode' });
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();
  await expect(row).toHaveCSS('display', 'grid');
  const gridColumns = page.getByRole('group', { name: 'Grid columns' });
  await gridColumns.getByRole('button', { name: 'Two columns' }).click();
  await expect.poll(() => row.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2);
  await expect(row.locator('.avio-native-column')).toHaveCount(3);

  await layoutMode.getByRole('button', { name: 'Flex layout' }).click();
  await expect(row).toHaveCSS('display', 'flex');
  await expect(row.locator('.avio-native-column')).toHaveCount(3);
});


test('supports independent flex and grid item order on each device', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Two equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  const firstColumn = row.locator('.avio-native-column').first();
  await firstColumn.click();
  await page.getByRole('tab', { name: 'Layout' }).click();
  await page.getByRole('button', { name: 'mobile' }).click();

  const order = page.getByRole('spinbutton', { name: 'Order' });
  await order.fill('2');
  await expect(firstColumn).toHaveCSS('order', '2');
  await expect(page.getByRole('button', { name: 'mobile' }).locator('.avio-native-breakpoint-count')).toHaveText('1');

  await page.getByRole('button', { name: 'desktop' }).click();
  await expect(firstColumn).toHaveCSS('order', '0');
  await page.getByRole('button', { name: 'mobile' }).click();
  await expect(firstColumn).toHaveCSS('order', '2');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const saved = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).at(-1);
  const columnId = await firstColumn.getAttribute('data-avio-node-id');
  expect(columnId).toBeTruthy();
  expect(saved?.body?.data?.nodes?.[columnId!]?.styles?.mobile?.order).toBe('2');
  expect(saved?.body?.data?.nodes?.[columnId!]?.styles?.base?.order).toBeUndefined();
});

test('selected empty columns offer direct content insertion and a full block browser', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Two equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  const column = row.locator('.avio-native-column').first();
  await expect(column).toBeVisible();
  await column.click();
  await page.getByRole('tab', { name: 'Content' }).click();

  const columnActions = page.getByRole('region', { name: 'Add content to this column' });
  await expect(columnActions).toBeVisible();
  await columnActions.getByRole('button', { name: 'Add heading to this column' }).click();
  await expect(column.locator('[data-avio-inline-prop="text"]')).toContainText('Your heading');

  await column.click();
  await page.getByRole('tab', { name: 'Content' }).click();
  await columnActions.getByRole('button', { name: 'Browse all content blocks' }).click();
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await expect(page.getByLabel('Search blocks')).toBeVisible();
  const insertionContext = page.locator('.avio-native-add-context');
  await expect(insertionContext.locator('strong')).toContainText('Column');
  await expect(insertionContext.locator('small')).toContainText('New blocks go inside this element when supported');
});


test('element reorder controls disable impossible moves and allow valid sibling moves', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await page.getByRole('button', { name: 'Add section at top' }).click();
  await page.getByRole('button', { name: 'Blank section' }).click();

  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const firstId = await sections.nth(0).getAttribute('data-avio-node-id');
  const secondId = await sections.nth(1).getAttribute('data-avio-node-id');
  await sections.nth(0).click({ position: { x: 2, y: 2 } });

  const moveUp = page.getByRole('button', { name: 'Move selected element up' });
  const moveDown = page.getByRole('button', { name: 'Move selected element down' });
  await expect(moveUp).toBeDisabled();
  await expect(moveDown).toBeEnabled();

  await sections.nth(1).click({ position: { x: 2, y: 2 } });
  await expect(moveUp).toBeEnabled();
  await moveUp.click();
  await expect.poll(() => sections.first().getAttribute('data-avio-node-id')).toBe(secondId);
  await expect.poll(() => sections.nth(1).getAttribute('data-avio-node-id')).toBe(firstId);
  await expect(moveDown).toBeEnabled();
});

test('Add panel focuses on elements while Library owns reusable sections', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await expect(page.getByText('Current selection')).toBeVisible();
  await expect(page.getByText('Page content', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Layout' })).toBeVisible();
  await expect(page.locator('.avio-native-add-groups').getByRole('button', { name: /^Section/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ready-made sections' })).toHaveCount(0);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your saved sections' })).toBeVisible();
  await expect(page.locator('.avio-native-template-list .avio-native-template-card').first()).toBeVisible();
});

test('template preview switches desktop, tablet and mobile widths without inserting content', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await openStudioTool(page, 'Start & templates');

  await page.locator('.avio-native-start-mode-tabs').getByRole('button', { name: 'Page', exact: true }).click();
  const pageLayout = page.locator('.avio-native-page-layout-card').first();
  await expect(pageLayout).toBeVisible();
  const sectionCountBefore = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();

  await pageLayout.getByRole('button', { name: 'Preview' }).click();
  const dialog = page.locator('.avio-native-template-preview-dialog');
  await expect(dialog).toBeVisible();
  const viewport = dialog.locator('.avio-native-template-live-preview__viewport');
  await expect(viewport).toHaveAttribute('style', /width: 100%/);
  await expect(viewport.locator('.avio-native-renderer')).toHaveCSS('container-type', 'inline-size');
  await expect(viewport.locator('.avio-native-renderer')).toHaveCSS('container-type', 'inline-size');

  await dialog.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 390px/);
  await dialog.getByRole('button', { name: 'Tablet', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 768px/);
  await dialog.getByRole('button', { name: 'Desktop', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 100%/);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionCountBefore);

  await dialog.getByRole('button', { name: 'Keep browsing' }).click();
  await expect(dialog).toHaveCount(0);
});


test('curated icon library inserts editable icons with safe style controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Icons', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Icon library' })).toBeVisible();
  await page.getByRole('button', { name: 'Email', exact: true }).click();

  const iconSelect = page.getByLabel('Choose icon');
  await expect(iconSelect).toBeVisible();
  await expect(iconSelect).toHaveValue('mail');
  await iconSelect.selectOption('shield-check');
  await expect(iconSelect).toHaveValue('shield-check');
  await expect(page.getByLabel('Icon size (px)')).toBeVisible();
  await expect(page.getByLabel('Icon colour')).toBeVisible();
});


test('wireframe mode exposes page structure without changing the document', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const wireframeToggle = page.getByRole('button', { name: 'Wireframe' });
  const canvasRenderer = page.locator('.avio-native-main [data-avio-renderer]');
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'false');
  await wireframeToggle.click();
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(canvasRenderer).toHaveAttribute('data-avio-wireframe', 'true');
  await wireframeToggle.click();
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(canvasRenderer).not.toHaveAttribute('data-avio-wireframe', 'true');
});


test('element hierarchy breadcrumbs navigate back to parent elements', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Heading', exact: true }).click();

  const hierarchy = page.getByRole('navigation', { name: 'Element hierarchy' });
  await expect(hierarchy).toBeVisible();
  await expect(hierarchy.getByText('Heading', { exact: true })).toBeVisible();
  await hierarchy.getByRole('button', { name: 'Page', exact: true }).click();
  await expect(hierarchy.locator('[aria-current="page"]')).toHaveText('Page');
});

test('website switcher changes the active client website without mixing page content', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch website');
  await expect(switcher).toBeVisible();
  await expect(switcher.locator('option')).toHaveCount(2);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await expect(page.getByText('Second website content stays separate.', { exact: true })).toBeVisible();
  await expect(page.getByText('A better space for your business.', { exact: true })).toHaveCount(0);

  await switcher.selectOption(ids.site);
  await expect.poll(() => switcher.inputValue()).toBe(ids.site);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();
  await expect(page.getByText('Second website content stays separate.', { exact: true })).toHaveCount(0);
});

test('global site parts persist independently when switching between client websites', async ({ page }) => {
  const { requests, getSites } = await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch website');
  await expect(switcher.locator('option')).toHaveCount(2);

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Header', exact: true }).click();
  await page.getByRole('button', { name: '＋ Start from scratch' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide header');
  await page.getByLabel('Global header name').fill('Second Site Header');
  await page.getByLabel('Global header name').press('Tab');
  await expect.poll(() => getSites().find((item) => item.id === ids.secondSite)?.manifest?.globalParts?.header?.name).toBe('Second Site Header');
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.secondSite + '/manifest')).toBeTruthy();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toBeFalsy();

  await switcher.selectOption(ids.site);
  await expect.poll(() => switcher.inputValue()).toBe(ids.site);
  await openStudioTool(page, 'Site parts');
  await expect(page.locator('.avio-native-global-part-card').filter({ hasText: 'Second Site Header' })).toHaveCount(0);

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).toHaveValue('Second Site Header');
});

test('touch pointer dragging can reorder canvas sections without HTML drag-and-drop', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await page.locator('.avio-native-template-list').getByRole('button', { name: 'Add section', exact: true }).first().click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();

  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const sourceBox = await sections.nth(0).boundingBox();
  const targetBox = await sections.nth(1).boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(targetBox).not.toBeNull();
  if (!sourceBox || !targetBox) throw new Error('Expected two measurable sections');

  await page.touchscreen.tap(sourceBox.x + 4, sourceBox.y + 4);
  const dragHandle = page.getByRole('button', { name: 'Drag element' });
  await expect(dragHandle).toBeVisible();
  const handleBox = await dragHandle.boundingBox();
  expect(handleBox).not.toBeNull();
  if (!handleBox) throw new Error('Expected the selected section drag handle');

  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 1, x: handleBox.x + handleBox.width / 2, y: handleBox.y + handleBox.height / 2 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height - 4 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await expect(sections.nth(0).getByText('A better space for your business.', { exact: true })).toHaveCount(0);
  await expect(sections.nth(1).getByText('A better space for your business.', { exact: true })).toBeVisible();
  await context.close();
});

test('page switcher changes the active page without leaving the editor', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch page');
  await expect(switcher).toBeVisible();
  await expect(switcher.locator('option')).toHaveCount(2);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

  await switcher.selectOption(ids.about);
  await expect.poll(() => switcher.inputValue()).toBe(ids.about);
  await expect(page.getByText('About this test site', { exact: true })).toBeVisible();
  await expect(page.getByText('A better space for your business.', { exact: true })).toHaveCount(0);

  await switcher.selectOption(ids.home);
  await expect.poll(() => switcher.inputValue()).toBe(ids.home);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();
});

test('mobile toolbar keeps website context visible without horizontal overflow', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal/website/studio');

  await expect(page.getByLabel('Switch website')).toBeVisible();
  await expect(page.getByLabel('Switch page')).toBeHidden();
  const topbarOverflows = await page.locator('.avio-native-topbar').evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(topbarOverflows).toBe(false);
});

test('custom design variables are validated, saved and available in Inspector token pickers', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('heading', { name: 'Custom design variables' })).toBeVisible();
  await page.getByLabel('New variable name').fill('Brand highlight');
  await page.getByLabel('New variable value').fill('#e65a25');
  await page.getByRole('button', { name: 'Add variable' }).click();

  const savedColourToken = page.locator('.avio-native-custom-token-row').filter({ hasText: 'Brand highlight' });
  await expect(savedColourToken.getByRole('textbox').first()).toHaveValue('#e65a25');
  await page.getByText('A better space for your business.', { exact: true }).click();
  await page.getByRole('button', { name: 'Style', exact: true }).click();

  const colourTokens = page.getByLabel('Use site colour').first();
  await expect(colourTokens.locator('option').filter({ hasText: 'Brand highlight · #e65a25' })).toHaveCount(1);
});



test('resets all responsive overrides for the active device without changing inherited styles', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();

  const fontSize = page.getByRole('textbox', { name: 'Font size' });
  await page.getByRole('button', { name: 'tablet' }).click();
  await fontSize.fill('40px');
  await page.getByRole('button', { name: 'mobile' }).click();
  await fontSize.fill('24px');

  const mobileDevice = page.getByRole('button', { name: 'mobile' });
  await expect(page.getByText('1 custom override on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'Reset device overrides' }).click();

  await expect(fontSize).toHaveValue('40px');
  await expect(page.getByText('0 custom overrides on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(fontSize).toHaveValue('24px');
  await expect(page.getByText('1 custom override on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(fontSize).toHaveValue('40px');
  await expect(page.getByText('0 custom overrides on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveCount(0);
});


test('provides touch-friendly layer reorder controls that participate in undo history', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Layers');

  await expect(page.locator('.avio-native-layer-move[aria-label$=" up"]').first()).toBeDisabled();
  await expect(page.locator('.avio-native-layer-move[aria-label$=" down"]').last()).toBeDisabled();
  const moveUp = page.locator('.avio-native-layer-move[aria-label$=" up"]:not(:disabled)').first();
  await expect(moveUp).toBeVisible();
  await moveUp.click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Redo' }).click();
});


test('adds a validated custom brand colour token for use in the Inspector', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Site design');
  const tokenName = page.getByRole('textbox', { name: 'New colour token name' });
  await tokenName.fill('bad;token');
  await page.getByRole('button', { name: 'Add colour token' }).click();
  await expect(page.getByText(/token name starting with a letter/i)).toBeVisible();
  await tokenName.fill('highlight alt');
  await page.getByRole('button', { name: 'Add colour token' }).click();

  await expect(page.getByText('Highlight alt', { exact: true })).toBeVisible();
  await tokenName.fill('highlightAlt');
  await page.getByRole('button', { name: 'Add colour token' }).click();
  await expect(page.getByText(/colour token with that name already exists/i)).toBeVisible();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();
  const tokenSelect = page.locator('.avio-native-theme-token-control select').first();
  await expect(tokenSelect.locator('option[value="highlight-alt"]')).toHaveText(/Highlight alt/);

  await openStudioTool(page, 'Site design');
  await page.getByRole('textbox', { name: 'New typography token name' }).fill('display');
  await page.getByRole('button', { name: 'Add typography token' }).click();
  await page.getByRole('textbox', { name: 'New spacing token name' }).fill('compact');
  await page.getByRole('button', { name: 'Add spacing token' }).click();

  await page.getByLabel('New design token category').selectOption('radii');
  await page.getByLabel('New design token name').fill('card-soft');
  await page.getByLabel('New design token value').fill('18px');
  await page.getByRole('button', { name: 'Add custom token' }).click();
  await page.getByLabel('New design token category').selectOption('shadows');
  await page.getByLabel('New design token name').fill('card-lift');
  await page.getByLabel('New design token value').fill('0 8px 24px rgba(0,0,0,.12)');
  await page.getByRole('button', { name: 'Add custom token' }).click();

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('tab', { name: 'Style' }).click();
  const typographySelect = page.getByLabel('Use site typography');
  await expect(typographySelect.locator('option[value="display"]')).toHaveText(/Display/);
  await page.getByRole('tab', { name: 'Layout' }).click();
  const spacingSelect = page.getByLabel('Padding top site spacing token');
  await expect(spacingSelect.locator('option[value="compact"]')).toHaveText(/compact/);
  const radiusSelect = page.getByLabel('Use site corner radius');
  await expect(radiusSelect.locator('option[value="card-soft"]')).toHaveText(/Card soft/);
  const shadowSelect = page.getByLabel('Use site shadow');
  await expect(shadowSelect.locator('option[value="card-lift"]')).toHaveText(/Card lift/);
});


test('keeps the Layers workspace available in Simple mode', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.getByRole('button', { name: 'Simple', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await openStudioTool(page, 'Layers');
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
});


test('quick start guides new users to the Layers workspace without requiring drag and drop', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toContainText('Use Layers to move blocks without dragging.');
  await quickStart.getByRole('button', { name: '3. Arrange layers' }).click();
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
  await quickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);
});


test('keeps quick-start dismissal separate for each website', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);

  await page.goto('/portal/website/studio?siteId=' + ids.site);
  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toBeVisible();
  await expect(page.getByLabel('Switch website').locator('option').filter({ hasText: 'Studio Test Site' })).toHaveCount(1);
  await quickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  const secondSiteQuickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(secondSiteQuickStart).toBeVisible();
  await expect(page.getByLabel('Switch website').locator('option').filter({ hasText: 'Second Studio Site' })).toHaveCount(1);
  await secondSiteQuickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);
});

test('keeps saved page content isolated between two websites', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page, true, true);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  const secondHeading = page.getByRole('heading', { name: 'Second website content stays separate.', exact: true });
  await expect(secondHeading).toBeVisible();
  await secondHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const inlineEditor = page.locator('.avio-native-inline-editor');
  await inlineEditor.fill('Updated second website only');
  const saveRequest = page.waitForRequest((request) =>
    request.method() === 'PUT' && request.url().includes('/website-builder/pages/' + ids.secondHome)
  );
  await inlineEditor.press('Enter');
  await saveRequest;
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();

  await page.goto('/portal/website/studio?siteId=' + ids.site);
  await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();
  await expect(page.getByText('Updated second website only', { exact: true })).toHaveCount(0);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  await expect(page.getByRole('heading', { name: 'Updated second website only', exact: true })).toBeVisible();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.secondHome)).toBeTruthy();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toBeFalsy();
});

test('saves dirty page changes before exiting Website Studio', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();

  const saveRequest = page.waitForRequest((request) =>
    request.url().includes('/website-builder/pages/') && request.method() === 'PUT'
  );
  await page.getByRole('button', { name: 'Exit Website Studio' }).click();
  await saveRequest;
  await expect(page).not.toHaveURL(/native-lab/);
});


test('keeps Website Studio open when save-before-exit fails', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await page.route('**/website-builder/pages/**', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Simulated save failure' }) })
  );

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('button', { name: 'Exit Website Studio' }).click();

  await expect(page).toHaveURL(/native-lab/);
  await expect(page.locator('.avio-native-save-state')).toHaveText('Save failed');
});


test('labels the active website and page separately in the workspace header', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  const context = page.locator('.avio-native-context-label');
  await expect(context).toHaveAttribute('aria-label', /Website: .*; Page:/);
  await expect(page.getByLabel('Switch page')).toBeVisible();
  await expect(context).toContainText('SITE');
  await expect(context).toContainText('PAGE');
});


test('locked containers protect their descendants from move controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Layers');

  const heroLayer = page.getByRole('button', { name: 'Select layer Hero Section' }).first();
  await expect(heroLayer).toBeVisible();
  await page.getByRole('button', { name: 'Lock layer Hero Section', exact: true }).first().click();

  const headingLayer = page.getByRole('button', { name: 'Select layer Heading' }).first();
  await headingLayer.click();
  await expect(page.getByRole('button', { name: 'Move selected element up' })).toBeDisabled();
  await expect(page.getByLabel('Move selected element into a container')).toHaveCount(0);

  await page.getByRole('button', { name: 'Unlock layer Hero Section', exact: true }).first().click();
  await headingLayer.click();
  await expect(page.getByLabel('Move selected element into a container')).toBeVisible();
});

test('moves an element into a compatible container through the Inspector and supports undo', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();

  const moveInto = page.getByLabel('Move selected element into a container');
  await expect(moveInto).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Order' })).toHaveCount(0);
  const moveOptions = await moveInto.locator('option').allTextContents();
  expect(moveOptions.length).toBeGreaterThan(1);
  expect(new Set(moveOptions.slice(1)).size).toBe(moveOptions.length - 1);
  await moveInto.selectOption({ index: 1 });
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
});

test('workspace drawer dismisses when the canvas backdrop is clicked', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Pages');
  const drawer = page.locator('.avio-native-left-panel.is-open');
  const backdrop = page.locator('.avio-native-drawer-backdrop');

  await expect(drawer).toBeVisible();
  await expect(backdrop).toBeVisible();
  await backdrop.click({ position: { x: 600, y: 500 } });

  await expect(drawer).toHaveCount(0);
  await expect(backdrop).toHaveCount(0);
});


test('duplicates and deletes canvas elements with direct undo support', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();

  const headings = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]');
  const initialHeadingCount = await headings.count();
  await expect(headings).toHaveCount(initialHeadingCount + 1);
  const original = headings.filter({ hasText: 'Your heading' }).last();
  const originalId = await original.getAttribute('data-avio-node-id');
  await original.hover();

  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar.getByRole('button', { name: 'Duplicate element' })).toBeVisible();
  await toolbar.getByRole('button', { name: 'Duplicate element' }).click();

  await expect(headings).toHaveCount(initialHeadingCount + 2);
  const duplicatedId = await headings.last().getAttribute('data-avio-node-id');
  expect(duplicatedId).toBeTruthy();
  expect(duplicatedId).not.toBe(originalId);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(headings).toHaveCount(initialHeadingCount + 1);

  await original.hover();
  const deleteButton = page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Delete element' });
  await expect(deleteButton).toBeVisible();
  await deleteButton.click();
  await expect(headings).toHaveCount(initialHeadingCount);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(headings).toHaveCount(initialHeadingCount + 1);
});
) }).click();
  };

  await addBlock('Section');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Section background', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Section background color picker')).toBeVisible();
  await page.getByRole('button', { name: 'Select Section background #2563EB' }).click();
  await expect(page.getByLabel('Section background', { exact: true })).toHaveValue('#2563EB');
  await page.getByLabel('Section background', { exact: true }).fill('#f7f8fa');
  await expect(page.getByLabel('Section background color picker')).toHaveValue('#f7f8fa');
  await page.getByRole('tab', { name: 'Layout' }).click();
  const sectionWidth = page.getByRole('textbox', { name: 'Content width' });
  const sectionWidthSlider = page.getByRole('slider', { name: 'Content width slider' });
  await setRangeValue(sectionWidthSlider, '1120');
  await expect(sectionWidth).toHaveValue('1120px');
  await sectionWidth.fill('90%');
  await expect(sectionWidthSlider).toHaveValue('0');

  await addBlock('Container');
  await page.getByRole('tab', { name: 'Layout' }).click();
  await expect(page.getByRole('textbox', { name: 'Maximum content width', exact: true })).toBeVisible();
  const containerWidth = page.getByRole('textbox', { name: 'Maximum content width' });
  const containerWidthSlider = page.getByRole('slider', { name: 'Maximum content width slider' });
  await setRangeValue(containerWidthSlider, '1080');
  await expect(containerWidth).toHaveValue('1080px');
  await containerWidth.fill('72rem');

  await addBlock('Spacer');
  await page.getByRole('tab', { name: 'Layout' }).click();
  const spacerSize = page.getByRole('spinbutton', { name: 'Spacer size (px)' });
  const spacerSlider = page.getByRole('slider', { name: 'Spacer size (px) slider' });
  await expect(spacerSize).toHaveValue('32');
  await setRangeValue(spacerSlider, '48');
  await expect(spacerSize).toHaveValue('48');
  await spacerSize.fill('64');
  await expect(spacerSlider).toHaveValue('64');

  await addBlock('Divider');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Divider colour', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Divider colour color picker')).toBeVisible();
  await page.getByLabel('Divider colour', { exact: true }).fill('#334455');
  await expect(page.getByLabel('Divider colour color picker')).toHaveValue('#334455');
  const dividerThickness = page.getByRole('spinbutton', { name: 'Divider thickness (px)' });
  const dividerThicknessSlider = page.getByRole('slider', { name: 'Divider thickness (px) slider' });
  await expect(dividerThickness).toHaveValue('1');
  await setRangeValue(dividerThicknessSlider, '3');
  await expect(dividerThickness).toHaveValue('3');

  await addBlock('Progress bar');
  await expect(page.getByRole('tab', { name: 'Content' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Progress value (%)')).toHaveValue('75');
  await page.getByLabel('Progress label').fill('Project completion');
  await page.getByLabel('Progress value (%)').fill('60');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Progress colour color picker')).toBeVisible();
  await page.getByLabel('Progress colour', { exact: true }).fill('#123456');
  await expect(page.getByLabel('Progress colour color picker')).toHaveValue('#123456');
  const progressThickness = page.getByRole('spinbutton', { name: 'Progress thickness (px)' });
  const progressThicknessSlider = page.getByRole('slider', { name: 'Progress thickness (px) slider' });
  await setRangeValue(progressThicknessSlider, '12');
  await expect(progressThickness).toHaveValue('12');

  await addBlock('Video');
  await expect(page.getByLabel('YouTube or Vimeo embed URL')).toHaveValue('');
  await page.getByLabel('YouTube or Vimeo embed URL').fill('https://www.youtube.com/embed/dQw4w9WgXcQ');

  await addBlock('Map');
  await expect(page.getByLabel('Google Maps embed URL')).toHaveValue('');
  await page.getByLabel('Google Maps embed URL').fill('https://www.google.com/maps?q=Johannesburg&output=embed');
});

test('builder stays focused on editing and keeps theme switching available', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('A better space for your business.');
  await expect(page.getByLabel('Select website')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /New website/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Website enquiries/i })).toHaveCount(0);

  const switchToLight = page.getByRole('button', { name: 'Switch to light mode' });
  await expect(switchToLight).toBeVisible();
  await switchToLight.click();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('light'))).toBeTruthy();
  await expect.poll(() => page.locator('.avio-native-editor').evaluate((element) => getComputedStyle(element).colorScheme)).toBe('light');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('avio_theme'))).toBe('light');

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBeTruthy();
  await expect.poll(() => page.locator('.avio-native-editor').evaluate((element) => getComputedStyle(element).colorScheme)).toBe('dark');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('avio_theme'))).toBe('dark');
});

test('guides an empty page with editable page layouts and draggable section templates', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await openStudioTool(page, 'Start & templates');
  await expect(page.getByRole('region', { name: 'Complete page layouts' })).toBeVisible();
  await page.getByLabel('Search templates').fill('Landing page');
  await expect(page.locator('.avio-native-page-layout-card')).toHaveCount(1);
  await page.getByLabel('Search templates').clear();
  await page.getByLabel('New page name').fill('Landing');
  await page.getByRole('button', { name: 'Create page' }).click();
  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await openStudioTool(page, 'Pages');
  await expect(page.locator('.avio-native-page-list')).toContainText('Landing');
  await openStudioTool(page, 'Start & templates');

  await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
  await expect(page.locator('.avio-native-page-layout-card')).toHaveCount(4);
  await expect(page.locator('.avio-native-page-layout-card .avio-native-template-live-preview .avio-native-page-root')).toHaveCount(4);
  await expect(page.locator('.avio-native-page-layout-card').first()).toContainText('A better way to move your business forward.');

  await page.getByRole('button', { name: 'Import full page' }).first().click();
  await expect(page.locator('.avio-native-section')).toHaveCount(5);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  const sectionTemplate = page.locator('.avio-native-template-card').first();
  await expect(sectionTemplate).toHaveAttribute('draggable', 'true');
  await expect(sectionTemplate.locator('.avio-native-template-live-preview .avio-native-page-root')).toBeVisible();
  await expect(sectionTemplate).toContainText('Make a strong first impression.');
  await sectionTemplate.getByRole('button', { name: 'Add section' }).click();
  await expect(page.locator('.avio-native-section')).toHaveCount(6);
});

test('adds a content block by dragging it from Blocks onto a compatible canvas section', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await openStudioTool(page, 'Layers');
  const initialLayerCount = await page.locator('.avio-native-layer-row').count();

  await openStudioTool(page, 'Content blocks');
  const headingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  await expect(headingBlock).toHaveAttribute('draggable', 'true');
  await headingBlock.dragTo(page.locator('.avio-native-section').first());

  await openStudioTool(page, 'Layers');
  await expect(page.locator('.avio-native-layer-row')).toHaveCount(initialLayerCount + 1);
});

test('allows section insertion at both page-root canvas edges', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');

  const root = page.locator('.avio-native-canvas-scroll .avio-native-page-root');
  const rootBox = await root.boundingBox();
  expect(rootBox).not.toBeNull();
  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  const initialCount = await sections.count();
  const sectionBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Section/ }).first();

  await sectionBlock.dragTo(root, {
    targetPosition: { x: Math.max(4, Math.floor((rootBox?.width ?? 20) / 2)), y: 2 },
  });
  await expect(sections).toHaveCount(initialCount + 1);

  const updatedRootBox = await root.boundingBox();
  await sectionBlock.dragTo(root, {
    targetPosition: { x: Math.max(4, Math.floor((updatedRootBox?.width ?? 20) / 2)), y: Math.max(2, (updatedRootBox?.height ?? 20) - 2) },
  });
  await expect(sections).toHaveCount(initialCount + 2);
});

test('canvas drag only previews compatible insertion positions', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await page.locator('.avio-native-canvas-scroll .avio-native-section').first().click();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Row/ }).click();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Column/ }).click();

  const column = page.locator('.avio-native-canvas-scroll .avio-native-column').last();
  const box = await column.boundingBox();
  expect(box).not.toBeNull();
  const headingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  const initialHeadingCount = await page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').count();

  await headingBlock.dragTo(column, {
    targetPosition: { x: 2, y: Math.max(4, Math.floor((box?.height ?? 20) / 2)) },
  });
  await expect(page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]')).toHaveCount(initialHeadingCount);

  await headingBlock.dragTo(column);
  await expect(page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]')).toHaveCount(initialHeadingCount + 1);
});

test('reorders sections by dragging them in the collapsible Layers navigator', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await expect(page.locator('.avio-native-add-groups')).not.toContainText('Navigation link');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Section' }).click();
  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const before = await sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')));

  await openStudioTool(page, 'Layers');
  const sourceLayer = page.getByRole('button', { name: 'Select layer Hero Section' });
  const targetLayer = page.getByRole('button', { name: 'Select layer Section' });
  await expect(sourceLayer).toBeVisible();
  await expect(targetLayer).toBeVisible();
  const targetBox = await targetLayer.boundingBox();
  expect(targetBox).not.toBeNull();
  await sourceLayer.dragTo(targetLayer, {
    targetPosition: { x: Math.max(4, Math.floor((targetBox?.width ?? 20) / 2)), y: Math.max(4, Math.floor((targetBox?.height ?? 20) - 2)) },
  });

  await expect.poll(async () => sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')))).toEqual([...before].reverse());
  await expect(sourceLayer).toHaveAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
  await sourceLayer.click();
  await sourceLayer.press('Alt+ArrowUp');
  await expect.poll(async () => sections.evaluateAll((elements) => elements.map((element) => element.getAttribute('data-avio-node-id')))).toEqual(before);
});

test('copies and pastes responsive styles between selected elements', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByRole('textbox', { name: 'Font size' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Font size' }).fill('42px');
  await page.getByRole('button', { name: 'Copy styles' }).click();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('button', { name: 'Paste styles' }).click();
  const headings = page.locator('.avio-native-canvas-scroll h2');
  await expect(headings.last()).toHaveCSS('font-size', '42px');
});

test('saves reusable sections and independent blocks across pages and exposes the complete global design token set', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Layers');
  const sectionLayer = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await expect(sectionLayer).toBeVisible();
  await sectionLayer.locator('.avio-native-layer').click();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  await page.getByRole('textbox', { name: 'Saved section name' }).fill('Reusable hero');
  await page.getByRole('button', { name: 'Save selected section' }).click();
  await expect(page.locator('.avio-native-saved-section-card').filter({ hasText: 'Reusable hero' })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');

  await openStudioTool(page, 'Pages');
  await page.getByRole('button', { name: 'Open page About' }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections' }).click();
  const savedCard = page.locator('.avio-native-saved-section-card').filter({ hasText: 'Reusable hero' });
  await expect(savedCard).toBeVisible();
  const beforePreview = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await savedCard.getByRole('button', { name: 'Preview' }).click();
  const savedPreview = page.getByRole('dialog', { name: 'Reusable hero' });
  await expect(savedPreview).toBeVisible();
  const savedPreviewViewport = savedPreview.locator('.avio-native-template-live-preview__viewport');
  await savedPreview.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(savedPreviewViewport).toHaveAttribute('style', /width: 390px/);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(beforePreview);
  await savedPreview.getByRole('button', { name: 'Keep browsing' }).click();
  await expect(savedPreview).toHaveCount(0);
  const before = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await savedCard.getByRole('button', { name: 'Add section' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(before + 1);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await page.getByLabel('Block name').fill('Reusable hero component');
  await page.getByRole('button', { name: 'Save as block' }).click();
  const componentCard = page.locator('.avio-native-saved-component-card').filter({ hasText: 'Reusable hero component' });
  await expect(componentCard).toBeVisible();
  const sectionsBeforeComponentPreview = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await componentCard.getByRole('button', { name: 'Preview' }).click();
  const componentPreview = page.getByRole('dialog', { name: 'Reusable hero component' });
  await expect(componentPreview).toBeVisible();
  await expect(componentPreview).toContainText(/fresh editable copy/i);
  await expect(componentCard).toContainText(/independent copy/i);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionsBeforeComponentPreview);
  await componentPreview.getByRole('button', { name: 'Keep browsing' }).click();
  await componentCard.getByRole('button', { name: 'Insert copy' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionsBeforeComponentPreview + 1);

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('textbox', { name: 'Card radius' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Card shadow' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Narrow content width' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Wide content width' })).toBeVisible();
});


test('updates a saved reusable component from a selected element without changing existing copies', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Layers');
  const sourceSection = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await expect(sourceSection).toBeVisible();
  await sourceSection.locator('.avio-native-layer').click();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await page.getByLabel('Block name').fill('Reusable component to update');
  await page.getByRole('button', { name: 'Save as block' }).click();
  const componentCard = page.locator('.avio-native-saved-component-card').filter({ hasText: 'Reusable component to update' });
  await expect(componentCard).toBeVisible();

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();
  const sourceHeading = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]').last();
  await expect(sourceHeading).toBeVisible();
  await sourceHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const inlineEditor = page.locator('.avio-native-inline-editor');
  await inlineEditor.fill('Library snapshot heading');
  await inlineEditor.press('Enter');
  await expect(page.getByRole('heading', { name: 'Library snapshot heading', exact: true })).toBeVisible();

  await openStudioTool(page, 'Layers');
  const updatedSection = page.locator('.avio-native-layer-row').filter({ hasText: 'Section' }).first();
  await updatedSection.locator('.avio-native-layer').click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();

  page.once('dialog', (dialog) => dialog.accept());
  await componentCard.getByRole('button', { name: 'Update from selected', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');

  await sourceHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  await inlineEditor.fill('Live copy diverged');
  await inlineEditor.press('Enter');
  await expect(page.getByRole('heading', { name: 'Live copy diverged', exact: true })).toBeVisible();

  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Page', exact: true }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Saved blocks', exact: true }).click();
  await componentCard.getByRole('button', { name: 'Insert copy', exact: true }).click();

  const canvasHeadings = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]');
  await expect(canvasHeadings.filter({ hasText: 'Library snapshot heading' })).toHaveCount(1);
  await expect(canvasHeadings.filter({ hasText: 'Live copy diverged' })).toHaveCount(1);
});

test('native AVIO workspace manages pages, global parts, design tokens and media library', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await expect(page.locator('.avio-native-editor')).toBeVisible();
  await openStudioTool(page, 'Pages');
  await page.getByRole('button', { name: /New page/ }).click();
  await page.getByLabel('New page name').fill('About');
  await page.getByRole('button', { name: 'Create page' }).click();
  // New blank pages open the guided Start panel; reopen Pages to manage the list.
  await openStudioTool(page, 'Pages');
  await expect(page.locator('.avio-native-page-list')).toContainText('About');

  const homeRow = page.locator('.avio-native-page-row').filter({ hasText: 'Home' });
  await homeRow.locator('button').first().click();
  await openStudioTool(page, 'Pages');
  const aboutRow = page.locator('.avio-native-page-row').filter({ hasText: 'About' });
  await aboutRow.locator('button').first().click();
  await openStudioTool(page, 'Pages');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete page About' }).click();
  await expect(page.locator('.avio-native-page-list')).not.toContainText('About');

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Header & footer' }).click();
  await page.getByRole('button', { name: 'Headers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide header');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await expect(page.getByRole('button', { name: 'Done editing header' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Element hierarchy' })).toContainText('Global header');
  await expect(page.locator('.avio-native-inspector.is-open')).toBeVisible();
  await page.getByRole('button', { name: '＋ Add section or layout' }).click();
  await expect(page.getByRole('dialog', { name: 'Add a section' })).toBeVisible();
  await page.locator('.avio-native-section-template-grid button').first().click();
  const headerSection = page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section').last();
  await expect(headerSection).toHaveCount(1);
  await headerSection.click({ position: { x: 2, y: 2 } });
  await headerSection.hover({ position: { x: 4, y: 4 } });
  const headerSpacingHandle = headerSection.locator('.avio-native-section-spacing-handle--top');
  await expect(headerSpacingHandle).toBeVisible();
  const headerSpacingBefore = await headerSection.evaluate((element) => getComputedStyle(element).paddingTop);
  await headerSpacingHandle.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => headerSection.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(headerSpacingBefore);
  await expect(page.locator('.avio-native-inspector')).toContainText('Section');
  await page.locator('.avio-native-inspector').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section')).toHaveCount(1);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation__brand')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section')).toHaveCount(2);
  await headerSection.locator('.avio-native-layout-insert').click();
  await page.locator('.avio-native-layout-preset-grid button').filter({ hasText: 'Two equal columns' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-row')).toHaveCount(2);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-column')).toHaveCount(5);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link')).toHaveCount(4);
  await page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first().click();
  await expect(page.getByLabel('Link label')).toHaveValue('Home');
  await page.getByLabel('Link label').fill('Start');
  await page.getByLabel('Destination').fill('/start');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first()).toHaveText('Start');
  await page.getByRole('button', { name: 'Done editing header' }).click();
  await expect(page.getByRole('button', { name: 'Done editing header' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Element hierarchy' })).toBeVisible();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation .avio-native-section-spacing-handle')).toHaveCount(0);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-navigation-link').first()).toHaveAttribute('href', '/start');

  // Global site parts use the same nested layout tree and insertion commands as pages.
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  const sectionsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Section' }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-section').count()).toBe(sectionsBeforePageInsert + 1);
  const rowsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-row').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Row ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-row').count()).toBe(rowsBeforePageInsert + 1);
  const columnsBeforePageInsert = await page.locator('.avio-native-canvas-scroll .avio-native-column').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Column ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-column').count()).toBe(columnsBeforePageInsert + 1);
  await openStudioTool(page, 'Content blocks');
  const globalHeadingBlock = page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).first();
  await globalHeadingBlock.dragTo(page.locator('.avio-native-column').last());
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('Your heading');
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  const insertedGlobalHeading = page.getByRole('heading', { name: 'Your heading', exact: true });
  await insertedGlobalHeading.scrollIntoViewIfNeeded();
  await insertedGlobalHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const globalHeadingEditor = page.locator('.avio-native-inline-editor');
  await expect(globalHeadingEditor).toBeVisible();
  await globalHeadingEditor.fill('AVIO Global Header');
  await globalHeadingEditor.press('Enter');
  await page.getByRole('button', { name: 'Done editing header' }).click();
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute('href', '/start');
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('AVIO Global Header');
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).not.toHaveValue('');
  await page.getByLabel('Global header name').fill('AVIO Main Header');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await page.getByRole('button', { name: 'Header', exact: true }).click();
  await expect(page.getByLabel('Global header name')).toHaveValue('AVIO Main Header');
  await page.getByRole('button', { name: 'Replace template' }).click();
  page.once('dialog', (dialog) => { void dialog.dismiss(); });
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).toHaveValue('AVIO Main Header');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Header & footer' }).click();
  await page.getByRole('button', { name: 'Footers' }).click();
  await page.locator('.avio-native-template-card').first().getByRole('button', { name: 'Use template' }).click();
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await page.locator('.avio-native-canvas-scroll .avio-native-footer').hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit element' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link')).toHaveCount(3);
  await page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link').first().click();
  await expect(page.getByLabel('Link label')).toHaveValue('Privacy');
  await page.getByLabel('Link label').fill('Privacy policy');
  await page.getByLabel('Destination').fill('/privacy-policy');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-navigation-link').first()).toHaveText('Privacy policy');
  const footerSectionsBefore = await page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').count();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Section ＋', exact: true }).click();
  await expect.poll(() => page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').count()).toBe(footerSectionsBefore + 1);
  const footerSection = page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-section').last();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await footerSection.hover();
  const footerSpacingHandle = footerSection.locator('.avio-native-section-spacing-handle--bottom');
  await expect(footerSpacingHandle).toBeVisible();
  const footerSpacingBefore = await footerSection.evaluate((element) => getComputedStyle(element).paddingBottom);
  await footerSpacingHandle.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => footerSection.evaluate((element) => getComputedStyle(element).paddingBottom)).not.toBe(footerSpacingBefore);
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Row ＋', exact: true }).click();
  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Column ＋', exact: true }).click();
  const footerHeading = page.locator('.avio-native-canvas-scroll .avio-native-footer [data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' }).last();
  const footerColumn = page.locator('.avio-native-canvas-scroll .avio-native-column').last();
  await expect(footerHeading).not.toHaveAttribute('draggable', 'true');
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Heading', exact: true }).last().click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.getByRole('button', { name: 'Close inspector' }).click();
  const footerDragHandle = page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Drag element' });
  await expect(footerDragHandle).toHaveAttribute('draggable', 'true');
  await footerDragHandle.scrollIntoViewIfNeeded();
  await footerColumn.scrollIntoViewIfNeeded();
  const footerDragStart = await footerDragHandle.boundingBox();
  const footerDropTarget = await footerColumn.boundingBox();
  expect(footerDragStart).not.toBeNull();
  expect(footerDropTarget).not.toBeNull();
  await page.mouse.move(footerDragStart!.x + footerDragStart!.width / 2, footerDragStart!.y + footerDragStart!.height / 2);
  await page.mouse.down();
  await page.mouse.move(footerDropTarget!.x + footerDropTarget!.width / 2, footerDropTarget!.y + footerDropTarget!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(footerColumn.locator('[data-avio-inline-prop="text"]').filter({ hasText: 'Your heading' })).toHaveCount(1);

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Contact form' }).click();
  const footerContactForm = page.locator('.avio-native-canvas-scroll .avio-native-footer .avio-native-contact-form');
  await expect(footerContactForm.locator('form')).toHaveCount(0);
  await expect(footerContactForm.getByRole('group', { name: 'Contact form preview' })).toBeVisible();
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Footer brand name', exact: true }).click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.locator('.avio-native-inspector').getByRole('tab', { name: 'Content' }).click();
  await page.getByLabel('Heading text').fill('AVIO Global Footer');
  await openStudioTool(page, 'Layers');
  await page.getByRole('button', { name: 'Select layer Global footer', exact: true }).click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();
  await page.locator('.avio-native-inspector').getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByLabel('Background color picker')).toBeVisible();
  await page.locator('.avio-native-inspector').getByLabel('Text colour', { exact: true }).last().fill('#334455');
  await expect(page.locator('.avio-native-inspector').getByLabel('Text colour color picker').last()).toHaveValue('#334455');
  await page.getByRole('button', { name: 'Done editing footer' }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer a').filter({ hasText: 'Privacy policy' })).toHaveAttribute('href', '/privacy-policy');
  await expect(page.locator('.avio-native-canvas-scroll')).toContainText('AVIO Global Footer');
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');

  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  const footerGlobalName = page.getByLabel('Global footer name');
  await footerGlobalName.fill('AVIO Global Footer');
  await footerGlobalName.press('Tab');
  await expect(footerGlobalName).toHaveValue('AVIO Global Footer');
  page.once('dialog', (dialog) => { void dialog.dismiss(); });
  await page.getByRole('button', { name: 'Remove site-wide footer' }).click();
  await expect(page.getByLabel('Global footer name')).toHaveValue('AVIO Global Footer');
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await page.getByRole('button', { name: 'Remove site-wide footer' }).click();
  await expect(page.getByText('No global footer yet')).toBeVisible();
  await page.getByRole('button', { name: '＋ Start from scratch' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide footer');
  await page.getByRole('button', { name: 'Edit in canvas' }).click();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-footer')).toContainText('Your heading');
  await page.getByRole('button', { name: 'Done editing footer' }).click();

  await openStudioTool(page, 'Media library');
  await expect(page.locator('.avio-native-coming-soon')).toContainText('No images yet');

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('heading', { name: 'Brand colours', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Typography', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Preview website' }).click();
  const footerPreviewForm = page.getByRole('group', { name: 'Contact form preview' }).last();
  await expect(footerPreviewForm.locator('form')).toHaveCount(0);
  await expect(footerPreviewForm).toBeVisible();
  await expect(footerPreviewForm.getByRole('note')).toContainText('disabled in draft preview');
});

test('builds a complete multi-page native website from a starter pack', async ({ page }) => {
  const { requests, getSite, getPages } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await expect(page.locator('.avio-native-editor')).toBeVisible();

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Full website' }).click();
  await expect(page.getByText('Start with a complete website')).toBeVisible();
  const starterCard = page.locator('.avio-native-site-starter-card').first();
  const starterPageCount = Number((await starterCard.locator('.avio-native-template-card__copy small').textContent())?.match(/(\d+) pages/)?.[1] ?? 0);
  await expect(starterCard.locator('.avio-native-template-live-preview .avio-native-page-root')).toHaveCount(starterPageCount);
  await expect(page.locator('.avio-native-site-starter-card').first()).toContainText('A better way to move your business forward.');
  const buildSiteButton = page.getByRole('button', { name: 'Build website' }).first();
  const disabledReason = await buildSiteButton.getAttribute('title');
  expect(disabledReason, 'Site starter action is disabled: ' + (disabledReason || 'no reason supplied')).toBeFalsy();
  await expect(buildSiteButton).toBeEnabled();
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await buildSiteButton.click({ timeout: 5_000 });

  await expect.poll(() => getPages().length).toBe(6);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/sites/' + ids.site + '/pages').length).toBe(4);
  await expect.poll(() => requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest').length).toBe(1);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/sites/' + ids.site + '/pages/reorder').length).toBe(1);
  await expect.poll(() => requests.filter((item) => item.method === 'POST' && item.path === '/website-builder/pages/' + ids.contact + '/homepage').length).toBe(1);

  const createdPages = getPages().slice(0, 4);
  expect(createdPages.map((item) => item.title)).toEqual(['Home', 'About', 'Services', 'Contact']);
  expect(getPages().filter((item) => item.is_homepage).map((item) => item.id)).toEqual([ids.contact]);
  expect(createdPages.every((item) => item.draft_data && typeof item.draft_data === 'object' && 'schemaVersion' in item.draft_data)).toBeTruthy();
  expect(getSite().manifest.globalParts.header?.enabled).toBe(true);
  expect(getSite().manifest.globalParts.footer?.enabled).toBe(true);
});

test('section spacing handles support direct pointer and keyboard adjustments', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.hover();
  const topHandle = page.getByRole('slider', { name: 'Section top spacing' }).first();
  await expect(topHandle).toBeVisible();
  const beforeDrag = await section.evaluate((element) => getComputedStyle(element).paddingTop);
  await expect.poll(() => topHandle.getAttribute('aria-valuenow')).toBe(String(Number.parseFloat(beforeDrag)));
  const bounds = await topHandle.boundingBox();
  if (!bounds) throw new Error('Top spacing handle is missing its canvas position.');
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 - 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(beforeDrag);
  const afterDrag = await section.evaluate((element) => getComputedStyle(element).paddingTop);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(beforeDrag);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(afterDrag);
  await topHandle.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).not.toBe(afterDrag);
  const bottomHandle = page.getByRole('slider', { name: 'Section bottom spacing' }).first();
  await bottomHandle.focus();
  const beforeBottom = await section.evaluate((element) => getComputedStyle(element).paddingBottom);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingBottom)).not.toBe(beforeBottom);
  const afterArrow = Number.parseFloat(await section.evaluate((element) => getComputedStyle(element).paddingBottom));
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(afterArrow + 16);
  await page.keyboard.press('PageUp');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(afterArrow + 48);
  await page.keyboard.press('Home');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(0);
  await page.keyboard.press('End');
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBe(480);
  await expect(bottomHandle).toHaveAttribute('aria-valuemax', '480');
  await expect(bottomHandle).toHaveAttribute('aria-valuetext', '480 pixels');
});

test('section spacing saves and reloads the selected responsive breakpoint', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  let section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  const sectionId = await section.getAttribute('data-avio-node-id');
  if (!sectionId) throw new Error('The section node ID is missing.');

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const initial = Number.parseFloat(await section.evaluate((element) => getComputedStyle(element).paddingTop));
  const topHandle = page.getByRole('slider', { name: 'Section top spacing' }).first();
  await expect(topHandle).toHaveAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Shift+ArrowUp Shift+ArrowDown PageUp PageDown Home End');
  await topHandle.focus();
  await page.keyboard.press('ArrowUp');
  const expected = initial + 4;
  await expect.poll(() => section.evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingTop))).toBe(expected);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const pageSaves = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home);
  const saved = pageSaves[pageSaves.length - 1];
  expect(saved?.body?.data?.nodes?.[sectionId]?.styles?.mobile?.paddingTop).toBe(expected + 'px');

  await page.reload();
  section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(expected + 'px');
});

test('simple mode guides first-time editing and keeps advanced tools tucked away', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toBeVisible();
  await expect(quickStart.getByText('Build your page one step at a time')).toBeVisible();

  await page.getByRole('button', { name: '2. Add content' }).click();
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await page.getByRole('button', { name: 'Business' }).click();
  await expect(page.getByRole('button', { name: /Contact form/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Heading/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'More' }).click();
  const toolsMenu = page.getByRole('menu', { name: 'Website tools' });
  await expect(toolsMenu.getByRole('menuitem', { name: 'Accessibility' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toolsMenu).toHaveCount(0);

  await page.getByRole('button', { name: 'More' }).click();
  await expect(toolsMenu).toBeVisible();
  await page.getByRole('button', { name: 'Simple' }).click();
  await expect(toolsMenu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Layers' })).toBeVisible();
  await page.getByRole('button', { name: 'More' }).click();
  await expect(toolsMenu.getByRole('menuitem', { name: 'Layers' })).toBeVisible();
  await toolsMenu.getByRole('menuitem', { name: 'Layers' }).click();
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);
});

test('design assistant applies balanced spacing as one undoable edit', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await openStudioTool(page, 'Design assistant');
  const action = page.getByRole('button', { name: 'Apply to selected area' });
  await expect(action).toBeVisible();
  await action.click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
});


test('responsive visibility and image focal-point controls save per breakpoint', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Media' }).click();
  await page.locator('.avio-native-add-groups').getByRole('button', { name: /^Image\\s*＋?$/ }).click();

  await page.getByLabel('Image URL').fill('https://example.com/avio-test-image.jpg');
  await page.getByLabel('Alternative text').fill('A modern workspace with natural light');
  await page.getByLabel('Caption').fill('A workspace designed for focus');
  await page.getByLabel('Image link', { exact: true }).fill('https://example.com/workspaces');
  await page.getByLabel('Open image link').selectOption('_blank');
  const image = page.locator('.avio-native-canvas-scroll .avio-native-image').last();
  const imageNode = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Image"]').last();
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('alt', 'A modern workspace with natural light');
  await expect(page.locator('.avio-native-image-figure figcaption')).toHaveText('A workspace designed for focus');
  await expect(image.locator('xpath=..')).toHaveAttribute('target', '_blank');
  await expect(image.locator('xpath=..')).toHaveAttribute('rel', 'noopener noreferrer');
  await image.click();
  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar).toBeVisible();
  await expect(toolbar).toHaveAttribute('aria-label', 'Image controls');
  await page.getByRole('tab', { name: 'Style' }).click();
  await expect(page.getByRole('group', { name: 'Image fit' })).toBeVisible();
  await page.getByRole('group', { name: 'Focal point' }).getByRole('button', { name: 'Top right' }).click();
  await expect(image).toHaveCSS('object-position', '100% 0%');

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Layout' }).click();
  await page.getByRole('group', { name: 'Visibility on this device' }).getByRole('button', { name: 'Hide' }).click();
  await expect.poll(() => imageNode.evaluate((element) => getComputedStyle(element).display)).toBe('none');
  await expect(toolbar).toBeHidden();
  await expect(page.getByRole('button', { name: 'mobile' }).locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'desktop' }).click();
  await expect(imageNode).toBeVisible();
  await imageNode.hover({ position: { x: 2, y: 2 } });
  await expect(toolbar).toBeVisible();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const saved = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).at(-1);
  const nodeId = await imageNode.getAttribute('data-avio-node-id');
  expect(nodeId).toBeTruthy();
  expect(saved?.body?.data?.nodes?.[nodeId!]?.styles?.mobile?.display).toBe('none');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.styles?.base?.objectPosition).toBe('right top');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.alt).toBe('A modern workspace with natural light');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.caption).toBe('A workspace designed for focus');
  expect(saved?.body?.data?.nodes?.[nodeId!]?.props?.target).toBe('_blank');
});

test('sections expose flex and responsive grid layout controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Layout' }).click();

  const layoutMode = page.getByRole('group', { name: 'Layout mode' });
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();
  await expect(section).toHaveCSS('display', 'grid');
  await layoutMode.getByRole('button', { name: 'Flex layout' }).click();
  await expect(section).toHaveCSS('display', 'flex');
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();

  const gridColumns = page.getByRole('group', { name: 'Grid columns' });
  await gridColumns.getByRole('button', { name: 'Three columns' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(3);

  await page.getByRole('button', { name: 'mobile' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await gridColumns.getByRole('button', { name: 'One column' }).click();
  await expect.poll(() => section.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(1);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
});

test('row column layouts can be changed directly without losing their columns', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Three equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  await expect(row).toBeVisible();
  await expect(row.locator('.avio-native-column')).toHaveCount(3);

  await page.getByRole('tab', { name: 'Layout' }).click();
  const layoutMode = page.getByRole('group', { name: 'Layout mode' });
  await layoutMode.getByRole('button', { name: 'Grid layout' }).click();
  await expect(row).toHaveCSS('display', 'grid');
  const gridColumns = page.getByRole('group', { name: 'Grid columns' });
  await gridColumns.getByRole('button', { name: 'Two columns' }).click();
  await expect.poll(() => row.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(2);
  await expect(row.locator('.avio-native-column')).toHaveCount(3);

  await layoutMode.getByRole('button', { name: 'Flex layout' }).click();
  await expect(row).toHaveCSS('display', 'flex');
  await expect(row.locator('.avio-native-column')).toHaveCount(3);
});


test('supports independent flex and grid item order on each device', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Two equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  const firstColumn = row.locator('.avio-native-column').first();
  await firstColumn.click();
  await page.getByRole('tab', { name: 'Layout' }).click();
  await page.getByRole('button', { name: 'mobile' }).click();

  const order = page.getByRole('spinbutton', { name: 'Order' });
  await order.fill('2');
  await expect(firstColumn).toHaveCSS('order', '2');
  await expect(page.getByRole('button', { name: 'mobile' }).locator('.avio-native-breakpoint-count')).toHaveText('1');

  await page.getByRole('button', { name: 'desktop' }).click();
  await expect(firstColumn).toHaveCSS('order', '0');
  await page.getByRole('button', { name: 'mobile' }).click();
  await expect(firstColumn).toHaveCSS('order', '2');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.avio-native-save-state')).toHaveText('All changes saved');
  const saved = requests.filter((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home).at(-1);
  const columnId = await firstColumn.getAttribute('data-avio-node-id');
  expect(columnId).toBeTruthy();
  expect(saved?.body?.data?.nodes?.[columnId!]?.styles?.mobile?.order).toBe('2');
  expect(saved?.body?.data?.nodes?.[columnId!]?.styles?.base?.order).toBeUndefined();
});

test('selected empty columns offer direct content insertion and a full block browser', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const section = page.locator('.avio-native-canvas-scroll .avio-native-section').first();
  await expect(section).toBeVisible();
  await section.click({ position: { x: 2, y: 2 } });
  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: /Add row and columns/ }).click();
  await page.getByRole('button', { name: 'Two equal columns' }).click();

  const row = page.locator('.avio-native-canvas-scroll .avio-native-row').last();
  const column = row.locator('.avio-native-column').first();
  await expect(column).toBeVisible();
  await column.click();
  await page.getByRole('tab', { name: 'Content' }).click();

  const columnActions = page.getByRole('region', { name: 'Add content to this column' });
  await expect(columnActions).toBeVisible();
  await columnActions.getByRole('button', { name: 'Add heading to this column' }).click();
  await expect(column.locator('[data-avio-inline-prop="text"]')).toContainText('Your heading');

  await column.click();
  await page.getByRole('tab', { name: 'Content' }).click();
  await columnActions.getByRole('button', { name: 'Browse all content blocks' }).click();
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await expect(page.getByLabel('Search blocks')).toBeVisible();
  const insertionContext = page.locator('.avio-native-add-context');
  await expect(insertionContext.locator('strong')).toContainText('Column');
  await expect(insertionContext.locator('small')).toContainText('New blocks go inside this element when supported');
});


test('element reorder controls disable impossible moves and allow valid sibling moves', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await page.getByRole('button', { name: 'Add section at top' }).click();
  await page.getByRole('button', { name: 'Blank section' }).click();

  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const firstId = await sections.nth(0).getAttribute('data-avio-node-id');
  const secondId = await sections.nth(1).getAttribute('data-avio-node-id');
  await sections.nth(0).click({ position: { x: 2, y: 2 } });

  const moveUp = page.getByRole('button', { name: 'Move selected element up' });
  const moveDown = page.getByRole('button', { name: 'Move selected element down' });
  await expect(moveUp).toBeDisabled();
  await expect(moveDown).toBeEnabled();

  await sections.nth(1).click({ position: { x: 2, y: 2 } });
  await expect(moveUp).toBeEnabled();
  await moveUp.click();
  await expect.poll(() => sections.first().getAttribute('data-avio-node-id')).toBe(secondId);
  await expect.poll(() => sections.nth(1).getAttribute('data-avio-node-id')).toBe(firstId);
  await expect(moveDown).toBeEnabled();
});

test('Add panel focuses on elements while Library owns reusable sections', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await expect(page.getByRole('heading', { name: 'Add anything' })).toBeVisible();
  await expect(page.getByText('Current selection')).toBeVisible();
  await expect(page.getByText('Page content', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Layout' })).toBeVisible();
  await expect(page.locator('.avio-native-add-groups').getByRole('button', { name: /^Section/ }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ready-made sections' })).toHaveCount(0);

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your saved sections' })).toBeVisible();
  await expect(page.locator('.avio-native-template-list .avio-native-template-card').first()).toBeVisible();
});

test('template preview switches desktop, tablet and mobile widths without inserting content', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');
  await openStudioTool(page, 'Start & templates');

  await page.locator('.avio-native-start-mode-tabs').getByRole('button', { name: 'Page', exact: true }).click();
  const pageLayout = page.locator('.avio-native-page-layout-card').first();
  await expect(pageLayout).toBeVisible();
  const sectionCountBefore = await page.locator('.avio-native-canvas-scroll .avio-native-section').count();

  await pageLayout.getByRole('button', { name: 'Preview' }).click();
  const dialog = page.locator('.avio-native-template-preview-dialog');
  await expect(dialog).toBeVisible();
  const viewport = dialog.locator('.avio-native-template-live-preview__viewport');
  await expect(viewport).toHaveAttribute('style', /width: 100%/);
  await expect(viewport.locator('.avio-native-renderer')).toHaveCSS('container-type', 'inline-size');
  await expect(viewport.locator('.avio-native-renderer')).toHaveCSS('container-type', 'inline-size');

  await dialog.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 390px/);
  await dialog.getByRole('button', { name: 'Tablet', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 768px/);
  await dialog.getByRole('button', { name: 'Desktop', exact: true }).click();
  await expect(viewport).toHaveAttribute('style', /width: 100%/);
  await expect(page.locator('.avio-native-canvas-scroll .avio-native-section')).toHaveCount(sectionCountBefore);

  await dialog.getByRole('button', { name: 'Keep browsing' }).click();
  await expect(dialog).toHaveCount(0);
});


test('curated icon library inserts editable icons with safe style controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Icons', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Icon library' })).toBeVisible();
  await page.getByRole('button', { name: 'Email', exact: true }).click();

  const iconSelect = page.getByLabel('Choose icon');
  await expect(iconSelect).toBeVisible();
  await expect(iconSelect).toHaveValue('mail');
  await iconSelect.selectOption('shield-check');
  await expect(iconSelect).toHaveValue('shield-check');
  await expect(page.getByLabel('Icon size (px)')).toBeVisible();
  await expect(page.getByLabel('Icon colour')).toBeVisible();
});


test('wireframe mode exposes page structure without changing the document', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const wireframeToggle = page.getByRole('button', { name: 'Wireframe' });
  const canvasRenderer = page.locator('.avio-native-main [data-avio-renderer]');
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'false');
  await wireframeToggle.click();
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(canvasRenderer).toHaveAttribute('data-avio-wireframe', 'true');
  await wireframeToggle.click();
  await expect(wireframeToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(canvasRenderer).not.toHaveAttribute('data-avio-wireframe', 'true');
});


test('element hierarchy breadcrumbs navigate back to parent elements', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('button', { name: 'Heading', exact: true }).click();

  const hierarchy = page.getByRole('navigation', { name: 'Element hierarchy' });
  await expect(hierarchy).toBeVisible();
  await expect(hierarchy.getByText('Heading', { exact: true })).toBeVisible();
  await hierarchy.getByRole('button', { name: 'Page', exact: true }).click();
  await expect(hierarchy.locator('[aria-current="page"]')).toHaveText('Page');
});

test('website switcher changes the active client website without mixing page content', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch website');
  await expect(switcher).toBeVisible();
  await expect(switcher.locator('option')).toHaveCount(2);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await expect(page.getByText('Second website content stays separate.', { exact: true })).toBeVisible();
  await expect(page.getByText('A better space for your business.', { exact: true })).toHaveCount(0);

  await switcher.selectOption(ids.site);
  await expect.poll(() => switcher.inputValue()).toBe(ids.site);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();
  await expect(page.getByText('Second website content stays separate.', { exact: true })).toHaveCount(0);
});

test('global site parts persist independently when switching between client websites', async ({ page }) => {
  const { requests, getSites } = await installWebsiteStudioMocks(page, true, true);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch website');
  await expect(switcher.locator('option')).toHaveCount(2);

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await openStudioTool(page, 'Site parts');
  await page.getByRole('button', { name: 'Header', exact: true }).click();
  await page.getByRole('button', { name: '＋ Start from scratch' }).click();
  await expect(page.locator('.avio-native-global-part-card')).toContainText('Active site-wide header');
  await page.getByLabel('Global header name').fill('Second Site Header');
  await page.getByLabel('Global header name').press('Tab');
  await expect.poll(() => getSites().find((item) => item.id === ids.secondSite)?.manifest?.globalParts?.header?.name).toBe('Second Site Header');
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.secondSite + '/manifest')).toBeTruthy();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/sites/' + ids.site + '/manifest')).toBeFalsy();

  await switcher.selectOption(ids.site);
  await expect.poll(() => switcher.inputValue()).toBe(ids.site);
  await openStudioTool(page, 'Site parts');
  await expect(page.locator('.avio-native-global-part-card').filter({ hasText: 'Second Site Header' })).toHaveCount(0);

  await switcher.selectOption(ids.secondSite);
  await expect.poll(() => switcher.inputValue()).toBe(ids.secondSite);
  await openStudioTool(page, 'Site parts');
  await expect(page.getByLabel('Global header name')).toHaveValue('Second Site Header');
});

test('touch pointer dragging can reorder canvas sections without HTML drag-and-drop', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Start & templates');
  await page.getByRole('button', { name: 'Sections', exact: true }).click();
  await page.locator('.avio-native-template-list').getByRole('button', { name: 'Add section', exact: true }).first().click();
  await page.getByRole('button', { name: 'Close builder panel' }).click();

  const sections = page.locator('.avio-native-canvas-scroll .avio-native-section');
  await expect(sections).toHaveCount(2);
  const sourceBox = await sections.nth(0).boundingBox();
  const targetBox = await sections.nth(1).boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(targetBox).not.toBeNull();
  if (!sourceBox || !targetBox) throw new Error('Expected two measurable sections');

  await page.touchscreen.tap(sourceBox.x + 4, sourceBox.y + 4);
  const dragHandle = page.getByRole('button', { name: 'Drag element' });
  await expect(dragHandle).toBeVisible();
  const handleBox = await dragHandle.boundingBox();
  expect(handleBox).not.toBeNull();
  if (!handleBox) throw new Error('Expected the selected section drag handle');

  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 1, x: handleBox.x + handleBox.width / 2, y: handleBox.y + handleBox.height / 2 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: targetBox.x + targetBox.width / 2, y: targetBox.y + targetBox.height - 4 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

  await expect(sections.nth(0).getByText('A better space for your business.', { exact: true })).toHaveCount(0);
  await expect(sections.nth(1).getByText('A better space for your business.', { exact: true })).toBeVisible();
  await context.close();
});

test('page switcher changes the active page without leaving the editor', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  const switcher = page.getByLabel('Switch page');
  await expect(switcher).toBeVisible();
  await expect(switcher.locator('option')).toHaveCount(2);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();

  await switcher.selectOption(ids.about);
  await expect.poll(() => switcher.inputValue()).toBe(ids.about);
  await expect(page.getByText('About this test site', { exact: true })).toBeVisible();
  await expect(page.getByText('A better space for your business.', { exact: true })).toHaveCount(0);

  await switcher.selectOption(ids.home);
  await expect.poll(() => switcher.inputValue()).toBe(ids.home);
  await expect(page.getByText('A better space for your business.', { exact: true })).toBeVisible();
});

test('mobile toolbar keeps website context visible without horizontal overflow', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/portal/website/studio');

  await expect(page.getByLabel('Switch website')).toBeVisible();
  await expect(page.getByLabel('Switch page')).toBeHidden();
  const topbarOverflows = await page.locator('.avio-native-topbar').evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(topbarOverflows).toBe(false);
});

test('custom design variables are validated, saved and available in Inspector token pickers', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio');

  await openStudioTool(page, 'Site design');
  await expect(page.getByRole('heading', { name: 'Custom design variables' })).toBeVisible();
  await page.getByLabel('New variable name').fill('Brand highlight');
  await page.getByLabel('New variable value').fill('#e65a25');
  await page.getByRole('button', { name: 'Add variable' }).click();

  const savedColourToken = page.locator('.avio-native-custom-token-row').filter({ hasText: 'Brand highlight' });
  await expect(savedColourToken.getByRole('textbox').first()).toHaveValue('#e65a25');
  await page.getByText('A better space for your business.', { exact: true }).click();
  await page.getByRole('button', { name: 'Style', exact: true }).click();

  const colourTokens = page.getByLabel('Use site colour').first();
  await expect(colourTokens.locator('option').filter({ hasText: 'Brand highlight · #e65a25' })).toHaveCount(1);
});



test('resets all responsive overrides for the active device without changing inherited styles', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();

  const fontSize = page.getByRole('textbox', { name: 'Font size' });
  await page.getByRole('button', { name: 'tablet' }).click();
  await fontSize.fill('40px');
  await page.getByRole('button', { name: 'mobile' }).click();
  await fontSize.fill('24px');

  const mobileDevice = page.getByRole('button', { name: 'mobile' });
  await expect(page.getByText('1 custom override on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'Reset device overrides' }).click();

  await expect(fontSize).toHaveValue('40px');
  await expect(page.getByText('0 custom overrides on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(fontSize).toHaveValue('24px');
  await expect(page.getByText('1 custom override on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveText('1');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(fontSize).toHaveValue('40px');
  await expect(page.getByText('0 custom overrides on mobile.')).toBeVisible();
  await expect(mobileDevice.locator('.avio-native-breakpoint-count')).toHaveCount(0);
});


test('provides touch-friendly layer reorder controls that participate in undo history', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Layers');

  await expect(page.locator('.avio-native-layer-move[aria-label$=" up"]').first()).toBeDisabled();
  await expect(page.locator('.avio-native-layer-move[aria-label$=" down"]').last()).toBeDisabled();
  const moveUp = page.locator('.avio-native-layer-move[aria-label$=" up"]:not(:disabled)').first();
  await expect(moveUp).toBeVisible();
  await moveUp.click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Redo' }).click();
});


test('adds a validated custom brand colour token for use in the Inspector', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Site design');
  const tokenName = page.getByRole('textbox', { name: 'New colour token name' });
  await tokenName.fill('bad;token');
  await page.getByRole('button', { name: 'Add colour token' }).click();
  await expect(page.getByText(/token name starting with a letter/i)).toBeVisible();
  await tokenName.fill('highlight alt');
  await page.getByRole('button', { name: 'Add colour token' }).click();

  await expect(page.getByText('Highlight alt', { exact: true })).toBeVisible();
  await tokenName.fill('highlightAlt');
  await page.getByRole('button', { name: 'Add colour token' }).click();
  await expect(page.getByText(/colour token with that name already exists/i)).toBeVisible();
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('tab', { name: 'Style' }).click();
  const tokenSelect = page.locator('.avio-native-theme-token-control select').first();
  await expect(tokenSelect.locator('option[value="highlight-alt"]')).toHaveText(/Highlight alt/);

  await openStudioTool(page, 'Site design');
  await page.getByRole('textbox', { name: 'New typography token name' }).fill('display');
  await page.getByRole('button', { name: 'Add typography token' }).click();
  await page.getByRole('textbox', { name: 'New spacing token name' }).fill('compact');
  await page.getByRole('button', { name: 'Add spacing token' }).click();

  await page.getByLabel('New design token category').selectOption('radii');
  await page.getByLabel('New design token name').fill('card-soft');
  await page.getByLabel('New design token value').fill('18px');
  await page.getByRole('button', { name: 'Add custom token' }).click();
  await page.getByLabel('New design token category').selectOption('shadows');
  await page.getByLabel('New design token name').fill('card-lift');
  await page.getByLabel('New design token value').fill('0 8px 24px rgba(0,0,0,.12)');
  await page.getByRole('button', { name: 'Add custom token' }).click();

  await openStudioTool(page, 'Content blocks');
  await page.getByRole('tab', { name: 'Style' }).click();
  const typographySelect = page.getByLabel('Use site typography');
  await expect(typographySelect.locator('option[value="display"]')).toHaveText(/Display/);
  await page.getByRole('tab', { name: 'Layout' }).click();
  const spacingSelect = page.getByLabel('Padding top site spacing token');
  await expect(spacingSelect.locator('option[value="compact"]')).toHaveText(/compact/);
  const radiusSelect = page.getByLabel('Use site corner radius');
  await expect(radiusSelect.locator('option[value="card-soft"]')).toHaveText(/Card soft/);
  const shadowSelect = page.getByLabel('Use site shadow');
  await expect(shadowSelect.locator('option[value="card-lift"]')).toHaveText(/Card lift/);
});


test('keeps the Layers workspace available in Simple mode', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await expect(page.getByRole('button', { name: 'Simple', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await openStudioTool(page, 'Layers');
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
});


test('quick start guides new users to the Layers workspace without requiring drag and drop', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toContainText('Use Layers to move blocks without dragging.');
  await quickStart.getByRole('button', { name: '3. Arrange layers' }).click();
  await expect(page.getByRole('heading', { name: 'Layers', exact: true })).toBeVisible();
  await quickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);
});


test('keeps quick-start dismissal separate for each website', async ({ page }) => {
  await installWebsiteStudioMocks(page, true, true);

  await page.goto('/portal/website/studio?siteId=' + ids.site);
  const quickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(quickStart).toBeVisible();
  await expect(page.getByLabel('Switch website').locator('option').filter({ hasText: 'Studio Test Site' })).toHaveCount(1);
  await quickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await expect(quickStart).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  const secondSiteQuickStart = page.getByRole('region', { name: 'Website Studio quick start' });
  await expect(secondSiteQuickStart).toBeVisible();
  await expect(page.getByLabel('Switch website').locator('option').filter({ hasText: 'Second Studio Site' })).toHaveCount(1);
  await secondSiteQuickStart.getByRole('button', { name: 'Dismiss quick start' }).click();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Website Studio quick start' })).toHaveCount(0);
});

test('keeps saved page content isolated between two websites', async ({ page }) => {
  const { requests } = await installWebsiteStudioMocks(page, true, true);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  const secondHeading = page.getByRole('heading', { name: 'Second website content stays separate.', exact: true });
  await expect(secondHeading).toBeVisible();
  await secondHeading.hover();
  await page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Edit text' }).click();
  const inlineEditor = page.locator('.avio-native-inline-editor');
  await inlineEditor.fill('Updated second website only');
  const saveRequest = page.waitForRequest((request) =>
    request.method() === 'PUT' && request.url().includes('/website-builder/pages/' + ids.secondHome)
  );
  await inlineEditor.press('Enter');
  await saveRequest;
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();

  await page.goto('/portal/website/studio?siteId=' + ids.site);
  await expect(page.getByRole('heading', { name: 'A better space for your business.', exact: true })).toBeVisible();
  await expect(page.getByText('Updated second website only', { exact: true })).toHaveCount(0);

  await page.goto('/portal/website/studio?siteId=' + ids.secondSite);
  await expect(page.getByRole('heading', { name: 'Updated second website only', exact: true })).toBeVisible();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.secondHome)).toBeTruthy();
  expect(requests.some((item) => item.method === 'PUT' && item.path === '/website-builder/pages/' + ids.home)).toBeFalsy();
});

test('saves dirty page changes before exiting Website Studio', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();

  const saveRequest = page.waitForRequest((request) =>
    request.url().includes('/website-builder/pages/') && request.method() === 'PUT'
  );
  await page.getByRole('button', { name: 'Exit Website Studio' }).click();
  await saveRequest;
  await expect(page).not.toHaveURL(/native-lab/);
});


test('keeps Website Studio open when save-before-exit fails', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await page.route('**/website-builder/pages/**', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Simulated save failure' }) })
  );

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();
  await page.getByRole('button', { name: 'Exit Website Studio' }).click();

  await expect(page).toHaveURL(/native-lab/);
  await expect(page.locator('.avio-native-save-state')).toHaveText('Save failed');
});


test('labels the active website and page separately in the workspace header', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  const context = page.locator('.avio-native-context-label');
  await expect(context).toHaveAttribute('aria-label', /Website: .*; Page:/);
  await expect(page.getByLabel('Switch page')).toBeVisible();
  await expect(context).toContainText('SITE');
  await expect(context).toContainText('PAGE');
});


test('locked containers protect their descendants from move controls', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Layers');

  const heroLayer = page.getByRole('button', { name: 'Select layer Hero Section' }).first();
  await expect(heroLayer).toBeVisible();
  await page.getByRole('button', { name: 'Lock layer Hero Section', exact: true }).first().click();

  const headingLayer = page.getByRole('button', { name: 'Select layer Heading' }).first();
  await headingLayer.click();
  await expect(page.getByRole('button', { name: 'Move selected element up' })).toBeDisabled();
  await expect(page.getByLabel('Move selected element into a container')).toHaveCount(0);

  await page.getByRole('button', { name: 'Unlock layer Hero Section', exact: true }).first().click();
  await headingLayer.click();
  await expect(page.getByLabel('Move selected element into a container')).toBeVisible();
});

test('moves an element into a compatible container through the Inspector and supports undo', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');
  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: 'Heading' }).click();

  const moveInto = page.getByLabel('Move selected element into a container');
  await expect(moveInto).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Order' })).toHaveCount(0);
  const moveOptions = await moveInto.locator('option').allTextContents();
  expect(moveOptions.length).toBeGreaterThan(1);
  expect(new Set(moveOptions.slice(1)).size).toBe(moveOptions.length - 1);
  await moveInto.selectOption({ index: 1 });
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
});

test('workspace drawer dismisses when the canvas backdrop is clicked', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Pages');
  const drawer = page.locator('.avio-native-left-panel.is-open');
  const backdrop = page.locator('.avio-native-drawer-backdrop');

  await expect(drawer).toBeVisible();
  await expect(backdrop).toBeVisible();
  await backdrop.click({ position: { x: 600, y: 500 } });

  await expect(drawer).toHaveCount(0);
  await expect(backdrop).toHaveCount(0);
});


test('duplicates and deletes canvas elements with direct undo support', async ({ page }) => {
  await installWebsiteStudioMocks(page);
  await page.goto('/portal/website/studio/native-lab');

  await openStudioTool(page, 'Content blocks');
  await page.locator('.avio-native-add-groups button').filter({ hasText: /^Heading/ }).click();

  const headings = page.locator('.avio-native-canvas-scroll [data-avio-node-type="Heading"]');
  const initialHeadingCount = await headings.count();
  await expect(headings).toHaveCount(initialHeadingCount + 1);
  const original = headings.filter({ hasText: 'Your heading' }).last();
  const originalId = await original.getAttribute('data-avio-node-id');
  await original.hover();

  const toolbar = page.locator('.avio-native-node-toolbar');
  await expect(toolbar.getByRole('button', { name: 'Duplicate element' })).toBeVisible();
  await toolbar.getByRole('button', { name: 'Duplicate element' }).click();

  await expect(headings).toHaveCount(initialHeadingCount + 2);
  const duplicatedId = await headings.last().getAttribute('data-avio-node-id');
  expect(duplicatedId).toBeTruthy();
  expect(duplicatedId).not.toBe(originalId);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(headings).toHaveCount(initialHeadingCount + 1);

  await original.hover();
  const deleteButton = page.locator('.avio-native-node-toolbar').getByRole('button', { name: 'Delete element' });
  await expect(deleteButton).toBeVisible();
  await deleteButton.click();
  await expect(headings).toHaveCount(initialHeadingCount);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(headings).toHaveCount(initialHeadingCount + 1);
});
