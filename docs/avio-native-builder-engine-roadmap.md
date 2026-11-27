# AVIO Website Builder — Native Engine Architecture and Delivery Plan

**Status:** Accepted implementation direction; native engine foundation in active implementation  
**Date:** 2026-11-26  
**Scope:** Replace Puck as the active editing engine with the AVIO-owned editor and document runtime. Retain Puck only as a temporary legacy-data import format and rollback route during migration. The owner has authorised a Builder production release after release gates pass; production database migrations and Storage changes remain separately gated.

## 1. Decision

AVIO will build and maintain its own website-builder engine. The active Website Studio route must not depend on Puck's editor, state store, renderer, drag system, component schema or UI.

The native engine owns:
- The durable page and site document model.
- Component registry, component versions and validation.
- Canvas rendering and interaction.
- Selection, inline editing, drag/drop and layout operations.
- Command history, undo/redo and autosave state.
- Responsive layout and breakpoint inheritance.
- Site-wide header/footer symbols and design tokens.
- Template and reusable-section library.
- Media asset references and upload workflow.
- Preview and static publishing output.

Puck is not shipped in the active application. A small engine-neutral one-way importer understands the old saved-page JSON shape solely to preserve customer data; it imports no Puck package and there is no legacy Puck editor route.

## 2. Current foundation already in the repository

The native implementation is not starting from an empty repository. The current branch contains:
- Editor-neutral page types and a versioned JSON document contract.
- A component registry with structural, content and site components.
- Page and site manifest validators with limits on node count, depth, document size, IDs, styles and component props.
- A command layer for insertion, deletion, duplication, movement, property changes, style changes, metadata and page settings.
- Inverse commands and a bounded undo/redo history.
- A native React renderer and composed site renderer.
- Responsive style storage for desktop/base, tablet and mobile.
- A site theme model and CSS-variable generation.
- Global header/footer symbols and site composition.
- Ten header templates, ten footer templates and a section library.
- An engine-neutral legacy-page importer that maps old saved documents into AVIO nodes without a Puck runtime dependency.
- An authenticated native Website Studio route using the existing Website Builder API.
- A native workspace with page management, templates, global parts, design tokens, layers, inspector and asset-library UI.
- Asset validation, signed upload flow and server-side asset metadata handling.
- A static site rendering path for preview/publishing work.
- Unit, security-contract and browser acceptance tests.

This is an early native foundation, not yet a production-grade Elementor/Wix competitor. The editor needs more interaction depth, stronger visual layout controls, comprehensive component coverage, responsive diagnostics and publish hardening.

## 3. Runtime boundaries

Keep the code separated into these domains:

1. **Document core** — pure TypeScript, no React, DOM, Puck, Supabase or browser APIs.
2. **Component registry** — component definitions, defaults, validation, slot contracts, versioning and migrations.
3. **Command/history engine** — deterministic edits, inverse operations, transactions, coalescing and bounded history.
4. **Renderer** — deterministic rendering from validated AVIO documents; no editor state dependencies.
5. **Canvas interaction** — hit testing, selection, overlays, drag/drop, keyboard and pointer/touch behaviour.
6. **Editor application** — tool rail, panels, inspector, contextual toolbar, page manager, template browser and viewport controls.
7. **Site model** — global styles, global parts, pages, navigation, routes, SEO and asset manifest.
8. **Persistence adapter** — existing authenticated API and revision model; no direct client database access.
9. **Media adapter** — signed uploads, metadata, asset selection, replacement and deletion.
10. **Publisher** — renders validated site documents into production output and deployment artefacts.

The native runtime must not import `@puckeditor/*`. The legacy importer may understand the old JSON shape but must not import Puck packages.

## 4. Document and rendering principles

