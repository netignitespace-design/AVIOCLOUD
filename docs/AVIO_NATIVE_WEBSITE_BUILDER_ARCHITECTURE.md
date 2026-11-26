# AVIO CLOUD — Native Website Builder Architecture & Delivery Programme

**Document ID:** AVIO-WEB-002  
**Status:** Proposed engineering baseline for owner review  
**Date:** 26 November 2026  
**Repository:** `netignitespace-design/AVIOCLOUD`  
**Initial inspected baseline:** `main` at `416085de1e23a514c1b9a011512d1ee54b3f1fb3`  
**Current main after PR #84:** `5c53e7b2811028f4c7446b760c3fa56030db7b8f`  
**Supersedes:** The Puck-retention direction in `docs/website-builder-architecture-decision.md` for all new builder development  
**Scope:** AVIO-owned visual editor, document engine, component system, renderer, persistence compatibility and eventual publishing integration

---

## 1. Executive decision

AVIO CLOUD will build and own its native website-builder engine. Puck will not be the foundation of the future editor, and no new native-builder capability should depend on Puck APIs, Puck state, Puck components or Puck document types.

This is a controlled replacement, not a destructive deletion:

1. Freeze Puck as the current legacy editor only.
2. Build the AVIO engine in a separate module and route, with its own document contract and renderer.
3. Preserve the existing API, Supabase persistence and immutable revision history while the new engine is developed.
4. Build and test a deterministic importer from existing Puck-shaped page documents into the AVIO schema.
5. Run the native editor against test fixtures and isolated test data.
6. Cut over only after feature, data, security, performance and browser acceptance gates pass.
7. Remove the Puck runtime, styles, types, tests and package dependency after the cutover and legacy-document compatibility checks are complete.

The customer-facing product remains AVIO Website Studio. Customers should not need GitHub, Cloudflare or developer knowledge.

### What AVIO will own

- Canonical site/page document schema and schema migrations.
- Component registry, slots, validation and default props.
- Design tokens, global styles and responsive cascade.
- Canvas rendering, selection, hit testing and interaction overlays.
- Drag/drop, insertion, nesting, reordering and layout manipulation.
- Inline editing, inspector controls and contextual toolbars.
- Command system, undo/redo and local edit transactions.
- Pages, global parts, templates, assets and reusable sections.
- Preview renderer and production renderer contract.
- Save, revision, publish and rollback semantics.
- Accessibility, performance, telemetry and acceptance tests.

### What may remain as low-level dependencies

React, TypeScript, browser APIs, a maintained drag interaction primitive, a rich-text editing primitive, image processing utilities and standard test tooling may be used after licence, maintenance, bundle and compatibility review. These libraries must not own AVIO's document model or product workflow.

No paid editor service, paid runtime, hosted page-builder platform or paid drag/drop dependency is required by this plan.

---

## 2. Verified repository baseline

The following facts were confirmed against the repository tree and source at the initial inspected baseline, then refreshed against current main after PR #84 merged.

| Area | Existing implementation | Disposition |
|---|---|---|
| Product shell | `src/portal/views/PortalWebsiteStudioBeta.tsx` | Preserve workflow and visual ideas; refactor into AVIO-native shell |
| Editor styles | `src/portal/views/website-studio.css` | Reuse AVIO visual tokens selectively; remove Puck-specific CSS at cutover |
| Component definitions | `src/portal/website-builder/websitePuckConfig.tsx` (~50 KB) | Extract component intent, defaults, fields and renderers into native registry |
| Editing runtime | `@puckeditor/core@0.24.2` | Legacy only; no new native dependencies on it |
| Server API | `server/websiteBuilderRoutes.ts` | Preserve and extend only where justified |
| Persistence | `website_sites`, `website_pages`, `website_page_revisions`, `website_assets` | Preserve existing security and revision semantics |
| Revision RPC | `save_website_page_revision(uuid, integer, jsonb, text, uuid)` | Preserve optimistic concurrency behaviour |
| Contract test | `scripts/test-website-builder-contract.ts` | Replace Puck-specific assertions with native engine contracts; retain API/security checks |
| Browser tests | `tests/e2e/website-studio.spec.ts` | Expand into native editor acceptance suite |
| Architecture docs | `docs/website-builder-architecture-decision.md`, `docs/website-builder-persistence-and-publishing.md` | This programme supersedes the Puck-retention decision |
| Current branch work | PR #84 merged to main as `5c53e7b` after exact-head CI passed; production deployment remains on `416085d` | Treat rail and site-part UI as existing source work; do not deploy it automatically or extend Puck coupling |

### Existing capabilities worth retaining

- Site and multi-page page records.
- Authenticated API routes and server-side site ownership checks.
- Draft/published document columns.
- Immutable page revisions and restore-as-new-revision semantics.
- Expected-revision optimistic concurrency and stale-write rejection.
- Document size validation at the API and database RPC boundaries.
- Existing save/reload and page-switch workflow.
- Existing page navigator, save state, viewport controls, zoom and history concepts.
- Existing component concepts: navigation, footer, hero, text section, service cards, CTA, contact, heading, paragraph, button, image, spacer, divider, statistics, testimonials, FAQ, pricing, gallery, icon list, progress, social links and embeds.
- Existing page template examples and the work on ten header and ten footer patterns in PR #84 as design references.

### Gaps confirmed in the current implementation

- The editor's document shape is still Puck-specific.
- Selection, history, component insertion, outline and field rendering depend on Puck.
- The asset panel is a placeholder; `website_assets` currently stores metadata only.
- No production-grade private website asset upload/list/delete workflow exists.
- No canonical AVIO global design-token model exists.
- No persistent global header/footer or reusable-symbol model exists.
- The current site-part presets are page component insertion/replacement patterns, not yet a full site-wide global-part system.
- Responsive preview controls exist, but a full responsive style schema, cascade, per-breakpoint overrides and diagnostics do not.
- The production renderer is not yet independent from the editor's component render functions.
- The publishing pipeline, deployment records, preview URLs and rollback-to-live flow are not implemented in the current persistence document.
- Current browser coverage proves selected Puck interactions, not the full customer acceptance journey for an independent builder.

The existing database migration is already applied in production. This plan does not authorise another migration, data write, deployment or provider configuration change.

---

## 3. Product ambition and quality bar

We are taking inspiration from the capabilities of Elementor, Divi and Wix, not copying their proprietary code or visual assets. AVIO should aim to be better in the areas that matter to its customers:

