# AVIO CLOUD — Resend webhook concurrency hardening

**Date:** 22 December 2026  
**PR:** [#96 — fix(resend): make delivery webhook transitions concurrency-safe](https://github.com/netignitespace-design/AVIOCLOUD/pull/96)  
**Branch:** `fix/resend-webhook-atomic-status-2026-12-22`  
**Base:** PR #95 branch `fix/paystack-webhook-secret-2026-12-22`, base SHA `969463cd96d723e0a2ab8d30723f7e64cdd55666`  
**Initial implementation/test head:** `71deb570141f9d662540602d9e05f1dcdcff0038` (documentation commits may advance the PR head).

## Finding

`processResendWebhook` previously read `delivery_status`, ranked the incoming event against that snapshot, and then updated the outbox row using only its ID. Concurrent webhook requests could both read the same state and the later unguarded write could overwrite a higher-ranked state.

## Source change

- Webhook reconciliation now re-reads the current outbox row and applies a compare-and-set update filtered by the observed `delivery_status` and `updated_at`.
- If the row version changed between read and update, the handler re-reads and re-evaluates the precedence order.
- The retry loop is bounded to five attempts. Persistent contention returns an error so webhook delivery can be retried instead of silently acknowledging an unreconciled event.
- Existing event-ID deduplication and delivery-state precedence are preserved.
- No schema change or migration is required.

## Regression coverage added

- Simulate a concurrent bounce after a delivered event reads the old status; the lower-ranked delivered event must not overwrite the bounce.
- Simulate a concurrent delivered event after a complaint reads the old status; the complaint must retry and take precedence.
- Verify stale provider failures cannot overwrite a newer worker claim/retry state.
- Verify abandoned processing leases are recovered without exceeding the attempt limit.
- Existing webhook duplicate/replay and worker fencing tests remain in the suite.

## Validation status

- Source and test diffs were inspected through GitHub.
- No repository checkout is available in this session; local TypeScript/tests were not executed.
- Exact-head GitHub Actions results are pending and must be checked against the final PR head.
- PR #96 was created as a draft and stacked on PR #95. It was reported `mergeable=false` immediately after creation; do not force-update or merge. Recheck GitHub's mergeability after its asynchronous calculation completes.

## Safety and scope

- No Resend API request or real email was sent.
- No production database reads/writes, SQL, migrations, RLS, grants, Auth or Storage changes.
- No provider settings or secrets accessed.
- No payment, refund, payout, customer email, invitation, backup, restore or deployment.
- PR #95 and PR #94 remain open and unmerged; PR #96 is also open, draft and unmerged.
- Migration repair 0001–0013 remains deferred. Backups remain paused. Vercel Hobby and Supabase Free constraints remain unchanged.

## Next checks

1. Recheck PR #96 mergeability and exact-head CI.
2. If CI fails, inspect and fix the specific failure; do not claim success from source review alone.
3. Continue with client invoice/project/document isolation and signed URL issuance tests.
4. Then complete affiliate reversal/payout reconciliation and remaining Website Studio/infrastructure release gates.
