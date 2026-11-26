import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { hasValidAvioImageSignature } from '../src/portal/website-builder/engine/assets';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const nativeStudio = read('src/portal/views/PortalWebsiteStudioNativeBeta.tsx');
const portalApp = read('src/portal/PortalApp.tsx');
const adminPortal = read('src/admin/AdminPortal.tsx');
const adminWebsites = read('src/admin/AdminWebsites.tsx');
const nativeEditor = read('src/portal/website-builder/engine/AvioNativeEditor.tsx');
const nativeWorkspace = read('src/portal/website-builder/engine/AvioNativeSiteWorkspace.tsx');
const registry = read('src/portal/website-builder/engine/registry.ts');
const templates = read('src/portal/website-builder/engine/templates.ts');
const manifest = read('src/portal/website-builder/engine/site.ts');
const publisher = read('server/cloudflareStaticAssetsPublisher.ts');
const repository = read('server/githubWebsiteRepository.ts');
const packageJson = JSON.parse(read('package.json'));
const bunLock = read('bun.lock');
const migration = read('supabase/migrations/20261126010146_website_builder_core.sql');
const nativeExtensions = read('supabase/migrations/20261126010200_website_builder_native_extensions.sql');
const siteEngine = read('src/portal/website-builder/engine/site.ts');
const documentEngine = read('src/portal/website-builder/engine/document.ts');

for (const table of ['website_sites', 'website_pages', 'website_page_revisions', 'website_assets']) {
  assert.match(migration, new RegExp('create table if not exists public\\.' + table));
  assert.match(migration, new RegExp('alter table public\\.' + table + ' enable row level security'));
  assert.match(migration, new RegExp('revoke all on table public\\.' + table + ' from anon, authenticated'));
  assert.match(migration, new RegExp('grant all on table public\\.' + table + ' to service_role'));
}
assert.ok(migration.includes('create or replace function public.save_website_page_revision'));
assert.ok(migration.toLowerCase().includes('security invoker'));
assert.ok(migration.includes('revision = revision + 1'));
assert.ok(migration.includes('octet_length(p_data::text) > 81920'));
assert.ok(migration.includes('revoke all on function public.save_website_page_revision') && migration.includes('from public, anon, authenticated'));
assert.ok(migration.includes('grant execute on function public.save_website_page_revision') && migration.includes('to service_role'));

// Server-only API imports must remain resolvable by Node's native ESM loader.
assert.ok(routes.includes("engine/site.js'"));
assert.ok(routes.includes("engine/assets.js'"));
assert.ok(siteEngine.includes("from './document.js'"));
assert.ok(siteEngine.includes("from './templates.js'"));
assert.ok(siteEngine.includes("from './theme.js'"));
assert.ok(documentEngine.includes("from './registry.js'"));
assert.ok(documentEngine.includes("} from './types.js'"));
assert.ok(templates.includes("from './registry.js'"));

assert.ok(routes.includes('function jsonByteLength(value: unknown): number') && routes.includes('Buffer.byteLength'));
assert.ok(routes.includes('jsonByteLength(homepageData) > MAX_PAGE_BYTES'));
assert.ok(routes.includes('jsonByteLength(data) > MAX_PAGE_BYTES'));
assert.ok(routes.includes("code === '42703'"));
assert.ok(routes.includes("router.post('/website-builder/sites'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/pages'"));
assert.ok(routes.includes("router.delete('/website-builder/pages/:pageId'"));
assert.ok(routes.includes("router.post('/website-builder/pages/:pageId/restore/:revision'"));
assert.ok(routes.includes("router.patch('/website-builder/pages/:pageId/metadata'"));
assert.ok(routes.includes("router.post('/website-builder/pages/:pageId/duplicate'"));
assert.ok(routes.includes("router.post('/website-builder/pages/:pageId/homepage'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/pages/reorder'"));
assert.ok(routes.includes("router.put('/website-builder/sites/:siteId/manifest'"));

const restoreStart = routes.indexOf("router.post('/website-builder/pages/:pageId/restore/:revision'");
assert.notEqual(restoreStart, -1, 'Revision restore route must exist');
const restoreRoute = routes.slice(restoreStart);
const ownershipCheck = restoreRoute.indexOf('canAccessSite(supabase, page.site_id, req)');
const snapshotRead = restoreRoute.indexOf("from('website_page_revisions')");
assert.ok(ownershipCheck >= 0 && snapshotRead > ownershipCheck,
  'Restore must verify site ownership before reading the revision snapshot');

