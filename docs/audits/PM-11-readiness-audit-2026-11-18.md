# PM-11 — AVIO CLOUD live readiness audit

**Audit date:** 18 November 2026
**Repository baseline:** `511dba7b033f014e173cebfaf330f1e3427a4126`

## Findings

### Read-only live readiness audit

**Status: READ-ONLY AUDIT COMPLETE FOR THE REVIEWED SURFACES. NO PRODUCTION OR APPLICATION MUTATIONS PERFORMED. NO CONFIRMED CODE-LEVEL VULNERABILITY IDENTIFIED IN THE REVIEWED AUTH, PAYMENT, EMAIL OR DOCUMENT PATHS. CONTROLLED END-TO-END TESTING REMAINS OPEN.**

#### Evidence scope and safeguards

- Repository reviewed on `main` at `511dba7b033f014e173cebfaf330f1e3427a4126`; no application source was changed in this audit.
- Supabase project `pplamrgldcnslslmhdoo` reported `ACTIVE_HEALTHY`, PostgreSQL 17.11.
- Supabase security, performance and health advisors were refreshed at approximately 2026-11-18 05:00 UTC. Health lints returned none. Security returned five RLS-enabled/no-policy notices, four authenticated SECURITY DEFINER notices, and the leaked-password-protection notice. Performance returned 67 unused-index and 23 multiple-permissive-policy notices.
- Read-only SQL inspected function definitions/settings/grants, storage bucket metadata and policies, and table grants. No INSERT/UPDATE/DELETE/DDL/GRANT/REVOKE was executed. No secret values were read or decrypted. No end-user records were queried.
- Vercel environment metadata was listed with decryption disabled. Only key names and non-sensitive comments were reviewed. No Vercel setting or environment value was changed.
- No deployment, payment, payout, customer email, invitation, backup or restore was initiated.

#### SEC-01 — authenticated SECURITY DEFINER helper review

The four advisor findings were inspected directly in PostgreSQL:

| Function | Caller check observed | Search path | EXECUTE grants observed |
|---|---|---|---|
| `public.is_admin()` | Returns true only for `admin_users.user_id = auth.uid()` and `is_active = true` | `public, pg_temp` | anon: no; authenticated: yes; service_role: yes |
| `public.get_current_client_id()` | Returns only the active client profile whose `user_id = auth.uid()` | `public, pg_temp` | anon: no; authenticated: yes; service_role: yes |
| `public.get_current_affiliate_id()` | Returns only the Approved affiliate profile whose `user_id = auth.uid()` | `public, pg_temp` | anon: no; authenticated: yes; service_role: yes |
| `public.commission_payment_is_settled(uuid)` | Returns a boolean only when caller is admin, the affiliate owning the commission, or service-role/database owner context | `pg_catalog, public, pg_temp` | anon: no; authenticated: yes; service_role: yes |

The functions are SECURITY DEFINER and the advisor correctly flags that authenticated users can invoke them. The inspected bodies pin their search paths, schema-qualify underlying tables/functions, and bind identity to `auth.uid()`. They are used by authenticated RLS/application authorization paths. Their current grants do not permit `anon` execution. **Do not blanket-revoke or convert these functions to SECURITY INVOKER** without replacement policy design and cross-role tests; that could break RLS or accidentally widen access. Treat this particular advisor warning as a reviewed/accepted design, not an unresolved public exposure. Continue client/affiliate isolation testing under R-009/R-010.

#### SEC-02 — server-only tables and RPC grants

The five tables reported as RLS-enabled without policies are:

- `public.api_rate_limits`
- `public.email_delivery_events`
- `public.email_outbox`
- `public.portal_invitations`
- `public.service_agreements`

Read-only `information_schema.role_table_grants` inspection showed only `postgres` and `service_role` grants for the reviewed tables; no anon/authenticated table grants were present. They are server-only, so adding broad RLS policies merely to silence the advisor would be the wrong fix.

The following privileged RPCs were also checked: `settle_invoice_payment_atomic`, `process_affiliate_payout_eft_atomic`, `reverse_affiliate_commission_atomic`, and `increment_api_rate_limit`. anon/authenticated execution is false; service_role execution is true. The financial SECURITY DEFINER RPCs pin `search_path` to `pg_catalog, public, pg_temp`. The rate-limit RPC is SECURITY INVOKER and also pins its search path. No grant changes are indicated by this review.

#### SEC-03 — document storage policies

Live bucket inventory:

| Bucket | Public | Limit | Allowed MIME types |
|---|---:|---:|---|
| `branding-assets` | yes | 5 MB | PNG, JPEG, SVG, WebP, ICO |
| `contracts-and-documents` | no | 15 MB | PDF, PNG, JPEG |
| `ticket-attachments` | no | 25 MB | PNG, JPEG, WebP, PDF, text, ZIP |