- Page and site documents are versioned, validated JSON.
- IDs are stable and unique within their owning document.
- Nodes reference registered component types and component versions.
- Parent-child relationships are expressed through named slots.
- All edits go through commands; UI components do not mutate document objects directly.
- Undo/redo uses inverse operations, with atomic batch commands for multi-field changes.
- Responsive values inherit from the base breakpoint unless an explicit smaller-breakpoint override exists.
- Removing an override restores inheritance; it must not write a copied base value.
- Global parts are symbols stored once in the site manifest and composed into each page at render time.
- Asset references use AVIO asset IDs; URLs are resolved by the asset adapter.
- Unsafe CSS, script injection, arbitrary iframe URLs and untrusted embed hosts are rejected.
- Renderer output must be deterministic for the same document, theme, asset resolver and renderer version.

## 5. UI/UX target

### Editor shell
- Compact left icon rail with clear active state and tooltips.
- Panels open beside the rail without shrinking the canvas unpredictably.
- Top bar: site/page identity, save state, undo, redo, preview, responsive viewport and exit.
- Central canvas with desktop/tablet/mobile frames and controlled zoom.
- Contextual inspector on the right; properties grouped by Content, Layout, Style, Advanced and Responsive.
- Selection toolbar appears near the selected element, not as a permanent floating obstruction.
- Layer tree supports rename, lock, hide, reorder, duplicate and delete.
- All critical actions must work with keyboard and touch, not only mouse.

### Canvas interaction
- Single click selects.
- Double click enters inline text or link editing when supported.
- Drag handles reorder or move nodes; insertion zones are explicit and accessible.
- Drop operations validate the target slot before changing the document.
- Selection overlays must not intercept text input, links or nested controls.
- Escape cancels an active edit; Enter commits single-line/heading edits; multiline text uses an explicit modifier or blur.
- Context menu offers edit, duplicate, copy, paste, lock, hide and delete.
- Every interaction maps to a command and can be undone.

### Responsive experience
- Desktop, tablet and mobile presets, with future custom breakpoints.
- Base styles cascade down; tablet overrides cascade to mobile; mobile-only overrides never affect larger views.
- Controls show inherited versus overridden values.
- Add reset-to-inherited action on every responsive property.
- Include visibility per breakpoint, layout direction, grid columns, gaps, widths, typography, spacing and image crop.
- Add diagnostics for horizontal overflow, clipped content, too-small text and likely overlap.

## 6. Delivery phases and exit criteria

### Phase 0 — Inventory, containment and migration safety
- Inventory all current Website Studio routes, API endpoints, DB columns, assets, revisions and legacy documents.
- Keep the AVIO-native route as the only editor runtime; retain only a one-way legacy-document converter for old saved data.
- Verify no runtime code or dependency imports Puck packages; legacy compatibility fixtures test conversion only.
- Add compatibility fixtures from representative existing Puck pages.
- Keep existing persistence and revision APIs; do not migrate production data until the import/export process is proven.
**Exit:** architecture boundaries documented; old data remains readable; no production changes.

### Phase 1 — Native document core
- Finalise schema versioning and migration registry.
- Complete graph validation: unique IDs, root constraints, slot acceptance, no cycles, no orphans, bounded depth and size.
- Add command contracts for insert, remove, move, duplicate, property, style, metadata, batch and subtree restore.
- Ensure locked/hidden nodes and parent constraints are enforced in the core, not only UI.
- Add command transaction rollback and bounded history with predictable edit coalescing.
- Add property-path allowlists and safe JSON cloning.
**Exit:** comprehensive unit/property tests; malformed documents cannot crash renderer or persistence.

### Phase 2 — Native renderer and component system
- Complete renderer support for every registered component.
- Build layout primitives: Section, Container, Stack, Grid and Flex.
- Build content components: Heading, Rich Text, Button, Image, Video, Map, Divider, Progress and icon/media blocks.
- Add Navigation and Footer layouts with responsive behaviour.
- Establish component version migrations and safe defaults.
- Add accessibility semantics and reduced-motion behaviour.
- Add deterministic static HTML output and shared styles.
**Exit:** no registered component silently falls through to an unsupported placeholder; render snapshots cover every component.

