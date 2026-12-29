# AVIO CLOUD Website Studio — Visual Layout and Editing Programme

**Date:** 29 December 2026  
**Status:** First visual layout batch (PR #163) merged and deployed; direct-canvas UX correction in progress on an isolated branch  
**Workstream:** WEB-08 — Visual layout system and professional editor workflow  
**Current branch:** `fix/website-studio-direct-canvas-editing-2026-12-29`  
**Production boundary:** PR #163 is live on production. This follow-up remains source/preview work only; no production deployment, database migration, production data mutation, DNS/provider operation, payment, customer email, secret or Vercel project-setting change is included.

## Owner-approved product direction

The owner approved the complete five-phase programme, including:
- A clean, canvas-first editing interface.
- Layers navigator hidden by default and opened only when requested.
- A consistent Section → Row → Columns → Modules hierarchy.
- Small contextual plus controls instead of bulky add-section bars.
- Direct inline text editing and deliberate drag handles, so selecting text does not accidentally start moving the whole element.
- Adjustable columns, nested layouts, drag-and-drop and responsive behaviour.
- Contextual inspector, reusable components, global styles, templates and editing safeguards.
- Accessibility assistant, design assistant and page-performance indicators.

The layers navigator is an on-demand utility, not a permanent panel. The page canvas remains the dominant workspace. Existing compact toolbar, More menu, contextual inspector, save/recovery workflow and multi-site ownership boundaries must be preserved.

## Existing foundation confirmed in the 28 December source audit

The native AVIO engine already includes:
- Versioned AVIO page and site documents, component registry and slot validation.
- Deterministic page/site renderers.
- Command-based insertion, movement, property updates, subtree restoration and history.
- Responsive style inheritance and breakpoint-specific overrides.
- Existing drag-and-drop with slot compatibility checks.
- Autosave, local draft recovery and stale-write protection.
- Global header/footer symbols and editable nested content.
- Explicit Row and Column nodes in the registry and global-part editor.
- A canvas-first shell with hidden-by-default tool panels and a contextual inspector.

Therefore this programme extends the current engine. It is not a Puck reintroduction or a document-engine rewrite.

## Delivery phases

### Phase 1 — Architecture and compatibility
- Audit page/global-part structure, registry slot rules, renderer, commands, persistence and legacy document compatibility.
- Keep existing document schema and authenticated persistence unless evidence proves a migration is required.
- Validate section/row/column nesting and ensure old pages continue rendering.
- Keep site ownership and page/site boundaries unchanged.

### Phase 2 — Layout builder and contextual insertion
- Add visual row/column presets, including equal and unequal columns.
- Support adjustable column widths and clear column drop targets.
- Provide responsive stacking and explicit mobile overrides.
- Replace the wide section insertion bar with a small plus affordance shown on hover or keyboard focus.
- Add contextual row insertion at the end of a section.
- Preserve click-to-add as an accessible alternative to drag-and-drop.

### Phase 3 — Clean editing experience
- Keep the Layers navigator hidden by default; expose it through the existing More menu.
- Improve the layer tree with collapsible branches, selection, rename, hide, lock and reorder.
- Add context-sensitive controls and insertion menus.
- Keep inspector and utility panels on-demand, never permanently occupying canvas space.
- Add keyboard and touch equivalents for mouse-only actions.

### Phase 4 — Design system and reuse
- Expand layout, spacing, typography, background, border, effect and positioning controls.
- Add global design tokens and predictable local overrides.
- Add saved sections, reusable/global components, copy/paste styles and page templates.
- Bring headers and footers into the same structural and editing model as page content.

### Phase 5 — Professional workflow, diagnostics and release readiness
- Strengthen undo/redo, autosave, revision history, recovery and conflict handling.
- Add an accessibility assistant for alt text, heading hierarchy, labels, contrast and keyboard/focus issues.
- Add a design assistant that gives explainable, optional suggestions; it must not silently rewrite customer content.
- Add page-performance indicators for oversized media, excessive layout complexity, heavy embeds and avoidable motion.
- Add preview parity, visual regression, responsive and cross-site isolation tests.
- Complete security, accessibility, performance and customer-task acceptance before a release decision.

## Non-negotiable engineering rules

- Preserve existing pages and the current AVIO document schema wherever possible.
- All document changes go through the command/history system; no direct UI mutation of persisted nodes.
- Validate node slots, component props and CSS values in the core registry/document boundary.
- Keep renderer output deterministic and consistent between editor, preview and published rendering.
- Mobile overrides must not change desktop or tablet output.
- Never let one client's site selection, documents, assets or revisions leak into another site.
- Keep the Layers navigator closed by default.
- No silent destructive actions; preserve undo, recovery and clear confirmation for destructive workflows.
- No production deployment or production schema/data operation without separate explicit approval.

## First implementation batch — 28 December 2026

Implemented in source on the programme branch:
- Added a visual column-layout preset picker for one, two, three and four equal columns, plus common unequal ratios.
- Added contextual row insertion at the end of each page section.
- Added per-column width editing with safe CSS validation.
- Added default mobile stacking for rows and full-width columns, with explicit mobile overrides respected.
- Replaced the wide section insertion bar with a compact hover/focus plus control.
- Added browser coverage for creating a two-column row, changing a column width and checking mobile stacking.

**Validation status:** Pending exact-head CI and browser execution. Source edits are not yet treated as passing, merged, deployed or production-verified.

## Acceptance gates

A phase is complete only when:
1. Existing representative legacy pages open, render, edit, save and reload without losing content.
2. Layout presets create valid Section → Row → Column structures.
3. Dragging content into columns, moving between columns, undo and redo work.
4. Column widths persist and responsive settings remain isolated by breakpoint.
5. The small plus controls work with mouse, keyboard and touch.
6. Layers remains closed unless explicitly opened.
7. The published renderer matches the editor preview for the same saved document.
8. Accessibility, performance, security and multi-site isolation checks pass.

## Release boundary

Development branches and preview deployments may be used for verification. The owner will be asked to test the completed programme on a preview/live-approved test environment before any production release request. The approval of this programme is not blanket approval to deploy, migrate production data or change production infrastructure.


## Follow-up implementation batch — diagnostics and editor navigation

The source now includes a hidden-by-default collapsible Layers tree, searchable module list, accessibility diagnostics, optional rule-based design suggestions and page-performance risk indicators. The diagnostics deliberately avoid claiming full WCAG conformance, a live Lighthouse score or silent AI edits. Unit and browser tests have been added. Vercel preview build reached READY with TypeScript and Vite build successful; GitHub Actions failed before exposing steps or logs, so regression and browser suites remain unverified.


## Follow-up implementation batch — reusable sections, design tokens and touch access

The editor now supports a site-scoped saved-section library in the existing site manifest settings. Section subtrees are validated before saving, capped at 30 saved entries and 60 nodes per section, and cloned with fresh IDs when inserted. No database schema or migration was introduced. The design panel now exposes named content widths, radii and shadows in addition to colours, typography and spacing. Contextual insertion controls receive 44px touch targets on touch devices and remain keyboard-focusable. Unit and Playwright tests were added.

**Validation:** Vercel preview for commit `3a578e98e17c05dffbe89be2673bf0dbd7c43c56` reached READY; TypeScript and Vite production build succeeded; preview HTML returned HTTP 200. GitHub Actions CI failed before exposing job steps or logs, so the unit/regression and Playwright suites remain unverified. Keep the pull request open and do not deploy to production until this blocker is resolved.


## Follow-up implementation batch — responsive style reuse

The inspector now provides separate Copy styles and Paste styles actions. They copy/paste the selected element's desktop, tablet and mobile style maps together. Pasting is a single history batch, so undo/redo treats all breakpoint changes as one operation. A Playwright test covers copying a font-size style between headings. The controls are separated from element copy/duplicate/delete actions for clarity.

**Validation:** Fresh preview build pending. GitHub Actions has not exposed test steps or logs; Playwright remains unverified.


## Follow-up implementation batch — layer reordering

The Layers navigator now supports drag-and-drop: compatible container targets accept the dragged node, while top/bottom drop zones reorder siblings before/after a target. The page root and locked layers cannot be dragged. All movement still goes through the command/history system and existing slot, lock and cycle validation. Touch users can use the inspector's Move up, Move down and Move into controls. Playwright coverage has been added.

**Validation:** TypeScript completed in the latest Vercel preview build; Vite bundling is in progress. GitHub Actions failed before exposing steps/logs, so browser tests remain unverified.


## Validation checkpoint — 28 December 2026

Vercel preview deployment for source commit `40c23fed3f517d12699165320ff788aac3b45012` reached READY, with TypeScript validation and the Vite production build successful. The preview route is protected by Vercel authentication and AVIO client portal sign-in, so external browser inspection did not reach the editor. GitHub Actions CI run `52297703358` failed before exposing steps; its job-log endpoint returned 404 and retry reproduced the pre-step failure. Unit/regression and Playwright suites remain unverified. PR #158 remains draft; no merge or production deployment.


## Follow-up implementation batch — global header and footer layout insertion

Global header and footer editing now has an explicit **Add section or layout** action in the inspector. It opens the same section picker used by page editing, with both blank sections and the existing section templates. The insertion target is the selected global Navigation/Footer root's content slot, not the temporary PageRoot wrapper. This preserves the global-part root contract while allowing the shared header/footer to contain nested Section → Row → Column → Module layouts. The resulting edits continue through the existing document command/history and site-manifest validation path; no database migration is required.

**Validation status:** Source change committed for review. TypeScript, unit and browser tests still need to run against this exact commit before the feature is considered verified.


## Regression coverage — global section and row insertion

The Website Studio Playwright flow now exercises the global header's **Add section or layout** action, inserts a section template, adds a two-column row, and asserts the resulting nested structure remains inside the Navigation root. This protects against accidentally inserting global content beside the temporary editor PageRoot wrapper.


## Follow-up implementation batch — section image backgrounds

Sections can now use images from the current website's media library as backgrounds. The editor exposes background-image selection, cover/contain sizing, and focal positioning. Asset references remain site-scoped, resolve through the existing signed-asset resolver in both editor and published rendering, and are included in the asset-in-use check so a background image cannot be deleted while a page or global part still references it. No arbitrary URL field or schema migration was added.

**Validation status:** Renderer and asset-lifecycle regression assertions added. Exact-head build and test execution are pending.


## Follow-up implementation batch — button hover and keyboard-focus styling

The Button module now supports explicit hover background and text colours, edited through a collapsed **Hover colours** section so the inspector remains compact. Values are restricted to supported hex colours by the component registry. The renderer applies them as per-button CSS custom properties; the shared button styles include a visible keyboard focus ring and respect reduced-motion preferences. Existing normal-state styling remains available through the standard responsive style controls.

**Validation status:** Renderer assertions added for both hover values. Exact-head Vercel build and test execution are pending.


## Current implementation branch — PR #159 (28 December 2026)

The active implementation branch is `feat/website-studio-professional-builder-2026-12-28`. In addition to the earlier five-phase foundation, the current batch adds:
- A section-template insertion flow inside global Navigation/Footer roots, preserving the temporary editor PageRoot wrapper.
- Site-scoped Section background images with cover/contain sizing and focal-position controls, resolved through the existing asset library and protected from deletion while referenced.
- Per-button hover background/text colours, a keyboard-visible focus ring, and reduced-motion-aware transitions.

Vercel preview deployment for commit `4f3724de84e7adac3b81d15abd4e42ed37ddb034` reached READY. Its production build command completed TypeScript validation and Vite bundling successfully. The exact-head Vercel preview deployment for commit `56f8b5a166f4ff080f1f76f352e5112fe8444fa3` reached READY; `tsc --noEmit && vite build` completed successfully. GitHub Actions runs `52311410870` and `52311410858` failed before exposing job steps; rerunning both reproduced the failure, and no downloadable job logs were available. Unit/regression and Playwright suites remain unverified. The work remains in draft PR #159 and has not been merged or deployed to production.


## Follow-up implementation batch — core conversion content modules

The content block catalogue now includes two additional reusable modules:
- **Call to action:** heading, supporting copy, button label/destination, left/center alignment, background and text colour, plus an optional nested content slot for approved supporting elements.
- **Testimonial:** semantic blockquote with customer name, role and company attribution.

Both modules use the normal AVIO document registry, slot validation, inspector editing and renderer path. The button destination uses the existing safe-URL policy. Renderer regression assertions cover the content and semantic output.


## Follow-up implementation batch — app-shell performance

The public app shell no longer imports the JavaScript animation runtime just to animate route transitions. The transition is now a small CSS keyframe on the keyed route wrapper and respects `prefers-reduced-motion`. This keeps the existing short fade/slide effect while allowing the animation package to remain in route chunks that actually use it, instead of forcing it into the initial application bundle.

**Measured result:** the Vercel build reduced the main JavaScript chunk from 618.73 kB (179.27 kB gzip) to 493.36 kB (138.28 kB gzip), a 125.37 kB reduction (40.99 kB gzip). The main chunk is below Vite's 500 kB warning threshold.


## Follow-up implementation batch — responsive image gallery

The Content blocks panel now includes a responsive Gallery module. Users can add multiple images from the active website's media library, set 2–4 columns, adjust spacing and choose original, square, 4:3 or 16:9 image ratios. Each image has editable alternative text and a caption. The gallery renders with lazy-loaded images and collapses to fewer columns on smaller screens.

Gallery assets are site-scoped, participate in asset-deletion protection for page and global-part documents, and are included in accessibility checks for missing alternative text and performance checks for large files.


## Follow-up implementation batch — Gallery and asset lifecycle

The responsive Gallery module is now implemented in the registry, renderer, inspector and Content blocks panel. It selects images only from the current website's media library, supports alt text and captions, offers column/gap/aspect-ratio settings, and adapts its grid for tablet and mobile. Asset-deletion protection includes Gallery items and Section background images in both pages and global parts. Accessibility diagnostics identify missing Gallery alt text; performance diagnostics include Gallery file sizes and large-image warnings.

**Validation:** exact-head preview build for commit `2ac2f57a8c692bc1a05d51c206727bfaabad2643` reached READY. TypeScript and Vite production build passed. GitHub Actions again failed before any job steps were exposed; unit/regression and Playwright execution remain unverified.


## Regression and browser validation

A dedicated `test:website-studio` script now runs the eight Website Studio unit/regression groups. All eight passed in a temporary Vercel build. A focused `test:e2e:website-studio` command is also available. The 21-test Playwright run was attempted, but Chromium could not start in Vercel's build image because required OS libraries are missing and that image has no `apt-get`; browser-level results remain unverified. The normal build command has been restored to `tsc --noEmit && vite build`.


## Follow-up implementation batch — Accordion and Pricing table modules

The Content blocks panel now includes:
- **Accordion:** up to 20 editable question/answer items, with native details/summary disclosure semantics and an optional single-open mode.
- **Pricing table:** plan title, editable price and billing period, description, feature list, button destination, and optional featured badge.

Both use the existing document registry and inspector; destinations use the existing safe-URL validation. Renderer regression assertions cover native disclosure markup and pricing content.


## Follow-up implementation batch — Accordion and Pricing table

The Content blocks catalogue now includes an editable Accordion (up to 20 Q&A items, native details/summary, optional single-open mode) and a Pricing table (plan, price, billing period, description, features, CTA and featured badge). Both use the shared registry, inspector and renderer. Renderer regression assertions cover their semantic and visible output.

**Validation:** all eight Website Studio regression groups passed after these additions. The standard TypeScript/Vite production build passed on the final source commit. Playwright browser tests remain blocked by missing system libraries in the Vercel build image; GitHub Actions is still failing before runner steps.


## Follow-up batch — Divi-style canvas controls and direct global-part editing (28 December 2026)

- Added a compact contextual toolbar that appears when hovering a canvas element. It provides Edit, Duplicate, Move up, Move down and Delete actions, with accessible labels and keyboard focus styling.
- Routed selection of shared header/footer elements on the normal page canvas into the correct global-part editor. This removes the previous selection barrier that made those site-wide elements feel uneditable from the canvas.
- Kept shared global-part nodes protected from destructive actions on the composed page. Inside the dedicated header/footer editor, nested sections and elements can be edited, duplicated, reordered and deleted while the global Navigation/Footer root remains protected.
- Canvas deletion uses the existing document command/history path, so it remains undoable. No database schema, production data or customer records were changed.
- Added Playwright assertions for direct header/footer entry and undoable deletion of a section from the canvas.

**Validation:** Preview deployment dpl_AkrPK3pJJDKhE2ty7qEbYJor8Fs7 for source commit 088a7628befcec937b04fd09be1d3ee1f4602519 reached READY. The standard TypeScript and Vite production build passed. GitHub Actions CI failed before exposing runner steps or logs, and the available Vercel build image cannot launch Chromium because required OS libraries are missing; the new Playwright interactions are therefore added but not yet executed. This change remains in draft PR #160 and has not been deployed to production.


## Global header and footer builder parity — 28 December 2026

Global headers and footers now use the same composable document primitives as page content. The root Navigation/Footer component remains the site-wide wrapper, while its content is assembled from editable Sections, Containers, Rows, Columns, and individual modules.

- Header navigation items are individual Navigation Link modules with their own label, destination, target, style and inline-edit controls.
- Header CTAs use the standard Button module. Brand marks can use the standard Image module (including a configurable destination) or editable text.
- Footer links, brand content, contact content and actions are independent modules inside normal layout columns.
- Existing legacy global parts are converted into an editable layout when opened, preserving their current labels, destinations, colour settings and any existing nested sections.
- A blank global header or footer can be created from the Site parts panel; prebuilt designs remain optional starting points, not locked layouts.
- Global changes remain site-scoped and continue to use the existing site manifest and document validation path. No database schema or production data migration is required.

Validation is in progress. Browser-level interactions must be verified before this batch is considered ready for release.


## Expanded editor experience programme — owner approval, 28 December 2026

The owner approved a broader programme after reviewing Elementor and Divi 5 patterns. The objective is to make AVIO Website Studio feel like a modern professional visual builder: simple to discover, flexible in layout, consistent in styling and reliable across breakpoints.

### Product requirements

- Expose a consistent inspector with **Content**, **Layout**, **Style**, and **Advanced** tabs.
- Provide distinct visual controls for text alignment, parent alignment/distribution, and individual item alignment.
- Allow supported containers and columns to use Block, Flex or Grid layouts, with direction, wrapping, gaps, track definitions and per-item sizing/order controls.
- Provide direct on-canvas column divider resizing, with keyboard adjustment and a single undoable commit.
- Provide a four-edge margin/padding control with linked/unlinked values.
- Make typography, backgrounds/gradients, borders, radii, shadows and image fitting easier to discover.
- Provide site-scoped responsive style presets for supported element types, stored with desktop/tablet/mobile styles and validated before use.
- Retain the existing canvas-first workspace, optional Layers panel, selected-site context, save/recovery and published renderer contracts.

### Implementation batch — first foundation

Implemented on the owner-approved development branch feat/website-studio-builder-experience-2026-12-28:
- Added validated responsive style properties for individual spacing edges, flex growth/shrink/basis, order, align-self and justify-self.
- Added the visual four-tab inspector and reusable choice/spacing controls.
- Added visual Flex/Grid/Block controls for supported Containers and Columns, and shared alignment controls for applicable content modules.
- Added direct column divider resizing. Pointer drag previews are local to the canvas, final widths commit through the existing command/history flow, and Arrow keys offer precise adjustment.
- Applied responsive Column width overrides to flex-basis as well as width so the renderer's column sizing model is respected at tablet/mobile breakpoints.
- Added site-scoped style presets, stored in existing site manifest settings, limited to 40 per site and validated by the existing AVIO document validation path.
- Added renderer, document-engine, contract and Playwright coverage for the new controls and interactions.
- No document schema version change, database migration, production data mutation or production configuration change.

### Remaining delivery scope

This first batch is a foundation, not the completed programme. Remaining work includes:
- Verify and refine the inspector on every supported module type; ensure controls never offer properties that the renderer does not use.
- Improve the canvas drag/drop insertion markers and direct movement across nested containers, including robust touch and keyboard alternatives.
- Add true visual grid track resizing and richer column distribution without relying on CSS strings.
- Expand spacing and typography controls, hover/focus state editing, background layers and more complete responsive controls.
- Introduce design variables/classes and reusable component instances in a compatibility-safe way, after the style preset foundation is proven.
- Test all important scenarios in an actual browser, including save/reload, undo/redo, mobile/desktop isolation, publish parity and multi-site ownership.

### Release validation

The branch must pass exact-head TypeScript, production build, targeted Website Studio regression tests and browser interaction tests before it is offered for owner acceptance. Browser tests are not considered passed merely because they have been written. Production remains unchanged until the owner separately approves a release.

## Implementation completion record — 28 December 2026

### Delivered in the first coordinated implementation batch

The following improvements are implemented in branch feat/website-studio-builder-experience-2026-12-28 and available in the Vercel preview:

- Shared Content / Layout / Style / Advanced inspector with accessible visual choices.
- Shared visual text alignment and parent/individual alignment controls, plus direction, wrapping, distribution and gap controls for Flex layouts.
- Block/Flex/Grid selection on supported Containers and Columns.
- Custom Grid track controls, including pointer and keyboard track resizing for dedicated Grid blocks and nested Container/Column Grid layouts.
- Direct pointer and keyboard resizing for adjacent Row columns; the selected breakpoint stores both adjacent width changes as one undoable operation.
- Linked/unlinked four-edge margin and padding controls, with global spacing-token choices.
- Visual typography controls, background and gradient values, borders, radius, shadows, opacity, image fit and button hover/focus colours.
- Site theme token selection for colours, typography, spacing, content widths, radii and shadows.
- Site-scoped responsive style presets (up to 40 per site) with validation through the existing AVIO document validator.
- Axis-aware canvas drag-and-drop placement (left/right for horizontal parent layouts; above/below for vertical parent layouts), with contextual toolbar and existing Layers workflow retained.
- Responsive Column width mapping to flex-basis, nested Grid mobile fallback, and guards against dragging locked nodes.
- Regression assertions for the above behaviours.

### Verified validation

- The complete test:website-studio command passed all eight constituent regression groups on Vercel preview deployment dpl_8f9d6MucM9DSbivPU7ugxQiF4Eix, commit fef83facc4f8c83922b6733d0ed87e5bbc8a79a0.
- The same run continued through TypeScript (tsc --noEmit) and the Vite production build successfully; the preview reached READY.
- The temporary validation-only build hook was removed afterwards. package.json has been restored to the normal command: tsc --noEmit && vite build.
- The subsequent clean preview completed successfully from the restored build configuration: deployment dpl_HZiLhDGUa5wdhA2V9jHAAgzXtRbY, commit a90ca0e2434f2813ad3a2ac775d8b02079c005d9, state READY.
- Playwright browser interactions have been added/updated but have not been executed in a usable browser environment. The repository CI runs have not exposed usable runner steps/logs, and previous Vercel build-image browser attempts were blocked by missing OS browser libraries. Pointer/keyboard interaction, live editor save/reload and publish parity must therefore remain explicit manual/browser release checks; they are not marked as passed.

### Architecture and release boundary

- The AVIO page document schema version and site manifest structure remain compatible; new style properties are added to the validated allowlist.
- Style presets and theme-token references remain stored in each website's existing site manifest settings/theme. They are not shared between a client's separate websites.
- No production database migration, production data mutation, project-setting change or production deployment was performed.
- Existing site ownership, asset validation, save/recovery and command-based undo/redo paths are retained.

### Deliberately not claimed complete

The first implementation makes the main layout and styling workflows substantially more accessible. It does not yet implement a full class selector system, synchronised reusable component instances, visual Grid row-height resizing, or a complete generic hover/focus pseudo-state editor for every module. These are separate follow-on capabilities; the current style presets and saved sections are not represented as synchronised components.


## Post-release building-experience correction — 29 December 2026

The owner reviewed the first production release and confirmed that, although the controls improved, the actual page-building experience remains poor. This is treated as a workflow problem, not a request for another large set of inspector settings.

### Findings from the source audit

- The canvas made every rendered node natively draggable. Dragging could therefore compete with selecting text, clicking links or working inside nested modules.
- The floating toolbar was primarily hover-driven and offered settings, duplicate, move and delete; editing common text still relied on discovering the double-click behaviour or opening the inspector.
- Adding content generally required opening the Blocks panel separately, then relying on the current selection to infer the insertion location.
- Hover outlines applied to nested nodes and their ancestors, making the active element less clear.
- Existing browser coverage uses isolated mocks. It does not replace authenticated customer-session acceptance of save/reload, nested drag/drop or publication.

### Follow-up implementation on an isolated branch

The current iteration introduces the following workflow changes:

- Canvas nodes are no longer drag sources themselves. Moving a node starts from a dedicated drag grip in its contextual toolbar.
- Supported text nodes expose an explicit **Edit text** action on the canvas. Double-click remains available as a shortcut.
- A contextual **Add element** action opens Blocks with the current element retained as the insertion context.
- Hover feedback is limited to the deepest nested AVIO node, reducing overlapping outlines.
- The contextual toolbar is positioned below elements near the top of the canvas and is also made available after a canvas click/tap.
- Playwright coverage is updated for toolbar text editing, contextual insertion and intentional drag handles.

### Acceptance criteria for this follow-up

1. Clicking/hovering an element clearly identifies only the element being edited.
2. Selecting or highlighting text never starts a move operation.
3. The drag grip is the only canvas drag source for existing elements; move still respects locked nodes and compatible destination slots.
4. **Edit text** updates the visible text immediately and commits through the existing command/history path.
5. **Add element** opens Blocks in context and adds the selected block to the nearest valid container without changing the document schema.
6. The same actions remain usable with keyboard controls and do not break Layers-based movement.
7. Save, reload, undo/redo, multi-site isolation and responsive layouts remain intact.

This iteration is not yet marked complete: its exact-head preview build and the amended browser regression suite must be checked before it is offered for owner review. Production remains unchanged until separately authorized.


## Direct section spacing controls — 29 December 2026

- Added canvas-native top and bottom spacing handles to editable Sections. Handles appear on hover, selection and keyboard focus, with touch-friendly hit targets and reduced-motion support.
- Pointer dragging previews spacing locally and commits one document style command at release; keyboard arrows adjust in 4px increments.
- Values are clamped to 0–480px and pointer movement accounts for canvas zoom. Changes target the active responsive breakpoint and use the existing undo/autosave path.
- The controls are rendered only in interactive editor mode; published output remains free of editor-only controls.
- Existing document schema and responsive style validation are retained; no database migration is required.
- Regression coverage includes nested-container propagation, global header/footer editing, responsive save/reload, and undo/redo expectations.
- Protected header/footer nodes in the composed page canvas do not expose spacing handles; handles become available inside the dedicated global-part editor.

**Validation status:** Source-level renderer assertions and Playwright interaction coverage added. Exact-head preview build and execution of the browser suite remain release gates. No production deployment or database mutation.


## Accessibility refinement — section spacing keyboard controls

- Section spacing handles now expose slider semantics with an explicit vertical orientation, 0–480px range, and a pixel value announcement.
- Keyboard adjustments support Arrow keys (4px), Shift+Arrow (16px), PageUp/PageDown (32px), Home (0px) and End (480px).
- Focus initializes the announced value from the rendered section spacing; the control clears its transient value on blur.
- Playwright coverage now checks the expanded keyboard interactions and accessible value metadata.

**Validation status:** Added to the existing draft PR. Exact-head TypeScript/build and browser execution are pending. No production change.


### Drag-preview safety refinement — 29 December 2026

- Section spacing drag previews now preserve and restore the section's original inline CSS value and priority before committing or cancelling. This prevents a cancelled pointer gesture from stripping an existing inline spacing value and keeps preview styling separate from the saved document command.
- E2E selectors now target the controls by their slider role and the bottom-spacing assertions retain a direct handle reference.
- Exact-head CI and browser regression execution remain pending; no production change.

- Slider values are now measured from the rendered section after mount, so assistive technology receives the actual responsive spacing value before the control receives focus; keyboard and pointer changes keep the announced value synchronised.
