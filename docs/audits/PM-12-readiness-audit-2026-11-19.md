# PM-12 — AVIO CLOUD readiness audit refresh

**Audit date:** 19 November 2026, 12:20 SAST  
**Repository:** netignitespace-design/AVIOCLOUD  
**Current main:** 27895e81423067d184f9df188c75addd0b976530  
**PM-12 app PR:** #57, head 93f829fbf20f321f90cfb714d2acc06cab63d43f (draft)

## Executive status

The PM-12 database schema is now present in production, but the application implementation remains isolated in draft PR #57. The live migration ledger contains version 20261119045019 and the five PM-12 tables exist. All five tables, the projects table and client_documents currently report zero rows. The PR description incorrectly says the migration has not been applied, while the branch contains a timestamped migration file whose header says it was applied. Reconcile the PR documentation; do not replay the migration.

No application source was changed, merged or deployed in this refresh. A review comment was added to PR #57 with the findings below.

## Safety record

- Read-only GitHub, Supabase metadata/advisor, Vercel deployment/runtime and Resend domain/webhook/aggregate-metrics checks only.
- No production SQL, schema change, migration, migration-history repair, backup, restore, deployment, promotion, rollback or provider configuration change.
- No secret values were read or decrypted. Vercel environment inventory used decryption disabled.
- No payment, refund, payout, customer email or invitation was initiated.
- The PM-02 0001–0013 history repair remains deferred.

## Live platform state

### GitHub

- Current main: 27895e81423067d184f9df188c75addd0b976530.
- PR #57 remains open draft; exact-head CI run #277 passed TypeScript, full existing regression suite and production build. Isolated PostgreSQL validation run #41 passed.
- Backup workflow run #77: validation job passed; encrypted backup/restore job skipped. No backup was created.
- PR #54 and #55 remain drafts; PR #56 is closed and unmerged.
- PR #1 and #2 remain open drafts and are each 187 commits behind main. Do not merge without rebase/review and Vercel Hobby commercial-use eligibility review.

### Supabase

- Project ACTIVE_HEALTHY; PostgreSQL 17.11.0.003.
- Remote ledger contains 20261119045019 / pm_12_unified_project_workspace.
- Present PM-12 tables: service_requests, service_request_events, project_milestones, project_messages, project_activity.
- Present PM-12 fields: projects.origin/service_request_id/service_key/service_category/priority/assigned_admin_id and client_documents.project_id. The migration source defines the composite same-client foreign key; the live constraint catalog was not queried.
- All five new tables, projects and client_documents currently have zero rows.
- Security advisor: 5 RLS-enabled/no-policy INFO notices (previously confirmed server-only tables), 4 previously reviewed authenticated SECURITY DEFINER helper warnings, 1 leaked-password-protection warning (Free-plan limitation). No new PM-12 no-policy warning.
- Performance advisor: 5 PM-12 unindexed FK INFO findings, 74 unused-index notices, 23 multiple-permissive-policy warnings. Health advisor: zero lints.
- New unindexed FKs: project_milestones.created_by, project_milestones.updated_by, projects(service_request_id, client_id), service_requests(client_id, requested_by), service_requests.requested_by. Review before workspace volume; do not alter production indexes without authorization.

### Vercel

- Project remains Hobby. Latest production deployment dpl_DAfnStKCZ16y3ANWsdadKpdafX4N is READY from 707740709bf58d624ea8e460f4a599acce5c88af.
- www.aviocloud.space, aviocloud.space and aviocloud.vercel.app are verified production aliases.
- Runtime error clusters and warning/error logs returned no records for the last 30 minutes. A one-hour query exceeded Hobby log retention; 30-minute retry succeeded.
- Environment inventory used decrypt=false. Key names are production-targeted only; no preview-target variables were listed. No secret values were read.
- ENCRYPTION_SECRET metadata comment still claims a Supabase Vault copy, conflicting with the owner's Vercel-only direction. Unverified; no Vault access. EMAIL_SMOKE_TEST_TOKEN remains blank pending provider-side deletion support.

### Resend

