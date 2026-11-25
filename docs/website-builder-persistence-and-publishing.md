# AVIO Website Builder — persistence and publishing architecture

Status: design specification only. No production schema or storage changes have been applied.

## Current audit finding

The connected production Supabase project does not contain any public tables matching `website_*`. The current API implementation in `server/websiteBuilderRoutes.ts` expects:

- `public.website_sites`
- `public.website_pages`
- `public.website_page_revisions`
- `public.save_website_page_revision(uuid, integer, jsonb, text, uuid)`

Until those objects exist, site creation, page listing, save, revision history and restore will fail. The UI must not silently fall back to browser-only storage.

## Data model

### website_sites

One website owned by a client profile.

- `id uuid primary key`
- `client_id uuid not null references client_profiles(id)`
- `name text not null`
- `primary_domain text null`
- `settings jsonb not null default '{}'` — global design tokens, shared header/footer references, navigation, SEO defaults and site preferences
- `status text not null default 'draft'` — draft, preview, published, suspended
- `github_repository_id bigint null` — repository identity only; never store a GitHub token here
- `github_repository_full_name text null`
- `cloudflare_project_name text null`
- `production_url text null`
- `preview_url text null`
- `created_by uuid not null references auth.users(id)`
- `updated_by uuid not null references auth.users(id)`
- timestamps

Indexes/constraints:
- unique normalized primary domain when non-null
- index on `client_id, updated_at desc`
- checks for non-empty bounded name and valid domain shape

### website_pages

A page within a website.

- `id uuid primary key`
- `site_id uuid not null references website_sites(id) on delete cascade`
- `slug text not null`
- `title text not null`
- `is_homepage boolean not null default false`
- `sort_order integer not null default 0`
- `draft_data jsonb not null`
- `published_data jsonb null`
- `revision integer not null default 1`
- `published_revision integer null`
- `published_at timestamptz null`
- `created_by uuid not null references auth.users(id)`
- `updated_by uuid not null references auth.users(id)`
- timestamps

Indexes/constraints:
- unique `(site_id, slug)`
- at most one homepage per site using a partial unique index
- index `(site_id, sort_order, created_at)`
- bounded title/slug and JSON document size checks

### website_page_revisions

Append-only snapshots for recovery and audit.

- `id uuid primary key`
- `page_id uuid not null references website_pages(id) on delete cascade`
- `revision integer not null`
- `data jsonb not null`
- `change_note text null`
- `created_by uuid not null references auth.users(id)`
- `created_at timestamptz not null default now()`

Constraints/indexes:
- unique `(page_id, revision)`
- index `(page_id, revision desc)`
- snapshots are immutable to application users; deletion is restricted to controlled retention tooling

## Save and restore transaction

Implement `save_website_page_revision` as a SECURITY INVOKER function, callable only by the server's service role:

1. Validate document is a JSON object and enforce the 80 KB limit.
2. Lock the target page row with `SELECT ... FOR UPDATE`.
3. Compare the current revision to `p_expected_revision`; raise SQLSTATE `40001` on mismatch.
4. Increment the revision number.
5. Insert the immutable snapshot into `website_page_revisions`.
6. Update `website_pages.draft_data`, `revision`, `updated_by` and `updated_at`.
7. Return the updated page row.

Restore must call the same function with the snapshot data and current page revision, creating a new revision rather than rewriting history.

## Security model

- Enable and FORCE RLS on all three tables.
- Revoke direct table privileges from `anon` and `authenticated`.
- Grant required table/function privileges only to `service_role`.
- Do not expose the service-role key to the browser.
- Continue enforcing client ownership and admin authorization in the authenticated Express routes before using the service-role client.
- Keep the revision function SECURITY INVOKER; revoke default PUBLIC execution and grant execution only to service_role.
- Validate client ownership for every page, revision, asset and publish action. Never trust a client-supplied client_id without server verification.
- Add request rate limits, bounded payloads, audit logging and conflict handling.

## Asset storage

Use a private Supabase Storage bucket such as `website-assets`.

- Object key format: `{client_id}/{site_id}/{asset_id}/{safe_filename}`
- Uploads flow through an authenticated server endpoint.
- Validate MIME type, extension, file size and image dimensions; reject SVG or sanitise it before serving.
- Store metadata (original name, object key, MIME, byte size, width, height, alt text, uploader, created_at) in a `website_assets` table.
- Never make the bucket public by default. Serve via short-lived signed URLs or a controlled image proxy.
- Support replace-in-place through immutable object versions or new asset IDs plus references; do not silently overwrite files used by published pages.

## Publishing architecture

1. Save a draft revision and freeze the exact revision number to publish.
2. Generate a deterministic site build from the saved page documents and the AVIO widget renderer.
3. Commit generated site files to the client's GitHub repository using a dedicated installation/app identity; never ask for or store personal access tokens in website rows.
4. Trigger a Cloudflare Pages deployment for that repository/branch.
5. Wait for the provider deployment to become successful; record provider deployment ID, commit SHA, preview URL and timestamps.
6. Only after success, atomically update published revision, published URL and site status.
7. Keep previous successful deployments and support rollback to a known-good commit/revision.
8. Domain attachment and DNS verification are separate explicit states; never mark a custom domain live before provider verification.

## Required verification before production release

- Migration is tested against an isolated development database.
- RLS, grants, foreign keys, unique constraints and function privileges are reviewed.
- Supabase security and performance advisors return no new critical findings.
- Route tests cover admin/client ownership, IDOR attempts, oversized payloads, duplicate slugs, one-homepage rule, optimistic concurrency, revision restore and unauthorized direct table access.
- End-to-end tests cover create site, create page, edit, save, concurrent save conflict, revision restore, asset upload, preview build, publish success, publish failure and rollback.
- Production migration and any storage bucket/policy changes are applied only through the approved release process.
