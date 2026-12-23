# Website Studio UX and Domain Management Architecture

**Status:** Product/engineering plan; implementation is staged.  
**Date:** 23 December 2026  
**Scope:** Website Studio experience, domain ownership, registrar integration, DNS and website publishing.

## 1. Product direction

AVIO CLOUD should make common website tasks obvious without exposing every advanced control at once. The builder remains a visual, editable system rather than a code-only template importer.

### 1.1 Website creation and editing journey

1. A client opens **Website Studio** directly from the portal.
2. The client selects one of their websites. Admins select the client first, then the client's website.
3. The website workspace opens with clear page/site context and one obvious **Edit website** action.
4. In **Pages**, the user creates a page and gives it a name.
5. An empty page opens the **Start here** panel:
   - **Complete page layouts** — insert a pre-composed, editable page such as Landing, About, Services or Contact.
   - **Sections** — add individual blocks and drag them into the page.
   - **Complete website starters** — build a connected multi-page site with shared header/footer.
   - **Blank page** — start with an empty canvas and build from scratch.
6. Every imported layout remains native AVIO content: text, images, sections, buttons and layout containers can be selected and edited. Applying a layout over existing content requires confirmation and is undoable.
7. Advanced tools (layers, responsive breakpoints, design tokens, assets, SEO, history and global site parts) remain available, but are not the first decision a new user has to make.

### 1.2 Interaction principles

- Use plain labels ("Start", "Pages", "Sections", "Site settings") instead of developer language.
- Prefer searchable, visually distinct template cards with real thumbnails and a short description.
- Keep page-level and website-level templates separate and label what each action will create.
- Show a clear selected page, website and save state at all times.
- Provide inline editing for common text and image changes; keep detailed controls in the inspector.
- Support drag-and-drop and click-to-add equally. Dragging must never be the only way to use a feature.
- Keep undo/redo, autosave status, preview and mobile/tablet breakpoints visible.
- Use contextual empty states, keyboard accessibility, visible focus, reduced-motion support and touch-friendly controls.
- Never discard dirty work silently. Confirm destructive replacement and preserve undo history.

### 1.3 Current implementation batch

The current Website Studio branch introduces:
- A full-viewport Studio shell and direct portal navigation.
- Client-scoped multi-website switching and admin client-then-website selection.
- Stale response protection for website/page/asset and enquiry loading.
- A guided **Start here** panel for empty pages.
- Complete editable single-page layouts (Landing, About, Services, Contact).
- Drag-and-drop insertion of complete section-template subtrees onto compatible canvas targets, with click-to-add retained as an accessible alternative.
- A clearer named-page creation action directly in the Start panel, without first opening Pages.
- A searchable page-layout and section-template library.
- Existing complete multi-page website starters remain available in the same starting area.

The following remain future UX work: true template preview thumbnails, page-level starter previews before applying, first-run onboarding for existing sites, and a fully responsive mobile builder interaction review. The Start panel now includes direct named-page creation and a search field that filters page layouts and section templates.



## 2. Domain management workstream

The canonical registrar, DNS and customer-site publishing architecture is maintained in [Domain Platform Architecture](./domain-platform-architecture.md). That document covers:
- the existing `website_sites.primary_domain` and `website_site_domains` structures;
- the current Cloudflare Workers Static Assets publishing model;
- HOSTAFRICA Domain Reseller as a candidate registrar, not a hard-coded dependency;
- Cloudflare DNS zones, nameservers, DNS record management and current free-plan limits;
- customer domain purchase, connect/import, transfer, verification, renewal, TLS and audit workflows;
- provider adapters, credentials, tenant isolation, migration safety and release gates.

No registrar credentials, customer domain purchases/transfers, DNS changes, nameserver changes, payments or production schema changes are included in the Studio UX work.
