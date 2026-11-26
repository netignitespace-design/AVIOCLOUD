# AVIO Website Builder — Architecture Decision

**Status:** Accepted direction for the next development phases  
**Date:** 2026-11-26  
**Scope:** Website Studio editor architecture; no production database migration in this decision

## Decision

Build the AVIO Website Builder as an AVIO-owned product and user experience. Keep Puck as the current editing engine behind an adapter while the AVIO component library, document contracts, persistence, templates, global site parts, responsive rules and publishing model become independently owned.

Do not fork or rewrite the entire Puck engine now. Revisit a maintained Puck fork or a fully AVIO-owned canvas engine only when a measured product requirement cannot be implemented cleanly through Puck's supported composition, field, transform, viewport and history APIs.

The distinction matters: AVIO should own the product and architecture immediately; it does not need to own every low-level pointer and drag algorithm immediately.

## Evidence and options

### Puck as-is, with AVIO composition

Puck is an MIT-licensed React visual editor. Its core is embeddable, uses AVIO-defined React components and JSON data, and does not require Puck Cloud or a Puck-hosted backend. Puck supports custom composition through Components, Fields, Outline and Preview; responsive preview viewports; permissions; custom fields; field transforms; inline text editing; and programmatic history.

**Advantages**
- Preserves the current working editor and existing Puck-shaped page documents.
- Avoids rebuilding drag-and-drop, selection, keyboard handling, history, iframe preview and accessibility primitives.
- AVIO can replace the default shell with its own navigation, inspector, library and canvas workspace.
- No recurring editor service fee is required.

**Risks**
- Some UI override APIs are explicitly experimental and can change between releases.
- Puck's data model and internal state APIs remain Puck-shaped until AVIO adds an adapter and a canonical document contract.
- An iframe preview and Puck's internal history/store have integration edge cases that AVIO must test.
- It is not a complete Elementor clone: AVIO still has to build templates, design systems, global parts, media workflows, responsive controls and publishing.

### Fork Puck and maintain an AVIO engine

The MIT licence permits modification and commercial use, subject to retaining the required copyright and licence notices.

**Advantages**
- Full control over editor internals, interaction behaviour and release cadence.
- Can remove features AVIO does not need and implement first-class AVIO workflows directly in the engine.
- No dependency on experimental override contracts once the relevant code is maintained in the fork.

**Risks**
- AVIO inherits responsibility for security, accessibility, browser compatibility, React compatibility, pointer/touch input, history correctness, performance and upstream bug fixes.
- Every upstream improvement becomes a merge/rebase decision.
- A fork still begins with Puck's architecture and data model; changing the name does not automatically make the architecture independent.
- The team would spend substantial time maintaining editor infrastructure instead of shipping user-facing capabilities.

### Replace Puck with a fully AVIO-owned engine

A custom engine could use an AVIO document schema, a component registry, a command/history system, a selection and hit-testing layer, a responsive canvas, a layout/inspector framework and an independent renderer/exporter. Existing drag-and-drop primitives may be used as low-level dependencies without delegating the builder's product model to them.

**Advantages**
- Maximum control over document semantics, layout, interaction and output.
- Can design the editor around AVIO's customer workflow rather than adapting to a generic editor.
- Long-term freedom to support React components, static HTML/CSS output or multiple rendering targets.

**Risks**
- This is the most expensive route and has the highest regression risk.
- A robust Elementor-class builder is a multi-quarter, multi-discipline engineering programme, not a quick refactor.
- Rebuilding the editor does not solve the hard product problems by itself: a good component system, reliable responsive layout, global styles, templates, assets, publishing and migrations still need to be designed.

## Why the hybrid path wins now

The current product is already React-based, Puck's MIT core is designed for embedding, and the required near-term features are available through supported Puck APIs. Replacing the engine now would delay the exact features customers need and put drag/drop, selection and history back into a high-risk rewrite.

However, AVIO must not let Puck leak into every application layer. The next architecture work will create clear boundaries:

