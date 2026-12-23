# AVIO CLOUD — Owner production smoke-test checklist

**Purpose:** Baseline smoke test of the currently deployed production application before applying the pending schema migrations and releasing PR #88.

## Important version boundary

The current live Vercel deployment is commit `95fd1e538dcf03ea9b9283e9de84b7f698c6c531`. GitHub `main` is at `0d5ba9e1a9fdcfb50b05fda4c0e19dd92f236924`, and draft PR #88 is at `5d330cdadd9c0f0ac9708c9d89bfffc98e8489bb`.

Tests on `https://www.aviocloud.space` verify only the currently deployed commit. They do **not** verify PR #88, the Resources CMS changes on main, or the pending Website Builder extension.

## Safe tests to run on the current production deployment

- [ ] Open `https://aviocloud.space`; confirm HTTPS and redirect to `https://www.aviocloud.space`.
- [ ] Check the public homepage, navigation, service pages, contact details and mobile layout.
- [ ] Sign in to the Admin Portal. Confirm the dashboard loads and read-only client, project, invoice, affiliate and follow-up views load.
- [ ] Sign in to a test Client Portal account. Confirm the account can see only its own profile, projects, invoices, payments and visible documents.
- [ ] Sign in to a test Affiliate Portal account. Confirm the profile, referrals and commission views load and remain scoped to that affiliate.
- [ ] Open a client document using its normal portal download link; confirm the file is accessible to the intended client account.
- [ ] Open checkout and confirm package, invoice amount and VAT display are correct. Stop before Paystack payment initialization or entering payment details.
- [ ] Confirm public lead/contact pages render. Do not submit a form unless you are using a clearly labelled test identity and accept that it may create a CRM lead and admin notification.

## Do not do during this baseline test

- Do not complete a live Paystack charge, refund, payout, or recurring-payment action.
- Do not trigger email sending to a customer. The Resend sender domain and webhook have already been checked read-only.
- Do not call `/api/cron/run-daily-operations`, `/api/cron/process-renewals`, `/api/cron/process-email-outbox`, or `/api/cron/process-followup-reminders` manually. The daily worker can run renewals, fulfilment, email delivery, follow-ups and scheduled resource publishing.
- Do not test Website Studio global design controls or the new Resources CMS on the current production deployment; those changes are not in the deployed commit and the two required migrations are still pending.
- Do not edit or delete real client, invoice, project, affiliate, or document records during smoke testing.
- Do not send passwords, API keys, payment references, customer details, or unredacted screenshots in the test report.

## Report results

For each failure, record:
- Page or route tested.
- Approximate time (SAST).
- Browser/device.
- Expected behavior.
- Actual behavior and visible error.
- Screenshot with names, emails, IDs, balances, tokens and other private information redacted.

When the baseline tests are complete, report whether they passed or list the failures. I will then reconcile the failures, apply the two targeted migrations in order after sign-off, verify the database, merge PR #88 and manually deploy the reviewed commit.


---

## Post-migration release status — 2026-12-23

The pre-migration baseline checklist was only partially executable without owner-supplied test-account credentials. Public unauthenticated routes were smoke-checked and returned HTTP 200. Admin, Client and Affiliate sign-in workflows, private document access and authenticated portal reads were not exercised; those remain unverified and must not be reported as passed.

The owner explicitly authorized production migrations and accepted proceeding without a fresh backup. The four targeted migrations have now been applied and verified under ledger versions:

- `20261223074612` — Website Builder native extensions
- `20261223074622` — Resources CMS
- `20261223074632` — Website Enquiries
- `20261223074641` — project deliverable client write restrictions

No backup/restore, payment, payout, customer email, or customer record mutation was performed. The original pre-apply instructions above are historical and must not be used to re-run migrations.
