# AVIO Website Studio — `20261126010200_website_builder_native_extensions.sql` Rollout & Rollback Plan

**Target Supabase Project:** `pplamrgldcnslslmhdoo` (Production PostgreSQL 17)  
**Migration File:** `supabase/migrations/20261126010200_website_builder_native_extensions.sql`  
**Status:** **APPLIED TO PRODUCTION 2026-12-23.** See the execution record at the end of this document. The pre-apply instructions below are historical and must not be rerun.

---

## 1. Reconciled Preflight Baseline (Observed Live State)

Prior read-only production preflight on `pplamrgldcnslslmhdoo` established:
- Applied baseline migration: `20261126010146_website_builder_core` (`public.website_sites`, `public.website_pages`, `public.website_page_revisions`, `public.website_assets`, and `public.save_website_page_revision`).
- Live Website Builder row counts:
  - `public.website_sites`: **1** row (`manifest`, `manifest_revision`, and `archived_at` not yet present)
  - `public.website_pages`: **1** row
  - `public.website_page_revisions`: **5** rows
  - `public.website_assets`: **0** rows
- RLS & privileges: RLS is **enabled and forced** on all 4 core tables; `anon`/`authenticated` have zero privileges.
- Advisor findings from `20261126010146`: **6** unindexed `created_by`/`updated_by` foreign keys on the 4 core tables (`website_assets_created_by_fkey`, `website_page_revisions_created_by_fkey`, `website_pages_created_by_fkey`, `website_pages_updated_by_fkey`, `website_sites_created_by_fkey`, `website_sites_updated_by_fkey`).
- Storage & extensions: `'website-assets'` bucket does **not** exist; none of `website_site_repositories`, `website_releases`, `website_deployments`, `website_site_domains`, `save_website_site_manifest`, `set_website_homepage`, `reorder_website_pages`, or `prevent_website_release_snapshot_mutation` exist.
- Confirmed schema fact: `public.website_sites` has **no** `project_id` column and must **not** receive one.

---

## 2. Exact Objects Created or Altered

### 2.1 Altered Table (`public.website_sites`)
- Adds `manifest jsonb not null default '{}'::jsonb check (jsonb_typeof(manifest) = 'object')`
- Adds `manifest_revision integer not null default 0 check (manifest_revision >= 0)`
- Adds `archived_at timestamptz` (nullable)

### 2.2 New Server-Only Tables (4)
1. `public.website_site_repositories` — maps a `website_sites(id)` 1:1 to an AVIO-owned GitHub repository (`repository_id`, `repository_owner`, `repository_name`, `default_branch`, `installation_id`, `status`, `last_verified_at`, `created_by`). No GitHub secrets/tokens stored.
2. `public.website_releases` — immutable site release snapshots (`site_id`, `release_number`, `release_manifest`, `export_sha256`, `renderer_version`, `status`, `created_by`, `created_at`, `published_at`, `archived_at`).
3. `public.website_deployments` — provider-neutral deployment attempts/outcomes (`site_id`, `release_id`, `provider`, `provider_project_id`, `provider_deployment_id`, `environment`, `status`, `preview_url`, `production_url`, `commit_sha`, `error_code`, `error_message`, `created_by`).
4. `public.website_site_domains` — custom-domain verification and SSL lifecycle records (`site_id`, `domain`, `verification_token`, `verification_status`, `ssl_status`, `provider_zone_id`, `verified_at`).

### 2.3 Functions & Permissions (4)
All functions use `language plpgsql`, `security invoker`, pinned `set search_path = public, pg_temp`, `revoke all ... from public, anon, authenticated`, and `grant execute ... to service_role`:
1. `public.save_website_site_manifest(uuid, integer, jsonb, text, uuid)` — validates JSON object + `octet_length(p_manifest::text) <= 262144` (256 KB, aligned with `site.ts` and Express routes), atomically checks `manifest_revision = p_expected_revision`, increments `manifest_revision`, raises SQLSTATE `40001` on conflict and `22023` on invalid/oversized payload.
2. `public.set_website_homepage(uuid, uuid, uuid)` — locks site and target page rows `FOR UPDATE`, clears existing `is_homepage = true` on sibling pages first (preserving unique partial index `idx_website_pages_single_homepage`), and marks target page as homepage.
3. `public.reorder_website_pages(uuid, uuid[], uuid)` — validates non-null/non-empty unique page ID array matching 100% of the site's pages under site row lock and updates `sort_order` atomically.
4. `public.prevent_website_release_snapshot_mutation()` — trigger function protecting `website_releases` immutability.

