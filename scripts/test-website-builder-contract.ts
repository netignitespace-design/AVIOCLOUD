import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const studio = read('src/portal/views/PortalWebsiteStudioBeta.tsx');
const migration = read('supabase/migrations/20261126010146_website_builder_core.sql');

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

assert.match(studio, /setPages\(pagesResult\.pages \|\| \[\]\)/, 'Existing pages must populate the page navigator on workspace load');
assert.match(studio, /editorDataRef\.current = nextData;[\s\S]*setEditorData\(nextData\)/, 'Loaded page data must be mirrored into the save snapshot reference');
assert.match(studio, /editorDataRef\.current !== dataToSave/, 'Edits made during an in-flight save must remain marked unsaved');
assert.match(studio, /setPages\(\(current\) => \[\.\.\.current, result\.page\]\)/, 'Newly created pages must appear in the page navigator');

assert.match(studio, /setEditorInstanceVersion\(\(version\) => version \+ 1\)/, 'Restoring a revision must recreate Puck with the restored document');
assert.match(studio, /key=\{page\.id \+ ':' \+ editorInstanceVersion\}/, 'Puck must remount only when the page or explicit restore version changes');

assert.match(studio, /const appStateData = usePuck\(\(state\) => state\.appState\.data\)/, 'History navigation must read the current Puck document');
assert.match(studio, /previousHistoryIndex\.current = historyIndex;\s*if \(!pendingHistoryNavigation\.current\) return;\s*pendingHistoryNavigation\.current = false;\s*onSyncEditorHistory\(\{ data: appStateData, histories: history\.histories, index: historyIndex \}\)/, 'Only explicit undo/redo navigation may rehydrate the editor; inserts and reorders must not interrupt an active drag');
assert.match(studio, /pendingHistoryNavigation\.current = true;\s*if \(direction === 'back'\) history\.back\(\);\s*else history\.forward\(\);/, 'Undo and redo controls must mark intentional history navigation before changing the index');
assert.match(studio, /initialHistory=\{editorInitialHistory \|\| undefined\}/, 'History navigation must rehydrate the editor from the preserved history stack');
assert.match(studio, /appendData: false/, 'History rehydration must not append a duplicate state');
assert.match(studio, /<Puck\.Preview id="avio-website-preview" \/>/, 'The preview must remain mounted with a stable wrapper identifier while Puck owns undo and redo history');
assert.match(studio, /transform: `scale\(\$\{zoom\}\)`/, 'Canvas zoom must use CSS transforms so Puck drag-and-drop coordinates remain consistent');

console.log('Website Studio persistence/security contract checks passed.');
