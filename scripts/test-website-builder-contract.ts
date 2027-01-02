import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { filterAvioAssets, hasValidAvioImageSignature, isAvioAssetInUse } from '../src/portal/website-builder/engine/assets';

const read = (path: string) => readFileSync(path, 'utf8');
const routes = read('server/websiteBuilderRoutes.ts');
const nativeStudio = read('src/portal/views/PortalWebsiteStudioNativeBeta.tsx');
const websiteEnquiries = read('src/portal/views/PortalWebsiteEnquiries.tsx');
const enquiryMigration = read('supabase/migrations/20261223074632_website_enquiries.sql');
const enquiryService = read('server/websiteEnquiryService.ts');
const appServer = read('server/app.ts');
const platformBeta = read('src/portal/views/PortalWebsitePlatformBeta.tsx');
const clientWebsiteWorkspace = read('src/portal/views/PortalWebsite.tsx');
const websiteServices = read('src/portal/views/PortalWebsiteServices.tsx');
const portalApp = read('src/portal/PortalApp.tsx');
const adminPortal = read('src/admin/AdminPortal.tsx');
const adminWebsites = read('src/admin/AdminWebsites.tsx');
const nativeEditor = read('src/portal/website-builder/engine/AvioNativeEditor.tsx');
const nativePageRenderer = read('src/portal/website-builder/engine/AvioPageRenderer.tsx');
const inspectorControls = read('src/portal/website-builder/engine/InspectorControls.tsx');
const stylePresets = read('src/portal/website-builder/engine/stylePresets.ts');
const nativeTypes = read('src/portal/website-builder/engine/types.ts');
const nativeDocument = read('src/portal/website-builder/engine/document.ts');
const nativeEditorCss = read('src/portal/website-builder/engine/native-editor.css');
const nativeWorkspace = read('src/portal/website-builder/engine/AvioNativeSiteWorkspace.tsx');
const siteStarters = read('src/portal/website-builder/engine/siteStarters.ts');
const nativeTemplates = read('src/portal/website-builder/engine/templates.ts');
const registry = read('src/portal/website-builder/engine/registry.ts');
const templates = read('src/portal/website-builder/engine/templates.ts');
const manifest = read('src/portal/website-builder/engine/site.ts');
const publisher = read('server/cloudflareStaticAssetsPublisher.ts');
const repository = read('server/githubWebsiteRepository.ts');
const packageJson = JSON.parse(read('package.json'));
const bunLock = read('bun.lock');
const migration = read('supabase/migrations/20261126010146_website_builder_core.sql');
const nativeExtensions = read('supabase/migrations/20261223074612_website_builder_native_extensions.sql');
const siteEngine = read('src/portal/website-builder/engine/site.ts');
const documentEngine = read('src/portal/website-builder/engine/document.ts');


