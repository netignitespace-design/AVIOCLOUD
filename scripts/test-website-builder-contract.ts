import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const migration = read('supabase/migrations/20261125010000_website_builder_core.sql');
const studio = read('src/portal/views/PortalWebsiteStudioBeta.tsx');
const puckConfig = read('src/portal/website-builder/websitePuckConfig.tsx');

assert.ok(studio.includes('setPages(pagesResult.pages || [])'),
  'The Pages panel must be hydrated when existing pages are loaded');
for (const component of ['Navigation', 'Container', 'Columns', 'FooterSection']) {
  assert.match(puckConfig, new RegExp("components: \\[([^\\]]|\\n)*['\"]" + component + "['\"]"),
    component + ' must be available in the Page Structure library');
}
const saveShortcutEffect = studio.indexOf('const handleSaveShortcut');
const firstConditionalRender = studio.indexOf('if (loading) return');
assert.ok(saveShortcutEffect >= 0 && firstConditionalRender > saveShortcutEffect,
  'The keyboard shortcut effect must be registered before conditional render returns');

for (const table of ['website_sites', 'website_pages', 'website_page_revisions', 'website_assets']) {
  assert.match(migration, new RegExp('create table if not exists public\\.' + table));
  assert.match(migration, new RegExp('alter table public\\.' + table + ' enable row level security'));
  assert.match(migration, new RegExp('revoke all on table public\\.' + table + ' from anon, authenticated'));
  assert.match(migration, new RegExp('grant all on table public\\.' + table + ' to service_role'));
}

assert.match(migration, /create or replace function public\.save_website_page_revision/);
assert.match(migration, /security invoker/i);
assert.match(migration, /revision = revision \+ 1/);
assert.match(migration, /octet_length\(p_data::text\) > 81920/);
assert.match(migration, /revoke all on function public\.save_website_page_revision[\s\S]*from public, anon, authenticated/i);
assert.match(migration, /grant execute on function public\.save_website_page_revision[\s\S]*to service_role/i);

assert.match(routes, /function jsonByteLength\(value: unknown\): number[\s\S]*Buffer\.byteLength/);
assert.match(routes, /jsonByteLength\(homepageData\) > MAX_PAGE_BYTES/);
assert.match(routes, /jsonByteLength\(data\) > MAX_PAGE_BYTES/);
assert.match(routes, /code === '42703'/, 'Missing-column schema drift should be reported as unavailable storage');

const restoreStart = routes.indexOf("router.post('/website-builder/pages/:pageId/restore/:revision'");
assert.notEqual(restoreStart, -1, 'Revision restore route must exist');
const restoreRoute = routes.slice(restoreStart);
const ownershipCheck = restoreRoute.indexOf('canAccessSite(supabase, page.site_id, req)');
const snapshotRead = restoreRoute.indexOf("from('website_page_revisions')");
assert.ok(ownershipCheck >= 0 && snapshotRead > ownershipCheck,
  'Restore must verify site ownership before reading the revision snapshot');

console.log('Website Studio persistence/security contract checks passed.');
