import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const studio = read('src/portal/views/PortalWebsiteStudioBeta.tsx');
const builderConfig = read('src/portal/website-builder/websitePuckConfig.tsx');
const studioCss = read('src/portal/views/website-studio.css');
const sitePartSource = builderConfig.split('export const websiteSitePartTemplates = [')[1] || '';
const migration = read('supabase/migrations/20261126010146_website_builder_core.sql');
const nativeManifestMigration = read('supabase/migrations/20261126030000_website_builder_native_manifest.sql');
const assetStorageMigration = read('supabase/migrations/20261126030100_website_builder_asset_storage.sql');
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

assert.match(nativeManifestMigration, /add column if not exists manifest jsonb/i);
assert.match(nativeManifestMigration, /add column if not exists manifest_revision integer/i);
assert.match(nativeManifestMigration, /create table if not exists public\.website_site_revisions/i);
assert.match(nativeManifestMigration, /create or replace function public\.save_website_site_manifest/i);
assert.match(nativeManifestMigration, /security invoker/i);
assert.match(nativeManifestMigration, /octet_length\(p_manifest::text\) > 262144/);
assert.match(nativeManifestMigration, /revoke all on function public\.save_website_site_manifest[\s\S]*from public, anon, authenticated/i);
assert.match(nativeManifestMigration, /grant execute on function public\.save_website_site_manifest[\s\S]*to service_role/i);
assert.match(routes, /router\.put\('\/website-builder\/sites\/:siteId\/manifest'/);
assert.match(routes, /validateAvioSiteManifest\(manifest\)/);
assert.match(routes, /save_website_site_manifest/);
assert.match(nativeStudio, /importLegacyPuckPage/, 'Native Studio must import existing Puck pages through the compatibility adapter.');
assert.match(nativeStudio, /AvioNativeEditor/, 'The native route must use the AVIO-owned editor.');
assert.doesNotMatch(nativeStudio, /@puckeditor\/core|from ['"]\.\/websitePuckConfig/, 'The native Studio route must not import Puck.');
assert.match(portalApp, /PortalWebsiteStudioNativeBeta/, 'The primary Website Studio route must load the native editor.');
assert.match(portalApp, /studio-legacy/, 'The old editor remains available only on a separate legacy route during migration.');

assert.match(assetStorageMigration, /insert into storage\.buckets/i);
assert.match(assetStorageMigration, /'website-assets',[\s\S]*false[\s\S]*20971520/);
assert.match(assetStorageMigration, /image\/jpeg[\s\S]*image\/png[\s\S]*image\/webp[\s\S]*image\/avif[\s\S]*image\/gif/);
assert.match(routes, /router\.get\('\/website-builder\/sites\/:siteId\/assets'/);
assert.match(routes, /router\.post\('\/website-builder\/sites\/:siteId\/assets\/upload-url'/);
assert.match(routes, /createSignedUploadUrl/);
assert.match(routes, /createSignedUrls/);
assert.match(routes, /router\.delete\('\/website-builder\/sites\/:siteId\/assets\/:assetId'/);
assert.match(nativeStudio, /uploadToSignedUrl/);
assert.match(nativeStudio, /onUploadAsset=\{uploadAsset\}/);


