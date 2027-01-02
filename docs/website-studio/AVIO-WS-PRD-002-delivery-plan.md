# AVIO Website Studio — PRD-002 Delivery Plan

Status: approved for implementation
Production policy: preview-only until the user explicitly approves a production release.
Current delivery branch: `feat/website-studio-2-1-consolidated-2026-12-31`
Current delivery PR: #179 (consolidates #174, #175 and #178 on top of #173)

## Product objective

Let a non-technical client create, arrange, style, preview and maintain a professional multi-page website without needing to understand code or CSS. Use Divi's strongest workflow principles—direct canvas editing, hierarchy navigation, responsive controls, reusable design decisions, template previews and undoable actions—without copying Divi's dense power-user interface.

## Architecture decisions

- Preserve the AVIO-native document model, component registry, renderer, validation, command history and publishing pipeline.
- Do not replace the editor with WordPress, Divi, Puck or a third-party hosted builder.
- Keep the page document and site manifest backward-compatible while schema-v1 documents are in active use. Any future schema extension must include migration, validation, import/export and published-output tests.
- Extend the existing AVIO theme/CSS-variable system. Do not create a second competing token source.
- Keep site-scoped data isolated. A client may own multiple websites; all editor routes, libraries, media and saves must remain scoped to the selected website.
- Keep autosave recoverable and revision-aware. No continuous save loop, no duplicate requests, no silent conflict overwrite.
- Do not add infrastructure upgrades or production migrations as a shortcut.

## Delivery phases

### Phase 0 — Source and workflow audit
Status: completed.
- Inspect the current editor, data model, renderer, autosave, templates, reusable components, tests and deployment state.
- Separate real architecture gaps from existing capabilities.
- Establish baseline build and regression gates.

### Phase 1 — Persistence and document safety
Status: consolidated in PR #179; focused and repository validation are running against the consolidated head. Browser acceptance and authenticated preview acceptance remain outstanding.
- Stabilise save-handler identity so parent renders do not continually restart the autosave debounce.
- Preserve the latest save callback without stale closures.
- Keep dirty state true when a newer edit arrives during an in-flight save.
- Verify one edit produces one write and then stays idle.
- Verify edits during a save queue exactly one follow-up write.
- Preserve revision-conflict handling, local recovery and explicit save failure states.
- Save dirty changes before leaving Website Studio; if the save fails or newer edits remain in flight, keep the editor open.
Acceptance: typecheck/build passes; autosave, exit-save and conflict Playwright scenarios pass; no repeated writes after idle. The latest successful build predates the newest custom typography/spacing and onboarding refinements.

### Phase 2 — Workspace information architecture
Status: core workspace structure is in place; current website/page context is now explicitly labelled and Layers remains available in Simple mode from both the main rail and More menu. The More menu also dismisses on Escape, editing-mode changes and tool selection.
- Keep the canvas central and make the active website/page context unambiguous with separate SITE and PAGE labels in the top bar.
- Consolidate Add, Layers, Pages and Library into predictable, collapsible navigation.
- Keep Layers available in Simple mode because arranging and reordering content is a core everyday task, not an advanced-only feature.
- Keep the Inspector contextual to the selected node, with Content, Design/Layout and Advanced progressively disclosed.
- In the Add panel, show the selected element's full page-to-element hierarchy and explain that new blocks go inside it when supported, otherwise into a compatible parent or page area.
- Keep preview, responsive viewport, undo/redo, save status and publish actions in a stable top toolbar.
- Support multiple websites without losing the current site's identity or dirty-state protection.
Acceptance: users can find and complete the five common tasks—open a page, add a section, edit content, change layout, preview—without navigating unrelated admin areas.

