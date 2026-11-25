# AVIO Website Studio — persistence and publishing

Status: core persistence migration authored and under review. It has **not** been applied to production. No Website Studio database objects or storage bucket have been created in the production project.

## Current audit

The production Supabase project has no Website Studio tables and its migration history does not include `20261125010000_website_builder_core`.

The current API in `server/websiteBuilderRoutes.ts` depends on:

- `public.website_sites`
- `public.website_pages`
- `public.website_page_revisions`
- `public.website_assets` (metadata only; upload endpoints are not implemented)
- `public.save_website_page_revision(uuid, integer, jsonb, text, uuid)`

Until the migration is tested and applied through the release process, Website Studio persistence remains unavailable. The UI must not fall back to browser-only storage.

## Phase 1 — core persistence migration

Migration file: `supabase/migrations/20261125010000_website_builder_core.sql`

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

The migration is designed for the existing service-role API. It must still be applied to an isolated development database and tested before production use.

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

## Required release verification

Before production migration:

1. Apply the migration to an isolated development database.
2. Verify table structure, foreign keys, indexes, RLS, grants and function privileges.
3. Run Supabase security and performance advisors; distinguish pre-existing project findings from new Website Studio findings.
4. Test admin/client access, cross-client IDOR attempts, invalid IDs, oversized UTF-8 documents, duplicate slugs, homepage uniqueness, revision concurrency and restore.
5. Test unauthorized direct table/RPC access with anon/authenticated credentials.
6. Test create site, create page, save, reload, restore and failure recovery end to end.
7. Only then schedule the production migration under the approved release process.

No production DDL, bucket creation, GitHub repository provisioning or Cloudflare publishing should be inferred from this design document.