### Phase 3 — Editing interactions and canvas engine
- Build robust hit testing and selection overlays.
- Implement pointer, mouse, touch and keyboard selection.
- Add drag handles, insertion indicators and slot-aware drop validation.
- Support reorder, cross-container moves, nesting and duplicate operations.
- Implement inline editing for headings, paragraphs, buttons and site-part brand/links.
- Add contextual action toolbar and context menu.
- Add copy/paste within a document with safe ID regeneration.
- Add selection persistence through edits and history navigation.
**Exit:** browser tests cover add, select, edit, drag, drop, reorder, duplicate, delete, undo and redo without remount or state loss.

### Phase 4 — Inspector and layout design controls
- Create schema-driven inspector panels per component.
- Content controls: text, links, images, alt text, button variants, embed URLs.
- Layout controls: width, max-width, height, alignment, direction, grid columns, gap, position and overflow.
- Style controls: typography, colors, backgrounds, borders, radii, shadows and spacing.
- Advanced controls: HTML anchor, CSS class token, visibility, lock and metadata.
- Add design token picker rather than repeated raw hex values.
- Validate values at control boundaries and again in the document core.
**Exit:** a user can construct a polished multi-section page without writing code.

### Phase 5 — Responsive engine
- Complete breakpoint inheritance and explicit overrides.
- Add viewport switcher with accurate canvas sizing and zoom.
- Add responsive visibility, order, grid/flex, typography, spacing and image controls.
- Add reset-to-inherited for every responsive property.
- Add layout diagnostics and mobile overflow checks.
- Add responsive preview screenshots to CI.
**Exit:** a page can be independently tuned for desktop, tablet and mobile without regressions across breakpoints.

### Phase 6 — Site-wide design system and global parts
- Theme tokens: semantic colours, typography scale, spacing, radii, shadows and content widths.
- Global navigation/header and footer symbols.
- Reusable sections and saved design patterns.
- Global button, form and typography presets.
- Site navigation and page routing manager.
- Site-wide SEO defaults, favicon, social preview and custom domain settings.
- Assignment rules for global parts, plus optional page-level overrides.
**Exit:** changing a global token or global part updates every page consistently; page overrides remain explicit.

### Phase 7 — Template and media library
- Build template categories for hero, about, services, features, portfolio, testimonials, pricing, team, FAQ, contact and CTA.
- Provide multiple variations per category, not just one generic block.
- Add template preview, insert, replace and save-as-reusable-section.
- Media library: upload, search, filter, folders/tags, alt text, dimensions, replacement and usage tracking.
- Generate safe thumbnails and responsive image variants.
- Detect assets that are unused or referenced by published pages.
**Exit:** client can create a complete branded website from native sections and media without leaving AVIO.

### Phase 8 — Persistence, collaboration and reliability
- Keep API ownership checks, revisions and optimistic concurrency.
- Save page and site manifest safely, with clear partial-failure recovery.
- Add autosave with debounce, explicit save status and recovery from network interruption.
- Add draft snapshots and restore.
- Add multi-tab conflict detection and stale revision handling.
- Prepare collaboration primitives only after single-user reliability is proven.
**Exit:** save/reload/revision restore works under failures and concurrent stale writes.

### Phase 9 — Preview, SEO and publishing
- Preview uses the exact production renderer and CSS bundle.
- Validate routes, links, images, metadata, canonical URLs, structured data and accessibility.
- Generate static output and deployment manifest from validated AVIO documents.
- Add build logs, preview URLs, release history and rollback.
- Keep client operations inside AVIO CLOUD; GitHub and deployment providers remain internal infrastructure.
**Exit:** preview output matches production output; deployment can be rolled back to a known-good release.

### Phase 10 — Quality, scale and launch
- Visual regression across templates, viewport sizes and browsers.
- Performance budgets for large pages, 100+ nodes, heavy images and long history.
- Accessibility audit (keyboard, screen reader, contrast, focus, reduced motion).
- Security review for URLs, HTML, CSS, embeds, uploads, auth, RLS and publish output.
- Customer usability tests with non-technical users.
- Progressive rollout with feature flags and recovery plan.
**Exit:** acceptance suite passes, no critical security or accessibility blockers, customer tasks complete without engineering assistance.