The `contracts-and-documents` object policies allow admin read/write/delete through `is_admin()`; authenticated client reads require an exact `client_documents` metadata row marked visible, a matching client folder, and `client_profiles.user_id = auth.uid()`. The client document API uses `requirePortalAuth` plus active-client role checks and resolves the client ID from the authenticated profile. Downloads use 900-second signed URLs. Admin upload requires admin auth and enforces a 15 MB request limit.

The `ticket-attachments` bucket is private and currently has no Storage object policies. The inspected application source does not reference this bucket or implement a ticket-file upload path. Therefore it is not an exposed client attachment feature; it is currently unused/inaccessible through direct browser Storage access. Do not add broad policies. When ticket attachments are implemented, design a specific ticket-owner/admin policy and test cross-client denial first.

#### PAY-01 — Paystack settlement source review

- Express JSON middleware captures the raw request body before Paystack routes are mounted.
- Webhook processing validates the Paystack HMAC signature and then requires a fresh provider-side transaction verification in production.
- Provider reference, success status, amount and currency are cross-checked against the webhook; the invoice and checkout session are resolved from authoritative records.
- Invoice ownership, checkout expiration/consumption, currency, remaining balance and overpayment are checked before settlement.
- Database settlement is atomic and idempotent; the function locks the invoice and checks existing gateway references before creating another payment.
- Payout processing uses a service-role-only atomic RPC. Its body verifies an active admin or service-role context, locks the affiliate/commission rows, checks Approved status, successful source payments, reversal/clawback records, requested amount and idempotency, then writes payout and audit records atomically.
- No live/test key value or key prefix was read. No charge, refund, payout or webhook was executed. Checkout/browser and duplicate/concurrent provider lifecycle testing remain required.

#### OPS-01 — Resend outbox source review

- Queue inserts use an idempotency key; duplicates return the existing outbox record.
- Worker claims are conditional on pending/failed state, use a provider idempotency header, and retry with capped exponential delay.
- Batch processing is bounded; stale processing rows are recovered after a ten-minute lease.
- Resend webhook events are deduplicated by provider event ID and delivery-state ranking prevents a lower-severity/older state from overwriting a terminal state.
- No email was sent. The ten-minute stale-worker recovery, overlapping worker behaviour, retry exhaustion and admin visibility of terminal failures still need controlled tests.

#### PORTAL-01 — authentication and rate-limiter source review

- Protected requests verify the Supabase access token with `auth.getUser`, resolve role membership from database profiles and set private/no-store cache headers.
- Admin access checks the admin role, portal access flag and approved admin-role set. Affiliate access requires the authoritative Approved status and affiliate ID. Client endpoints use active-client checks.
- Production rate limits use hashed IP/email-derived keys in the shared Supabase store and fail closed with HTTP 503 if the limiter store is unavailable.
- Existing regression scripts cover role guards, portal auth, rate limits, payment security, document metadata/storage policies, Resend delivery events and financial integrity. This audit did not execute the scripts because no local repository checkout/runtime was available; a current exact-head CI run remains the validation gate for any future source change.

#### Performance and provider follow-ups

- Do not drop the 67 unused indexes based on a low-traffic snapshot. Do not consolidate the 23 overlapping permissive policies without equivalence and isolation proof.
- The latest READY production deployment remains `814c98e`; the more recent production-target attempt for `1d97c18` is canceled. `vercel.json` still has Git deployment auto-trigger disabled. No deployment was created.
- The Vercel environment metadata comment for `ENCRYPTION_SECRET` says it is backed up in Supabase Vault. That comment has not been verified and conflicts with the owner direction that secret keys remain only in Vercel. No Vault query or secret access was performed. Owner clarification is required before any secret-store action.
- Supabase Storage advisory GHSA-2p28-q2vx-mw6w reports an S3 SigV4 request/presigned-URL lifetime flaw in Storage versions up to 1.84.13, fixed from 1.84.14. The public Storage repository showed v1.95.0 released on 13 Nov 2026, but the connected project tools do not expose the exact managed Storage runtime version for this project. The inspected application path uses Supabase SDK `createSignedUrl` for downloads and did not reveal an app-owned S3 SigV4 upload path. Record provider patch status as **not independently verified**; do not attempt to upgrade or change project settings from this repository audit. See [Supabase Storage advisory GHSA-2p28-q2vx-mw6w](https://github.com/supabase/storage/security/advisories/GHSA-2p28-q2vx-mw6w).

#### PM-11 disposition

No application-code or production SQL fix was justified by the reviewed evidence. The concrete correction in this batch is the operating record: privileged helper warnings are documented accurately; the five no-policy tables are confirmed server-only; the unused ticket-attachments bucket is identified as not yet wired to the app; the secret-store metadata discrepancy is raised without accessing values; and the owner-deferred migration repair is removed from the active work queue. Continue with controlled end-to-end tests and only make code/database changes when a reproducible failure or confirmed vulnerability is found.
