# AVIO CLOUD — Portal UX/UI Design System

**Document:** AVIO-UX-001  
**Date:** 25 November 2026  
**Status:** Source implementation on isolated branch; exact-head CI passed; browser visual acceptance pending.

## 1. Approved design direction

A consistent Graphite Glass identity across Admin, Client and Affiliate portals. The aesthetic is refined futuristic with a few expressive details: graphite surfaces, electric-blue accents, selective translucent glass, moderate corner rounding and subtle motion.

The design should feel premium and precise, not cyberpunk, gaming-oriented, noisy or excessively decorative.

## 2. Design principles

- Remove all grain, noise, speckled overlays and rough matte textures.
- Use smooth, quiet backgrounds with restrained ambient blue gradients.
- Glass creates depth for navigation, selected cards, floating panels and dialogs; do not put blur on every nested surface.
- Keep typography, data and controls crisp.
- Keep semantic colours: green for success, amber for warnings and red for errors/danger.
- Support light and dark themes intentionally.
- Respect reduced-motion preferences.
- Preserve information architecture, routes, permissions, auth flows and existing business logic.
- Public marketing pages retain their existing orange brand identity.

## 3. Initial token palette

| Token | Dark | Light |
|---|---|---|
| Background | #101318 | #F4F7FB |
| Sidebar | rgba(19,24,32,.88) | rgba(247,249,252,.88) |
| Header | rgba(16,20,27,.78) | rgba(248,250,253,.78) |
| Surface | rgba(28,35,45,.82) | rgba(255,255,255,.86) |
| Subtle surface | #1A222D | #EEF2F7 |
| Primary text | #F2F6FC | #17202D |
| Secondary text | #AAB6C6 | #526174 |
| Muted text | #8492A5 | #5F6E82 |
| Primary button text | #071426 | #071426 |
| Accent | #3984FF | #3984FF |
| Accent hover | #5A98FF | #2F70DF |

These are implementation starting values; contrast and browser rendering must be verified before release.

## 4. Glass material rules

- Portal cards use a restrained glass material with 14–16px blur, subtle border and controlled shadow.
- Top navigation uses a frosted material with a little more blur/saturation.
- Sidebars use lower-intensity glass.
- Modals use the same material with a stronger backdrop.
- Provide opaque surface fallbacks where backdrop-filter is unavailable.
- Avoid glass-on-glass nesting and high-intensity glow.

## 5. Shared component standards

- PortalFrame owns portal theme scope.
- PortalTopBar and PortalSidebar share glass treatments.
- PortalNavItem uses a blue active background, blue text and a narrow blue indicator.
- Cards and clickable metric cards share consistent surfaces and focus behaviour.
- Primary buttons use electric blue, restrained elevation and short hover feedback.
- Inputs and selects use semantic focus tokens.
- Modals use a refined backdrop and glass content surface.
- Tabs and badges use shared accent tokens.
- Status tones retain semantic meaning.

## 6. Portal UX priorities

### Admin — operations command centre
Prioritise scanability, data density, CRM pipeline clarity, service/pricing and finance workflows, consistent table controls and clear status.

### Client — premium workspace
Prioritise project progress, next actions, invoice/payment status, updates and support. Keep common actions obvious and terminology understandable.

### Affiliate — performance workspace
Prioritise earnings, commission states, referrals, payout history and understandable attribution. Avoid a trading-terminal aesthetic.

## 7. Source audit and changes

Initial audit confirmed:
- The dark-mode grain originated from an SVG feTurbulence overlay in src/index.css.
- Portal tokens and focus/active states used the previous orange accent.
- Shared portal chrome had partial glass treatment, while cards and modals were mainly solid.
- The role selector used three unrelated accent colours.

Initial source implementation:
- Removed the noise overlay.
- Added graphite/light tokens, blue accent, glass material tokens, focus states, reduced-motion behaviour and backdrop-filter fallbacks.
- Updated shared portal chrome, cards, buttons, forms, modals, tabs and badges.
- Updated Admin, Client and Affiliate layout accents.
- Updated admin/affiliate login, client login accent and role selector.
- Kept public marketing orange styles and all business logic intact.

## 8. Acceptance checklist

- [ ] Exact-head typecheck, regression suite and production build pass.
- [ ] Confirm Tailwind arbitrary-value classes compile.
- [ ] No grain/noise overlay remains.
- [ ] No unintended orange portal accent remains.
- [ ] All Admin, Client and Affiliate routes reviewed.
- [ ] Desktop, tablet and mobile layouts reviewed.
- [ ] Dark and light contrast verified.
- [ ] Keyboard navigation and visible focus verified.
- [ ] Reduced-motion preference verified.
- [ ] Glass fallback verified.
- [ ] No route, auth, billing, CRM, affiliate or permission regression.
- [ ] Owner visually accepts preview before merge/release.

