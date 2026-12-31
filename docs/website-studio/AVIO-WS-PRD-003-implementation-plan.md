# AVIO Website Studio 2.1 — Implementation Plan

**Status:** Implementation plan approved by owner; execution started  
**Baseline:** Website Studio 2.0 work currently represented by draft PRs #169, #172, #173 and #175, with PR #174 requiring overlap/dependency reconciliation.  
**Release boundary:** Preview-only during implementation. No production merge or deployment is authorised by this plan.

## 1. Product outcome

Website Studio must let a non-technical client build and maintain a professional multi-page website using a visual, predictable editor. Users should be able to understand where content lives, place and style it without fighting the interface, and trust that edits are saved.

The editor must remain an AVIO-owned native document editor. It must not regress to flattened HTML templates or introduce a second competing document model.

## 2. Non-negotiable constraints

- Preserve the canonical native document format, renderer and existing website/page persistence contracts unless a separately reviewed compatibility migration is unavoidable.
- Preserve multi-website and tenant isolation. Every editor operation, media lookup, saved library item, token and preference must be scoped to the active website and authenticated client.
- Do not introduce database migrations, production SQL, new paid services or plan upgrades.
- Stay within Vercel Hobby and Supabase Free.
- No production deployment, production data mutation, payment, payout, customer email, DNS/provider change, secret change or environment-setting change.
- Do not merge stacked PRs until their dependency order, overlapping changes and exact-head validation are reconciled.
- Keep the current production editor intact until preview acceptance and a separately authorised release.

## 3. Current baseline and known gaps

The 2.0 draft stack already contains meaningful work: Simple/Advanced modes, improved Add and Library separation, flex/grid layout controls, responsive overrides, media controls, native template previews, saved sections/components, themes and tokens, persistent selection toolbar, layer ordering and autosave race handling.

The next work must not blindly rebuild these capabilities. It must:
1. Reconcile #174 and #175, which overlap in autosave, toolbar, Layers and responsive editing.
2. Verify exact current branch heads rather than relying on older passing previews.
3. Run the existing Website Studio contract suite and browser acceptance tests against a real preview.
4. Close the remaining usability gaps below.

Known validation gap: prior PR descriptions report TypeScript/Vite builds and unit/contract tests passing at specified earlier commits, but Playwright browser execution and authenticated end-to-end acceptance remain outstanding. A successful build is not proof that drag/drop, save lifecycle or multi-site workflows work in a browser.

## 4. Target interaction model

### 4.1 Workspace structure

Keep one primary editing surface and avoid competing navigation systems:
- **Canvas:** the page being edited; direct selection, inline text editing, drag/drop and resize affordances.
- **Add:** individual content and layout elements, inserted into the selected compatible parent.
- **Library:** ready-made sections, pages, site starters, saved sections and reusable components.
- **Layers:** document hierarchy, visibility, lock state, ordering and selection.
- **Design:** site-wide themes, global tokens and page-level styling context.
- **Inspector:** contextual controls for the current selection, grouped by Content, Layout, Style, Effects and Advanced.
- **Pages / Website switcher:** clear website and page context, with unsaved-change protection.

The Simple mode should expose the common workflow without hiding essential functions such as Layers, responsive preview or undo/redo. Advanced mode may expose detailed controls, but should not change document semantics.

### 4.2 Selection and placement

- A single selection model must drive canvas outlines, Layers highlight, Inspector contents, breadcrumbs and contextual toolbar.
- Click selects; double-click or an explicit edit affordance enters inline text editing. Escape exits inline editing before clearing selection.
- Dragging must show a precise insertion target: inside, before or after. The displayed target must be the same target committed on drop.
- Invalid targets must be visibly rejected and must never mutate the document.
- Locked nodes and locked ancestors must block descendant movement and edits according to a documented rule.
- Provide non-drag alternatives for every structural move: Move up/down, Move into, Move out, and keyboard shortcuts.
- Preserve flow-based layout. Do not use absolute positioning as the default solution for ordinary page composition.
- Support explicit position modes only where the native schema and renderer can represent them safely (for example, controlled overlays or decorative positioning).

### 4.3 Layout and sizing

Support a consistent layout vocabulary:
- Section / container: content width, min/max width, padding, margin, alignment, background and responsive visibility.
- Row / grid: direction, columns, gap, alignment, justification, wrapping and responsive order.
- Column / grid item: width or track sizing, min/max constraints, alignment and responsive ordering.
- Element: width, height, min/max constraints, alignment, spacing and visibility.
- Resize handles must be discoverable, keyboard-operable and large enough for touch.
- Offer presets first, with numeric controls available when precision is needed.
- Avoid conflicting controls that expose the same property with different meanings.

### 4.4 Styling system

Use a shared property schema so Inspector controls, presets, tokens, responsive overrides, undo/redo and renderer output agree.