## 7. Migration strategy

1. Existing legacy documents remain untouched in storage.
2. The engine-neutral importer converts legacy page JSON to AVIO document schema in memory.
3. The user sees an import preview and conversion warnings.
4. Native save writes a new AVIO document through the existing authenticated API and revision mechanism.
5. The original source remains recoverable in revision history; no bulk or destructive production migration is performed.
6. Bulk migration is a separate controlled operation with backup, dry run, per-page validation and rollback.
7. No destructive production migration is part of editor development.

## 8. Security and reliability requirements

- Never trust client-supplied page, site, asset or revision IDs without server-side ownership checks.
- Validate all document payloads server-side; client validation is UX only.
- Reject unknown component types, unsafe CSS, script URLs, disallowed embeds and invalid asset references.
- Authorise every upload and metadata mutation server-side; use short-lived signed upload URLs. Published image delivery may be public because website images are public content, but storage writes must never be public.
- Rate-limit expensive uploads, saves and preview builds.
- Log actor, site, page, revision, action and failure code without logging secrets or full sensitive content.
- Preserve stale-write protection and revision history.
- Use isolated test data and mocked authentication in CI.
- Production DB changes, migrations, deployments and customer notifications remain gated.

## 9. Engineering standards

- TypeScript strictness; pure core modules where possible.
- Unit tests for schema, commands, migrations, history and security boundaries.
- Browser tests for user workflows, not implementation details.
- Visual regression for key templates and breakpoints.
- No feature is considered complete from a passing TypeScript build alone.
- Do not copy proprietary source code or assets from Elementor, Divi or Wix. Use them as product/UX references; implement AVIO's own interaction and design system.
- Keep third-party dependencies replaceable. Low-level libraries may assist pointer sensors or geometry, but AVIO owns the document model, editor state, renderer and user experience.

## 10. Current release gate

The native editor is under active development on a feature branch and is the only active Website Studio runtime. The owner authorised a production release of the Builder updates on 26 Nov 2026 after full CI, security review and preview acceptance. Production database migrations, Storage bucket creation, customer repository provisioning and live customer publishing still require their own scoped approval.

The existing production schema does not yet include the native site-manifest revision RPC or the `website-assets` Storage bucket. The proposed SQL migrations were deliberately removed from this implementation PR. Native page documents continue to use the existing page-revision API; site-wide manifest persistence and media uploads must remain fail-closed until a separate schema change is reviewed and explicitly approved.



---

## 23. Implementation session update — 26 November 2026