### 2.4 Trigger & Archival Retention Behaviour
- Trigger `trg_website_releases_immutable` (`BEFORE UPDATE OR DELETE ON public.website_releases FOR EACH ROW`) executes `prevent_website_release_snapshot_mutation()`:
  - Blocks **all `DELETE` operations** (`SQLSTATE 42501`, `website_release_snapshots_are_immutable`).
  - Blocks any `UPDATE` modifying snapshot identity/payload columns (`id`, `site_id`, `release_number`, `release_manifest`, `export_sha256`, `renderer_version`, `created_by`, `created_at`).
  - Permits updating lifecycle-state columns only (`status`, `published_at`, `archived_at`).
- **Deletion / Retention Alignment:**
  - `website_releases.site_id` uses **`ON DELETE RESTRICT`** (reconciled from the prior conflicting `ON DELETE CASCADE` that would collide with `trg_website_releases_immutable` and fail with `42501`).
  - `website_deployments.site_id` and `website_deployments.release_id` both use **`ON DELETE RESTRICT`**.
  - `website_site_repositories.site_id` and `website_site_domains.site_id` retain `ON DELETE CASCADE` so a newly created draft site with **zero** releases and **zero** deployments (such as failed initial-creation rollback cleanup in `server/websiteBuilderRoutes.ts`) can still be cleanly deleted.
  - Once a site has any release or deployment record, PostgreSQL cleanly rejects hard `DELETE` on `website_sites` (or cascading delete from `client_profiles`) with `23503 foreign_key_violation`; retirement must instead transition `website_sites.status = 'archived'` (`archived_at = now()`) and optionally transition historical releases to `status = 'archived'` (`archived_at = now()`).

### 2.5 Private Storage Bucket (`storage.buckets`)
- Idempotently upserts `'website-assets'`:
  - `public = false` (private bucket; never public)
  - `file_size_limit = 20971520` (20 MiB, matching `website_assets.size_bytes` check constraint)
  - `allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']`
- No permissive `storage.objects` policies are added for `anon` or `authenticated`. Signed upload/read URLs and server-side byte-signature downloads are issued solely through `service_role` after Express portal ownership checks.

### 2.6 Foreign-Key Audit & Covering Indexes (18 FKs Covered, Zero Redundancy)
- **Covered by pre-existing constraints/indexes (8 FKs):**
  - `website_sites.client_id` (`idx_website_sites_client_updated`)
  - `website_pages.site_id` (`website_pages_site_slug_unique`, `idx_website_pages_site_order`)
  - `website_page_revisions.page_id` (`website_page_revisions_page_revision_unique`, `idx_website_page_revisions_history`)
  - `website_assets.site_id` (`idx_website_assets_site_created`)
  - `website_site_repositories.site_id` (`unique (site_id)`)
  - `website_releases.site_id` (`unique (site_id, release_number)`, `idx_website_releases_site_created`)
  - `website_deployments.site_id` (`idx_website_deployments_site_created`)
  - `website_site_domains.site_id` (`idx_website_site_domains_site`)
- **Added by this migration as full non-partial B-tree indexes (10 FKs — `indpred IS NULL` for Supabase Performance Advisor compatibility):**
  1. `idx_website_sites_created_by` on `public.website_sites (created_by)`
  2. `idx_website_sites_updated_by` on `public.website_sites (updated_by)`
  3. `idx_website_pages_created_by` on `public.website_pages (created_by)`
  4. `idx_website_pages_updated_by` on `public.website_pages (updated_by)`
  5. `idx_website_page_revisions_created_by` on `public.website_page_revisions (created_by)`
  6. `idx_website_assets_created_by` on `public.website_assets (created_by)`
  7. `idx_website_site_repositories_created_by` on `public.website_site_repositories (created_by)`
  8. `idx_website_releases_created_by` on `public.website_releases (created_by)`
  9. `idx_website_deployments_release_id` on `public.website_deployments (release_id)`
  10. `idx_website_deployments_created_by` on `public.website_deployments (created_by)`

