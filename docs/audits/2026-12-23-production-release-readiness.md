# AVIO CLOUD production release readiness — 2026-12-23

## Status

Source changes are merged and exact-head CI passed. Production migrations and deployment remain pending.

## Merged PRs

- #94 — readiness and Website Studio release candidate
- #102 — Website Studio E2E state and schema-gate assertions
- #104 — Resend outbox worker fencing and webhook concurrency
- #105 — client tenant isolation and signed URL regression tests
- #106 — Paystack webhook verification requires explicit configured secret
- #107 — project deliverable client writes are server-only
- #108 — Resources CMS publication history survives article deletion
- #109 — affiliate commission history fails closed on reversal-ledger read failure

## Read-only database preflight

- Existing Website Builder core data: 1 site, 1 page, 5 revisions, 0 assets.
- Existing Website Builder core tables have RLS enabled and forced.
- No table privileges for `anon` or `authenticated` on the four core tables; service role retains access.
- Required baseline dependencies exist.
- Pending extension tables, Resources CMS tables, Website Enquiries table and `website-assets` bucket are absent.
- Authenticated has no effective UPDATE privilege on `project_deliverables` already; PR #107 makes the server-only boundary explicit by dropping the client UPDATE policy.
- Latest applied Website Builder migration: `20261126010146_website_builder_core`.

## Migration sequence

1. Website Builder native extensions.
2. Resources CMS (publication history FK uses `ON DELETE SET NULL`).
3. Website Enquiries.
4. Project deliverable client-write privilege hardening.

The 0001–0013 migration-history gap remains untouched. Do not replay it or use `supabase db push` until separately reconciled.

The Supabase MCP `apply_migration` tool generates a server timestamp. If used, record the generated version and rename the matching repository migration file to the same version before any future CLI migration push. Avoid `migration repair`; upstream reference: https://github.com/supabase/mcp/issues/241.

## Release gates

- Backups remain paused; no backup or restore was executed.
- Owner must either provide a verified manual backup or explicitly accept proceeding without one.
- Owner production smoke-test checklist must be completed before schema writes.
- Apply migrations sequentially; verify ledger, RLS, grants, storage and security advisors after each.
- Deploy exact merged main SHA to Vercel production only after schema verification.
- No live payment, payout, customer email, backup or restore actions.
- Keep Vercel Hobby and Supabase Free; no plan upgrades.

## Product boundaries

Website Studio global design persistence, private media upload lifecycle, publishing orchestration, preview/rollback lifecycle and custom-domain SSL lifecycle remain unverified. Keep those features fail-closed and do not claim they are provisioned until implemented and tested.


### Public baseline smoke check — current production

Live public fetches returned HTTP 200 for the apex and canonical www homepage, `/website-design`, `/managed-hosting`, `/work`, `/contact`, `/portal`, and `/portal/login`. The portal entry routes resolve to the sign-in page. No sign-in was attempted, so Admin, Client and Affiliate authenticated workflows remain unverified. No payment, payout, customer email, or form submission was performed. Existing public infrastructure claims remain unchanged and unverified, as requested, pending separate review.


## Production migration execution — 2026-12-23

Owner explicitly accepted applying the reviewed migrations without a fresh backup. Backups remain paused; no backup or restore was run.

Applied sequentially to project `pplamrgldcnslslmhdoo` using Supabase MCP. The MCP-generated timestamps were recorded and the repository migration files renamed to match:

- `20261223074612_website_builder_native_extensions.sql`
- `20261223074622_resources_cms.sql`
- `20261223074632_website_enquiries.sql`
- `20261223074641_restrict_project_deliverable_client_updates.sql`

Post-migration checks confirmed the Website Builder's 1 site / 1 page / 5 revisions / 0 assets remained intact; private bucket exists; native extension tables are service-only with forced RLS and no browser policies; Resources CMS has forced RLS and column-scoped public article reads; Website Enquiries is private with no public/authenticated table privileges; and project_deliverables has no authenticated UPDATE/INSERT/DELETE privilege and no client UPDATE policy.

No payment, payout, customer email, customer data mutation, backup or restore action occurred. Public routes were smoke-checked. Authenticated Admin/Client/Affiliate workflows remain unverified pending controlled test-account checks.