assert.ok(enquiryMigration.includes('create table if not exists public.website_enquiries'));
assert.match(enquiryMigration, /enable row level security/);
assert.match(enquiryMigration, /force row level security/);
assert.ok(enquiryMigration.includes('revoke all on table public.website_enquiries from public, anon, authenticated'));
assert.ok(enquiryMigration.includes('grant all on table public.website_enquiries to service_role'));
assert.ok(enquiryService.includes("eq('verification_status', 'verified')"));
assert.ok(enquiryService.includes("eq('ssl_status', 'active')"));
assert.ok(enquiryService.includes("site.status !== 'published'"));
assert.ok(enquiryService.includes('normalized.honeypot'));
assert.ok(appServer.includes("app.post('/api/website-builder/enquiries', contactLimiter"));
assert.ok(routes.includes("router.get('/website-builder/sites/:siteId/enquiries'"));
assert.ok(routes.includes("router.patch('/website-builder/enquiries/:enquiryId/status'"));
assert.ok(!nativeStudio.includes('avio-native-enquiry-toolbar') && !nativeStudio.includes('avio-native-enquiry-panel'), 'Website enquiries must stay outside the editing workspace.');
assert.ok(websiteEnquiries.includes("'/website-builder/sites/' + encodeURIComponent(selectedSiteId) + '/enquiries?limit=100'"));
assert.ok(websiteEnquiries.includes("'/website-builder/enquiries/' + encodeURIComponent(enquiryId) + '/status'"));
assert.ok(appServer.includes("'/api/website-builder/enquiries'"));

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
assert.ok(!nativeStudio.includes('aria-label="Website selector"'), 'Studio must not expose a second website selector; select the site in My Websites before entering the builder.');
assert.ok(nativeStudio.includes('AvioNativeEditor'));
assert.ok(nativeStudio.includes('path.startsWith(\'/admin/\')'), 'Studio must enforce route-scoped dual-role admin access.');
assert.ok(routes.includes('requestedPortalRole') && routes.includes("req.clientUser.role !== 'admin'"), 'Server routes must enforce X-Portal-Role and client role scoping.');
assert.ok(nativeStudio.includes('onCreatePage={createPage}'));
assert.ok(nativeStudio.includes('onDeletePage={deletePage}'));
assert.ok(nativeStudio.includes('onRenamePage={renamePage}'));
assert.ok(nativeStudio.includes('onDuplicatePage={duplicatePage}'));
assert.ok(nativeStudio.includes('onSetHomepage={site.manifest_revision !== undefined ? setHomepage : undefined}'));
assert.ok(nativeStudio.includes('onMovePage={site.manifest_revision !== undefined ? movePage : undefined}'));
assert.ok(nativeStudio.includes('siteManifestEnabled={site.manifest_revision !== undefined}'));
assert.ok(nativeStudio.includes('onUploadAsset={site.manifest_revision !== undefined ? uploadAsset : undefined}'));
assert.ok(nativeStudio.includes('onUpdateAssetAlt={site.manifest_revision !== undefined ? updateAssetAlt : undefined}'));
assert.ok(nativeStudio.includes('onDeleteAsset={site.manifest_revision !== undefined ? deleteAsset : undefined}'));
assert.ok(nativeStudio.includes('onLoadPreviewPage={loadPreviewPage}'));
assert.ok(nativeStudio.includes('onLoadHistory={loadHistory}'));
assert.ok(nativeStudio.includes('uploadToSignedUrl'));
assert.ok(nativeStudio.includes('expectedRevision: currentPage.revision'));
assert.ok(nativeStudio.includes('dirtyRef.current || saving || savingRef.current'), 'Website/client switching must block synchronously when edits are dirty or a save is active.');
assert.ok(!platformBeta.toLowerCase().includes('puck'), 'PortalWebsitePlatformBeta must describe AVIO native Website Studio rather than Puck.');
assert.ok(portalApp.includes('PortalWebsiteStudioNativeBeta'));
assert.ok(clientWebsiteWorkspace.includes("'/website-builder/sites'"), 'My Websites must use the authoritative website_sites-backed inventory API.');
assert.ok(clientWebsiteWorkspace.includes("'/domains'"), 'Website cards must use the domain inventory API for real verification and SSL states.');
assert.ok(clientWebsiteWorkspace.includes("'/portal/website/studio?siteId='"), 'Each website must open Studio with the correct site selected.');
assert.ok(clientWebsiteWorkspace.includes("'/portal/domains?'"), 'Each website must open Domains & DNS with its site context preserved.');
assert.ok(clientWebsiteWorkspace.includes("navigate('/portal/website/studio')"), 'The empty state must provide a working path into website creation.');
assert.ok(clientWebsiteWorkspace.includes("navigate('/portal/website/studio?new=1')"), 'The Create website action must enter the new-site flow rather than reopening the first existing site.');
assert.ok(nativeStudio.includes("getSearchParam('new') === '1'") && nativeStudio.includes('requestedNewWebsite'), 'Studio must honour a create-new-site deep link.');
assert.ok(portalApp.includes('pageTitle="Websites"') && portalApp.includes("path === '/portal/website/services'"), 'The client portal must separate website management from legacy service agreements.');
assert.ok(websiteServices.includes('export function PortalWebsiteServices()'), 'Existing service-agreement functionality must remain accessible after the workspace redesign.');
assert.ok(nativeStudio.includes("getSearchParam('siteId')") && nativeStudio.includes('requestedSiteId'), 'Studio must open the website selected from My Websites or Domains & DNS.');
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
assert.ok(nativeEditor.includes('autosaveDelayMs'));
assert.ok(nativePageRenderer.includes('onDrop={interactive ?') && nativePageRenderer.includes('else if (intent.componentType) onInsertComponent?.(intent.componentType, intent.targetId, intent.position)'), 'Canvas drag-and-drop must route compatible block drops into the editor insertion command.');
assert.ok(nativePageRenderer.includes('disableSubmission = interactive || previewMode'), 'Contact forms must not submit from the editor or draft preview.');
assert.ok(nativePageRenderer.includes('role="group" aria-label="Contact form preview"') && nativePageRenderer.includes("type={disableSubmission ? 'button' : 'submit'}"), 'Draft forms must render without a form element or submit-capable control.');
assert.ok(nativeEditor.includes('previewMode') && nativeEditor.includes("'ContactForm'"), 'Draft preview must opt into safe form mode and expose the approved contact form block.');
assert.ok(registry.includes("type: 'NavigationLink'") && registry.includes('An individual editable navigation link.') && nativeEditor.includes("selectedNode.type === 'NavigationLink'"), 'Global navigation must use individual validated modules with editable labels and destinations.');
assert.ok(nativeEditor.includes("globalPartEditingKind && <><h3>Site</h3>") && nativeEditor.includes("(blockCategory === 'all' || blockCategory === 'site')") && nativeEditor.includes("['NavigationLink']"), 'The global-part block palette must let users insert navigation links as independent elements without exposing site-only blocks in ordinary page content.');
assert.ok(nativePageRenderer.includes("childNodes(node, document, 'columns', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode") && nativePageRenderer.includes("childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode"), 'Preview mode must propagate through nested rows, columns, sections and global-part slots.');
assert.ok(nativePageRenderer.includes("case 'Row':") && nativePageRenderer.includes("case 'Column':"), 'The native renderer must support explicit row and column layout nodes.');
assert.ok(registry.includes('url: isSafeUrl'), 'Button destinations must be validated against safe URL protocols.');
assert.ok(registry.includes('anchorId: isSafeAnchorId'), 'Section and container anchor IDs must be validated.');
assert.ok(documentEngine.includes('duplicate_anchor_id'), 'A page must reject duplicate fragment anchor IDs.');
assert.ok(nativePageRenderer.includes("id={stringProp(node, 'anchorId') || undefined}"), 'Section and container anchor IDs must render as real fragment targets.');
assert.ok(nativePageRenderer.includes("background: stringProp(node, 'background', 'transparent')") && nativePageRenderer.includes("maxWidth: stringProp(node, 'contentWidth', '1200px')") && nativePageRenderer.includes("maxWidth: stringProp(node, 'maxWidth', '1200px')"), 'Section background/content width and Container max width must affect rendered layout.');
assert.ok(nativePageRenderer.includes('gridTemplateColumns: styles.gridTemplateColumns') && nativePageRenderer.includes('flexDirection: styles.flexDirection'), 'Advanced layout styles must override Grid, Stack and Flex defaults in the renderer.');
assert.ok(nativeEditor.includes('CssLengthControl label="Grid gap"') || nativeEditor.includes('<span>Grid gap</span>'), 'Grid spacing must be editable from the Grid inspector.');
assert.ok(nativeEditor.includes('Button destination') && nativeEditor.includes('HTML anchor ID'), 'The inspector must expose button destinations and section anchors.');
assert.ok(nativeEditorCss.includes('.avio-native-canvas--interactive .avio-native-column:empty{min-height:'), 'Empty columns must expose a visible drop target in the editor.');
assert.ok(nativeEditor.includes("['Section', 'Container', 'Row', 'Column', 'Stack'"), 'The block palette must expose row and column layout primitives.');
assert.ok(nativePageRenderer.includes('data-avio-drop-position') && nativeEditorCss.includes('[data-avio-drop-position="inside"]'), 'Canvas drag-and-drop must show a visible insertion target.');
assert.ok(nativeEditor.includes('latestDocumentRef.current') && nativeEditor.includes('latestSiteManifestRef.current'), 'Autosave must detect edits made while a save request is in flight.');
assert.ok(nativeEditor.includes('const hasNewerChanges = latestSnapshot !== savedSnapshot') && nativeEditor.includes('if (!hasNewerChanges)') && nativeEditor.includes('New changes need saving') && nativeEditor.includes('followUpSaveRef.current = true'), 'Autosave must preserve newer local recovery drafts instead of clearing them after an older save completes.');
assert.ok(nativeEditor.includes('evaluateAvioLocalDraftRecovery'));
assert.ok(nativeEditor.includes('AvioSiteRenderer'));
assert.ok(nativeEditor.includes('editablePartNodes'), 'Legacy global parts must be normalized with newly declared slots before entering the shared editor.');
assert.ok(nativeEditor.includes('globalPartEditingKind && selectedId === document.rootNodeId') && nativeEditor.includes('(globalPartEditingKind && selectedNode.id === document.rootNodeId)'), 'The temporary page wrapper must never accept sibling insertions or pasted content during global-part editing.');
assert.ok(nativeEditor.includes('onMoveNode={handleMoveNode}') && nativeEditor.includes('onInsertComponent={handleInsertComponent}'), 'Global parts must use the shared move and insert command handlers.');
assert.ok(registry.includes("Navigation: component({") && registry.includes("Footer: component({"));
assert.ok((registry.match(/slots: \{ content: \{ label: 'Content'/g) ?? []).length >= 2, 'Navigation and Footer must expose nested content slots.');
assert.ok((nativePageRenderer.match(/childNodes\(node, document, 'content'/g) ?? []).length >= 4, 'Navigation and Footer must render their nested content in both global and page contexts.');
assert.ok(nativeWorkspace.includes('onCreatePage'));
assert.ok(nativeWorkspace.includes('onDeletePage'));
assert.ok(nativeWorkspace.includes('previewPages={pages}'));

for (const component of ['PageRoot', 'Section', 'Container', 'Row', 'Column', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Button', 'Image', 'Navigation', 'Footer']) {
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
assert.ok(routes.includes("router.patch('/website-builder/sites/:siteId/assets/:assetId'"));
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
assert.ok(nativeExtensions.includes('begin;') && nativeExtensions.includes('commit;'), 'Migration must execute atomically inside begin/commit.');
assert.ok(nativeExtensions.includes('save_website_site_manifest'));
assert.ok(nativeExtensions.includes('262144'), 'Manifest size limit in SQL must align with 256 KB engine cap.');
assert.ok(nativeExtensions.includes("'image/avif'"), 'Storage bucket MIME allowlist must include image/avif.');
assert.ok(nativeExtensions.includes('set_website_homepage'));
assert.ok(nativeExtensions.includes('reorder_website_pages'));
assert.ok(nativeExtensions.includes("'website-assets'"));
assert.ok(nativeExtensions.includes('insert into storage.buckets'));
assert.ok(nativeExtensions.includes('file_size_limit'));
assert.ok(nativeExtensions.includes('public = false'));
assert.ok(nativeExtensions.includes('add column if not exists archived_at timestamptz'), 'website_sites must support archived_at soft-archival.');
assert.ok(
  !/add\s+column[^\n;]*\bproject_id\b|\(\s*project_id\s*\)|idx_website_sites_project_id/i.test(nativeExtensions),
  'website_sites and extension migration must not introduce a nonexistent project_id column or index.'
);
assert.match(nativeExtensions, /website_releases[\s\S]*site_id uuid not null references public\.website_sites\(id\) on delete restrict/, 'website_releases.site_id must use ON DELETE RESTRICT to avoid contradicting the DELETE immutability trigger.');
assert.match(nativeExtensions, /website_deployments[\s\S]*site_id uuid not null references public\.website_sites\(id\) on delete restrict/, 'website_deployments.site_id must use ON DELETE RESTRICT for consistent release/deployment retention.');
assert.match(nativeExtensions, /website_deployments[\s\S]*release_id uuid not null references public\.website_releases\(id\) on delete restrict/);
assert.ok(nativeExtensions.includes("if tg_op = 'DELETE'") && nativeExtensions.includes('new.id is distinct from old.id'), 'Release immutability trigger must block DELETE and protect id + all snapshot columns.');
assert.ok(nativeExtensions.includes('revoke all on function public.prevent_website_release_snapshot_mutation() from public, anon, authenticated'));
for (const fkIndex of [
  'idx_website_sites_created_by',
  'idx_website_sites_updated_by',
  'idx_website_pages_created_by',
  'idx_website_pages_updated_by',
  'idx_website_page_revisions_created_by',
  'idx_website_assets_created_by',
  'idx_website_site_repositories_created_by',
  'idx_website_releases_created_by',
  'idx_website_deployments_release_id',
  'idx_website_deployments_created_by',
]) {
  assert.ok(nativeExtensions.includes('create index if not exists ' + fkIndex), 'Missing expected FK index: ' + fkIndex);
  assert.ok(!new RegExp(fkIndex + '[\\s\\S]{0,120}where\\s', 'i').test(nativeExtensions), 'FK index ' + fkIndex + ' must be non-partial for Supabase advisor compatibility.');
}
for (const table of ['website_site_repositories', 'website_releases', 'website_deployments', 'website_site_domains']) {
  assert.ok(nativeExtensions.includes('create table if not exists public.' + table));
  assert.ok(nativeExtensions.includes('alter table public.' + table + ' enable row level security'));
  assert.ok(nativeExtensions.includes('alter table public.' + table + ' force row level security'));
  assert.ok(nativeExtensions.includes('revoke all on table public.' + table + ' from public, anon, authenticated'));
  assert.ok(nativeExtensions.includes('grant all on table public.' + table + ' to service_role'));
}

// Stage 1.1: Full-screen Website Studio workspace invariants across Client & Admin portals
const portalLayout = read('src/portal/PortalLayout.tsx');
const adminLayout = read('src/admin/AdminLayout.tsx');
const routerContext = read('src/router/RouterContext.tsx');
const nativeLab = read('src/portal/views/PortalWebsiteStudioNativeLab.tsx');
const nativeCss = read('src/portal/website-builder/engine/native-editor.css');

assert.ok(portalLayout.includes('if (immersive)') && portalLayout.includes('avio-immersive-portal') && portalLayout.includes('h-[100dvh]'),
  'PortalLayout must bypass sidebar/topbar/max-w-6xl chrome in immersive full-screen mode.');
assert.ok(portalLayout.includes("html.style.overflow = 'hidden'") && portalLayout.includes('html.style.overflow = prevHtmlOverflow'),
  'PortalLayout must lock outer page scroll in immersive mode and restore it on exit.');
assert.ok(adminLayout.includes('immersive?: boolean') && adminLayout.includes('if (immersive)') && adminLayout.includes('AdminErrorBoundary'),
  'AdminLayout must support immersive full-screen mode while preserving AdminErrorBoundary.');
assert.ok(adminLayout.includes("html.style.overflow = 'hidden'") && adminLayout.includes('html.style.overflow = prevHtmlOverflow'),
  'AdminLayout must lock outer page scroll in immersive mode and restore it on exit.');

const adminStudioSlice = adminPortal.slice(adminPortal.indexOf("path === '/admin/website-studio'"), adminPortal.indexOf("path === '/admin/services'"));
assert.ok(adminStudioSlice.includes('immersive'), 'Admin /admin/website-studio route must mount AdminLayout in immersive full-screen mode.');
assert.ok(portalApp.includes("path === '/portal/website/studio'") && portalApp.includes('immersive'),
  'Client /portal/website/studio route must mount PortalLayout in immersive full-screen mode.');
assert.ok(routerContext.includes('previousPath') && routerContext.includes('isStudioRoute'),
  'RouterContext must track previousPath across non-studio routes for accurate Exit behavior.');
assert.ok(nativeStudio.includes('previousPath') && nativeStudio.includes('exitDestination') && nativeStudio.includes('avio-native-studio-host'),
  'PortalWebsiteStudioNativeBeta must support role-scoped Exit navigation and full-height host framing.');
assert.ok(nativeLab.includes('previousPath') && nativeLab.includes('onExit={() => navigate(exitDestination)}') && nativeLab.includes('avio-native-studio-host'),
  'PortalWebsiteStudioNativeLab must expose Exit navigation inside the full-height host frame.');
assert.ok(nativeEditor.includes('avio-native-topbar-center') && nativeEditor.includes('desktopPanelCollapsed') && nativeEditor.includes('avio-native-drawer-backdrop'),
  'AvioNativeEditor must expose topbar device preview controls, collapsible left panel, and responsive drawer backdrop.');
assert.ok(nativeCss.includes('.avio-immersive-portal') && nativeCss.includes('height: 100dvh;') && nativeCss.includes('#3984ff'),
  'native-editor.css must enforce 100dvh full-screen layout and AVIO Graphite/blue-accent tokens.');
assert.ok(!nativeCss.includes('min-height:720px') && !nativeCss.includes('min-height: 720px'),
  'native-editor.css must not enforce a 720px min-height on .avio-native-editor that overflows shorter laptop viewports.');
assert.ok(!nativeCss.includes('top:64px') && !nativeCss.includes('top: 64px'),
  'Responsive studio drawers must be scoped relative to .avio-native-workspace rather than hardcoded top:64px.');
assert.ok(nativeCss.includes('.avio-native-canvas-frame') && nativeCss.includes('background: #ffffff') && nativeCss.includes('color-scheme: light'),
  'Inner website canvas frame must remain isolated to the client website theme/background.');

assert.match(nativeCss, /\.avio-immersive-portal\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/s,
  'Immersive Studio must be fixed to the browser viewport, not constrained by portal parent containers.');
assert.ok(portalLayout.includes("label: 'Websites'") && portalLayout.includes("path: '/portal/website'"),
  'Client portal navigation must expose a single Websites workspace entry.');
assert.ok(platformBeta.includes("'/portal/website/studio'") || platformBeta.includes("navigate('/portal/website/studio')"),
  'The Websites workspace must provide direct access to Website Studio.');
assert.ok(adminLayout.includes("label: 'Website Studio'") && adminLayout.includes("path: '/admin/website-studio'"),
  'Admin portal navigation must provide one-click direct access to Website Studio.');
assert.ok(portalApp.includes('activeTab="website"') && adminStudioSlice.includes('activeTab="website-studio"'),
  'Client Studio must remain grouped under Websites while admin Studio keeps its dedicated navigation identity.');

// Guided builder UX contract: clear tool labels and one focused starting mode at a time.
assert.ok(nativeEditor.includes("['templates', <Sparkles size={17}"), 'The Start tool must be first in the labelled editor rail.');
assert.ok(nativeEditor.includes('className="avio-native-rail-label"') && nativeCss.includes('.avio-native-rail-label'),
  'The editor tool rail must show visible labels instead of icon-only navigation.');
assert.ok(nativeEditor.includes("startMode === 'page'") && nativeEditor.includes("startMode === 'website'") && nativeEditor.includes("startMode === 'sections'"),
  'Start must separate page creation, full website starters and section building into focused modes.');
assert.ok(nativeEditor.includes('Import full page') && nativeEditor.includes('Build website') && nativeEditor.includes('Add section'),
  'Template actions must describe the result clearly.');
assert.ok(nativeEditor.includes('AVIO_SITE_STARTERS.filter((starter) => !templateSearch.trim()'),
  'The website starter library must respect the template search query.');
assert.ok(nativeEditor.includes('avio-native-page-create-trigger') && nativeEditor.includes("setStartMode('page')"),
  'The Pages panel must route new-page creation into the guided Start flow.');
assert.equal((nativeEditor.match(/className="avio-native-page-create"/g) || []).length, 1,
  'The page creation form must exist in one place, not be duplicated across panels.');
assert.ok(nativeCss.includes('.avio-native-start-mode-tabs') && nativeCss.includes('grid-template-columns: 76px'),
  'Guided start modes and the wider labelled rail must have matching responsive styles.');

// Multi-website account contract: site selection and creation happen before entering Studio.
assert.ok(!nativeStudio.includes('aria-label="Website selector"') && !nativeStudio.includes('＋ New website'),
  'Studio must not duplicate the My Websites site selector or website-creation action.');
assert.ok(clientWebsiteWorkspace.includes("'/portal/website/studio?siteId='"),
  'Each website in My Websites must enter Studio with its own site ID.');
assert.ok(clientWebsiteWorkspace.includes("'/portal/website/inquiries?siteId='"),
  'Each website in My Websites must expose its own enquiry inbox.');
assert.ok(adminWebsites.includes("'/admin/website-inquiries'"),
  'Admin website management must expose a separate enquiry inbox.');
assert.ok(adminLayout.includes("label: 'Website enquiries'") && adminLayout.includes("path: '/admin/website-inquiries'"),
  'Admin navigation must provide a dedicated Website enquiries entry.');
assert.ok(portalApp.includes("path === '/portal/website/inquiries'") && adminPortal.includes("path === '/admin/website-inquiries'"),
  'Client and admin portals must route to the separate Website enquiries workspace.');
assert.ok(clientWebsiteWorkspace.includes("navigate('/portal/website/studio?new=1')"),
  'New website creation must start from My Websites rather than inside the editing workspace.');
assert.ok(nativeStudio.includes('const loadId = ++workspaceLoadIdRef.current;') && nativeStudio.includes('if (workspaceLoadIdRef.current !== loadId) return;'),
  'Late page/asset loads from a previously selected website must not replace the current workspace.');
assert.ok(nativeStudio.includes('if (workspaceLoadIdRef.current === loadId) throw error;'),
  'Failures from stale website workspace requests must not surface as errors for the newly selected site.');
assert.ok(nativeStudio.includes('if (dirtyRef.current || saving || savingRef.current)'),
  'Client and website switching must synchronously block while the current page is dirty or saving.');
assert.ok(portalLayout.includes("label: 'Websites'") && portalLayout.includes("path: '/portal/website'"),
  'The client navigation exposes a single Websites entry rather than a separate Website Studio item.');
assert.ok(platformBeta.includes("/portal/website/studio"),
  'The Websites workspace provides a route into Website Studio without a separate sidebar entry.');

// Simplified page creation and visual starting-point contract.
assert.ok(siteStarters.includes('export const AVIO_PAGE_LAYOUTS'), 'The builder must expose complete, editable single-page layouts.');
assert.ok(['Landing page', 'About page', 'Services page', 'Contact page'].every((name) => siteStarters.includes("name: '" + name + "'")),
  'The initial page layout library must cover common business page types.');
assert.ok(['section-hero-split', 'section-features-three', 'section-stats', 'section-testimonials', 'section-cta', 'section-hero-centred', 'section-split-content', 'section-hero-dark', 'section-features-four', 'section-pricing', 'section-faq', 'section-contact-professional'].every((id) => nativeTemplates.includes(id)),
  'Every section referenced by a complete page layout must exist in the editable template catalogue.');
assert.ok(nativeEditor.includes('const applyPageLayout = (layoutId: string)'), 'Users must be able to apply a complete page layout from the Start panel.');
assert.ok(nativeEditor.includes("type: 'batch', commands"), 'Applying a page layout must be one undoable operation.');
assert.ok(nativeEditor.includes('Replace the current page content with the '), 'Replacing an existing page with a layout must require confirmation.');
assert.ok(nativeEditor.includes("useState<NativePanel>(initialCanvasIsEmpty ? 'templates' : 'add')"),
  'An empty page must open the starting choices instead of an empty component list.');
assert.ok(nativeEditor.includes("activePanel === 'templates' ? 'Library'"),
  'The template library must be presented as a guided starting point.');
assert.ok(nativeEditor.includes('Page name') && nativeEditor.includes('Create page'),
  'New pages must have an explicit name field and create action.');
assert.ok(nativeEditor.includes('avio-native-page-start') && nativeEditor.includes('aria-label="Create a page"'),
  'The Start here panel must let users name and create a page without first navigating to the Pages panel.');
assert.ok(nativeEditor.includes('aria-label="Search templates"') && nativeEditor.includes('templateSearch.trim().toLowerCase()'),
  'The Start here panel must provide a working search across page layouts and section templates.');
assert.ok(nativeEditor.includes("draggable={template.category === 'section'}") && nativeEditor.includes("type.startsWith('template:')"),
  'Section template cards must support drag-and-drop insertion onto the page canvas.');
assert.ok(nativePageRenderer.includes("event.dataTransfer.dropEffect = intent.componentType ? 'copy' : 'move';"),
  'Section template copy drags must use a compatible copy drop effect instead of being rejected as move operations.');
assert.ok(nativePageRenderer.includes("componentType?.startsWith('template:') ? 'Section' : componentType"),
  'The canvas must validate section template drops against Section-compatible targets.');
assert.ok(nativePageRenderer.includes("const position: 'inside' | 'before' | 'after' = forcedInside || (acceptsInside && ratio > 0.2 && ratio < 0.8)") && nativePageRenderer.includes('else if (intent.componentType) onInsertComponent?.(intent.componentType, intent.targetId, intent.position)'),
  'The final drop must use a synchronously resolved target position instead of depending on asynchronous hover state.');
assert.ok(nativeEditor.includes("type: 'restore-subtree'"),
  'Dropped section templates must insert the full editable subtree, not a placeholder block.');


// Stage 2.2: Explicit archive lifecycle, deduplicated migration constraints, and Studio restore UI
const lifecycleService = read('server/websiteBuilderLifecycleService.ts');
assert.ok(routes.includes("from './websiteBuilderLifecycleService.js'"), 'websiteBuilderRoutes must use explicit .js ESM import for lifecycle service.');
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/archive'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/restore'"));
assert.ok(routes.includes("router.delete('/website-builder/sites/:siteId'"));
assert.ok(routes.includes("router.post('/website-builder/sites/:siteId/publish'"));
assert.ok(routes.includes('requireMutableSiteAccess'), 'Edit and draft preview routes must fail closed when a site is archived.');
assert.ok(lifecycleService.includes('SITE_REQUIRES_ARCHIVE') && lifecycleService.includes('WEBSITE_ARCHIVED'));
assert.ok(lifecycleService.includes("code === '42P01'") && lifecycleService.includes("code === 'PGRST205'") && lifecycleService.includes("code === '42703'"));
assert.ok(nativeStudio.includes('/archive') && nativeStudio.includes('/restore') && nativeStudio.includes("site.status === 'archived'"));
assert.ok(nativeEditor.includes('onArchiveSite') && nativeEditor.includes('onDeleteSite') && nativeEditor.includes('Archive website'));
assert.ok(!/unique\s*\(\s*site_id\s*,\s*domain\s*\)/i.test(nativeExtensions), 'website_site_domains must not declare a redundant unique (site_id, domain) constraint alongside global unique domain and idx_website_site_domains_site.');



// Media deletion must account for references on every page, not only the open page.
const mediaImageNode = { id: 'media-image', type: 'Image', props: { assetId: 'asset-shared' }, styles: {}, slots: {} } as any;
const pageWithoutMedia = { schemaVersion: 1, pageId: 'page-one', rootNodeId: 'root-one', nodes: {} } as any;
const pageWithMedia = { schemaVersion: 1, pageId: 'page-two', rootNodeId: 'root-two', nodes: { 'media-image': mediaImageNode } } as any;
const mediaManifest = {
  schemaVersion: 1,
  siteId: 'site-one',
  pageOrder: ['page-one', 'page-two'],
  theme: { colors: {}, typography: {}, spacing: {} },
  globalParts: {},
  settings: {},
} as any;
assert.equal(isAvioAssetInUse('asset-shared', [pageWithoutMedia, pageWithMedia], mediaManifest), true,
  'An asset referenced by a non-active page must be protected from deletion.');
assert.equal(isAvioAssetInUse('asset-unused', [pageWithoutMedia, pageWithMedia], mediaManifest), false,
  'An asset with no page or global references can be deleted.');
mediaManifest.globalParts.header = {
  id: 'header-one', kind: 'header', name: 'Header', rootId: 'header-root',
  nodes: { 'media-image': mediaImageNode }, enabled: true,
};
assert.equal(isAvioAssetInUse('asset-shared', [pageWithoutMedia], mediaManifest), true,
  'An asset referenced by a shared header or footer must be protected from deletion.');


assert.ok(nativeStudio.includes('fetchSiteAssets') && nativeStudio.includes('assetLoadError') && nativeStudio.includes('onRetryAssets'), 'Media Library load failures must be visible and retryable instead of being converted into an empty result.');
assert.ok(!nativeStudio.includes(".catch(() => ({ assets: [] }))"), 'Media Library must not silently swallow asset-list API failures.');
assert.ok(nativeEditor.includes('Retry loading images') && nativeEditor.includes('role="alert"'), 'The Media Library must show an accessible error and a retry action.');
assert.ok(nativeEditor.includes('assetAltFilter'), 'Media Library must filter assets by alternative-text completeness.');
assert.ok(nativeEditor.includes('function ColorControl') && nativeEditor.includes('type="color"') && nativeEditor.includes('AVIO_COLOR_PRESETS'), 'Inspector colours must offer a clickable palette, native picker and editable colour-code input.');
assert.ok(nativeEditor.includes("type InspectorTab = 'content' | 'layout' | 'style' | 'advanced'") && nativeEditor.includes("['content', 'Content']") && nativeEditor.includes("['layout', 'Layout']") && nativeEditor.includes("['style', 'Style']") && nativeEditor.includes("['advanced', 'Advanced']"), 'The native inspector must expose discoverable Content, Layout, Style and Advanced tabs.');
assert.ok(nativeEditor.includes('InspectorChoiceGroup') && nativeEditor.includes("label=\"Align items\"") && nativeEditor.includes("label=\"Justify content\"") && nativeEditor.includes("label=\"Text alignment\"") && nativeEditor.includes("label=\"Align this element in its parent\""), 'The inspector must expose shared parent, individual and text alignment controls.');
assert.ok(nativeEditor.includes('SpacingBoxControl') && nativeEditor.includes('paddingTop: values.top') && nativeEditor.includes('marginLeft: values.left'), 'The visual spacing controls must edit all four margin and padding edges.');
assert.ok(inspectorControls.includes('aria-pressed={value === option.value}') && inspectorControls.includes('aria-label={label + \' \' + edge}'), 'Visual controls must expose accessible names and selected states.');
assert.ok(inspectorControls.includes('export function ThemeTokenControl') && nativeEditor.includes('ThemeTokenControl') && nativeEditor.includes('Use site colour') && nativeEditor.includes('Use site typography'), 'Element styles must be able to reference reusable site colour and typography variables.');
assert.ok(nativeEditor.includes('textTransform') && nativeEditor.includes('textDecoration') && nativeEditor.includes('fontStyle') && nativeEditor.includes('borderWidth') && nativeEditor.includes('borderStyle') && nativeEditor.includes('Opacity (%)'), 'Common typography and border controls must be available through the visual Style inspector.');
assert.ok(nativeEditor.includes("inspectorTab === 'style'") && nativeEditor.includes('selectedNode.type === \'Navigation\' || selectedNode.type === \'Footer\'') && nativeEditor.includes('selectedNode.type === \'Progress\''), 'Module-specific colours and effects must be located in the Style inspector.');

assert.ok(nativeEditor.includes('onResizeColumn={resizeColumnPair}') && nativePageRenderer.includes('function ColumnResizeHandle') && nativePageRenderer.includes('onPointerMove') && nativePageRenderer.includes('onKeyDown'), 'Canvas column resizing must be connected to undoable editor commands and keyboard controls.');
assert.ok(nativeEditor.includes('onResizeGrid={resizeGridTracks}') && nativePageRenderer.includes('function GridResizeHandles') && nativePageRenderer.includes('avio-native-grid-resize-overlay') && nativePageRenderer.includes('originalTracks'), 'Grid tracks must be resizable directly and create a single history update only when the user changes a boundary.');
assert.ok(nativePageRenderer.includes("parentDisplay?.display === 'grid'") && nativePageRenderer.includes("'data-avio-drop-axis'"), 'Canvas drag insertion positions must follow the selected parent layout axis.');
assert.ok(nativePageRenderer.includes("const isGrid = styles.display === 'grid'") && nativePageRenderer.includes("avio-native-grid-layout"), 'Container and Column nodes switched to Grid layout mode must expose the same direct resize handles.');
assert.ok(nativePageRenderer.includes("const align = stringProp(node, 'align', 'center')"), 'Flex layout alignment must continue to use layout alignment props and not text alignment styles.');

assert.ok(nativeEditor.includes("onChange={(value) => updateStyle('borderStyle', value)}") && nativeEditor.includes("renderStyleField('Border colour', 'borderColor'") && nativeEditor.includes("renderStyleField('Shadow', 'boxShadow'"), 'The Style inspector must expose visual border, shadow and colour controls through the shared style-field system.');
assert.ok(inspectorControls.includes('tokens?: Record<string, string | number>') && inspectorControls.includes('variablePrefix?: string') && inspectorControls.includes('site spacing token') && nativeEditor.includes('variablePrefix="--avio-space"'), 'Four-edge spacing controls must accept reusable site spacing tokens.');
assert.ok(nativeEditor.includes('variablePrefix="--avio-radius"') && nativeEditor.includes('variablePrefix="--avio-shadow"') && nativeEditor.includes('variablePrefix="--avio-width"'), 'The inspector must expose site radius, shadow and content-width variables.');


assert.ok(nativePageRenderer.includes("property === 'width'") && nativePageRenderer.includes("'flex-basis:' + cssValue + ' !important'"), 'Responsive column widths must update flex-basis as well as width.');
assert.ok(nativeTypes.includes("'paddingTop'") && nativeTypes.includes("'paddingLeft'") && nativeTypes.includes("'marginBottom'") && nativeTypes.includes("'flexGrow'") && nativeTypes.includes("'flexBasis'") && nativeTypes.includes("'alignSelf'"), 'The editor document model must support edge spacing and individual flex item layout.');
assert.ok(nativeDocument.includes("'paddingTop'") && nativeDocument.includes("'flexGrow'") && nativeDocument.includes("'alignSelf'"), 'The document validator must explicitly allow the new responsive layout properties.');
assert.ok(stylePresets.includes('MAX_PRESETS = 40') && stylePresets.includes('validateAvioPageDocument') && stylePresets.includes('validateAvioStylePresetCollection'), 'Reusable style presets must be bounded and validated through the same document security rules.');
assert.ok(nativeEditor.includes('saveStylePreset') && nativeEditor.includes('applyStylePreset') && nativeEditor.includes('removeStylePreset') && nativeEditor.includes('stylePresets'), 'The inspector must be able to save, apply and remove site-scoped style presets.');
assert.ok(manifest.includes('validateAvioStylePresetCollection') && manifest.includes('invalid_style_presets'), 'Site manifest validation must reject invalid saved style presets.');

assert.ok(nativeEditor.includes('function NumericRangeControl') && nativeEditor.includes('type="range"') && nativeEditor.includes('function CssLengthControl') && nativeEditor.includes('function cssLengthSliderValue') && nativeEditor.includes('function FontSizeControl') && nativeEditor.includes('function fontSizeSliderValue') && nativeEditor.includes('clamp\\('), 'Font size, CSS dimensions and spacer controls must expose synchronized sliders and editable CSS values.');
assert.ok(nativeEditor.includes('NumericRangeControl label="Spacer size (px)"') && nativeEditor.includes('CssLengthControl label={label}') && nativeEditor.includes("onChange={(value) => updateStyle('fontSize', value)}") && nativeEditor.includes('ColorControl label="Progress colour"'), 'Spacer, dimensions, font-size and component colour controls must persist through existing editor update paths.');
assert.ok(nativeEditor.includes('filterAvioAssets(assetLibrary, assetSearch, assetAltFilter)'), 'Media Library must use the tested filename/alt-text search and completeness filter.');
assert.ok(nativeEditor.includes('replace the selected image') && nativeEditor.includes('Replace selected image'), 'Media Library must make the selected-image replacement workflow explicit.');
assert.ok(nativeEditor.includes('Dimensions unavailable') && nativeEditor.includes('asset.sizeBytes'), 'Media cards must expose image dimensions and file size where available.');
assert.ok(nativeEditor.includes('missing alternative text'), 'Media Library must summarize images that need accessibility descriptions.');


const mediaAssets = [
  { id: 'one', siteId: 'site', fileName: 'hero-team.jpg', mimeType: 'image/jpeg', sizeBytes: 1000, storageKey: 'one', url: '', altText: 'Our friendly team' },
  { id: 'two', siteId: 'site', fileName: 'office.png', mimeType: 'image/png', sizeBytes: 2000, storageKey: 'two', url: '', altText: '' },
] as any[];
assert.deepEqual(filterAvioAssets(mediaAssets, 'FRIENDLY').map((asset) => asset.id), ['one'],
  'Media search must be case-insensitive and match alt text.');
assert.deepEqual(filterAvioAssets(mediaAssets, '', 'missing').map((asset) => asset.id), ['two'],
  'Missing-alt filter must identify assets with empty alternative text.');
assert.deepEqual(filterAvioAssets(mediaAssets, 'office', 'complete'), [],
  'Search and alt-text filters must combine rather than override one another.');

const homepageActionGuard = nativeStudio.slice(nativeStudio.indexOf('const setHomepage'), nativeStudio.indexOf('const movePage'));
const pageOrderActionGuard = nativeStudio.slice(nativeStudio.indexOf('const movePage'), nativeStudio.indexOf('const saveWorkspace'));
assert.ok(homepageActionGuard.includes('dirtyRef.current') && homepageActionGuard.includes('savingRef.current'), 'Homepage changes must synchronously guard unsaved edits and duplicate in-flight actions.');
assert.ok(pageOrderActionGuard.includes('dirtyRef.current') && pageOrderActionGuard.includes('savingRef.current'), 'Page reordering must synchronously guard unsaved edits and duplicate in-flight actions.');

console.log('AVIO Website Builder persistence, security, native-runtime and publishing-contract checks passed.');

