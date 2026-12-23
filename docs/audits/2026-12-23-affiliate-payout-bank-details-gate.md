# Affiliate EFT payout banking-details gate

**Date:** 23 December 2026  
**Branch:** `fix/affiliate-payout-bank-details-gate-2026-12-23`  
**Target:** `main`

## Finding

The admin payout runner displayed a warning when an affiliate had no saved EFT banking details, but the settlement button remained enabled. The backend payout service called the atomic payout RPC without first verifying that the affiliate had a complete, decryptable bank account record. The RPC could therefore mark commissions paid and create a completed EFT payout record even when the stored bank details were missing or malformed.

This is especially important because a payout record represents an already-completed manual EFT transfer, not an instruction to initiate a bank transfer.

## Changes

- Disable the admin payout action unless bank name, account holder, branch code and a verified masked account number are present.
- Repeat the validation in the server-side payout service; UI validation alone is not an authorization or integrity boundary.
- Fail closed if the affiliate banking-details read fails.
- Require all four required bank fields and strictly decrypt encrypted account numbers before calling `process_affiliate_payout_eft_atomic`.
- Preserve compatibility with legacy plaintext account values; encrypted values must pass the strict credential decryption helper.
- Add a regression test proving missing details, read errors and malformed encrypted account values stop before the payout RPC, while valid details reach the RPC.

## Validation

- Focused diff reviewed against current `main`.
- Exact-head GitHub Actions pending.
- No local checkout/test execution is available; no local pass is claimed.
- Production affiliate tables currently contain zero commission rows, zero payout rows and zero reversal rows, so there are no existing financial records to reconcile in production. No test financial records were created.

## Safety

- Source and test changes only.
- No payout, reversal, refund, bank transfer, customer/affiliate email, production SQL, migration, database write, backup, restore or deployment was performed.
- No bank account values were exposed in logs or output.
- Vercel Hobby and Supabase Free constraints remain unchanged.

## Payout amount reconciliation

A second review found that the admin runner displayed the gross selected commission total even though the atomic payout RPC subtracts all unapplied clawback reversals from previously paid commissions. The amount shown before the EFT could therefore differ from the amount actually settled.

- Added a pure integer-cents payout preview calculation: gross selected commissions minus pending clawback offsets equals the net EFT amount.
- The admin UI now displays gross, clawback offset and net EFT amount separately.
- The button is blocked when the net amount is non-positive or below the configured minimum payout threshold.
- The UI refreshes affiliate balances after payout and when entering the payout tab, and now exposes an explicit refresh action before an EFT is arranged. The live `supabase_realtime` publication currently contains no affiliate business tables, so cross-session realtime refresh is not available until publication configuration is separately approved and applied.
- Added five unit cases for normal offset, fully offset, negative balance, minimum threshold and invalid cent values.

This is a display and preflight guard; the atomic database function remains the final settlement authority.

## CI regression fixture correction

The first CI attempt correctly exposed an existing financial-integrity test mock that did not model an affiliate's encrypted banking details. The mock now supplies a valid encrypted test account, so the new fail-closed precondition is exercised without weakening the production guard. This test fixture uses a synthetic account value only; no production account data is read or written.
