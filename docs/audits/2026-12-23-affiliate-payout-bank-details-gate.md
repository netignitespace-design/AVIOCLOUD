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