Required style groups:
- Typography: font family, size, weight, line height, letter spacing, text transform, decoration and alignment.
- Colour: text, fill, border and overlay; palette swatches plus direct hex entry.
- Spacing: independent top/right/bottom/left values, linked/unlinked sides, unit-aware numeric input and slider where useful.
- Shape: border width/style/colour, radius and outline.
- Background: solid, gradient and image; image fit, focal position, overlay and safe asset reference.
- Effects: shadow, blur/glass, opacity and supported transform/motion presets.
- Content sizing: width presets, custom max width and alignment.

Controls must show inherited versus explicitly overridden values. Invalid CSS, unsafe URLs, non-finite numbers and unsupported token references must be rejected before persistence.

### 4.5 Responsive editing

- Desktop, tablet and mobile previews must use the actual renderer and clearly indicate the active breakpoint.
- Breakpoint changes must not mutate the document.
- Each property must follow one documented cascade: desktop base → tablet override → mobile override.
- The Inspector must distinguish inherited values from explicit overrides.
- Reset affects only the active breakpoint.
- Visibility and ordering must be predictable and testable.
- Canvas scaling must not cause pointer-coordinate drift, misplaced toolbars or inaccurate resize calculations.

### 4.6 Library and global design assets

- Templates and saved sections remain native editable document nodes.
- Previewing an item is read-only and cannot alter the active page.
- Insertion validates schema version, node types, asset references and destination compatibility.
- Saved component semantics must be explicit. Independent copies and synchronised linked instances are different features; do not label copies as linked components.
- Global headers/footers and other site parts must use a single source of truth and provide clear edit context.
- If linked reusable components are introduced later, define reference identity, override policy, detach behaviour, deletion behaviour, cycle prevention and cross-page propagation before implementation.
- Favourites, recents and saved assets must be scoped to the active website.

### 4.7 Persistence and recovery

- Autosave is a state machine, not a timer that repeatedly fires while idle.
- Track clean, dirty, saving, saved and error/conflict states.
- Debounce user edits; permit one in-flight save per document context; coalesce newer edits into one follow-up save.
- A stale response must not overwrite a newer local revision.
- Retry only transient failures with bounded backoff; show a recoverable error for persistent failures.
- Save-before-exit and save-before-switch must wait for the latest dirty revision; block navigation if the save fails.
- Website/page switches must reset editor-local state and prevent data from one site appearing in another.
- Recovery must distinguish server revision, local unsaved draft and conflict; never silently discard a newer edit.

## 5. Delivery phases

### Phase 0 — Baseline and dependency reconciliation
**Deliverables**
- Map all current Website Studio routes, components, document commands, renderer paths, persistence functions and tests.
- Review PRs #169, #172, #173, #174 and #175 at their exact current heads.
- Identify overlapping files and duplicated fixes, especially autosave, selection toolbar, Layers, responsive controls and test configuration.
- Establish a canonical dependency graph and a single merge candidate; do not merge overlapping PRs just because they are mergeable.
- Record current build/test commands and baseline bundle/runtime behaviour.

**Exit criteria**
- Every planned change maps to an existing source location or a clearly justified new module.
- No duplicate implementation of the same interaction or state owner.
- Existing document fixtures remain readable and render identically.

### Phase 1 — Canvas interaction and content manipulation
**Deliverables**
- One source of truth for selection and selection context.
- Reliable insertion intent calculation shared by drag-over and drop.
- Better insertion cues and explicit rejection feedback.
- Non-drag movement controls, keyboard support and accessible touch targets.
- Robust column/grid resizing with keyboard alternatives and undoable commands.
- Clear hierarchy paths and parent/child movement rules.
- Inline editing that does not conflict with selection or drag gestures.

**Exit criteria**
- All supported node types can be inserted, selected, reordered and moved into compatible parents.
- Invalid, locked and cyclic moves are rejected without document mutation.
- Undo/redo restores exact tree structure and layout values.
- Pointer, keyboard and touch workflows produce equivalent results.

### Phase 2 — Layout and styling system
**Deliverables**
- Consolidated property definitions and validation for layout/style controls.
- Consistent Inspector sections with presets plus precise numeric inputs.
- Colour picker with swatches and hex entry; unit-aware spacing and sizing controls.
- Typography, backgrounds, borders, radii, shadows, gradients and supported glass effects.
- Clear inherited/overridden state and reset behaviour.
- Design tokens integrated with all supported property groups.

**Exit criteria**
- Every visible control round-trips through document state and renderer output.
- Invalid values are rejected safely.
- Undo/redo covers every mutation.
- Token names and CSS-variable mappings are normalized consistently.

### Phase 3 — Responsive editing
**Deliverables**
- Stable desktop/tablet/mobile preview and active-breakpoint context.
- Property cascade and override indicators.
- Breakpoint-specific sizing, visibility and Flex/Grid order.
- Accurate pointer/resize behaviour under canvas scaling and nested scrolling.
- Active-breakpoint reset and undo/redo.

**Exit criteria**
- Editing one breakpoint does not alter others.
- Switching preview width is read-only.
- Preview and published renderer agree for all supported responsive properties.