### Phase 3 — Canvas and layout manipulation
Status: consolidated in PR #179; keyboard shortcuts and direct touch-friendly layer move controls are available, with 36px controls on coarse-pointer devices, undo/redo regression coverage, and a contextual canvas toolbar that remains available for the selected element when the pointer leaves the canvas. Canvas drop handling now uses one shared placement decision for preview and release, validates destination-slot compatibility, rejects locked destinations and locked ancestor containers, prevents descendant cycles, and treats the page root as an inside-only drop target. The last TypeScript/Vite build passed on preview commit `ffee7469bace05e349e615f2c04795fabd13a439`. Later changes add Flex/Grid-only order controls, a precomputed parent index, clearer Move into hierarchy labels, persistent selected-element toolbar positioning through responsive resizing and nested scrolling, and automatic toolbar hiding for responsive-hidden selections. Coarse-pointer devices also receive larger column/grid/section resize handles. These changes have not yet been rebuilt. Playwright execution and manual canvas/responsive acceptance remain outstanding.
- Make selection boundaries, insertion positions and drop targets explicit.
- Keep the selected element's contextual toolbar available after pointer movement, including when the user selects an element from Layers; reposition it against the selected element rather than leaving a stale hover toolbar, including after responsive canvas resizing and nested editor scrolling; hide it when responsive styles make the selected element non-visible, and scroll off-screen selections into view when selection changes, without forcing the canvas to jump during subsequent Inspector edits.
- Support safe sibling reordering and nesting with clear compatibility feedback.
- Use full, shortened hierarchy paths with sibling numbers in the Move into selector so repeated Section/Row/Column containers can be distinguished.
- Use the same validated drop intent for drag-over preview and final drop so users never see a valid-looking target that the document engine will reject.
- Improve touch and keyboard alternatives to HTML drag-and-drop.
- Use touch-sized targets for collapse, visibility, lock, move and resize controls on coarse-pointer devices; keep column/grid/section resize handles at least 36px wide or tall where those controls are available.
- Provide direct up/down controls in the layer tree so reordering does not depend on drag gestures.
- Make column/grid resizing predictable and reversible.
- Ensure every layout action is an undoable document command.
- Prevent invalid parent/child combinations, cycles and moves of protected roots.
- Reject drops into locked containers and prevent a node from being dropped into or beside its own descendant.
Acceptance: canvas and Layers operations produce the same document result; keyboard/touch alternatives work; undo/redo restores exact structure.

### Phase 4 — Responsive editing
Status: partially implemented; breakpoint inheritance, per-property reset, device-wide reset, visibility controls, per-device flex/grid item ordering and device-switch override count badges are implemented. Cross-breakpoint browser regression validation remains outstanding.
- Treat desktop, tablet and mobile as explicit editing contexts.
- Show which values are inherited and which are overridden at each breakpoint.
- Make visibility, order, spacing, typography, grid/flex and image focal point controls consistent, including an undoable per-device item-order value for Flex/Grid children.
- Show the item-order control only when the selected element's parent is a Flex or Grid layout.
- Show the number of explicit overrides for the selected element directly in the Desktop/Tablet/Mobile switcher and Inspector; allow all overrides for that device to be reset in one undoable command.
- Provide accurate viewport previews without mutating saved content.
Acceptance: breakpoint-specific changes persist, do not leak into other breakpoints and render consistently in preview and published HTML.

### Phase 5 — Design system
Status: partially implemented; custom colour, typography, spacing, corner-radius, shadow, background, glass-effect and content-width tokens are available, with CSS token-name collision and unsafe-value validation.
- Improve named colour, typography, spacing, radius, shadow, background and content-width token management.
- Add safe token selection to relevant Inspector fields.
- Allow clients to add named custom brand colour, typography and spacing tokens and use them from Inspector controls.
- Allow clients to add named corner-radius, shadow, background, glass-effect and content-width tokens and use them from Inspector controls.
- Validate token names as well as token values before generating CSS variables.
- Allow reusable presets to reference tokens rather than copying raw values.
- Add clear global-vs-local scope indicators and safe global updates.
- Validate all stored values and reject unsafe CSS.
Acceptance: changing a global token updates all intended references; local overrides remain intact; published output receives the same resolved values.

### Phase 6 — Templates and reusable components
Status: core library implemented in PR #173; PR #180 adds a validated Update from selected workflow for saved components, with confirmation and regression coverage proving existing copies remain independent.
- Keep both full-page and section libraries.
- Preserve live preview before insertion.
- Make categories, search, favourites and recently used items useful without clutter.
- Improve saved component editing, slots and compatibility rules.
- State clearly that each insertion is an independent editable copy; do not imply linked-instance behaviour.
Acceptance: insertions are independent unless explicitly linked; previews do not mutate the document; library removal does not delete placed instances.

### Phase 7 — Guided onboarding and finishing quality
Status: partially implemented; quick-start teaches direct editing and non-drag layer arrangement, and dismissal is persisted per website across editor reloads. The editor is keyed by site ID so switching between client websites resets site-specific editor state.
- Improve first-run guidance and contextual explanations.
- Include a clear Arrange layers step and explain that blocks can be reordered without drag gestures.
- Remember quick-start dismissal per website so one client's preference does not hide onboarding on another website; if browser storage is unavailable, dismissal still works for the current session.
- Use plain-language labels and hide advanced controls until requested.
- Improve empty states, loading/error states, save status, accessibility and mobile panel behaviour.
- Add practical guardrails before destructive actions.
Acceptance: a first-time user can build and preview a multi-section page without needing technical support.