## 9. Release boundary

Front-end only. No Supabase/database, RLS, Auth, Storage, payment, email, invitation, customer-data, secret or Vercel production-setting changes. No production deployment is authorised by this task. Keep automatic deployments disabled. Backups remain paused.


## 10. Validation results — 25 November 2026

- Pull request: [#67 — Redesign Admin, Client and Affiliate portals with Graphite Glass](https://github.com/netignitespace-design/AVIOCLOUD/pull/67), open and not merged.
- Latest source head: `69615b0af14dcf86d0cbb6ef98649a58058c3d44`.
- GitHub Actions CI run #384 passed TypeScript validation, regression tests and production build on the exact latest head. An earlier run caught a stale test assertion expecting the old orange focus colour; it was updated to assert the new shared blue token.
- Vercel preview deployment attempt was cancelled by the existing Ignored Build Step (`exit 0`). No project setting was changed and no production deployment was created.
- Desktop/mobile browser review and authenticated route visual acceptance remain pending because no preview deployment reached READY.
- Backup workflow run #184 validated workflow scripts; encrypted backup/restore was skipped. No backup was created.
- No production data, database, payment, email, invitation, secret or Vercel setting was changed.


### Accessibility contrast checks

The primary blue button uses dark text (`#071426`) on `#3984FF`, yielding approximately 5.20:1 contrast; hover blue `#5A98FF` yields approximately 6.48:1. Light-mode muted text `#5F6E82` on `#F4F7FB` yields approximately 4.84:1. Accent text and dark-mode muted text also exceed 4.5:1 against their respective base backgrounds. These calculations cover the documented token pairings, not every individual screen state; full rendered contrast review remains pending.


## 11. Global portal header and collapsible sidebar — source implementation complete; visual acceptance pending

Owner-approved follow-up to the Graphite Glass portal release:

- Remove visible breadcrumb/path text from the Admin, Client and Affiliate global headers.
- Render the active page title and its existing description in the breadcrumb's former slot, immediately to the right of the AVIO CLOUD brand lockup. Keep both on the same horizontal header row; align the title vertically with the wordmark and place the description directly beneath the title.
- Remove the duplicate page-title block from the main content area.
- Keep the same page metadata supplied by each portal route; do not change route names, permissions, authentication or page content.
- Add a desktop sidebar collapse/expand control consistently to all three portals. Expanded width remains 15rem; collapsed width is 4.5rem with centered icons, accessible labels/tooltips and hidden section captions. Keep the mobile navigation drawer behaviour unchanged.
- Keep the Graphite Glass surfaces, blue accent, light/dark themes, sticky header and navigation behaviour.
- Header and sidebar changes are front-end only. No Supabase, database, RLS, payment, email, secret, production setting or deployment changes are in scope.

Acceptance checks: all portal routes show the correct page title/description; no breadcrumb or duplicate content heading remains; sidebar expands/collapses without hiding navigation access; collapsed navigation remains accessible by keyboard and assistive technology; desktop/tablet/mobile layouts and both themes are checked; existing regression suite, typecheck and production build pass. Browser visual acceptance is required before merge.


**Validation record — 25 November 2026:** PR #68 head `0b79407616ef056dfb4daa6fb3baa0750049cd7d` passed GitHub Actions CI run #45529075099: dependency install, TypeScript validation, regression tests and production build. The backup workflow's PR validation run #45529075153 passed script/YAML checks; its encrypted backup and restore job was skipped, and no backup was created. No preview deployment or browser visual review was performed. PR #68 remains a draft pending visual acceptance; no merge or deployment was performed.


## 12. Portal sidebar toggle refinement — 25 November 2026

The owner reviewed the first collapsible-sidebar implementation and rejected the permanent toggle button inside the sidebar. The approved refinement is:

- Move the desktop collapse/expand control into the topbar brand lockup, aligned with the sidebar's left edge.
- Reveal a small chevron only while the brand area is hovered or keyboard-focused. Use a left-pointing chevron while expanded and a right-pointing chevron while collapsed.
- Animate the topbar brand area and sidebar together between 15rem and 4.5rem widths.
- Expanded brand: AVIOCLOUD wordmark and existing portal role badge. Collapsed brand: only the letter **A**, with the role badge hidden.
- Preserve centered icon-only navigation, accessible labels/tooltips, hidden section captions, account footer, Graphite Glass styling, themes and mobile drawer behaviour.
- Persist the collapsed/expanded preference in browser local storage, shared across the three portal layouts.

Acceptance: hover and keyboard focus reveal the control; click toggles both widths in sync; the title/description region follows the brand width without overlap; collapsed logo displays only “A”; navigation remains accessible; preference survives route changes and reloads; mobile drawer is unchanged. No routes, auth, permissions, data, business logic, Supabase, payment, email, Vercel settings or deployment changes are in scope.
