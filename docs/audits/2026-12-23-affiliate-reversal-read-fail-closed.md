# Affiliate reversal-ledger read fail-closed fix

Date: 2026-12-23

## Finding

`getAffiliateCommissionsFromSupabase` loads commission rows and the append-only `affiliate_commission_reversals` ledger concurrently. It previously checked only the commission query error. If the reversal-ledger query failed, the function continued with an empty reversal map and returned commission rows with `hasClawback: false` and a zero clawback amount.

That could present incomplete or misleading affiliate financial history during a transient database, permission, or schema error.

## Change

- Treat reversal-ledger read errors as a failed financial read.
- Return a clear safe error rather than silently omitting reversal data.
- Add regression coverage for both the fail-closed error path and successful clawback mapping.
- Register the regression test in the standard `npm test` chain.

## Validation

The new test uses an isolated mock Supabase query client. GitHub Actions is the source of truth for TypeScript, regression, browser and build validation. No local checkout or local test execution is claimed.

## Safety boundary

Source-only change. No production database, migration, financial record, payout, affiliate email, or deployment was modified. Existing migration and production rollout restrictions remain in force.