1. **Ease of use:** a non-technical customer can create a polished page without understanding CSS.
2. **Direct manipulation:** click a visible element to edit it; move, resize, duplicate and arrange content naturally.
3. **Design quality:** templates and sections look professionally art-directed, not like generic admin widgets.
4. **Layout flexibility:** meaningful control over containers, columns, grids, flex layouts, spacing, typography, backgrounds and alignment.
5. **Responsive control:** desktop, tablet and mobile layouts can be tuned independently without breaking inheritance.
6. **Site-wide consistency:** one global header, footer, typography system, palette, button system and reusable sections.
7. **Predictability:** undo/redo, save, revisions, preview and publishing never silently lose work.
8. **Output quality:** the published site is fast, semantic, accessible, responsive and visually consistent with preview.
9. **Ownership:** AVIO controls the data model, editor UX, renderer, component library and roadmap.
10. **Operational safety:** tenant isolation, asset security, versioning, auditability and rollback are built in.

The target is a serious professional visual builder. It is not a promise to reproduce every feature of every competitor in the first release.

---

## 4. Cross-functional design review — twenty disciplines

The architecture and acceptance plan must be reviewed through these twenty specialist lenses. This is a structured review checklist, not a claim that twenty external people have been engaged.

| Discipline | Main responsibility / challenge |
|---|---|
| 1. Product architecture | Define boundaries, capabilities, non-goals and long-term evolution |
| 2. Product management | Prioritise customer value and phase gates; prevent feature sprawl |
| 3. UX research | Validate the mental model with non-technical business owners |
| 4. Interaction design | Define selection, editing, drag, drop, resize, keyboard and touch behaviour |
| 5. Visual design | Establish the AVIO Studio visual language, density, hierarchy and polish |
| 6. Frontend platform | React boundaries, module structure, rendering and state lifecycle |
| 7. Editor-engine engineering | Document operations, selection, history, transactions and commands |
| 8. Canvas engineering | Hit testing, overlays, coordinate systems, zoom, scroll and responsive preview |
| 9. Layout/CSS engineering | Section/container/grid/flex semantics and CSS generation |
| 10. Drag-and-drop engineering | Pointer, touch, keyboard, collision detection, insertion and reorder |
| 11. Rich-text engineering | Inline editing, selection, marks, paste sanitation and text semantics |
| 12. Component-system engineering | Registry, typed props, slots, defaults, constraints and versioning |
| 13. Backend engineering | Authenticated APIs, validation, save coordination and publish orchestration |
| 14. Database engineering | Schema evolution, ownership, revisions, concurrency and indexes |
| 15. Security engineering | XSS, unsafe embeds, asset access, tenant isolation and CSP |
| 16. Accessibility engineering | Keyboard parity, focus, screen readers, reduced motion and WCAG 2.2 |
| 17. Performance engineering | Large pages, render isolation, virtualised panels, image loading and INP |
| 18. QA/automation | Unit, contract, browser, visual regression and migration compatibility |
| 19. DevOps/release engineering | CI, preview environments, deployments, observability and rollback |
| 20. SEO/content/customer success | Semantic output, metadata, onboarding, help and customer recovery paths |

A phase cannot be marked complete solely because its code compiles. Each phase needs explicit evidence from the relevant disciplines.

---

## 5. Target system architecture

Use a layered architecture. UI panels must not mutate document JSON directly. Components must not implement their own independent save/history systems. The renderer must not depend on the editor shell.

### 5.1 Layer map

```text
AVIO CLOUD Portal
└── Website Studio application
    ├── Studio shell
    │   ├── Global top bar
    │   ├── Tool rail
    │   ├── Tool panels / library
    │   ├── Central canvas workspace
    │   ├── Contextual selection toolbar
    │   └── Inspector
    │
    ├── Editor application services
    │   ├── Editor session
    │   ├── Selection and hover state
    │   ├── Command dispatcher
    │   ├── Undo/redo history
    │   ├── Drag/drop coordinator
    │   ├── Keyboard command map
    │   ├── Save coordinator
    │   └── Notifications / diagnostics
    │
    ├── AVIO document engine
    │   ├── Canonical schema + validators
    │   ├── Node tree operations
    │   ├── Component registry
    │   ├── Slot and nesting rules
    │   ├── Responsive style resolver
    │   ├── Theme/token resolver
    │   ├── Global part resolver
    │   └── Schema migration registry
    │
    ├── Rendering system
    │   ├── Component renderers
    │   ├── Editor canvas renderer
    │   ├── Read-only preview renderer
    │   └── Production site renderer
    │
    ├── AVIO platform services
    │   ├── Website API
    │   ├── Site/page/revision persistence
    │   ├── Asset library
    │   ├── Templates and reusable sections
    │   ├── Global site settings
    │   └── Publish/deployment adapters (later phase)
    │
    └── Existing Supabase + authenticated Express API
```

### 5.2 Non-negotiable boundaries

- The document engine is a pure TypeScript package/module. It must not import React, Puck, Supabase or browser DOM APIs.
- The component registry declares schema, defaults, editable controls, allowed slots, validation and rendering identity.
- The command layer is the only supported way to mutate the canonical document.
- UI selection, hover, active panel, zoom and current viewport are ephemeral editor state, not saved page content.
- The renderer consumes validated canonical documents and resolved theme/global data. It does not consume editor selection state.
- The persistence layer stores versioned canonical JSON and immutable revisions.
- The server validates every save and publish request. Client-side validation is for UX, not a security boundary.
- Publishing is a separate operation from saving a draft.
- No client-side code receives service-role or provider secrets.

---

## 6. Canonical AVIO document model

The document format must be editor-neutral and versioned from day one. It must not mirror Puck's data shape.

### 6.1 Site-level model

A site document/settings contract should eventually contain:

- `schemaVersion`
- `siteId`
- `theme`: colour roles, typography, spacing, widths, radii, shadows, buttons and link styles
- `breakpoints`: named breakpoint definitions and ordering
- `globalParts`: header, footer, navigation, announcement bar and reusable global sections
- `pages`: page IDs, routes, SEO metadata and page document references
- `assets`: stable AVIO asset references
- `componentVersions`: registry version metadata
- `settings`: language, locale, default SEO/social metadata and safe site options

This is a code-level contract first. Its final persistence location must be designed against the live schema before any SQL change.

### 6.2 Page document

A page document should contain:

- `schemaVersion`
- `pageId`
- `rootNodeId`
- `nodes` or a stable nested tree
- page-level metadata
- references to global parts, not duplicated copies of global content

### 6.3 Node contract

Each node needs:

- Stable unique `id`
- Registered `type`
- `componentVersion`
- Typed `props`
- `styles` and responsive style overrides
- Named `slots` or ordered `children`
- Optional `locked`, `hidden`, `label` and accessibility metadata
- Optional dynamic data binding descriptor from an allow-listed source

Illustrative shape (not final API):

```ts
type AvioNode = {
  id: string;
  type: string;
  componentVersion: number;
  props: Record<string, unknown>;
  styles?: ResponsiveStyleSet;
  slots?: Record<string, string[]>;
  children?: string[];
  meta?: {
    label?: string;
    locked?: boolean;
    hidden?: boolean;
  };
};

type ResponsiveStyleSet = {
  base?: StyleProperties;
  tablet?: Partial<StyleProperties>;
  mobile?: Partial<StyleProperties>;
};
```