### Phase 8 — Release validation
Status: blocked on final validation. The last recorded Vercel preview build passed TypeScript and Vite at commit `ffee7469bace05e349e615f2c04795fabd13a439`; it predates the current implementation stack. GitHub Actions runners are now executing jobs. On the first consolidated PR #179 head, TypeScript and contract/engine tests passed, but the focused Playwright suite reported 22 passed and 47 failed. The failures include outdated selectors/workspace assumptions and interaction checks that still need diagnosis. A test-modernisation pass is now running on the updated branches; no current-head browser suite or production build is accepted as green yet. No fresh Vercel preview has been created for the current head.
- Run unit, contract, renderer, export, website-builder and Playwright suites.
- Add targeted theme-token tests for valid custom colour/typography/spacing tokens, unsafe token names, normalized-name collisions and unsafe token values.
- Expand CI pull-request triggers to stacked feature branches and include the theme-token regression script in the full test command.
- Restore GitHub Actions runner execution before declaring automated release validation complete; keep using fresh Vercel preview builds for typecheck and bundle validation.
- Verify preview login, multi-site isolation, page creation/switching, media, autosave, revision conflicts, responsive changes, templates and publish preview.
- Use the step-by-step manual acceptance checklist in `AVIO-WS-PRD-002-manual-acceptance.md` once the latest preview is available.
- Review console/runtime errors and deployment logs.
- Keep production unchanged until a separate explicit release approval.

## Current implementation stack — 31 December 2026

The approved Website Studio 2.1 work is being carried as a dependency-ordered draft PR stack:

- **PR #179 — Consolidation:** reconciles overlapping autosave, selection, Layers, responsive, theme-token, template and CI changes from earlier draft work.
- **PR #180 — Reusable component lifecycle:** adds a validated Update from selected workflow for saved components; existing inserted copies remain independent.
- **PR #181 — Global site parts:** adds global header/footer naming, explicit confirmation before replacement/removal, and safer management controls.
- **PR #182 — Accessibility and performance:** adds keyboard navigation and focus restoration for the More menu, polite save-status announcements, and avoids reserialising the full document on transient UI state changes.
- **PR #183 — Release acceptance and site isolation:** adds an end-to-end regression for per-website global header persistence and confirms manifest writes are scoped to the active website.

All five PRs remain draft and unmerged. They are preview/development work only. The earlier overlapping PRs #174, #175 and #178 remain open until the consolidated replacement is validated; they must not be merged independently.

### Validation record and current blockers

- The first consolidated PR #179 focused browser run completed with **22 passed / 47 failed**. TypeScript and Website Studio contract/engine tests passed before Playwright ran.
- The failures are not being waived. Test selectors and workflows are being aligned with the current Simple/Advanced, Add/Library and contextual Inspector UX. Canvas sizing, responsive interactions, autosave, drag/drop and save-before-exit failures remain release blockers until verified.
- Subsequent exact-head CI runs are being started after each test correction. Only the latest head SHA for each PR counts.
- A fresh Vercel preview is still required after CI and production-build checks pass. No deployment URL is considered valid until Vercel returns it for that exact commit.
- Manual authenticated acceptance must cover website switching, global part isolation, reusable components, save recovery, responsive rendering and the full page-building workflow.
- Production remains untouched. Merge and production deployment require separate approval.

## Known baseline observations

- The editor component is large and should be decomposed incrementally, not rewritten in one risky change.
- HTML drag-and-drop is used in the Layers and Add flows. Some other layout controls already have pointer and keyboard support; touch coverage needs explicit testing.
- Theme groups and generated CSS variables already exist. The missing work is a better custom-token workflow and consistent token references, not inventing a new theme engine.
- Saved reusable components currently clone node trees with new IDs. They are independent copies, not synchronised linked instances.
- Forty-three Playwright scenarios are committed on the baseline branch. Their existence is not evidence that they have executed successfully against the current head.

## Release gates

1. No PR is merged based only on a successful Vercel build.
2. No production deployment is performed without explicit approval.
3. No database migration or destructive data operation is introduced without a reviewed migration and rollback plan.
4. Any failed build is treated as a blocker and fixed before further feature work is stacked on top.
5. Each phase must include tests for its failure cases, not only its happy path.