1. **AVIO Builder UI:** owns the editor shell, tool rail, panels, inspector, templates, contextual toolbar and onboarding.
2. **AVIO document contract:** owns the durable page/site schema, IDs, component semantics, responsive overrides, global styles and template references.
3. **Editor adapter:** translates between the AVIO document contract and the current Puck data model.
4. **Component registry:** owns AVIO website elements, rendering, field definitions, responsive behaviour and migrations.
5. **Persistence and revisions:** remains AVIO-owned through the existing authenticated API and Supabase tables.
6. **Renderer/publisher:** becomes independent from the editing UI and later emits the production website output.

The adapter is the exit door. If Puck becomes limiting, AVIO can replace the adapter and canvas engine without rewriting the CRM, persistence, templates or customer-facing product workflows.

## Canonical document direction

The future AVIO document contract should be versioned and editor-neutral. At minimum it needs:

- `schemaVersion` and migration functions.
- Site-level theme tokens: colour roles, typography, spacing scale, radii, shadows and button presets.
- Pages with stable IDs, route/slug, SEO metadata and ordered root nodes.
- Nodes with stable IDs, registered type, typed props and nested slots/children.
- Explicit responsive overrides with inheritance from larger to smaller breakpoints.
- Global symbols for headers, footers, navigation and reusable sections.
- Asset references by AVIO asset ID, not only pasted external URLs.
- Component and template version metadata.
- Safe link, embed and custom-code policies.

Do not make a production schema migration just to introduce this design. First implement the contract and adapter in code, add compatibility tests against existing Puck documents, and plan a reversible data migration only when there is a concrete publishing requirement and an approved migration window.

## Product and engineering roadmap

### Stage 1 — Stabilise the current editor
- Keep Puck mounted for ordinary edits and native undo/redo.
- Keep save/reload/revision restore reliable.
- Test drag insertion, layer reorder, desktop/tablet/mobile viewport and zoom.
- Preserve the current authenticated API and ownership checks.

### Stage 2 — AVIO-owned editing experience
- Build a compact icon rail with tooltips and clear active states.
- Keep the canvas central, with a contextual inspector that changes based on selection.
- Add a canvas selection outline and contextual toolbar.
- Add click-to-edit text, button labels and links, then image replacement.
- Use Puck's supported inline text field capability first; do not create a custom text editor until requirements exceed it.

### Stage 3 — Design system and library
- Create AVIO-owned theme tokens and global style controls.
- Build 10 header patterns and 10 footer patterns as editable registered components.
- Build section categories with multiple variations: hero, about, services, features, portfolio, testimonials, pricing, team, FAQ and contact.
- Add page templates and saved reusable sections.
- Give global site parts explicit assignment and override behaviour.

### Stage 4 — Responsive design
- Establish desktop/tablet/mobile breakpoints and a clear inheritance model.
- Store only explicit overrides; reset should remove an override and inherit the parent value.
- Add per-device visibility, typography, spacing, grid/flex and image crop controls.
- Add overflow, clipping and overlap diagnostics.

### Stage 5 — Independent renderer and publishing
- Render from the AVIO document contract, not from editor UI state.
- Add deterministic rendering tests, visual regression tests and schema migration tests.
- Build preview and publish pipelines separately.
- Keep client workflows inside AVIO CLOUD; customers should not need GitHub access.

### Stage 6 — Reassess engine ownership
Build a Puck fork or replace the engine only if tracked evidence shows one or more of these:
- Puck's supported APIs cannot implement a required core interaction.
- Experimental API churn is creating unacceptable maintenance risk.
- Puck's document model materially blocks the AVIO canonical schema.
- Canvas performance is unacceptable at realistic page sizes.
- Required editing or publishing targets cannot be supported without invasive patches.

If a fork becomes justified, maintain it in an AVIO-owned package/repository, preserve MIT notices, pin upstream provenance, maintain a documented patch set and run the same acceptance suite against it.

## Non-goals for this phase

- No immediate Puck fork.
- No rewrite of the drag-and-drop engine.
- No Puck Cloud, hosted CMS or paid editor service.
- No production database migration.
- No client GitHub repository provisioning or publishing until the editor and renderer are stable.

## Acceptance standard

The editor is not considered production-ready because it compiles. A customer must be able to open a page, add and reorder sections, edit text directly on the canvas, change images and links, adjust desktop/tablet/mobile layouts, undo/redo, save, reload and restore a revision without losing work. The same document must render consistently outside the editor.
