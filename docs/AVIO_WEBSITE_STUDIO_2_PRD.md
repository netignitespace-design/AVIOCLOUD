# AVIO Website Studio 2.0 — Approved PRD and Phase 0 Audit

**Document:** AVIO-WS-PRD-002  
**Status:** Approved by product owner on 29 December 2026  
**Implementation branch:** `feat/website-studio-2-phase0-2026-12-30`  
**Starting point:** PR #173 head `cfac33b76bbcfa4fe4e2dc53ff709429e8b0a7e8`  
**Release boundary:** Preview and development only. Production deployment and production data/schema changes require separate approval.

## 1. Product objective

Deliver a native AVIO visual website builder that allows a non-technical business owner to create and manage a professional multi-page, responsive website, while supporting advanced layout and design control without exposing unnecessary complexity to beginners.

The editor must be canvas-first, predictable, recoverable, accessible, performant and safe for multiple client websites.

## 2. Product principles

1. Preserve the native AVIO document engine and existing customer data.
2. Make direct canvas editing the primary interaction; panels are supporting tools.
3. Use progressive disclosure: simple defaults, advanced controls when requested.
4. Make layout behaviour responsive by design; do not default to fragile absolute positioning.
5. Treat design variables, presets, linked components and saved copies as distinct concepts.
6. Keep editing, preview, publishing, domains and DNS as separate workflows.
7. Every structural action must be validated, undoable and recoverable.
8. Every site, page, asset, component and design system must remain tenant-scoped.
9. No feature is accepted based on appearance alone; browser workflows must pass.
10. No production deployment, production database migration or customer-data mutation is included in this approval.

## 3. Approved scope

### P0 — Core editor quality
- Coherent workspace: top toolbar, left workspace rail, canvas and contextual Inspector.
- Canvas selection, inline editing, contextual actions and hierarchy breadcrumbs.
- Reliable direct manipulation: move, reorder, nest, resize and visual drop targets.
- Block, Flexbox and Grid layout controls.
- Desktop, tablet and mobile editing with inheritance and overrides.
- Save coordination, draft recovery, revision safety, undo and redo.
- Multi-website and multi-page context clarity.
- Accessibility and renderer parity for core workflows.

### P1 — Design system and reuse
- First-class global design variables (colour, typography, numeric, text, image and link).
- Element and option-group presets with clear global/local override semantics.
- Linked components with editable slots, instance overrides, detach/reattach and nested-component safeguards.
- Saved Blocks remain independent copies.
- Site-wide header/footer and page template assignments.
- Template and media library improvements.

### P2 — Complete website platform
- Dynamic content types and Loop Builder.
- Interactions and safe trigger/effect/target model.
- Forms with secure server-side submission and tenant-safe records.
- Expanded SEO and accessibility workflows.

### P3 — Productivity
- Command launcher.
- Approval-based AI design/content assistance.
- Import/export and cross-site portability.
- Collaboration features when justified.

## 4. Explicitly not in initial scope

- Replacing the native AVIO engine with Divi, Puck or another builder runtime.
- Copying every Divi module or advanced option.
- Seven breakpoints before the three current breakpoints are proven.
- Arbitrary CSS/JavaScript execution by clients.
- AI applying destructive or structural changes without user approval.
- Automatic publishing after saving.
- Production release or production schema changes.

## 5. Current implementation baseline (Phase 0)

Reviewed at the PR #173 branch head.

