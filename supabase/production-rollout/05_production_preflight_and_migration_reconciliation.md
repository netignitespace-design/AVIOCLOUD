# AVIO CLOUD — Production preflight and migration reconciliation

**Assessment date:** 10 December 2026  
**Supabase project:** `pplamrgldcnslslmhdoo` (PostgreSQL 17, Free plan)  
**Vercel project:** `aviocloud` (Hobby plan)  
**PR:** #88 — `fix/readiness-hardening-2026-12-10`  
**Latest source head reviewed:** `5d330cdadd9c0f0ac9708c9d89bfffc98e8489bb`

This document records read-only production inspection. No production DDL/DML, storage writes, payment requests, customer emails, backups, merges, or deployments were performed.

## 1. Live application and deployment boundary

- `aviocloud.space` and `www.aviocloud.space` are verified production domains. The apex redirects to `www` with HTTP 308.
- Current production deployment commit: `95fd1e538dcf03ea9b9283e9de84b7f698c6c531`.
- Current GitHub `main`: `0d5ba9e1a9fdcfb50b05fda4c0e19dd92f236924` (three commits ahead of the live deployment). The latest main commit contains Resources CMS and Website Studio changes not present in the live deployment.
- PR #88 latest reviewed head: `6163b9c7e98be312f7c1d870117e3efa22fa32e0`, 51 commits ahead of main. It is still draft and unmerged. Treat it as a complete release candidate, not a small hotfix.
- Vercel Git deployment is disabled in `vercel.json`; merging to main will not automatically deploy. A deliberate manual production deployment is required after migration and owner test sign-off.
- One daily Vercel cron is configured at `0 6 * * *` (06:00 UTC / 08:00 SAST). The route is protected by `CRON_SECRET` and runs monthly renewals, email outbox delivery, direct-order fulfilment, follow-up reminders and scheduled resource publishing. Do not invoke the daily-operations endpoint manually in production; it can perform customer-impacting operations.
- Production environment variable names were checked without decrypting or printing values. Required Supabase, Paystack, Resend, encryption, cron and app URL variables are present on the production target.
- Resend read-only account check: `aviocloud.space` is verified with sending enabled. The webhook at `https://www.aviocloud.space/api/webhooks/resend` is enabled for delivered, bounced, complained and delivery-delayed events; all nine retained webhook events returned success. No test email was sent.
- Paystack public/secret environment variable names are present. No provider API transaction or live payment was attempted; webhook/account-side configuration remains to be confirmed without exposing keys.
- No Vercel secret values were read or copied.
- Vercel production runtime error query returned no errors in the last 50 minutes. Hobby runtime-log retention is limited, so this is only a short-window observation.

## 2. Supabase baseline

- Project is active and healthy.
- 46 public tables were observed; RLS is enabled on all 46.
- The migration ledger contains 19 timestamped migrations, latest `20261126010146_website_builder_core`.
- Current company settings: one canonical row; VAT is disabled; VAT registration and effective date are absent. No company settings were changed.
- Service packages: `hosting-essential`, `hosting-plus`, and `hosting-enterprise` are active; `stack-ultimate` is inactive.
- One active `super_admin` record is linked to an Auth user. No admin email or user identifier is included here.
- Storage buckets: `branding-assets` is public; `contracts-and-documents` and `ticket-attachments` are private. Client document object policy checks document visibility and ownership. `website-assets` does not yet exist.
- No critical Supabase advisor findings were returned.

## 3. Legacy migrations 0001–0013: do not replay

The repository contains legacy files named `0001_...` through `0013_...`, without timestamp-prefixed migration versions. They do not appear in `supabase_migrations.schema_migrations`; the timestamped ledger starts with `20261116232736_0014_email_outbox`.

A read-only catalog-name reconciliation found:
- All 29 table names declared across legacy migrations 0001–0013 exist in the live public schema.
- All 21 declared function names exist.
- All 105 declared index names exist.
- All 21 declared trigger names exist.
- Eight declared policy names are absent; each is explicitly dropped by later policy-hardening SQL in 0009 or 0013. The remaining expected policies are present.

This is strong evidence that the legacy schema was applied manually and later hardened. It is not a byte-for-byte comparison of every function body, column, constraint, grant, or seed row. Several legacy files changed substantially after their first Git commit (notably 0007, 0009 and 0013), so the exact historical SQL applied at the time is not established.

**Release rule:** do not run, rename, timestamp-copy, or blindly mark legacy files 0001–0013 as applied. Do not use `db push` or `migration up` to replay them. Preserve the live schema. Any future baseline/history repair must first establish an authoritative schema snapshot and the exact applied versions.

## 4. Pending Website Builder extension migration

Migration `20261126010200_website_builder_native_extensions.sql` is not recorded in the live ledger and its target objects are absent.

Observed existing Website Builder core:
- `website_sites`: 1 row
- `website_pages`: 1 row
- `website_page_revisions`: 5 rows
- `website_assets`: 0 rows
- `website_sites.manifest`, `manifest_revision`, and `archived_at`: absent
- Extension tables, extension functions, and private `website-assets` bucket: absent