**PR:** [#86 — AVIO-native website editor engine](https://github.com/netignitespace-design/AVIOCLOUD/pull/86)  
**Branch:** `feat/avio-native-builder-engine-foundation`  
**Source head at update:** `7c0bcec4aba897c8de9e113d7e09c3e417e3ff0e`
**Latest source CI:** #809 validating Cloudflare publisher/rollback tests; CI #798 passed the preceding export and media hardening work.
**Documentation checkpoint:** `315048826bbe27254cf05dcc76a98baa712b3159` (Cloudflare adapter implementation status).
**Documentation checkpoint:** `a15ee4e4bcbea551982597c26e5d12000098ae67`; CI #754 passed on that documentation-updated revision.

### Delivered in this batch

- Added accessible page navigation names to the native editor.
- Separated Playwright selectors for the legacy Puck page list and the native AVIO page list.
- Corrected page-only save behaviour so a derived page-order difference does not trigger a site-manifest write.
- Site-manifest changes are attempted before page changes so a missing manifest schema fails before a page-only partial save.
- Added a browser assertion that page-only edits do not call the manifest endpoint.
- Added AVIO-native subtree copy/paste with fresh IDs and keyboard shortcuts; browser-tested copy, paste, undo, redo and selection continuity.
- Added responsive inspector inheritance states and reset controls; browser-tested tablet inheritance, mobile overrides and reset-to-inherited behaviour.
- Added a fail-closed browser test that forces site-manifest persistence to return 503 and confirms page persistence is not attempted after the failure.
- Private website media now uses short-lived signed read URLs for authenticated editor previews; AVIO page documents persist asset IDs, not expiring signed URLs.
- The renderer prioritises fresh asset-resolver URLs and will not fall back to stale signed URLs when an asset ID is present.
- Inspector controls now cover Section, Container, Spacer, Divider and Progress; Progress is available in the Add library. Browser acceptance exercises these controls.
- Tablet/mobile workspace drawers expose the tool panel and inspector without removing editing access at narrow viewport widths; browser acceptance covers open/close and layer-to-inspector flows.
- Video and Map blocks can now be inserted as empty placeholders and configured in the inspector; secure provider-specific URL validation remains mandatory for non-empty embed URLs.
- Native page History now loads saved revisions, displays change notes/timestamps and restores a selected revision through the existing server endpoint. Restores create a new revision instead of deleting later versions.
- Browser acceptance covers native revision listing and restore; CI #783 passed a stale-write 409 test proving concurrent edits remain unsaved rather than being overwritten.
- Static export now supports durable asset URL resolution or packages private image bytes into the site artifact; missing referenced assets fail closed.
- Media finalisation verifies the downloaded object's actual bytes against its declared image MIME type and size before adding it to the library.
- Export regression coverage verifies binary packaging, URL resolution, missing assets and MIME-signature mismatch rejection.
- Read-only Cloudflare account audit is complete. The active `aviocloud.space` zone is present, no Workers are deployed, and the Workers Build minutes limit is not reached. The proposed direct-upload Workers Static Assets architecture and approval gates are documented in `docs/avio-cloudflare-publishing-architecture.md`.
- A server-side Cloudflare Static Assets publisher now handles asset sessions, initial Worker creation, version-only updates, explicit deployment and rollback. Mocked tests cover both initial and subsequent releases; the adapter is not connected to live credentials or a route.

### Current validation

- CI run #751 passed on the exact source head above: TypeScript validation, full regression suite, browser smoke tests and production build.
- Browser coverage now verifies native subtree copy/paste, undo/redo selection continuity, tablet-to-mobile inheritance/reset and fail-closed site-manifest behaviour.
- CI #749 exposed only test-level issues (ambiguous colour-field label and deletion sequencing after intentionally unsaved global changes); both were corrected before #751.
- No preview deployment was created. The production Website Studio remains on main commit `5c53e7b`; PR #86 is not merged or deployed.

### Important persistence boundary

The production core Website Studio page/revision schema is installed. The native site-manifest revision extension and private asset bucket are not. Page-only edits must continue to save through the existing page revision API without attempting manifest writes. Global theme/header/footer persistence and uploads remain fail-closed until their dependencies are reviewed and separately approved.

### Next work

1. Complete exact-head CI and browser acceptance.
2. Add pointer/touch canvas interactions and slot-aware movement; mobile now has reachable panels, inspector drawers and layer move controls, but true pointer-based drag is still outstanding.
3. Expand layout inspector controls, colour pickers, spacing presets and responsive diagnostics.
4. Review site-manifest and asset-storage migrations in isolation; no production application is authorised here.
5. Implement/test the internal GitHub-per-client-repository → Cloudflare publishing adapter, with known-good rollback and no customer access to provider accounts.


## 24. Puck removal, admin workspace and release validation — 26 November 2026

**Active PR:** [#86 — AVIO-native website editor engine](https://github.com/netignitespace-design/AVIOCLOUD/pull/86)  
**Branch:** `feat/avio-native-builder-engine-foundation`  
**Validated source head:** `e27293e05cf6599b3897f44dbd73779d818c0683`  
**CI run:** #824 / GitHub run `45813900467` — TypeScript, regression tests, browser smoke tests and production build all passed.

### Puck removal completed on the feature branch

- Removed `@puckeditor/core` from `package.json` and `bun.lock`.
- Deleted the Puck editor component, component config and Puck-specific stylesheet.
- Removed the legacy Studio route and Puck-only browser tests.
- Renamed the old-document converter to `importLegacyWebsitePage`; it is a one-way compatibility converter only. Existing page data is not rewritten or bulk migrated.
- The only active editor route is AVIO-native. No Puck runtime/package is shipped by this branch.

### Admin workflow added

- Added `/admin/website-studio` using the same native editor.
- Admins can select a client, see that client's website list, switch websites and create a website against the selected client ID.
- Added an entry point from Admin → Websites/Services.
- The client portal retains its own website Studio route and derives the client ID server-side.
- This admin selection workflow has static contract coverage and is included in the passing CI run; a human review of the protected preview is still outstanding.

### Preview deployment

- Created Vercel preview deployment `dpl_Fo7yXpkartEMrLJeYb1a59hTRCkh` for the validated source head; the deployment reached `READY`.
- Preview URL: https://aviocloud-2e25457uq-netignitespace-designs-projects.vercel.app
- Vercel Deployment Protection redirected unauthenticated browser inspection to Vercel login. The preview is ready for the owner to inspect after signing in; automated UI review by this session could not pass the SSO gate.
- The preview does not alter production aliases. Main remains `5c53e7b2811028f4c7446b760c3fa56030db7b8f` and production deployment remains `dpl_53zKXBjL9NG9wXRPxNHd1b8BTRDN`.

### Still incomplete before Builder can be called production-complete

- Page manager still needs rename, duplicate, slug editing, persisted reorder and homepage reassignment.
- Admin client/site selector needs manual review with a real admin account; automated tests do not prove real Supabase role selection.
- The manifest revision RPC and private `website-assets` bucket are not installed. Global design persistence and asset upload remain fail-closed until their migrations/policies are reviewed and explicitly approved.
- The Cloudflare Workers Static Assets publisher is a module, not yet wired to a release API, immutable release records, preview/publish/rollback UI or live Cloudflare project.
- GitHub repository provisioning has not been exercised. Confirm endpoint selection against the connected GitHub account type (the account owner currently reports as a User, not an Organization) and least-privilege token permissions before provisioning.
- Custom domains, SSL verification, redirects, SEO settings, form destinations and release monitoring remain outstanding.

### Release decision

PR #86 has passed automated CI and a Vercel preview build, but it remains open/draft. Do not merge until the owner has reviewed the protected preview or an authenticated review path is available, and the remaining release scope is agreed. Production migration/Storage actions are not covered by the Builder deployment authorization.


## 25. Production release — 26 November 2026

PR #86 merged to `main` as `a99a0013d2e766175b7ca59aa1ed38aaa0f3d0cd`. Vercel deployment `dpl_3anGKVSJ5Ner5QAeZgL2yN6C9WTY` is `READY` and serves `aviocloud.space`, `www.aviocloud.space`, and `aviocloud.vercel.app`. The public homepage was fetched successfully. Vercel's production build completed. The latest GitHub Actions jobs failed before running any steps (runner ID 0, empty steps, no logs); the preceding CI run #824 passed on an earlier feature commit.

The Puck runtime was removed. The old document importer remains as an engine-neutral compatibility converter only. Production database migration and private Storage bucket were not applied; asset uploads and site-manifest persistence remain gated. Cloudflare project provisioning, customer GitHub repositories, immutable release/publish/rollback UI, custom domains, SSL, SEO and forms remain incomplete. Do not describe the Builder as fully production-complete until these gates and real portal acceptance checks pass.

---

## 26. Stage 1 — Editor, Contract, Renderer and Migration Stabilization (27 November 2026)

**Status:** **Implemented in workspace source & locally verified** (`npx tsx` suites pass). **Uncommitted / not pushed**, **migration `20261126010200` unapplied in production**, **not deployed**, **not live-provisioned**.

### Confirmed Target Hosting Architecture

- **One private GitHub repository per client website** (source repository).
- **One dedicated Cloudflare Worker per client website** using **Workers Static Assets** for hosting and **Cloudflare Workers Builds** for GitHub-connected builds and deployments.
- **Supabase** for AVIO project metadata, drafts, revisions, and deployment records.
- Clients interact exclusively inside AVIO CLOUD; saving drafts never triggers a deployment; publishing is explicit; **Live** status is shown only after production deployment verification.

### Delivered in Stage 1 (Source & Unapplied Migration Only)

1. **Stale Puck copy removed:** Updated `src/portal/views/PortalWebsitePlatformBeta.tsx` to describe AVIO Website Studio and the AVIO native engine with zero Puck references.
2. **Contract, dual-role & fail-closed manifest parity:**
   - Updated `PortalWebsiteStudioNativeBeta.tsx` to enforce route-scoped dual-role access (`path.startsWith('/admin/')`), pass `siteManifestEnabled={site.manifest_revision !== undefined}`, `pageRevision`, `manifestRevision`, `onLoadPreviewPage`, `onUpdateAssetAlt`, and fail closed on unsaved manifest edits when `manifest_revision === undefined`.
   - Strengthened `server/websiteBuilderRoutes.ts` `isAdmin(req)` / `isClient(req)` to enforce `portalAccess`, `X-Portal-Role` (`requestedPortalRole`), and `req.clientUser.role`, and added `PATCH /website-builder/sites/:siteId/assets/:assetId` for `alt_text` updates.
   - Aligned `scripts/test-website-builder-contract.ts` with the fail-closed `site.manifest_revision !== undefined` capability props.
3. **Renderer, responsive grid & static export parity:**
   - Fixed `.avio-native-progress__value`, `.avio-native-embed--video` + `.avio-native-video`, `.avio-native-embed--map` + `.avio-native-map`, and `document.settings.linkColor` (`--avio-color-link`) in `AvioPageRenderer.tsx` and `publishedStyles.ts`.
   - Added automatic mobile (`<= 767px`) single-column `Grid` collapse (`.avio-native-grid:not([data-avio-mobile-grid="true"])`) in both `publishedStyles.ts` and `AvioPageRenderer.tsx` (respecting explicit mobile `gridTemplateColumns` overrides).
   - Updated `export.tsx` with `AVIO_PUBLISHED_STYLES` + theme variables on `404.html`, `og:url` / `og:image` / Twitter meta tags, `noIndex` (`robots` `noindex, nofollow` + `sitemap.xml` exclusion), bare domain normalization (`example.com` → `https://example.com/`), and `site.settings` validation (`description`, `language`, `faviconUrl`, `socialImageUrl`, `domain`).
4. **Editor UX stabilization (`AvioNativeEditor.tsx`, `draftRecovery.ts`, `native-editor.css`, `AvioNativeSiteWorkspace.tsx`):**
   - Added debounced autosave (1.5s, pausing cleanly on save errors), `beforeunload` warning when dirty/saving, auto-flush before page switching/creation, and `localStorage` draft recovery with stale-revision conflict detection (`evaluateAvioLocalDraftRecovery`).
   - Added distraction-free multi-page **Preview** mode powered by `AvioSiteRenderer` (viewport switch, page switcher, internal-route preview navigation, external-link guard).
   - Added **Site settings** panel (SEO description, language, favicon URL, social image URL, domain + clear metadata-only disclaimer), `PageRoot` `noIndex` toggle, and upload/inline `altText` asset management.
5. **Unapplied migration `supabase/migrations/20261126010200_website_builder_native_extensions.sql` fixed (not executed):**
   - Raised `save_website_site_manifest` limit from `81920` to `262144` (256 KB) matching `site.ts` and Express routes.
   - Added `'image/avif'` to `'website-assets'` bucket `allowed_mime_types`.
   - Added 10 missing FK indexes (`website_sites`, `website_pages`, `website_page_revisions`, `website_assets`, `website_site_repositories`, `website_releases`, `website_deployments`).

