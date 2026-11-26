import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasValidAvioImageSignature } from '../src/portal/website-builder/engine/assets';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const studio = read('src/portal/views/PortalWebsiteStudioBeta.tsx');
const builderConfig = read('src/portal/website-builder/websitePuckConfig.tsx');
const studioCss = read('src/portal/views/website-studio.css');
const sitePartSource = builderConfig.split('export const websiteSitePartTemplates = [')[1] || '';
const migration = read('supabase/migrations/20261126010146_website_builder_core.sql');
const nativeStudio = read('src/portal/views/PortalWebsiteStudioNativeBeta.tsx');
const portalApp = read('src/portal/PortalApp.tsx');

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

assert.match(studio, /history\.back\(\)/, 'Undo must use Puck native history navigation');
assert.match(studio, /history\.forward\(\)/, 'Redo must use Puck native history navigation');
assert.doesNotMatch(studio, /onSyncEditorHistory|pendingHistoryNavigation|editorInitialHistory/, 'History navigation must not remount Puck; native history updates the existing editor instance');
assert.match(studio, /key=\{page\.id \+ ':' \+ editorInstanceVersion\}/, 'Puck may remount only for page changes or explicit revision restore');
assert.match(studio, /<Puck\.Preview id="avio-website-preview" \/>/, 'The preview must remain mounted with a stable wrapper identifier');
assert.match(studio, /transform: `scale\(\$\{zoom\}\)`/, 'Canvas zoom must use CSS transforms so Puck drag-and-drop coordinates remain consistent');

console.log('Website Studio persistence/security contract checks passed.');

assert.match(builderConfig, /contentEditable = true/, 'Core website text fields must support direct inline canvas editing');
assert.match(builderConfig, /HeroSection: \['eyebrow', 'title', 'description', 'buttonLabel'\]/, 'Hero copy and CTA labels must be inline editable');
assert.match(builderConfig, /Heading: \['text'\]/, 'Standalone heading blocks must be inline editable');
assert.match(builderConfig, /Paragraph: \['text'\]/, 'Paragraph blocks must be inline editable');



assert.match(builderConfig, /siteParts: \{\s*title: 'Site parts'/, 'The Add library must group navigation and footer components as site parts');
assert.match(builderConfig, /title: 'Sections'/, 'The component library must present reusable sections as a primary category');
const sitePartDefinitions = sitePartSource.split('];')[0] || '';
assert.equal((sitePartDefinitions.match(/kind: 'header'/g) || []).length, 10, 'The design library must contain ten header presets');
assert.equal((sitePartDefinitions.match(/kind: 'footer'/g) || []).length, 10, 'The design library must contain ten footer presets');
assert.match(studio, /applySitePart/, 'Site part cards must apply a selected design to the current page');
assert.match(studio, /variant: template\.variant/, 'Applying a site part must preserve its selected layout variant');
assert.match(studioCss, /avio-site-navigation--centered/, 'Header presets must have distinct responsive layout styling');
assert.match(studioCss, /avio-site-footer--sitemap/, 'Footer presets must have distinct responsive layout styling');

console.log('Website builder contract checks passed.');

// Site manifest and media storage schema extensions are deferred until separately approved.
// Runtime routes remain fail-closed when those extensions are not installed.
assert.ok(routes.includes("router.put('/website-builder/sites/:siteId/manifest'"));
assert.ok(routes.includes('validateAvioSiteManifest(manifest)'));
assert.ok(routes.includes('save_website_site_manifest'));
assert.ok(routes.includes('storage is not installed or is out of date'));
assert.ok(nativeStudio.includes('importLegacyPuckPage'));
assert.ok(nativeStudio.includes('AvioNativeEditor'));
assert.ok(!nativeStudio.includes('@puckeditor/core') && !nativeStudio.includes('websitePuckConfig'));
assert.ok(portalApp.includes('PortalWebsiteStudioNativeBeta'));
assert.ok(portalApp.includes('studio-legacy'));
assert.ok(routes.includes("router.get('/website-builder/sites/:siteId/assets'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/assets/upload-url'"));
assert.ok(routes.includes('createSignedUploadUrl'));
assert.ok(routes.includes('createSignedUrl(asset.storage_path, 60 * 60)'));
assert.ok(routes.includes('createSignedUrl(storageKey, 60 * 60)'));
assert.ok(!routes.includes('getPublicUrl'), 'Private website assets must never rely on public bucket URLs.');
assert.ok(routes.includes(".download(storageKey)"), 'Uploaded media bytes must be inspected before registering metadata.');
assert.ok(routes.includes('hasValidAvioImageSignature(uploadedBytes, mimeType)'), 'The server must reject MIME spoofing by checking file signatures.');
const pngSignature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
assert.equal(hasValidAvioImageSignature(pngSignature, 'image/png'), true);
assert.equal(hasValidAvioImageSignature(pngSignature, 'image/jpeg'), false);
assert.equal(hasValidAvioImageSignature(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]), 'image/jpeg'), true);
assert.ok(routes.includes("router.delete('/website-builder/sites/:siteId/assets/:assetId'"));
assert.ok(nativeStudio.includes('uploadToSignedUrl'));
assert.ok(nativeStudio.includes('onUploadAsset={uploadAsset}'));

assert.ok(routes.includes("router.delete('/website-builder/pages/:pageId'"));
assert.ok(routes.includes("if (page.is_homepage) return fail(res, 409"));
assert.ok(routes.includes("if ((count ?? 0) <= 1) return fail(res, 409, 'A website must keep at least one page.')"));