The implementation must choose either a nested tree or a normalised node map with ordered child IDs. Do not mix both as competing sources of truth. A normalised node map is preferred for stable selection, fast targeted updates and history patches; a derived tree can be built for rendering.

### 6.4 Node identity and operations

IDs must remain stable when a node is moved, renamed, restyled or edited. IDs must not be array indices. Required operations include:

- insert node
- remove node
- move node
- duplicate node with fresh descendant IDs
- update props
- update style
- update responsive override
- change slot
- wrap/unwrap in container
- lock/unlock
- hide/show
- replace component while preserving compatible content
- migrate component version

All operations must validate parent/slot compatibility and prevent cycles.

### 6.5 Schema validation and migrations

- Validate documents with a strict runtime schema (for example Zod or an equivalent maintained validator after dependency review).
- Reject unknown node types on writes unless they are represented by a safe, explicit compatibility placeholder.
- Keep pure migrations: `v1 -> v2 -> v3`; never mutate historical revision snapshots in place.
- Keep component-level migrations separate from page-schema migrations.
- Test every migration against real anonymised fixtures and generated edge cases.
- Preserve unknown legacy content in a recoverable form rather than silently deleting it.

---

## 7. Component system and layout primitives

A website builder becomes powerful through a coherent component system, not through a huge list of disconnected widgets.

### 7.1 Three component families

**A. Structural/layout components**
- Section
- Container
- Grid
- Flex row/column
- Stack
- Columns
- Spacer
- Divider
- Tabs/accordion container where appropriate

**B. Content components**
- Heading
- Rich text
- Button/link
- Image
- Image gallery
- Icon
- Video/embed
- List
- Quote
- Statistics
- Logo strip
- Map/contact details

**C. Pre-composed section components**
- Hero
- About
- Services
- Features
- Portfolio
- Testimonials
- Pricing
- Team
- FAQ
- Contact
- CTA
- Blog/article listing
- Footer patterns
- Navigation/header patterns

Pre-composed sections are editable structures composed from native primitives. They must not be opaque screenshots or one giant HTML blob.

### 7.2 Component registry contract

Every component definition must declare:

- stable type key and display name
- category and searchable tags
- icon and preview thumbnail
- default props and prop schema
- editable fields and field groups
- inline-editable fields
- allowed parent/slot rules
- minimum/maximum child rules
- responsive capabilities
- default styles and design tokens
- renderer
- migration functions
- accessibility requirements
- insertion presets and empty states

A component should describe its editing experience declaratively where possible. Avoid one-off inspector logic scattered across the Studio shell.

### 7.3 Layout-first design

The first-class layout primitives must be reliable before we create dozens of decorative sections. Customers need to understand:

- Section: full-width band with background, padding and content width.
- Container: constrains and aligns content.
- Grid: columns, gaps and responsive collapse.
- Flex: direction, alignment, wrapping and gap.
- Stack: consistent vertical/horizontal spacing.
- Columns: a guided multi-column layout with intuitive resizing.

Do not build arbitrary absolute positioning as the default layout model. It creates fragile responsive output. Advanced positioning can be a later expert feature with clear warnings.

### 7.4 Initial component inventory

**MVP foundation:** Section, Container, Stack, Grid, Flex, Heading, RichText, Button, Image, Spacer, Divider, Navigation, Footer, Hero, ServiceCards, CTA, Contact, FAQ, Testimonials, Gallery and Pricing.

**Next library expansion:** About, Features, Stats, Team, LogoCloud, Portfolio, Video, Map, SocialLinks, IconList, BlogCards, Form, Tabs, Accordion and reusable callout patterns.

Forms, maps, video and embeds require security and accessibility design before being made generally available.

---

## 8. Studio UI and UX specification

The interface should feel like a professional design application, not an admin form wrapped around a preview.