### Phase 4 — Library, templates and site parts
**Deliverables**
- Unified library taxonomy and live native previews.
- Validation and safe insertion of sections/pages/starters.
- Clear saved-copy versus linked-component semantics.
- Global site-part editing with site-level context.
- Per-website favourites, recents and saved component storage.
- Asset-reference validation and safe missing-asset handling.

**Exit criteria**
- Preview is non-mutating.
- Inserted nodes remain editable and preserve valid hierarchy.
- Library operations do not leak across websites or clients.
- Global site parts update only through their intended shared source.

### Phase 5 — Save lifecycle and recovery hardening
**Deliverables**
- Explicit autosave state machine and coalesced write queue.
- Stale-response protection and revision conflict handling.
- Save-before-exit/switch guards.
- Visible, actionable failure and recovery states.
- Multi-site context reset and no cross-site stale state.
- Instrumented tests for duplicate saves, concurrent edits and failed writes.

**Exit criteria**
- Idle editor makes no repeated save requests.
- Edits during a save are persisted in a single follow-up write.
- A failed save never silently discards edits.
- Switching website/page cannot apply an old response to the new context.

### Phase 6 — Accessibility, performance and quality
**Deliverables**
- Keyboard-only completion of all core editing workflows.
- Visible focus, accessible names, appropriate ARIA relationships and reduced-motion support.
- Touch target and zoom/viewport checks.
- Large-document profiling and avoidable rerender reduction.
- Lazy loading or code splitting only where it improves measured editor performance.
- Error boundaries and useful diagnostics without exposing sensitive data.

**Exit criteria**
- No new critical accessibility or runtime errors.
- Large pages remain usable.
- No material regression in initial application bundle or editor interaction latency.

### Phase 7 — Preview acceptance and release recommendation
**Deliverables**
- Exact-head preview build.
- Unit/contract tests, TypeScript, production build and browser E2E results.
- Authenticated manual acceptance using disposable test websites.
- Evidence for multi-site isolation, responsive editing, templates, autosave and recovery.
- Final diff review and a release checklist.

**Exit criteria**
- No critical or high-severity defect remains.
- All blocking acceptance checks pass.
- Production release remains a separate explicit approval.

## 6. Required test matrix

Test the same workflows against three representative disposable sites:
1. Professional services / accounting site.
2. Construction or portfolio site with complex sections and imagery.
3. Product catalogue or store-style site with repeated cards and responsive grids.

Cover:
- Empty page → starter template → section insertion → nested content.
- Reorder, move into/out of containers, lock/unlock, undo/redo.
- Column/grid resize by mouse, touch and keyboard.
- Direct content editing and Inspector styling.
- Desktop/tablet/mobile override, visibility, ordering and reset.
- Media selection, focal position, alt text and background image.
- Template preview, insertion, saved copies and global site parts.
- Website/page switching and cross-site isolation.
- Idle autosave, edit-during-save, failure, retry, exit and reload recovery.
- Browser console, network duplicate writes and accessibility smoke checks.

## 7. Engineering rules

- Prefer small, typed commands for document mutations; do not mutate the document ad hoc from UI components.
- Every command must define validation, undo behaviour and affected node scope.
- Keep renderer behaviour deterministic and shared between editor previews and published output.
- Do not duplicate document parsing, responsive cascade or style normalization in multiple components.
- Keep UI state (open drawers, active tab, hover, selection) separate from persisted website document state.
- Avoid introducing a dependency unless it solves a verified gap and fits the current free-tier stack.
- Add regression tests with each bug fix, not after the whole phase.
- Do not claim browser acceptance from static tests or a successful build.

## 8. Risk register and mitigations

| Risk | Mitigation |
|---|---|
| Existing draft PRs overlap | Compare exact heads and file-level diffs; consolidate before merge |
| Document schema drift | Preserve schema; add versioned validation only with compatibility tests |
| Drag/drop regressions | One shared target resolver and explicit invalid-target tests |
| Responsive values diverge | Central cascade and round-trip renderer tests |
| Autosave loses edits | Single-flight queue, revision checks and failure tests |
| Cross-site leakage | Site-scoped state, storage keys and tenant-bound server checks |
| Feature bloat makes editor harder | Simple-mode defaults, contextual Inspector and progressive disclosure |
| Free-tier quota limits | Batch CI/preview runs; no paid plan or service dependency |
| Browser test environment unavailable | Record as blocked; do not mark passed; run in supported environment when available |

## 9. Execution sequence and current action

1. Reconcile the existing PR stack and confirm the real current source baseline.
2. Finish exact-head build and browser-test validation for the current 2.0 stack.
3. Fix any blocking 2.0 defects before adding 2.1 features.
4. Implement Phases 1–6 in small, dependency-ordered changes with regression coverage.
5. Deploy preview builds only when quota and exact-head evidence permit.
6. Run the acceptance matrix and return to the owner with the preview and a concise Pass/Fail/Blocked report.

**Current limitation:** this plan file is a specification artifact. Code implementation and browser validation must be performed in a repository-capable development environment; a plan commit or static build must never be presented as completed implementation.