assert.ok(nativeStudio.includes('importLegacyWebsitePage'));
assert.ok(nativeStudio.includes("websiteBuilderRequest<{ clients: AdminClientOption[] }>('/admin/clients')"));
assert.ok(nativeStudio.includes('clientId: selectedClientId'));
assert.ok(nativeStudio.includes('selectClient'));
assert.ok(nativeStudio.includes('selectSite'));
assert.ok(nativeStudio.includes('AvioNativeEditor'));
assert.ok(nativeStudio.includes('onCreatePage={createPage}'));
assert.ok(nativeStudio.includes('onDeletePage={deletePage}'));
assert.ok(nativeStudio.includes('onRenamePage={renamePage}'));
assert.ok(nativeStudio.includes('onDuplicatePage={duplicatePage}'));
assert.ok(nativeStudio.includes('onSetHomepage={setHomepage}'));
assert.ok(nativeStudio.includes('onMovePage={site.manifest_revision !== undefined ? movePage : undefined}'));
assert.ok(nativeStudio.includes('siteManifestEnabled={site.manifest_revision !== undefined}'));
assert.ok(nativeStudio.includes('onUploadAsset={site.manifest_revision !== undefined ? uploadAsset : undefined}'));
assert.ok(nativeStudio.includes('onLoadHistory={loadHistory}'));
assert.ok(nativeStudio.includes('uploadToSignedUrl'));
assert.ok(nativeStudio.includes('onUploadAsset={uploadAsset}'));
assert.ok(nativeStudio.includes('expectedRevision: currentPage.revision'));
assert.ok(nativeStudio.includes('hasChanges || saving'));
assert.ok(portalApp.includes('PortalWebsiteStudioNativeBeta'));
assert.ok(adminPortal.includes("path === '/admin/website-studio'"));
assert.ok(adminPortal.includes('PortalWebsiteStudioNativeBeta'));
assert.ok(adminWebsites.includes("navigate('/admin/website-studio')"));
assert.ok(!portalApp.includes('studio-legacy'));
assert.ok(!portalApp.includes('PortalWebsiteStudioLegacy'));
assert.ok(nativeEditor.includes('undo'));
assert.ok(nativeEditor.includes('redo'));
assert.ok(nativeEditor.includes('onRenamePage'));
assert.ok(nativeEditor.includes('onDuplicatePage'));
assert.ok(nativeEditor.includes('onSetHomepage'));
assert.ok(nativeEditor.includes('onMovePage'));
assert.ok(nativeEditor.includes('siteManifestEnabled ?'));
assert.ok(nativeEditor.includes('editingPageSlug'));
assert.ok(nativeWorkspace.includes('onCreatePage'));
assert.ok(nativeWorkspace.includes('onDeletePage'));

for (const component of ['PageRoot', 'Section', 'Container', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Button', 'Image', 'Navigation', 'Footer']) {
  assert.ok(registry.includes(component), 'Native component registry must include ' + component);
}
assert.ok(templates.includes('header'));
assert.ok(templates.includes('footer'));
assert.ok(templates.includes('section'));
assert.ok(manifest.includes('validateAvioSiteManifest'));

assert.ok(packageJson.dependencies['@puckeditor/core'] === undefined, 'The Puck runtime must not be a production dependency.');
assert.ok(!bunLock.includes('"@puckeditor/core"'), 'The Bun lockfile must not retain the Puck runtime.');
assert.ok(!existsSync('src/portal/views/PortalWebsiteStudioBeta.tsx'), 'The retired Puck editor must be deleted.');
assert.ok(!existsSync('src/portal/views/website-studio.css'), 'The retired Puck stylesheet must be deleted.');
assert.ok(!existsSync('src/portal/website-builder/websitePuckConfig.tsx'), 'The retired Puck component config must be deleted.');

assert.ok(routes.includes("router.get('/website-builder/sites/:siteId/assets'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/assets/upload-url'"));
assert.ok(routes.includes('createSignedUploadUrl'));
assert.ok(routes.includes('createSignedUrl(asset.storage_path, 60 * 60)'));
assert.ok(routes.includes('createSignedUrl(storageKey, 60 * 60)'));
assert.ok(!routes.includes('getPublicUrl'), 'Private website assets must never rely on public bucket URLs.');
assert.ok(routes.includes(".download(storageKey)"));
assert.ok(routes.includes('hasValidAvioImageSignature(uploadedBytes, mimeType)'));
const pngSignature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
assert.equal(hasValidAvioImageSignature(pngSignature, 'image/png'), true);
assert.equal(hasValidAvioImageSignature(pngSignature, 'image/jpeg'), false);
assert.equal(hasValidAvioImageSignature(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]), 'image/jpeg'), true);
assert.ok(routes.includes("router.delete('/website-builder/sites/:siteId/assets/:assetId'"));
assert.ok(routes.includes("if (page.is_homepage) return fail(res, 409"));
assert.ok(routes.includes("A website must keep at least one page."));

assert.ok(repository.includes('ensurePrivateRepository'));
assert.ok(repository.includes("ownerType: 'user' | 'organization'"));
assert.ok(repository.includes("'/user/repos'"));
assert.ok(repository.includes("'/orgs/' + this.owner + '/repos'"));
assert.ok(repository.includes('input.branch || repository.default_branch || \'main\''));
assert.ok(repository.includes('repository.full_name.split(\'/\')[0]'));
assert.ok(repository.includes('commitExport'));
assert.ok(publisher.includes('assets-upload-session'));
assert.ok(publisher.includes('workers/assets/upload'));
assert.ok(publisher.includes('/versions'));
assert.ok(publisher.includes('/deployments'));
assert.ok(publisher.includes('rollback'));
assert.ok(nativeExtensions.includes('save_website_site_manifest'));
assert.ok(nativeExtensions.includes('set_website_homepage'));
assert.ok(nativeExtensions.includes('reorder_website_pages'));
assert.ok(nativeExtensions.includes("'website-assets'"));
assert.ok(nativeExtensions.includes('insert into storage.buckets'));
assert.ok(nativeExtensions.includes('file_size_limit'));
assert.ok(nativeExtensions.includes('public = false'));
assert.ok(nativeExtensions.includes("false"));
for (const table of ['website_site_repositories', 'website_releases', 'website_deployments', 'website_site_domains']) {
  assert.ok(nativeExtensions.includes('create table if not exists public.' + table));
  assert.ok(nativeExtensions.includes('alter table public.' + table + ' force row level security'));
  assert.ok(nativeExtensions.includes('grant all on table public.' + table + ' to service_role'));
}

console.log('AVIO Website Builder persistence, security, native-runtime and publishing-contract checks passed.');