### 8.1 Overall workspace

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ AVIO  Site / Page   Saved status   Undo Redo   Preview   Publish (later)    │
├──────┬───────────────────┬──────────────────────────────┬───────────────────┤
│      │                   │                              │                   │
│ TOOL │ ACTIVE TOOL PANEL │       WEBSITE CANVAS         │   INSPECTOR       │
│ RAIL │                   │                              │                   │
│      │ Components        │   page rendered as customer  │ Content           │
│ Add  │ Sections          │   will see it                 │ Layout            │
│      │ Templates         │                              │ Style             │
│ Layers│ Site parts       │   selection / hover overlay  │ Responsive        │
│      │ Assets            │                              │ Advanced           │
│ Pages│                  │                              │                   │
│      │                   │                              │                   │
└──────┴───────────────────┴──────────────────────────────┴───────────────────┘
```

### 8.2 Global top bar

Contains:
- AVIO mark and exit-to-portal action.
- Site name and current page selector.
- Save state: Saving, Saved, Unsaved, Offline, Conflict or Error.
- Undo and redo.
- Preview mode.
- Responsive viewport switcher.
- Zoom and fit.
- Publish action only when publishing is implemented and gated.

Keep it compact. Do not add redundant breadcrumbs or secondary headings.

### 8.3 Tool rail

A slim icon-first vertical rail with:
- Add
- Layers
- Pages
- Site design
- Site parts
- Templates
- Assets
- History
- Settings

Use accessible tooltips, clear active state and keyboard focus. Collapsed rail should remain usable and not cause canvas layout jumps. The active panel opens adjacent to the rail.

### 8.4 Add panel

Organise the library by user intent:
- Sections
- Layout
- Text
- Media
- Buttons and links
- Business content
- Forms and embeds (when safe)

Each item has a small preview, short name and one-line explanation. Search and category filters should be available. Insertion should support both drag-and-drop and a simple Add action.

### 8.5 Canvas

- Central, neutral stage with a white page surface.
- Real responsive page width at desktop/tablet/mobile.
- Selection outline with a clear label and handles.
- Hover outline that does not obscure content.
- Context toolbar positioned near selection but kept inside viewport.
- Empty-state insertion points between sections.
- Clear drop indicators and valid/invalid target feedback.
- Click selects; second action/double click enters inline editing where supported.
- Site interactions are disabled in edit mode unless preview/interact mode is enabled.
- Avoid remounting the entire canvas for ordinary edits.

### 8.6 Context toolbar

Selection-aware actions:
- Edit
- Move
- Duplicate
- Delete
- Copy/paste
- Save as reusable section
- Change layout/convert where compatible
- Lock/hide
- More actions

Toolbar must adapt to the selected component and avoid showing irrelevant controls.

### 8.7 Inspector

The right panel should use consistent groups:
- Content
- Layout
- Style
- Responsive
- Advanced

Show only controls relevant to the selected element. Use friendly labels first and expose CSS-like values only in an advanced area. Include reset-to-inherited controls for responsive overrides.

### 8.8 Layers panel

- Tree view with nested components and named slots.
- Rename, select, expand/collapse, reorder, duplicate, lock, hide and delete.
- Search for large documents.
- Selection synchronises both directions with the canvas.
- Drag reorder and explicit Move Up/Move Down actions.

### 8.9 Site design panel

Central place for:
- Global colour palette and semantic roles.
- Typography scale and font pairings.
- Spacing scale.
- Content widths.
- Buttons and link styles.
- Border radii and shadows.
- Global page background.
- Breakpoints.

Changing a token updates every component that references it. Per-element overrides remain possible but should be visually identified.

### 8.10 Site parts

A true site-wide manager for:
- Header/navigation
- Footer
- Announcement bar
- Global CTA
- Reusable sections

Define whether each part is global, assigned to selected pages or page-specific. Editing a global part updates every page using it. Allow explicit detach/override. Show where a global part is used before deletion.

### 8.11 Templates and section library

- Full-page starter templates.
- Header/footer patterns.
- Section patterns with multiple design variations.
- Saved user sections.
- Industry starter kits: professional services, restaurant, school, church, trades, portfolio, retail and nonprofit.
- Templates must be real editable AVIO nodes with versioned component references.
- Preview at desktop and mobile before applying.
- Applying a full-page template requires confirmation and creates an undoable transaction.

### 8.12 Mobile and tablet experience

The editor shell itself must remain usable on smaller screens:
- Panels become drawers or bottom sheets.
- Canvas gets a focused viewport.
- Inspector opens as a sheet.
- Drag interactions have tap alternatives.
- Selection and text editing do not fight touch scrolling.
- The customer site mobile preview is distinct from the mobile editor UI.

---

## 9. Canvas and interaction engine

This is the core engineering challenge and must be built in deliberate layers.

### 9.1 Canvas rendering

Start with React-rendered registered components and a scoped canvas root. The editor and published site must use the same component renderers and design tokens. Editor-only outlines, handles and toolbars are overlays, not part of saved document output.

Use stable node IDs in DOM attributes for selection mapping. Do not use fragile CSS selectors or component display names as identity.

### 9.2 Selection model

Track:
- selected node ID
- hovered node ID
- active editing field
- selection range/multi-selection (later)
- active viewport
- active interaction mode

Selection is ephemeral. Selection changes must not create document history entries.

### 9.3 Hit testing and overlays

- Map pointer targets to registered node IDs.
- Ignore editor chrome and non-selectable internal nodes.
- Resolve nested selection predictably: first click selects the closest meaningful component; modifier/outline selection can move to parent.
- Use overlay geometry derived from live DOM bounds.
- Recalculate on scroll, resize, zoom, responsive change and document updates.
- Avoid forcing full page re-render for pointer hover.

### 9.4 Drag/drop

Implement explicit interaction modes:
1. Drag a new component from the library.
2. Reorder a sibling.
3. Move a node into another allowed slot.
4. Drag a node out of a nested slot.
5. Resize grid/column proportions.
6. Reorder layers.

The engine must understand allowed parents and slots, not merely DOM coordinates. Collision detection should produce a semantic drop target: before, after, inside, or into a named slot.

Use pointer and keyboard sensors from a maintained low-level library if they pass a spike. AVIO still owns the drag state machine, semantic targets, insertion rules and document operation. A drag must never directly mutate the DOM as the source of truth.

Provide non-drag alternatives for every drag action: Add, Move Up, Move Down, Move Into, Move Out and choose destination. This is required for accessibility and reliable mobile interaction.

### 9.5 Resize and layout manipulation

- Handles for grid/column boundaries.
- Minimum/maximum width constraints.
- Snap and alignment guides where appropriate.
- Keyboard-adjustable values.
- Store layout semantics (grid/flex fractions, gaps, constraints), not arbitrary transient pixel coordinates wherever possible.
- Preserve responsive values independently per breakpoint.

### 9.6 Inline text editing

- Click text to select; explicit edit action or double click enters text-edit mode.
- Use a dedicated rich-text primitive for cursor, selection, marks, links, lists and paste.
- Commit text changes as a single undoable transaction on blur/confirm, with safe intermediate local state.
- Prevent editor shortcuts from firing while the user types in the rich-text surface.
- Sanitize pasted HTML and allow only supported marks/nodes.
- Text editing must not cause the entire canvas to remount.

### 9.7 Images and media

- Click image to open AVIO media picker.
- Replace, crop, focal-point, fit, alt text and caption controls.
- Drag/resize only where the component layout supports it.
- Use stable asset IDs rather than arbitrary URLs as the canonical reference.
- Preserve old asset references in prior revisions.

---

## 10. State, commands and history

### 10.1 Separate state domains

**Document state:** canonical page data and styles.  
**Editor state:** selected node, hover, open panels, zoom, viewport and interaction mode.  
**Persistence state:** saved revision, dirty state, pending requests, conflict/error state.  
**Site state:** theme, breakpoints, global parts, pages and asset references.

Do not put all of this into one giant React component or one giant context.

### 10.2 Command system

All mutations go through typed commands, for example:
- `InsertNode`
- `DeleteNode`
- `MoveNode`
- `DuplicateNode`
- `UpdateProps`
- `UpdateStyle`
- `SetResponsiveOverride`
- `WrapInContainer`
- `SetGlobalPart`
- `ApplyTemplate`

Each command validates preconditions and produces an invertible operation or patch.

### 10.3 Undo/redo

- History records document mutations, not selection or hover.
- Group rapid field changes into one logical action.
- Drag is one transaction, not hundreds of pointer-move entries.
- Undo/redo must restore a valid document and selection where possible.
- History has a bounded memory policy.
- Saving does not clear undo history.
- Restoring a server revision creates a new server revision and a new local document state.
- Tests must cover command inversion, nested moves, duplicate IDs, deleted parent/child operations and save during edits.

### 10.4 Local draft and save coordinator

- Local changes update the editor document immediately.
- Debounced autosave may be introduced after explicit Save is reliable.
- Save requests carry expected server revision and idempotency/request identity.
- One in-flight save per page initially; coalesce later edits without losing them.
- Stale writes produce a clear conflict state, never silent overwrite.
- Offline state preserves local draft safely and prompts the user before discarding.
- Save errors preserve all edits.
- Page switching warns or offers save/discard when dirty.

---

## 11. Responsive layout and design system

### 11.1 Breakpoint model

Start with three named breakpoints:
- Desktop: base styles.
- Tablet: explicit overrides at a tablet max-width.
- Mobile: explicit overrides at a mobile max-width.

The exact widths should be configurable site tokens and verified with real content. Do not hardcode breakpoint assumptions across components.

### 11.2 Inheritance

- Desktop/base values cascade to tablet and mobile.
- Tablet overrides tablet and smaller widths.
- Mobile overrides only mobile.
- Reset removes the override and inherits the next wider value.
- Structural edits affect the shared document unless a component explicitly supports responsive structural variants.
- Hide/show is an explicit responsive visibility property.

### 11.3 Responsive controls

- Width, max-width, min-width.
- Display and visibility.
- Grid columns and gap.
- Flex direction, alignment and wrapping.
- Padding and margin.
- Typography size, line-height, letter spacing and alignment.
- Image aspect ratio, fit and focal point.
- Navigation layout and mobile menu mode.
- Background behaviour and section spacing.

### 11.4 Diagnostics

Build a responsive checker for:
- horizontal overflow
- clipped content
- too-small tap targets
- overlapping elements
- headings that wrap badly
- fixed widths exceeding viewport
- missing mobile navigation
- missing image alt text
- text contrast warnings where measurable

Diagnostics should explain the issue and offer a safe suggested fix. They should not silently change a customer's design.

---

## 12. Rendering and publishing architecture

### 12.1 One renderer contract

The editor canvas, preview and production website must share:
- component registry semantics
- component renderer implementations
- theme-token resolution
- responsive style resolution
- asset resolution
- global-part resolution

The editor renderer adds selection/hover overlays outside the actual component output. The production renderer excludes all editor controls.

### 12.2 Rendering target

The initial renderer can use the existing React/Vite ecosystem. The production output format (static HTML, React bundle, or another static runtime) must be decided through a small performance and hosting spike before the publishing phase. Avoid locking the document schema to a particular hosting provider.

### 12.3 Preview isolation

For the first native MVP, use a scoped canvas root and controlled registered components. Do not allow arbitrary HTML, JavaScript or custom scripts.

Before enabling untrusted third-party embeds or customer custom code, evaluate a separate-origin preview frame with a strict typed message protocol, origin/source validation, restrictive CSP and explicit sandbox permissions. Do not use wildcard message targets. A same-origin unsandboxed preview must not become a shortcut for running customer code.

### 12.4 Publishing lifecycle (later)

- Save draft.
- Validate canonical document and assets.
- Create immutable publish candidate.
- Render/build in an isolated process.
- Run link, metadata, asset and security checks.
- Commit approved output to the client's private repository (if the selected per-client repository architecture remains the chosen operating model).
- Trigger Cloudflare deployment through a server-only adapter.
- Reconcile actual provider state.
- Promote published revision only after deployment is confirmed READY.
- Keep last known-good production deployment live on failure.
- Roll back by selecting a known-good revision/commit.

Draft save must never imply publish success.

---

## 13. Asset library

Not implemented yet beyond database metadata. Build as a separate service and panel.

### Capabilities

- Upload from device.
- Image preview and thumbnails.
- Search, filter, sort and folders/collections.
- Alt text and file details.
- Replace while preserving asset identity/version semantics.
- Crop/focal point.
- Delete with usage warning.
- Reuse an asset across pages.
- Track where an asset is used.
- Restrict access by site/client ownership.

### Security and reliability

- Private storage bucket and authenticated server upload/list/delete APIs.
- Validate extension, MIME signature and file size.
- Enforce image dimension and pixel-count limits.
- Reject SVG initially or sanitize it with a reviewed pipeline before serving.
- Generate safe raster thumbnails.
- Use signed URLs or controlled public delivery with explicit publication rules.
- Object key scoped to client/site/asset identity.
- Never trust browser-supplied content type.
- Preserve historical references; deletion must not break published pages silently.

Do not create the bucket or change production storage policy as part of architecture documentation.

---

## 14. Persistence and migration plan

### 14.1 Existing production persistence to preserve

The live migration `20261126010146_website_builder_core` created:
- `website_sites`
- `website_pages`
- `website_page_revisions`
- `website_assets` (metadata only)
- `save_website_page_revision(...)`

All four tables are server-only, RLS enabled and forced, with direct privileges revoked from `anon` and `authenticated`; service-role access is mediated by the authenticated Express API. The revision RPC enforces expected-revision concurrency and an 80 KiB document limit.

### 14.2 No database changes in the foundation phase

Build and test the AVIO document contract in code first. Do not add columns, tables, buckets, policies, functions or grants until:
- the schema is stable,
- the existing live schema has been re-audited,
- the exact migration is reviewed,
- the migration-ledger restriction is reconciled for the intended operation,
- the owner approves the specific production migration.

The current draft JSON can temporarily hold the canonical AVIO document if it fits the existing limits and API validation. If site-wide settings exceed that model, propose a separate additive schema after review.

### 14.3 Legacy Puck document importer

Build a pure importer:
- Puck root props -> AVIO page metadata/theme fields.
- Puck component IDs/types -> AVIO node types.
- Puck props -> validated AVIO props.
- Puck content arrays -> stable AVIO node tree/map and ordered child IDs.
- Existing page templates -> AVIO template fixtures.
- Unknown or removed component types -> explicit recoverable legacy placeholder with original payload retained in a compatibility envelope.

Importer requirements:
- deterministic output
- stable IDs across repeated import of the same source
- no data loss without a surfaced warning
- validation report listing unsupported fields/components
- round-trip fixture tests where feasible
- immutable source revision preserved
- idempotent and restartable conversion
- no production writes during the initial importer phase

### 14.4 Cutover strategy

1. Build importer and fixture corpus.
2. Test all current component types and representative nested pages.
3. Build native editor with canonical schema.
4. Verify native save/load using isolated fixtures.
5. Verify existing saved pages can be imported and edited.
6. Define reversible data conversion and backup/recovery requirements.
7. Obtain separate approval for any production data conversion.
8. Run a controlled canary on a non-customer test site.
9. Switch the editor route for an approved cohort.
10. Monitor save failures, import warnings and renderer mismatches.
11. Retire Puck only after all supported documents are migrated or safely readable through a temporary legacy reader.

---

## 15. Security and accessibility requirements

### Security

- Server re-validates every document on save and publish.
- Enforce client/site ownership on every route and asset operation.
- Never trust client IDs, role IDs or owner IDs from request bodies.
- No arbitrary JavaScript or unrestricted HTML in standard components.
- Sanitize rich text and pasted content.
- Restrict URL protocols; disallow `javascript:`, unsafe `data:` and unexpected custom schemes.
- Validate embeds against an explicit provider allow-list.
- Restrict external image sources or proxy/import them through the asset library.
- Apply output escaping and CSP.
- Keep privileged credentials server-only.
- Test cross-client IDOR, forged asset IDs, oversized JSON, malicious links, malformed nested trees and invalid component props.
- Audit publish, restore, asset delete and global-part changes.

### Accessibility

Target WCAG 2.2 AA for the editor and generated websites where applicable:
- Complete keyboard operation.
- Visible focus and no keyboard traps.
- Screen-reader labels and announcements.
- Drag/drop alternatives with single-pointer and keyboard operations.
- Adequate target sizes and spacing.
- Reduced-motion support.
- Semantic heading structure and landmarks.
- Alt text prompts for meaningful images.
- Contrast guidance and accessible form labels.
- Selection and focus states that remain visible.

---

## 16. Performance and scale requirements

The editor must remain responsive on realistic business websites, not only a blank demo.

Initial engineering budgets to validate with measurements:
- Editor shell interactive without loading every template preview.
- Avoid re-rendering the entire page for hover, selection or inspector typing.
- Target smooth pointer movement and drag interactions on a representative mid-range laptop.
- Keep inspector updates scoped to the selected node.
- Lazy-load template thumbnails, media and non-active panels.
- Virtualise large layer trees and long asset libraries.
- Debounce expensive layout measurements; use ResizeObserver and animation-frame scheduling appropriately.
- Avoid unbounded history snapshots; prefer reversible patches/transactions with periodic checkpoints.
- Cache resolved component definitions and design tokens.
- Optimise images and generate responsive variants.
- Add performance fixtures at 50, 100, 250 and 500 nodes; establish measured limits before increasing them.

Do not claim a 1,000-site or 1,000-node performance guarantee without load and browser evidence. Site count and page complexity are separate scaling dimensions.

---

## 17. Testing and acceptance framework

### Unit tests
- Schema validators and migrations.
- Tree operations and slot constraints.
- Node identity and duplicate handling.
- Responsive inheritance/resolution.
- Theme token resolution.
- Component prop validation.
- Command inversion and history grouping.
- Legacy Puck importer.

### Contract tests
- Document API accepts canonical schema only.
- Server rejects malformed/oversized/unknown documents.
- Ownership and role enforcement.
- Expected-revision conflicts.
- Immutable revision creation and restore.
- Asset ownership and signed access.

### Browser acceptance tests
A user must be able to:
1. Open Website Studio and load a saved site.
2. Add a section from the library.
3. Add a text element and edit it directly on the canvas.
4. Change a button label, link and style.
5. Replace an image from the media library.
6. Reorder sections by drag and by keyboard/button alternative.
7. Select and edit nested elements from Layers.
8. Adjust layout and responsive values.
9. Preview desktop, tablet and mobile.
10. Change global colours and typography.
11. Apply a header/footer and verify global behaviour across pages.
12. Duplicate, delete, undo and redo.
13. Save, reload and verify exact content.
14. Restore a previous server revision.
15. Recover safely from network failure or revision conflict.
16. Confirm the published renderer matches the read-only preview.

### Visual regression
- Screenshot baselines for core components and template patterns.
- Desktop/tablet/mobile screenshots.
- Compare editor canvas content to read-only preview and production output.
- Include dark/light section combinations, long headings, missing images and long content.

### Release gate
No phase is complete with only TypeScript/build success. CI must include relevant unit/contract/browser tests, and production release requires a separate explicit go/no-go.

---

## 18. Phased delivery programme

The phases below are sequential gates. Work can overlap only after the preceding contract is stable. Do not skip the foundation, migration, renderer or test phases to chase visual features.

### Phase 0 — Repository and legacy baseline freeze

**Goal:** create a trustworthy starting point and stop expanding Puck coupling.

Work:
- Freeze Puck feature development.
- Keep PR #84 unmerged; extract its rail and site-part design requirements for the native shell.
- Record exact main SHA, open PRs, current deployment and live schema status.
- Inventory every Puck import, component, CSS selector, test and document assumption.
- Inventory every current component type and page template.
- Build a set of anonymised/synthetic legacy document fixtures.
- Define the acceptance matrix and rollback route.

Exit criteria:
- Complete Puck dependency map.
- Legacy document fixture corpus.
- No new native feature depends on Puck.
- Existing editor remains unchanged while native work begins.

### Phase 1 — AVIO engine contracts

**Goal:** define the stable core before building UI.

Work:
- Canonical site/page/node types.
- Strict runtime validation.
- Stable IDs and node map/tree operations.
- Component registry contract.
- Slot/nesting constraints.
- Theme token model.
- Responsive style model.
- Schema and component migration registries.
- Document fixture factory.

Exit criteria:
- Unit tests cover schema validity, nesting, IDs and migrations.
- No React, Puck, browser or Supabase imports in the core package.
- Written examples for a simple page, nested layout and global-part reference.

### Phase 2 — Engine state and command/history system

**Goal:** make document editing reliable before canvas interactions.

Work:
- Editor session store.
- Typed command dispatcher.
- Insert/update/delete/move/duplicate commands.
- Invertible patches.
- Transaction grouping.
- Undo/redo.
- Dirty-state tracking.
- Selection state separate from document state.
- Command keyboard map.

Exit criteria:
- Every core operation is undoable/redoable.
- Nested operations preserve IDs and document validity.
- History does not record hover or selection.
- Stress tests show no state corruption.

### Phase 3 — Native Studio shell and visual language

**Goal:** build the AVIO interface without Puck.

Work:
- Global top bar.
- Icon tool rail.
- Add panel shell.
- Layers panel shell.
- Pages panel.
- Site design panel shell.
- Site parts panel shell.
- Assets panel shell.
- History panel.
- Contextual inspector shell.
- Responsive shell behaviour and panel drawers.

Exit criteria:
- Entire editor shell runs without importing Puck.
- Keyboard navigation and focus behaviour work.
- Panels are state-driven and do not mutate documents directly.
- Canvas region can render a native fixture.

### Phase 4 — Native renderer and canvas selection

**Goal:** render canonical documents and select elements accurately.

Work:
- Component renderer registry.
- Section/container/stack/grid/flex renderers.
- Text/image/button primitives.
- Scoped canvas styles.
- Stable DOM node IDs.
- Hover and selection overlays.
- Parent/child selection rules.
- Scroll/resize/zoom geometry.
- Preview/interact mode separation.

Exit criteria:
- Native page renders deterministically.
- Selection maps to the correct document node.
- Editor overlays never enter saved or production output.
- No full-canvas remount on normal edits.

### Phase 5 — Inspector and direct inline editing

**Goal:** make the editor intuitive for a non-technical user.

Work:
- Declarative field renderer.
- Content/layout/style groups.
- Context toolbar.
- Inline heading and paragraph editing.
- Rich text marks, links and lists.
- Button label/link editing.
- Image property editing.
- Accessible forms for component props.
- Undo transaction grouping for text edits.

Exit criteria:
- Core text/button edits happen directly on canvas.
- Inspector and canvas stay synchronised.
- Editing does not lose cursor position or recreate the canvas.
- Undo/redo behaves predictably.

### Phase 6 — Drag/drop, insertion and layers

**Goal:** create a reliable visual composition workflow.

Work:
- Add from library.
- Drag insert into page.
- Semantic before/after/inside drop targets.
- Reorder and nest.
- Move between slots.
- Duplicate/delete.
- Layer tree with rename/lock/hide.
- Keyboard and single-pointer alternatives.
- Touch support and screen-reader announcements.

Exit criteria:
- No invalid parent/child nesting.
- Drag/drop works at zoom levels and in responsive previews.
- Every drag action has a non-drag alternative.
- Browser tests cover insert, reorder, nested move, cancel and undo.

### Phase 7 — Layout engine and responsive design

**Goal:** approach professional builder layout flexibility.

Work:
- Section, container, grid, flex, stack and columns.
- Width constraints and spacing controls.
- Responsive breakpoints and inheritance.
- Responsive visibility.
- Per-breakpoint typography and layout overrides.
- Resize handles and alignment guides.
- Overflow and layout diagnostics.
- Mobile navigation behaviour.

Exit criteria:
- Same document renders correctly at all defined breakpoints.
- Reset-to-inherited works.
- Desktop edits cascade correctly; smaller overrides do not leak upward.
- No critical horizontal overflow in the test suite.

### Phase 8 — Design system, templates and site-wide parts

**Goal:** make it possible to create polished, consistent multi-page sites quickly.

Work:
- Global colours, typography, spacing and widths.
- Button and link presets.
- Ten professionally designed header patterns.
- Ten professionally designed footer patterns.
- Multiple hero, about, services, features, portfolio, testimonials, pricing, FAQ, contact and CTA sections.
- Full-page templates and industry kits.
- Saved reusable sections.
- True global parts and page assignment/override rules.
- Template preview and safe apply flow.

Exit criteria:
- Header/footer changes propagate across assigned pages.
- Detach/override behaviour is explicit.
- Templates are editable AVIO nodes.
- Visual QA passes desktop/tablet/mobile.

### Phase 9 — Media library

**Goal:** complete image and asset workflows.

Work:
- Private storage integration design and approval.
- Upload/list/delete APIs.
- File validation and safe image processing.
- Asset picker, search, filters and thumbnails.
- Replace/crop/focal point/alt text.
- Usage tracking and delete warnings.
- Stable asset references and revision safety.

Exit criteria:
- Cross-client asset access denied.
- Malicious/oversized uploads rejected.
- Replacing an asset does not unexpectedly alter historical revisions.
- No broken image references after save/reload.

### Phase 10 — Persistence integration and legacy conversion

**Goal:** make native documents safely persistent and open existing work.

Work:
- Native document API contracts.
- Save/load using existing server-only access pattern.
- Revision creation and restore.
- Optimistic concurrency and failure recovery.
- Puck-to-AVIO importer.
- Migration report and unsupported-component fallback.
- Read compatibility for legacy revisions.
- Production migration proposal only if the existing schema cannot safely hold the stable contract.

Exit criteria:
- Native documents save/load/reload exactly.
- Existing supported pages import without data loss.
- Revision restore works.
- No production schema/data changes occur without separate approval.

### Phase 11 — Preview and production renderer

**Goal:** make preview and live output the same product.

Work:
- Read-only preview renderer.
- Production render target spike and decision.
- SEO metadata and semantic markup.
- Asset resolution and responsive image output.
- Safe embeds and link policies.
- CSP and preview isolation design.
- Deterministic render tests.
- Accessibility audit of generated output.

Exit criteria:
- Preview and production output visually match.
- No editor-only code leaks into output.
- Renderer handles invalid documents safely.
- Performance budgets are measured and documented.

### Phase 12 — Publishing and deployment integration

**Goal:** publish from AVIO without exposing infrastructure to clients.

Work:
- Publish candidate and validation pipeline.
- Private GitHub repository integration per approved site architecture.
- Server-side commit generation from validated AVIO output.
- Cloudflare deployment adapter.
- Queueing, idempotency, status reconciliation and retries.
- Deployment history and preview URL.
- Last-known-good protection and rollback.
- Domain mapping only after provider/domain gates are met.

Exit criteria:
- Publish succeeds from AVIO.
- Failure leaves last good live version unchanged.
- Client sees truthful deployment status.
- Rollback restores a verified previous deployment.
- No customer GitHub/Cloudflare access is required.

### Phase 13 — Operational hardening and customer beta

**Goal:** safely onboard real customers.

Work:
- Admin site inventory and diagnostics.
- Audit events.
- Usage/performance monitoring.
- Save/publish error reporting.
- Customer onboarding and starter templates.
- Help content and recovery flows.
- Cross-browser/device acceptance.
- Load tests and cost/unit-economics review.
- Limited beta cohort and rollback plan.

Exit criteria:
- Security, accessibility and performance gates pass.
- Admin can diagnose customer failures.
- Customer onboarding is repeatable.
- Support and rollback procedures are tested.

### Phase 14 — Puck removal and legacy retirement

**Goal:** complete the transition and remove the old engine.

Work:
- Confirm all active editor routes use native engine.
- Confirm all supported existing documents are imported or remain safely readable.
- Remove Puck components and hooks.
- Remove Puck CSS imports and selectors.
- Remove Puck-only tests and replace with native tests.
- Remove `@puckeditor/core` from `package.json` and regenerate `bun.lock` with Bun.
- Search repository for Puck imports, types, CSS and document assumptions.
- Run full typecheck, regression, browser, production build and dependency audit.
- Keep migration/rollback notes and the last known compatible release.

Exit criteria:
- No runtime or build dependency on Puck.
- No Puck imports or styles in the active application.
- Existing customer content remains intact and editable.
- CI proves native editor acceptance.
- Owner approves release/cutover.

---

## 19. Recommended first implementation sequence

Do not start by building twenty templates or polishing the rail. The highest-leverage order is:

1. Phase 0 inventory and fixtures.
2. Phase 1 canonical document and registry.
3. Phase 2 commands/history.
4. Phase 3 native shell.
5. Phase 4 renderer/selection.
6. Phase 5 inline edit/inspector.
7. Phase 6 insertion/reorder.
8. Then responsive layout and site-wide features.

This prevents us from designing panels around an unstable document model.

### First vertical slice

The first demonstrable milestone should be intentionally small but complete:

- Open a native AVIO Studio route.
- Load a synthetic AVIO page document.
- Render Section > Container > Heading > Paragraph > Button.
- Select any element.
- Edit the heading directly on canvas.
- Change button label and link in inspector.
- Add a second section.
- Move it above/below another section.
- Undo/redo.
- Save to a test endpoint/fixture adapter and reload.
- Confirm the same document renders in read-only mode.

No production migration, live customer data conversion, publishing or deployment is needed for this slice.

---

## 20. Risks and decisions that must remain explicit

| Risk | Mitigation |
|---|---|
| Rewrite takes too long | Build vertical slices and phase gates; avoid broad feature work before core contracts |
| Existing Puck documents become unreadable | Keep legacy route during transition; importer and compatibility fixtures before cutover |
| Drag/drop is fragile | Semantic targets, command-based mutations, keyboard alternatives and browser tests |
| Editor becomes slow on large pages | Targeted subscriptions, stable IDs, bounded history, lazy panels and performance fixtures |
| Preview differs from production | Shared renderer, deterministic tests and visual comparisons |
| Global parts become duplicated per page | Stable site-level references and explicit assignment semantics |
| Asset replacement breaks old pages | Immutable asset IDs/version semantics and revision retention |
| Unsafe customer content creates XSS | Strict component registry, sanitisation, URL allow-lists, CSP and no arbitrary scripts |
| Scope expands endlessly | Separate MVP, next phase and advanced capabilities; enforce exit criteria |
| Production release breaks saved sites | Canary, revision compatibility, explicit release approval and rollback |
| Provider choice constrains schema | Provider-neutral document and publishing contracts |

### Decisions made by this plan

- AVIO owns the builder engine and document model.
- Puck is frozen as a legacy implementation; it is not used for new native capabilities.
- The native engine is developed in parallel before cutover.
- The current production Supabase schema and authenticated API are preserved initially.
- No production SQL, data conversion, storage policy, provider secret, GitHub repository provisioning or deployment is included in the foundation work.
- Drag/drop and rich text may use low-level libraries, but no external page-builder engine owns AVIO's architecture.
- The editor and production renderer share one canonical component system.

### Decisions still requiring a technical spike

- Exact drag/drop primitive and version.
- Exact rich-text primitive and supported mark set.
- Normalised node map versus nested tree (normalised map is the current recommendation).
- Same-DOM canvas versus separate-origin preview frame for later isolation.
- Static HTML versus React runtime output for production websites.
- Whether site-level settings need a separate persistence table or can be stored safely in an existing JSON field after schema review.

---

## 21. Research references

The following primary documentation informed the architecture patterns:

- GrapesJS documentation — editor composition, components, canvas/panels, project data and pages: https://grapesjs.com/docs/Home.html
- GrapesJS component model — separation between component model and rendered view: https://grapesjs.com/docs/modules/Components
- Craft.js overview — React-based editor composition and drag/drop primitives: https://craft.js.org/docs/overview
- dnd-kit sensors — pointer and keyboard interaction primitives: https://dndkit.com/react/guides/sensors/
- React Aria drag and drop — pointer, touch, keyboard and screen-reader alternatives: https://react-aria.adobe.com/dnd
- React `useSyncExternalStore` — safe React subscription to an external editor store: https://react.dev/reference/react/useSyncExternalStore
- Tiptap schema and document concepts — structured rich text, nodes, marks and transactions: https://tiptap.dev/docs/editor/core-concepts/schema
- Tiptap JSON/HTML output — structured document storage and deterministic rendering: https://tiptap.dev/docs/guides/output-json-html
- MDN `postMessage` — origin/source validation for cross-window preview communication: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
- W3C WCAG 2.2 — dragging movements and accessible alternatives: https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/

These references are implementation guidance, not dependencies selected by default. All packages require current version, licence, maintenance and bundle review before installation.

---

## 22. Delivery progress and next actions

**Status date:** 26 November 2026  
**Implementation PR:** [#86 — AVIO-native document engine and Studio](https://github.com/netignitespace-design/AVIOCLOUD/pull/86)  
**Implementation branch:** `feat/avio-native-builder-engine-foundation`

The programme has moved from planning into implementation. The following is the current, deliberately conservative phase assessment.

| Phase | Current state | Remaining gate |
|---|---|---|
| 0. Baseline and inventory | Completed for the initial implementation boundary | Continue tracking Puck-specific code until the last compatibility use is removed |
| 1. Canonical document engine | Implemented: page/node schema, component registry, component versions and document validation | Schema migration and fuzz/property testing before production data conversion |
| 2. Commands and history | Implemented: insert, move, duplicate, remove, property/style/meta edits, atomic batches, inverse commands, undo/redo and merge grouping | Expand stress tests for deep documents, large batches and concurrent edits |
| 3. Native Studio shell | First integrated version: top bar, tool rail, panels, page navigator and contextual inspector | Visual QA, accessibility and responsive workspace refinements |
| 4. Native canvas | First integrated version: AVIO renderer, node selection, hover affordances, drag/drop and component insertion | Replace HTML5-only drag with robust pointer/touch/keyboard interactions and improve hit testing |
| 5. Direct editing | Initial inline editing for supported text and button fields | Rich text, links, image replacement, toolbar selection and keyboard polish |
| 6. Layers and structure | Layer tree, nesting and movement operations are present | Keyboard/screen-reader parity, multi-select and large-tree performance |
| 7. Layout and responsive | Desktop/tablet/mobile breakpoints, style overrides and viewport preview are present | Full layout controls, breakpoint inheritance tests and responsive issue detection |
| 8. Site design and reusable parts | Theme tokens, header/footer templates, section templates and global-part composition are present | Multi-page conditions, reusable synced sections and complete site-wide style manager |
| 9. Media library | Metadata API, signed upload flow and public-read website asset bucket are prepared | Apply reviewed migrations, test upload lifecycle, image optimisation/crop and cleanup |
| 10. Persistence and compatibility | Legacy Puck importer integrated; native page documents use existing revision persistence; site-manifest revision migration/API prepared | Apply migrations only after review, then test restore, conflict handling and conversion on copied fixtures |
| 11. Renderer and export | Shared AVIO site renderer and multi-page static export with metadata/sitemap/404 output implemented | Snapshot comparisons, accessibility audits and export reproducibility tests |
| 12. Publishing | Not started beyond the static export contract | Add provider-neutral deployment adapter, preview environments, status, rollback and domain lifecycle |
| 13. Operational beta | Not started | Security review, observability, performance budgets, onboarding and support workflows |
| 14. Puck retirement | Not complete; Puck is isolated behind a temporary legacy route/import adapter | Prove compatibility, migrate customer pages, then remove Puck package/config/styles/tests |

### Current rollout boundaries

- The primary Website Studio route is being moved to the AVIO-native editor on the implementation branch.
- The old editor remains on a separate `/portal/website/studio-legacy` route temporarily. This is a migration safety net, not the target architecture.
- Existing Puck page documents are converted in memory when opened. Saving writes the AVIO document format through the existing page revision API.
- Two new SQL migrations are prepared on the implementation branch: site-manifest revisions and website asset storage. **Neither migration has been applied to production.**
- No customer data has been converted in production.
- No Vercel deployment has been created for this work. The verified production deployment remains the previously released build from `416085de1e23a514c1b9a011512d1ee54b3f1fb3`.
- PR #86 remains draft until the exact latest head passes TypeScript, regression, browser smoke and production build checks.
- Do not merge or deploy merely because individual phases have code. Each phase must meet its acceptance gate.

### Immediate engineering priorities

1. Finish and stabilise the native document, command/history and renderer tests.
2. Pass browser acceptance for the native primary route, legacy import, page switching, inline edits and save/reload.
3. Complete the editor interaction model: pointer/touch/keyboard movement, inspector controls, inline rich text and image replacement.
4. Verify site-manifest and media migrations in a disposable/test Supabase project before considering production.
5. Complete multi-page export and publishing adapter contracts without creating a deployment.
6. Run security, accessibility and performance reviews before calling the editor ready for preview.

**Safety statement:** This architecture programme does not authorise production database migrations, customer-data conversion or deployment. Those remain separate release gates.
