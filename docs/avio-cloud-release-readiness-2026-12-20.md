# AVIO CLOUD Release Readiness — 20 December 2026

## Candidate

- Pull request: [#94 — AVIO CLOUD readiness and Website Studio release candidate](https://github.com/netignitespace-design/AVIOCLOUD/pull/94)
- Branch: `feat/avio-cloud-readiness-and-studio-2026-12-20`
- Base: `main`
- Status: draft; not merged or deployed.

## Development work in this candidate

- Email outbox processing uses a per-claim `updated_at` fencing token. A stale worker cannot mark a row complete or failed after another worker has reclaimed it.
- Regression coverage simulates the stale-worker race.
- Website Studio parent save state now reports unsaved changes when a save fails.
- Native site starter packs exist for small business, professional services, and property/real estate.
- Each starter creates Home, About, Services, and Contact page documents, installs global header/footer symbols, and supplies a relevant enquiry form.
- Applying a starter preserves existing pages, allocates unique slugs, persists the site manifest, selects the new homepage, and persists page order.
- Unit and browser tests cover the starter document graph, rendered enquiry forms, and the application workflow.

## Validation status

The latest exact-head workflow is associated with commit `d57e9422d30ec1b414d6aa5d30a44bd8e3502031`.

- TypeScript validation: passed.
- Regression tests: passed.
- Browser smoke tests: passed, including the complete multi-page site-starter workflow in the authenticated Website Studio workspace.
- Production build: passed.
- Encrypted-backup workflow PR validation: passed. The PR validation job checks backup scripts and workflow syntax only; it does not export or restore production data.

All four CI gates passed on this exact head. The candidate remains a draft because production schema, Storage, publishing runtime credentials, provider orchestration, and customer acceptance are still outstanding.

## Website Studio dependencies not installed in production

The production Supabase migration history currently includes `website_builder_core`, but not `20261126010200_website_builder_native_extensions`. Therefore:

- The site-manifest revision RPC and persistent global design/navigation settings are unavailable.
- The private `website-assets` Storage bucket is not provisioned.
- Media uploads and site-wide manifest writes must remain fail-closed.

The migration file is present in the repository for review. Do not apply it to production without a separate approval and preflight.

## Publishing dependencies not completed

- The static export renderer is present.
- The GitHub private-repository adapter is present.
- The Cloudflare Workers Static Assets publisher and rollback adapter are present.
- The publish route remains intentionally fail-closed and returns `PUBLISHING_STAGE_3_PENDING`.
- Release orchestration, immutable release/deployment persistence, preview/publish/rollback endpoints and UI, and custom-domain verification/SSL lifecycle are not wired end-to-end.
- Vercel production environment metadata did not show the required GitHub App or Cloudflare publishing runtime credentials. Do not add or expose secrets as part of this development-only PR.

## Explicit release boundaries

- No merge or production deployment.
- No production SQL or migration application.
- No Storage bucket creation or production data changes.
- No DNS or Cloudflare production configuration changes.
- No Resend sending or customer notifications.
- No Paystack or other payment activity.
- No changes to the public site's existing infrastructure claims.
- No preview deployment until the owner reviews the completed candidate and authorizes that preview.

## Next engineering steps

1. Extend the Studio's end-to-end acceptance coverage for media upload, persistent global settings, and preview generation.
2. Wire the internal GitHub → Cloudflare publishing lifecycle with immutable releases and rollback, guarded by runtime configuration and explicit publish actions.
3. Add custom-domain verification and SSL lifecycle only after the provider integration is fully tested.
4. Prepare a separate production schema/Storage change plan and a preview release plan for owner review.
