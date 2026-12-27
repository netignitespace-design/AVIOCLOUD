# Client Websites and Domains & DNS workspace

**Work item:** Client portal UX and functional-flow consolidation  
**Implementation PR:** [#126](https://github.com/netignitespace-design/AVIOCLOUD/pull/126)  
**Branch:** `feat/client-websites-domain-workspace-2026-12-27)  
**Base:** `main` at `695225f270c13cf4bb63567a20eaf4951ec1394a`  
**Status:** Source implementation and automated test additions in progress; exact-head CI pending. Not merged or deployed.

## Phase 1 — Current-state and capability audit

### Websites
- The visible client route `/portal/website` previously rendered the legacy managed-environment/service view. It did not use the canonical `website_sites` inventory.
- The authoritative website inventory endpoint is `GET /api/portal/website-builder/sites`. The server scopes client requests to the authenticated client's `client_id`; admins can view sites through the existing admin route-scoped role checks.
- Website Studio already supports multiple websites, site archive/restore, page editing and selected-site state. Its initial load previously chose the first site and ignored a website ID supplied by another portal page.
- Preview/publishing is a separate, feature-gated workflow. Do not display a fake preview or live/published URL when the release ledger/provider integration cannot substantiate one.

### Domains & DNS
- `GET /api/portal/domains` reads the existing `website_site_domains` inventory through the authenticated client's website IDs. The response intentionally excludes verification tokens and Cloudflare zone IDs.
- Domain connection uses a cryptographically random TXT ownership challenge. Cloudflare zone creation happens only after public DNS verification and provider configuration.
- DNS list/create/update/delete is implemented server-side for A, AAAA, CNAME, MX and TXT records. Each operation checks domain ownership, zone identity and provider readiness.
- DNS editing and nameserver reads require a verified domain with a managed Cloudflare zone and server-side configuration.
- Registrar availability, purchase, transfer and renewal are not implemented. The registrar readiness endpoint remains false even if reseller credentials are present; the exact authenticated HOSTAFRICA Calls/Models contract is still required.
- The customer-facing domain activity feed is not implemented. The UI must not imply that events are being recorded for a feed.
- When managed DNS provider setup is unavailable, the connection form explains why its action is disabled. Website cards distinguish a configured primary domain from a secondary attached domain.

## Phase 2 — My Websites

Implemented in `src/portal/views/PortalWebsite.tsx`:
- Replaces the service-oriented landing view with a real multi-site inventory from `website-builder/sites`.
- Shows actual website status, primary-domain information, last-updated date and domain verification/SSL state where the domain inventory provides it.
- Adds search and status filters.
- Provides site-specific actions into Website Studio and Domains & DNS.
- The Create website action opens Studio's explicit new-site state rather than reopening the first existing site.
- Shows an explicit empty state and a working route into Website Studio for website creation.
- Keeps existing service agreement/maintenance functionality accessible at `/portal/website/services` through `PortalWebsiteServices.tsx`.

No unsupported hosting metrics, fake deployment data or invented status values are displayed.

## Phase 3 — Domains & DNS

Implemented in `src/portal/views/PortalDomainManager.tsx`:
- Accepts `siteId`, `domainId` and `action=connect` context from My Websites.
- Preserves the selected domain and website on refresh.
- Links a selected domain back to the correct website in Studio.
- Does not request DNS records or nameservers before provider readiness and domain ownership verification.
- Disables record creation, import and edit actions unless both provider readiness and verified ownership are true.
- Explains why DNS controls are unavailable instead of presenting a misleading empty record list.
- States honestly that the customer-facing activity feed is not available.

Registrar purchase/transfer/renewal remains disabled. No provider credentials or provider flags were changed.

## Phase 4 — Shared website context

- My Websites links to Studio using `?siteId=<id>`.
- Studio now honours the requested site on initial load; Admin Studio also resolves the correct client from the requested site or an explicitly supplied client ID.
- My Websites links to Domains & DNS using `?siteId=<id>`, optionally including `domainId`, or `action=connect` when no domain is attached.
- Domains & DNS preselects the requested site/domain, persists the selected domain in the URL, selects a newly connected pending domain, and links back to the same site in Studio.
- The existing service-agreement view remains available without adding another permanent sidebar entry.

## Phase 5 — Verification

Added:
- Website builder contract assertions for authoritative website inventory, site-context links, service-view preservation and Studio deep-link selection.
- Domain platform contract assertions for shared context, return navigation, truthful activity status and verified-domain DNS gating.
- Playwright journey tests for multi-site inventory, Website Studio selection, domain connect preselection, domain-to-site navigation and the absence of DNS requests before ownership verification.

**Current evidence:** CI run #1265 passed TypeScript validation, regression tests, browser smoke tests and production build after correcting two strict-mode test selectors. A subsequent audit fixed a cross-site domain fallback and preserved the selected admin client in domain deep links; an additional admin reload journey test was added. Exact-head CI run #1281 on commit `5b358bc696d2fe4bec9ef862d4e9173d7e13b004` passed TypeScript validation, regression tests, browser smoke tests and production build, including the cross-site selection, new-site creation, pre-verification DNS gating and admin client-context reload journeys. A Vercel preview deployment for the same commit is `READY`: https://aviocloud-fcvwwqm8o-netignitespace-designs-projects.vercel.app. The Vercel project applies SSO protection to non-custom-domain deployments, so Vercel team access is required. This is a preview only; production was not deployed. Backup workflow runs #1065, #1077 and #1081 passed script/YAML validation; encrypted backup and isolated restore were skipped as required. No local build/test pass is claimed.

## Safety and release boundary

- No database migration, production SQL, RLS, grants, Auth, Storage or production-data changes.
- No DNS record or nameserver mutations, registrar actions, payments, customer emails, secrets or provider credentials.
- No Vercel project settings or production deployment changes.
- PR remains draft and unmerged pending owner testing of the ready preview.
- Production release remains separately gated; a source merge or CI pass is not proof of production deployment or browser verification.
