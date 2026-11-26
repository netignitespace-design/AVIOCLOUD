# AVIO Website Studio — persistence and publishing

Status: core persistence migration **applied to live production Supabase** on 26 November 2026. Four server-only tables and the revision RPC are installed. No Website Studio Storage bucket has been created.

## Current audit

The production Supabase project `pplamrgldcnslslmhdoo` records migration `20261126010146_website_builder_core`. PostgreSQL version is 17.11.0.003. The repository migration file `supabase/migrations/20261126010146_website_builder_core.sql` matches the live migration ledger.

The current API in `server/websiteBuilderRoutes.ts` depends on:

- `public.website_sites`
- `public.website_pages`
- `public.website_page_revisions`
- `public.website_assets` (metadata only; upload endpoints are not implemented)
- `public.save_website_page_revision(uuid, integer, jsonb, text, uuid)`

The core schema is installed. The UI must not fall back to browser-only storage. Authenticated production portal journeys still require end-to-end acceptance testing.

## Phase 1 — core persistence migration

Migration file: `supabase/migrations/20261126010146_website_builder_core.sql` (applied to production; live ledger version `20261126010146`)

### `website_sites`

- Client-owned site record, linked to `client_profiles(id)`
- Name, optional primary domain and draft/published/archived status
- Created/updated actor IDs and timestamps

### `website_pages`

- Multi-page Puck document linked to a site
- Slug, title, homepage flag and sort order
- Separate draft and published JSON documents
- SEO JSON, current revision and published revision
- Unique site/slug constraint and one-homepage partial unique index

### `website_page_revisions`

- Immutable page document snapshots
- Unique page/revision pair and descending history index
- Revision restore creates a new revision; it never overwrites an old snapshot

### `website_assets`

- Metadata only: site, private storage path, filename, MIME type, byte size, alt text and creator
- The private Storage bucket and upload/download endpoints are **not implemented** in this phase

### Security

- RLS enabled and forced on all four tables
- Direct table privileges revoked from `anon` and `authenticated`
- Table access and revision RPC granted to `service_role` only
- Express API performs portal authentication and checks site ownership before page/revision access
- Page documents are limited to 80 KiB in UTF-8 bytes at the API boundary and in the revision RPC
- Revision save uses an atomic conditional update on the expected revision; concurrent edits return SQLSTATE `40001`

The migration is designed for the existing service-role API and has been applied to production. Direct database smoke checks passed for revision creation, stale-write conflict handling and oversized JSON rejection. Full authenticated portal E2E, browser visual acceptance and cross-client IDOR tests remain outstanding.

## Phase 2 — production-grade asset management

Not yet implemented:

- Private Supabase Storage bucket `website-assets`
- Authenticated upload, list, signed-download and delete endpoints
- MIME/extension validation, file-size and image-dimension limits
- Reject SVG or sanitise it before serving
- Immutable asset identities so replacing an image does not silently alter published pages

Object keys should be scoped as `{client_id}/{site_id}/{asset_id}/{safe_filename}`.

## Phase 3 — shared site settings and publishing

Not yet implemented in the current schema/API:

- Global design tokens, shared header/footer, navigation and site-wide SEO defaults
- GitHub repository identity and installation-based write access
- Cloudflare Pages project/deployment integration
- Deployment history, preview URLs, production URLs and custom-domain verification
- Atomic promotion of a published revision only after a successful deployment
- Rollback to a previously successful commit/revision

Never store GitHub personal access tokens or Cloudflare secrets in website rows. Use server-side provider credentials or app installations held in secure environment configuration.

## Post-migration verification and remaining release gates

Verified on 26 November 2026:
1. Production migration ledger records `20261126010146_website_builder_core`.
2. All four tables have RLS enabled and forced.
3. `anon` and `authenticated` have no table privileges; `service_role` has the required privileges.
4. The revision RPC is SECURITY INVOKER, pins `search_path`, and EXECUTE is restricted to `service_role`.
5. Database smoke checks passed for save/revision creation, stale-write rejection and oversized JSON rejection. Test records were deleted; zero smoke-test sites remained.
6. Supabase advisors were run. The no-policy RLS INFO finding on the four new tables is intentional because the tables are server-only and public/authenticated grants are revoked.

Still required before treating Website Studio as fully accepted:
1. Test authenticated admin and client portal access, including cross-client IDOR attempts and invalid IDs.
2. Test create site, create page, save, reload, restore and failure recovery through the live API.
3. Verify duplicate slugs and single-homepage constraints through the API.
4. Run the repository regression suite and the Website Studio contract test; complete browser visual/mobile acceptance.
5. Review existing Auth/RPC advisor warnings separately; they are not introduced by this migration.
6. Consider indexes for six `created_by`/`updated_by` foreign keys flagged by the performance advisor in a separate tracked migration.
7. Confirm backup/restore coverage. The master tracker previously recorded backups as paused; no fresh backup or restore point was created or verified during this migration.

No Storage bucket, GitHub repository provisioning or Cloudflare publishing is included in this phase.
