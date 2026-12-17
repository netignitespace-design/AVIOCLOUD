# AVIO CLOUD Readiness Audit — 17 December 2026

**Repository:** `netignitespace-design/AVIOCLOUD`  
**Baseline reviewed:** `main` at `4ba307ef12d11126784be8f448cbfae7ce566a17`  
**Related CI evidence:** PR-head commit `93d7679c99b7ba1d8e893b72f3f73527c94dbf5d`, run #923  
**Release status:** NOT CLEARED  
**Mode:** read-only source, GitHub Actions and repository configuration inspection.

## 1. New evidence: exact-head CI failure

GitHub Actions run #923 for commit `93d7679c99b7ba1d8e893b72f3f73527c94dbf5d` completed on 16 December 2026.

- TypeScript validation: passed.
- Regression tests: passed.
- Browser smoke tests: failed.
- Production build: skipped because the workflow stopped after browser-test failure.

The failing job was `validate` (job ID `153341225421`). Playwright reported two failures in `tests/e2e/website-studio.spec.ts`:

1. Native document/page workflow expected deletion of the Contact page, but the UI still displayed it after the delete action. The page list also showed the notice that page ordering and homepage reassignment require an approved site-management schema extension. Determine whether the mock/API contract or current UI gating is inconsistent; do not infer a production data defect from this isolated mocked test.
2. Revision-conflict workflow expected the exact text “Unsaved changes” after the mocked API returned a revision conflict, but that text was not present.

Six other Website Studio browser tests passed. These failures are a release gate until the tests and intended UI/API behaviour are reconciled and the exact head passes. Do not rerun or modify CI just to obtain a green result without fixing/understanding the failures.

The same commit's workflow listing included a workflow named “AVIO CLOUD Encrypted Production Database Backup”. Its jobs show:
- “Validate backup scripts and workflow syntax”: passed.
- “Encrypted backup and isolated restore drill”: skipped.

This is **not evidence that a backup or restore occurred**. No backup artifact or restore was run in this audit. The owner’s backup pause remains in force; do not enable or trigger backup/restore workflows.

## 2. Confirmed Resend outbox race in current main source

Current `main` file `server/emailService.ts` (blob `a9619961dbb590384dd98e4d69ddbbb562bf2d50`) confirms:

- A worker claims a pending/failed row by setting status to `processing` and incrementing `attempts`.
- Stale recovery resets processing rows older than ten minutes to pending.
- Success and failure completion updates filter by outbox row ID only; they do not compare the attempt generation or claim ownership.
- A late worker can therefore overwrite a newer worker’s state after stale recovery and a subsequent claim.

This is a concrete source-level concurrency defect. A safe repository-only fix can likely use the monotonically incremented `attempts` value as a fencing generation, if the claim update returns the claimed generation and every success/failure completion is conditional on both ID and that generation. Recovery must not accidentally allow a stale completion to pass. Prove this with deterministic tests for concurrent claim, slow success after recovery, slow failure after recovery, and crash recovery before editing. Do not add a production schema migration under the current constraints.

The Resend webhook also has a separate concurrency concern: it reads the current delivery rank and later updates by outbox ID. Concurrent out-of-order events can race. Event insertion tolerates unique violations, but event-state monotonicity is not atomic in this handler. Test and design separately.

## 3. Authentication source review — caution, not a confirmed exploit

In `server/portalRoutes.ts`, `resolvePortalUserProfile` performs concurrent direct membership lookups and, for legacy unlinked records, attempts email-based lazy linking by updating `user_id` when it is null. The update includes a null-owner predicate and verifies the returned linked identity. This is a deliberate legacy onboarding path, but it is a write during profile resolution and deserves a focused test proving:
- the Supabase client used for the update is server-authorized only for the intended operation;
- a conflicting non-null `user_id` can never be overwritten;
- an email match alone cannot grant an unauthorized role;
- simultaneous first-login linking is safe and does not produce ambiguous role selection.

No authorization exploit was established from source inspection alone. Do not remove the legacy flow without understanding the active-client onboarding requirement and its regression tests.

## 4. Current configuration and test inventory

- `vercel.json` sets `git.deploymentEnabled=false`.
- One Vercel cron is configured: `/api/cron/run-daily-operations` at `0 6 * * *`.
- Existing response headers include nosniff, frame denial, strict-origin referrer policy, restrictive permissions policy and HSTS. No CSP header is present in this file; CSP feasibility requires a nonce/hash and Paystack InlineJS/Vite asset compatibility review.
- `package.json` defines typecheck, test and build scripts. Its test command is a long serial chain of TSX regression scripts. The CI workflow uses Bun and frozen lockfile installation per the project instructions; no dependency installation was run here.
- The full Project Master and AGENTS instructions were reviewed. Project Master contains historical snapshots and older release/backup checklist items; current owner constraints take precedence. Do not interpret historical backup checklist entries as permission to resume backups.

## 5. Areas not newly verified

- Live Supabase grants, RLS, privileged function definitions and Storage signed URL behaviour were not re-queried in this run. Prior audit observations remain historical until refreshed.
- Paystack source/route behaviour was not exhaustively re-audited in this run; no charge, refund, payout or provider transaction was performed.
- Client invoice/project/document cross-tenant negative tests remain outstanding.
- Affiliate attribution, commission reversal and payout reconciliation tests remain outstanding.
- CRM reminder idempotency/timezone/assignment concurrency remains outstanding.
- Vercel cron execution history and runtime limits remain unverified.
- No local checkout was available for local test execution. No fresh typecheck, full regression suite or production build was run in this run.

## 6. Priority actions

1. Fix and regression-test the two failing Website Studio browser scenarios; rerun full exact-head CI including production build.
2. Implement Resend worker fencing without a schema change if tests prove the attempt-generation compare-and-set is sufficient; otherwise keep the fix blocked pending a safe schema plan.
3. Add deterministic concurrent/out-of-order Resend webhook tests and preserve monotonic delivery status.
4. Add targeted tests for legacy email-based role linking, conflicting user IDs and concurrent first login.
5. Complete Paystack mocked webhook replay/concurrent settlement and refund/reversal tests.
6. Complete cross-client invoice, project, Storage object and signed-URL denial tests.
7. Complete affiliate payout/reversal and CRM reminder concurrency tests.
8. Inspect cron execution history read-only and complete Hobby-compatible launch checklist.
9. Review Website Studio foreign-key index candidates using query plans; no production SQL.

## 7. Safety and release decision

No deployment, promotion, production SQL/migration, payment transaction, refund, payout, customer email, invitation, backup/restore, plan upgrade, or PR merge was performed. No secret values were accessed or copied. Vercel Hobby and Supabase Free remain unchanged. Backups remain paused. Migration repair 0001–0013 remains deferred.

**Project-lead decision:** do not approve launch. The exact-head CI browser failures and the Resend outbox stale-worker race are active engineering gates. All production actions remain subject to separate explicit authorization.