- aviocloud.space is verified; sending is enabled.
- Webhook https://www.aviocloud.space/api/webhooks/resend is enabled for delivered, bounced, complained and delayed events.
- Five available webhook events all show email.delivered with successful webhook delivery.
- Aggregate metrics 16–19 Nov: 5 sent, 5 delivered, 0 bounced, 0 complained, 0 failed, 0 delayed.
- Supabase metadata reports 3 email_outbox rows and 5 email_delivery_events rows.
- No email was sent by this audit.

## PM-12 application review — PR #57

The new routes reuse requirePortalAuth, requireActiveClientAuth and requireAdminAuth. Main verifies Supabase access tokens and resolves database-backed roles; client/admin guards apply shared rate limits. PM-12 client routes scope reads/writes by client profile. These checks are useful, but the server-side Supabase admin client bypasses RLS, making handler filters and visibility mapping critical.

### Findings before merge

1. **Non-atomic multi-step writes.** Request status changes are committed before request-event inserts; manual project creation before activity; client/admin messages before activity; milestone writes before activity. A later insert failure can return HTTP 500 after the first mutation committed, leaving missing history or causing duplicate project/message retries. Milestone routes ignore activity-insert errors. Use transactional operations or idempotent/compensating flows. Any required new production SQL needs separate authorization.
2. **Concurrent status-transition race.** Admin status handler reads/validates a status, then updates by ID only. Concurrent admins can race and record inaccurate from_status events. Use compare-and-swap or a transaction/row lock.
3. **Internal milestone progress side channel.** Client mapper hides non-client-visible milestones in the list but calculates progress from all milestones. Internal completion changes can affect the percentage displayed to the client. Calculate client progress only from visible milestones.
4. **Client activity author mapping.** Client activity mapping drops actor_role, but updates mapping uses it for author. Client timeline may receive undefined author.
5. **Missing route-level regression tests.** PR adds no dedicated PM-12 route tests. Existing CI does not prove cross-client denial, internal-note filtering, role denial, concurrency, idempotency or partial-write failure behaviour.
6. **Unbounded workspace reads.** Admin endpoint loads all requests/projects and nested event/message/activity/deliverable/milestone rows without pagination or per-parent bounds. Add limits before usage grows.

A review comment was submitted on PR #57. Keep it draft until the findings and stale migration description are resolved.

## Other readiness areas

- **Paystack:** source review confirms HMAC-SHA512 webhook validation, fresh provider-side verification, invoice/session ownership binding, amount/currency checks, idempotent atomic settlement and non-blocking confirmation-email queuing. Production environment key names are present; actual key mode is unknown because no prefix/value was read. PAYSTACK_WEBHOOK_SECRET is not separately listed; source falls back to PAYSTACK_SECRET_KEY for HMAC. No transaction/refund was performed.
- **Affiliate:** previous source review still supports Supabase-authoritative identities, approval gating, attribution uniqueness, reversals and atomic EFT payout controls. Controlled lifecycle testing remains outstanding; no payout was made.
- **CRM:** current CRM pipeline/follow-up source is unchanged. PM-12 service requests remain separate from prospect leads. No CRM records changed.
- **Client portal:** PR #52/#53 fixes are deployed; authenticated browser verification remains outstanding. PM-12 UI/API is only in PR #57 and is not deployed.
- **Documents:** existing private contracts-and-documents bucket remains in use. PM-12 adds same-client project/document association; no bucket/policy/upload change. Managed Storage runtime patch level remains unverified.
- **Email outbox:** source review covers idempotency, bounded batches, provider idempotency and retry/lease handling. Stale-worker overlap, retry exhaustion and terminal-failure visibility still need controlled tests.

## Next steps

1. Keep PR #57 draft and address all six findings plus the migration-state description mismatch.
2. Add PM-12 route tests for client isolation, role guards, internal visibility, transition races, idempotency and partial-write failure.
3. Add transactional/idempotent handling for multi-step writes; do not apply production SQL without explicit approval.
4. Run authenticated client/admin/affiliate browser smoke tests with controlled identities.
5. Complete Paystack test-mode, affiliate lifecycle and Resend retry/webhook failure-path tests; no live transactions, payouts or customer emails.
6. Verify managed Storage patch level through provider-supported metadata when available.
7. Keep backups paused, no upgrades, no deployment, no secrets moved, and no 0001–0013 history repair.

**Result:** useful read-only refresh completed; no code fix was justified or made this run. Production remains not fully readiness-verified.