| Area | Current state | Direction |
|---|---|---|
| Native editor | Existing AVIO-owned document, registry, command and renderer system | Preserve |
| Editor shell | `AvioNativeEditor.tsx` is 3,862 lines and coordinates most workspace state | Extract incrementally by responsibility |
| Styling | `native-editor.css` is 4,884 lines | Split by workspace, canvas, panels and controls after visual inventory |
| Document | Page document schema v1; max 1,000 nodes, depth 60, 80 KB | Preserve v1; design additive evolution only when required |
| Site manifest | Schema v1, theme/global parts/settings, 256 KB validation cap | Preserve compatibility; avoid unbounded settings growth |
| Layout | Block/Flex/Grid controls, column/grid pointer resize, HTML drag-and-drop; touch/pen pointer drag added for canvas nodes | Extend direct manipulation, target feedback and keyboard/touch coverage |
| Responsive | Base, tablet and mobile style values | Keep three breakpoints initially; improve override UX |
| Design system | Typed site-theme token groups, CSS-variable resolver and token pickers for colour, typography, spacing, radii, shadows, effects, backgrounds and content widths | Add custom-token management, usage tracking, safe archive/rename semantics and additional token types where useful |
| Reuse | Saved sections and components clone independent nodes | Keep Saved Blocks; add separate linked-component model |
| Templates | Native editable section/page/site starters and renderer-backed previews | Preserve and improve |
| Persistence | Server-side page/site writes with expected revisions; local draft recovery | Preserve server as source of truth |
| Tests | 43 Playwright scenarios in the Website Studio spec; unit/contract scripts exist | Run exact-head suite; expand real user-task coverage |

### Verified technical findings

- The active portal route renders `AvioNativeEditor` from `PortalWebsiteStudioNativeBeta.tsx`.
- The editor uses an autosave delay of 1,500 ms, dirty-state comparison, local draft recovery, an in-flight save guard and a follow-up-save flag.
- The parent `saveWorkspace` callback is currently declared as a regular function inside the portal component, so its identity changes on parent renders.
- The editor's initial hydration/recovery effect depends on `pageRevision`, which changes after a successful server save. This coupling must be tested because a revision update is not necessarily a new document load.
- The current browser suite already includes tests for one-save-idle behaviour, edits during an in-flight save, and stale revision conflicts. These tests are committed but exact-head execution has not been confirmed.
- Mouse canvas and Layers reordering retain HTML drag-and-drop. Canvas node handles now also support pointer-captured touch/pen dragging with a 6 px activation threshold, compatible drop-target calculation and cleanup on pointer cancel.
- The site theme is already a typed token object in the site manifest and the renderer resolves theme groups into CSS variables. Inspector token pickers already cover colour, typography, spacing, radii, shadows, visual effects, background presets and content widths. Token references are stored as CSS `var(...)` strings inside responsive style values rather than as structured token-reference objects. Custom-token creation/archiving, cross-page usage tracking and additional image/link/text token types remain incomplete.
- The reusable component model stores a bounded subtree and clones it with new IDs on insertion; it is not a linked/synchronised component system.
- Saved components are bounded to 60 nodes each and 30 entries; site manifest settings are bounded by the manifest validator.
- The editor currently receives a site name and page context, but not a first-class site-switcher data model. Website switching is handled by the surrounding portal route/workflow.
- The latest exact PR #174 source head at this audit checkpoint is `a9c1eda1a190e4fc2fb80f3af0f8687c07b93ba5`; the isolated validation build for that source completed READY with the complete `test:website-studio` suite, Playwright test discovery, `tsc --noEmit` and `vite build`.
- The Playwright `--list` validation discovered 47 scenarios and parsed the complete spec successfully. The browser tests themselves have not run.
- The Playwright spec had a pre-existing duplicate suite terminator that prevented parsing. This was removed; the runner now parses and discovers 45 tests, including multi-site switching and touch-based section reordering. Browser execution was attempted, but Vercel's build image lacks Chromium's required OS libraries and does not provide `apt-get` for Playwright's dependency installer. Therefore the browser suite is not yet accepted as passed.
- The existing Playwright scenarios include autosave idle, edit-during-in-flight-save and revision-conflict cases; the new scenario covers switching between two client websites without cross-site content mixing. These browser behaviours remain unverified until run in a supported browser environment.
- The latest normal preview deployment is READY for the exact PR #174 head. This does not establish authenticated interactive acceptance.

## 6. Phase 0 audit checklist

Before broad refactoring, establish a repeatable baseline for:

1. First-run website creation from a complete starter.
2. Adding, selecting, editing and deleting elements.
3. Moving elements within and between compatible containers.
4. Resizing columns and grid tracks.
5. Keyboard-only editing and touch interaction.
6. Responsive overrides and reset-to-inherited behaviour.
7. Switching pages and websites with dirty-state protection.
8. Global header/footer behaviour.
9. Saved-section and saved-component insertion.
10. Save once, idle, save during in-flight edit, failure, conflict and recovery.
11. Reload and restore a historical revision.
12. Preview/export parity.
13. Large document performance and memory behaviour.
14. Accessibility and tenant isolation.

Record task completion, unexpected behaviour, request count, document changes, save state, responsive output and recovery outcome.

## 7. Implementation sequence and release gates

1. Phase 0 — Baseline audit and defect reproduction.
2. Phase 1 — Workspace architecture and canvas interaction model.
3. Phase 2 — Layout manipulation and responsive editing.
4. Phase 3 — Save coordinator and recovery reliability.
5. Phase 4 — Design variables and preset semantics.
6. Phase 5 — Linked components and slots.
7. Phase 6 — Theme Builder and template assignment.
8. Phase 7 — Dynamic content and loops.
9. Phase 8 — Interactions and secure forms.
10. Phase 9 — Accessibility, performance, security and release acceptance.

A phase is complete only after typecheck/build, unit/contract tests, browser tests, responsive tests, accessibility checks, renderer/export parity where applicable, security/tenant-isolation review and preview acceptance.

## 8. Data and release safeguards

- Existing v1 documents must continue to render and edit.
- Any future document/schema evolution must be additive, validated and migration-tested.
- Linked components must reject cycles, invalid references and cross-site references.
- Global variable deletion must identify usages and prevent silent breakage.
- Save operations must be revision-aware and preserve newer local edits.
- Local recovery is a recovery aid, not a replacement for server persistence.
- Server-side ownership and authorization remain authoritative.
- Client-supplied content, CSS values, URLs, embeds and form submissions must remain validated.
- Production Supabase, Vercel project settings, DNS, secrets, payment configuration and customer data are outside this implementation approval.

## 9. Acceptance definition

Website Studio 2.0 is accepted only when a non-technical tester can build a multi-page website from a starter, edit content, rearrange layouts, customise global styling, adjust mobile layout, reuse content, save/reload, preview and navigate between websites without losing changes or requiring code.

Advanced users must be able to perform the same tasks with finer controls without changing the underlying document or publishing workflow.

## 10. Initial implementation progress (PR #174)

The first implementation batch has begun on an isolated branch stacked after PR #173.

### Completed in this batch
- Added a first-class website selector to the editor toolbar, scoped to the active client's websites. The existing portal guard prevents switching with unsaved edits or while a save is in progress.
- Simplified the primary workspace rail to Library, Pages, Add, Layers (Advanced), Media and Design. Secondary tools are grouped under Tools instead of duplicated in the primary navigation.
- Separated the Add panel from the Library. Add now focuses on individual layout/content elements; the Library owns section templates, saved sections, page layouts, complete website starters, site parts and saved blocks.
- Renamed copy-based reusable components to Saved Blocks in the user interface and explicitly explained that each insertion is an independent copy. This avoids implying linked synchronisation before that feature exists.
- Added pointer-captured touch/pen drag support for canvas nodes while retaining HTML drag-and-drop for mouse and external template insertion.
- Stabilised the parent workspace save callback and prevented the editor's initial hydration effect from treating every page-revision increment as a fresh document load.
- Updated Playwright navigation helpers, added multi-site and touch-reordering scenarios, and repaired the pre-existing duplicate suite terminator.

### Validation at this checkpoint
- All nine scripts in `test:website-studio` passed in an isolated validation build.
- TypeScript validation and Vite production build passed.
- The Playwright file parses and discovers 45 tests.
- Browser execution remains blocked in the Vercel build image by missing Chromium OS libraries and unavailable `apt-get`. This is explicitly not recorded as a passing browser test.
- No production deployment or production data/schema changes were made.

### Remaining Phase 0 / Phase 1 work
- Run the complete browser suite in a supported environment.
- Reproduce and verify autosave behaviour in a real browser, including edits made during an in-flight save.
- Verify touch dragging and multi-site switching in an interactive browser session.
- Continue the workspace/Inspector refactor only after these baseline behaviours are confirmed.