### 2.7 Security Boundary (Server-Only RLS)
- `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` on all 4 new tables.
- `REVOKE ALL ON TABLE ... FROM public, anon, authenticated` + `GRANT ALL ... TO service_role`.
- Zero permissive browser RLS policies (will emit 4 expected Supabase Security Advisor `INFO` notices for RLS-enabled/no-policy server tables, identical to `20261126010146`).

---

## 3. Impact on Existing Production Data

- **Non-destructive & zero row rewrites:** The single existing `website_sites` row receives metadata defaults `manifest = '{}'::jsonb`, `manifest_revision = 0`, and `archived_at = null`.
- **Unmodified existing data:** The 1 `website_pages` row, 5 `website_page_revisions` rows, and 0 `website_assets` rows remain completely untouched.
- **Expected new rows after DDL:** `0` rows in all 4 new tables; `1` private bucket row (`website-assets`) in `storage.buckets`.
- **Backward compatibility:** Existing `20261126010146` API routes (`save_website_page_revision`, site/page reads) continue operating seamlessly.

---

## 4. Rollout Sequence (Owner-Authorised Only)

1. **Pre-apply read-only checks:** Confirm target Supabase ref `pplamrgldcnslslmhdoo`, confirm `20261126010146` is applied and `20261126010200` is absent, confirm zero colliding tables/functions/indexes and no `website-assets` bucket, and verify backup/recovery posture (backups are currently paused — obtain explicit owner risk acknowledgement before any schema write).
2. **Apply targeted migration:** Execute `supabase/migrations/20261126010200_website_builder_native_extensions.sql` as a **single targeted migration** inside its `begin; ... commit;` transaction block. Record migration version `20261126010200` in the ledger cleanly without touching `0001`–`0013` or running `db push` / `migration up` / `migration repair`.
3. **Post-apply read-only verification SQL:**
   - Verify `website_sites` has `manifest`, `manifest_revision`, `archived_at`, and existing 1 row has `manifest = '{}'` and `manifest_revision = 0`.
   - Verify `relrowsecurity = true` and `relforcerowsecurity = true` and zero `anon`/`authenticated` grants across all 8 `website_*` tables.
   - Verify all 4 new functions exist with `prosecdef = false` (`SECURITY INVOKER`), pinned `search_path = public, pg_temp`, and `EXECUTE` restricted to `service_role`.
   - Verify `storage.buckets` row `'website-assets'` has `public = false`, `file_size_limit = 20971520`, and `allowed_mime_types` includes `image/avif`.
   - Verify `pg_constraint` confirms `confdeltype = 'r'` (`RESTRICT`) on `website_releases.site_id`, `website_deployments.site_id`, and `website_deployments.release_id`.
   - Re-run Supabase Security & Performance Advisors and confirm all 6 prior unindexed-FK advisories are resolved with zero new unindexed FK findings.

---

## 5. Rollback Plan & Critical Limitations

> **Important:** Schema/Storage rollback is **only trivial before live usage**. Once releases, deployments, custom-domain mappings, or uploaded assets exist, a naive `DROP` rollback destroys customer media or immutable audit history.