The migration is a single transaction and is additive. It adds the three site metadata columns, four server-only extension tables, four functions, the immutable release trigger, foreign-key indexes, and a private `website-assets` bucket. The existing Website Builder rows are not rewritten; new metadata columns use defaults. New tables are RLS-enabled and forced, with service-role-only access and no browser policies. The migration includes restrictive deletion semantics for immutable releases/deployments.

The migration is still pending. Apply only after the owner has completed the requested production tests and either a manual database backup is confirmed or the owner explicitly accepts proceeding without one.

## 5. Pending Resources CMS migration

Migration `20261127010000_resources_cms.sql` is not recorded and has no object collisions.

The read-only preflight confirmed required dependencies exist: `admin_users`, `audit_logs`, `auth.users`, `gen_random_uuid()`, and `public.handle_updated_at()`. No Resources CMS tables or indexes currently exist.

The migration is a single transaction and:
- Creates `resource_articles`, `resource_article_revisions`, and `resource_publication_logs`.
- Creates 12 indexes and an updated-at trigger.
- Enables and forces RLS on all three tables.
- Revokes broad table privileges; grants service-role access.
- Grants limited public/authenticated SELECT columns and adds a policy for published articles only.
- Does not seed or publish articles.

After applying it, the public Resources page will have no articles until content is created or explicitly seeded. Do not silently publish seed content as part of schema migration.

Apply after `20261126010200`, then verify RLS, grants, indexes, trigger and public published-only access.

## 6. Supabase advisor findings and disposition

- **Critical:** none reported.
- **Leaked password protection:** disabled. Current Supabase documentation states this feature is available on Pro and above; the project is on Free and must not be upgraded. This is a known plan limitation, not a setting we can enable on the current plan. Keep strong password length/complexity requirements and admin MFA where supported; record leaked-password screening as an accepted residual risk while remaining on Free. See https://supabase.com/docs/guides/auth/password-security.
- **Four authenticated SECURITY DEFINER warnings:** reviewed read-only. `is_admin()`, `get_current_client_id()`, and `get_current_affiliate_id()` are RLS identity helpers scoped to `auth.uid()` with pinned search paths. `commission_payment_is_settled(uuid)` returns true only for admins, the owning affiliate, service role, or database operators, and only for successful payments. Do not revoke these blindly; they support current RLS/portal behavior.
- **23 multiple permissive policy warnings:** these are primarily the intentional OR combination of admin-management and owner self-service policies. They are performance notices, not evidence of an authorization bypass. Any consolidation requires a separate policy-by-policy semantics review and tests.
- Website Builder core has six unindexed foreign-key findings. The pending native extension migration adds covering indexes for these and the new extension foreign keys.

## 7. Release sequence after owner production tests

1. Owner completes baseline production smoke tests and reports results. These tests exercise the currently deployed commit only; they do not exercise PR #88.
2. Reconfirm project reference, migration ledger, object collisions, and backup/recovery posture.
3. Apply `20261126010200_website_builder_native_extensions.sql` as one targeted migration. Do not use broad `db push` or replay legacy 0001–0013.
4. Verify all columns, tables, functions, trigger, RLS/force-RLS, service-role grants, private bucket settings, indexes, and unchanged core row counts.
5. Apply `20261127010000_resources_cms.sql` as one targeted migration.
6. Verify resource tables, RLS/force-RLS, restricted grants, public published-only read policy, indexes, and trigger. Confirm zero seed rows unless the owner separately approves content seeding.
7. Re-run Supabase advisors and the full CI/regression/browser/build suite on the final PR head.
8. Obtain final owner sign-off, merge PR #88, and manually deploy the intended main commit to Vercel because Git deployment is disabled.
9. Run post-deployment smoke tests and verify the Vercel production deployment SHA, API health, portal access, cron configuration and Supabase logs.
10. Update this document and `docs/PROJECT_MASTER.md` with exact migration versions, CI run, merge SHA, deployment ID/SHA and test results.

## 8. Current release gate

PR #88 latest source head `6163b9c7e98be312f7c1d870117e3efa22fa32e0` passed GitHub Actions run #48552175665. Documentation/preflight head `5d330cdadd9c0f0ac9708c9d89bfffc98e8489bb` passed GitHub Actions run #48554002984:
- TypeScript validation
- Full regression suite
- Website Studio browser smoke tests
- Production build

Backup workflow #48555140522 passed its script/workflow checks; encrypted backup/restore was skipped. No backup was created. Supabase Free does not include automatic daily database backups; Supabase recommends a manual CLI database dump and off-site storage. The available connector has no database-export/backup action. Before production DDL, obtain a manual backup outside this connection or the owner must explicitly accept proceeding without one. Storage objects require separate preservation because database dumps do not contain file bytes.

No migration, production data write, storage write, payment, payout, customer email, merge or deployment has been performed. PR #88 remains draft. The owner production smoke-test checklist is in `06_owner_production_smoke_test_checklist.md`. Passing CI does not substitute for the owner's live production test sign-off.