### Case A — Immediate Rollback (Zero Data Written to New Columns/Tables/Bucket)
Only valid immediately after apply if `website_releases`, `website_deployments`, `website_site_repositories`, `website_site_domains`, `storage.objects` (`bucket_id = 'website-assets'`), and `website_sites.manifest` (`manifest_revision > 0`) are all completely empty/default:
```sql
begin;
drop trigger if exists trg_website_releases_immutable on public.website_releases;
drop function if exists public.prevent_website_release_snapshot_mutation();
drop function if exists public.reorder_website_pages(uuid, uuid[], uuid);
drop function if exists public.set_website_homepage(uuid, uuid, uuid);
drop function if exists public.save_website_site_manifest(uuid, integer, jsonb, text, uuid);
drop table if exists public.website_site_domains;
drop table if exists public.website_deployments;
drop table if exists public.website_releases;
drop table if exists public.website_site_repositories;
drop index if exists public.idx_website_sites_created_by;
drop index if exists public.idx_website_sites_updated_by;
drop index if exists public.idx_website_pages_created_by;
drop index if exists public.idx_website_pages_updated_by;
drop index if exists public.idx_website_page_revisions_created_by;
drop index if exists public.idx_website_assets_created_by;
alter table public.website_sites
  drop column if exists archived_at,
  drop column if exists manifest_revision,
  drop column if exists manifest;
delete from storage.buckets where id = 'website-assets';
commit;
```

### Case B — Post-Usage Rollback Limitations (When Releases, Deployments, or Assets Exist)
If any of the following exist in production, **do not run Case A**:
1. **`website_releases` / `website_deployments` rows exist:**
   - `trg_website_releases_immutable` prevents row deletion and `ON DELETE RESTRICT` prevents cascading deletion. Even `DROP TABLE public.website_deployments, public.website_releases` would permanently erase published release snapshots, SHA-256 export hashes, and Cloudflare deployment audit trails (`provider_deployment_id`, URLs, timestamps), desynchronizing Supabase from external GitHub repositories and Cloudflare Workers.
   - **Preferred mitigation:** Keep the tables/data intact, disable publishing routes/UI feature flags in the Express API/frontend (`fail closed`), and archive affected sites (`status = 'archived'`, `archived_at = now()`). If schema removal were ever truly mandated, first export `website_releases`, `website_deployments`, `website_site_repositories`, and `website_site_domains` under owner authorization.
2. **Objects exist in `storage.buckets` (`website-assets`):**
   - PostgreSQL `DELETE FROM storage.buckets WHERE id = 'website-assets'` fails with a foreign-key violation if any `storage.objects` rows remain in that bucket, and deleting `storage.objects` directly in SQL bypasses Storage object cleanup and orphans `public.website_assets` rows (breaking pages referencing `assetId`).
   - **Preferred mitigation:** Leave the private `'website-assets'` bucket and existing objects intact; disable upload/signed-URL routes in `server/websiteBuilderRoutes.ts` if a pause is needed.
3. **Global `website_sites.manifest` (`manifest_revision > 0`) edits exist:**
   - Dropping `manifest` / `manifest_revision` discards global header/footer/design-token data (`src/portal/website-builder/engine/site.ts`), reverting the editor to page-only mode (`20261126010146`). Export or snapshot `website_sites.manifest` before any column removal.
4. **Application-safe forward fix preferred over destructive DDL:**
   - Because `20261126010200` is strictly additive and existing API code already gates manifest/asset features cleanly on `manifest_revision !== undefined` and `503` missing-schema checks, fixing any post-rollout SQL defect via a narrow additive forward migration (`CREATE OR REPLACE FUNCTION`, index adjustment, or route hotfix) is vastly safer than rolling back populated release or asset state.


---

## Execution record — 2026-12-23

**This document's pre-apply instructions are historical and must not be rerun.** The migration was applied successfully to production project `pplamrgldcnslslmhdoo` using Supabase MCP. The generated ledger version is `20261223074612`; the repository file has been renamed to `supabase/migrations/20261223074612_website_builder_native_extensions.sql`.

Owner explicitly accepted proceeding without a fresh backup. Backups remain paused; no backup/restore was executed.

Post-apply verification:
- Existing data preserved: 1 site, 1 page, 5 revisions, 0 assets.
- Manifest column and revision support exist.
- Repository, release, deployment and domain extension tables exist.
- Private `website-assets` bucket exists.
- All four extension tables have RLS enabled and forced, with zero browser-facing policies.
- Existing Website Builder core tables remain RLS-enabled and forced.

Do not reapply this migration. The other three production migrations were subsequently applied under ledger versions `20261223074622`, `20261223074632`, and `20261223074641`. The `0001–0013` historical migration gap remains intentionally untouched.
