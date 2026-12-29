# AVIO CLOUD — Project Master, Product Requirements & Technical Audit

**Document ID:** AVIO-PM-001  
**Version:** 3.24 — Website Studio 2.0 navigation, page context and touch interaction refinements  
**Audit snapshot:** 29 December 2026 (South Africa, Africa/Johannesburg)  
**Repository:** `netignitespace-design/AVIOCLOUD` (private)  
**Default branch:** `main`  
**Production application release commit:** `db20c2e8c5304cca60f6e75688b42957bf0e1747` (PR #66 admin services/pricing hardening and consent-based recurring billing; merged to `main`)  
**Application code baseline at PM-05 audit:** `fe612be30d683cbf50ff1d1591cdf09e2f5471df`  
**Repository HEAD at PM-06 audit:** `a81f52d2f33234e2eb01db486948abf6b5fcd7b6` (documentation-only commit after the application code baseline)  
**Repository HEAD at PM-07 audit:** `c18759aab2eba43567c41b40bf065759c02e1fde` (documentation-only PM-06 merge)  
**Repository HEAD after PR #45:** `15665796b8782ae07385c9328e58e678a504ee73` (documentation-only)  
**Application baseline before PR #44:** `90a7ab734c701bd17b5c6340667b6c0d8e2da99e`  
**PR #44 head:** `10a182a3a3f4fb34b285473a4e54e340bd51e507` (merged; exact-head CI passed)  
**Main after PR #52 squash merge:** `b56b976261bfd90a97a4e6ef90e9d106bb704057`  
**PR #52 head:** `9321fd2a9825623f4b27aa55476fadf136af9c51` (CI run #230 passed)  
**Supabase project:** `pplamrgldcnslslmhdoo` (Avio Cloud, eu-north-1)  
**Vercel project:** `aviocloud` (Hobby plan)  
**Status (20 Nov 2026):** PR #57 (PM-12 workspace), PR #59 (embedded Paystack checkout) and PR #60 (onboarding release corrections and documentation) are merged. PR #60 squash merge commit `50ce98936acedd3342934f825b9c5063250eef17` is deployed to Vercel production as `dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe` (READY; target production; aliases `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`; aliasError null). PM-12 production schema is applied and verified; the legacy PM-02 migration-history gap for 0001–0013 remains deferred. PRs #54, #55 and #58 remain separate open drafts and must not be merged as part of this release. Google AI Studio's original onboarding commit `1f51c9ba8eead6e7de192845fa1bbfaa0a4370fc` was pushed directly to main; no separate onboarding PR existed. PR #60 restored `server/data/portal-db.json` to its pre-AI Studio blob, corrected the unsupported staging copy, and updated this master document and AGENTS.md. Exact-head GitHub CI #288 passed TypeScript validation, regression tests and production build. Vercel production build reached READY. No runtime logs or runtime errors were returned for the queried 15-minute window; this is not a substitute for browser testing. Authenticated portal, visual/mobile, and Paystack test-mode journeys remain unverified. Git auto-deploy remains disabled and Vercel Ignored Build Step is restored to `exit 0`. Backups remain paused; no new schema, data, RLS, grants, Auth, Storage, secrets, payment, customer-email or invitation action is included in this onboarding work.

**Current status (25 Nov 2026):** PR #66 was squash-merged to main as db20c2e8c5304cca60f6e75688b42957bf0e1747 and deployed to Vercel production as dpl_2GmfJgWer5dtoQoCmN1y6rmZW2Nh (READY). Exact-head CI #375 passed TypeScript validation, regression tests and production build on source head dcd4c688d5b30d52cea1a24928956f0096431aa5. Supabase migrations 20261124232558_service_recurring_payment_authorizations and 20261125001333_add_recurring_payment_authorization_fk_index are applied and recorded. Both recurring-billing tables and management_services contain zero rows. RLS is enabled and forced; anon/authenticated cannot read authorization data and service_role can. Vercel production aliases www.aviocloud.space, aviocloud.space and aviocloud.vercel.app are assigned. The Ignored Build Step was restored to exit 0; Git auto-deploy remains disabled. No real Paystack charge, refund, payout, live webhook, customer email, invitation or backup/restore was performed. Controlled Paystack test-mode and browser acceptance remain outstanding.

**Current status (26 Nov 2026):** Website Studio implementation PR #77 was squash-merged into its integration branch, then conflict-free PR #79 was squash-merged to `main` as `feee4697520e7429d4e33fd115ec02a4ea6f3be9`. Vercel production deployment `dpl_EEidwBNaJnLocT9r4Wdc35XuuFuY` is READY with production aliases `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`; aliasError is null. TypeScript and Vite production build passed. On 26 Nov 2026 the Website Studio core migration was applied to live Supabase project `pplamrgldcnslslmhdoo` and recorded as migration version `20261126010146` (`website_builder_core`). All four new tables have RLS enabled and forced, no policies, and no table privileges for `anon` or `authenticated`; only `service_role` has table access. The revision RPC is SECURITY INVOKER, has a pinned search_path, and EXECUTE is restricted to `service_role`. Smoke checks verified revision creation, stale-write rejection, 80 KiB document rejection and no leftover test rows. The migration file was renamed to match the live ledger version. No paid branch was created. The full repository regression suite, contract test execution and browser visual acceptance remain outstanding. No Storage bucket, customer publishing, payment, email, secret, DNS or Cloudflare customer-hosting change occurred. Vercel runtime log query for the first 15 minutes after deployment returned no records; this is not proof of full browser acceptance.

> **Purpose:** This is the operating source of truth for future project work. Every AI agent, developer or operator must read this document before changing AVIO CLOUD. It records product intent, technical architecture, known decisions, actual observed state, release constraints, open risks and the work queue. It deliberately distinguishes verified facts from claims that still need evidence.

---

## 0. How to use this document

### 0.1 Authority and precedence

This document is the project-management baseline, not a substitute for code, live database state, provider dashboards or customer approval. Use this precedence when facts conflict:

1. **Live provider state** for what is currently deployed/configured in Supabase, Vercel, Resend and GitHub.
2. **Current `main` source code** for what the application is designed to do.
3. **Applied migration ledger and database introspection** for live database schema and privileges.
4. **Merged PR descriptions and CI records** as historical evidence of intended work and past validation.
5. **Older runbooks, drafts and conversation notes** as context only; they may be stale.

A future agent must not claim a feature is live just because it exists in `main`, a merged PR or an old report.

### 0.2 Evidence labels

- **VERIFIED** — directly observed in the repository, provider, live database or returned tool result on the audit date.
- **REPORTED** — described in a PR, project document or prior project discussion but not independently revalidated in this audit.
- **PARTIAL** — some relevant evidence was inspected, but full behaviour or configuration remains untested.
- **UNKNOWN** — not inspected, unavailable or not safely observable.
- **BLOCKED** — must be resolved before the related release or implementation step.

### 0.3 Operating rules for every agent

- Read this whole master document before proposing or making changes.
- Start each work session by checking current GitHub `main` SHA, open PRs, relevant branches, live Supabase migration ledger, Vercel production deployment and provider configuration.
- Do not rely on stale SHAs or assume the current environment is unchanged.
- Do not change production data, schema, secrets, DNS, provider settings, Git refs or deployments without a clearly scoped task and the required approval.
- No Vercel deployment, promotion, rollback or auto-deploy reconfiguration unless the owner explicitly authorises it.
- Preserve user-approved design and user experience. Avoid rebuilds or broad refactors where targeted changes are enough.
- Supabase PostgreSQL is the production source of truth for identity-linked, financial, client, CRM, affiliate and operational records. Do not reintroduce production fallbacks to local JSON.
- Never expose, print, copy into documentation, or request display of secret values. Record key names and whether their presence was observed, not their contents.
- Do not merge whole old draft branches because their names look relevant. Inspect each diff against current `main`, understand overlap, and preserve unmerged work until it has been dispositioned.
- Use additive, reversible changes where practical. Every database migration must have a documented preflight, backup/restore consideration, post-check and application-code compatibility plan.
- Update the progress tracker, decision log and audit evidence after every meaningful implementation batch.

---

## 1. Executive project status

### 1.1 What AVIO CLOUD is

AVIO CLOUD is a South African digital services business and operating platform. Its business offers website design, custom software/platform development and ongoing website/systems management. The application combines the public marketing website with internal operational software for managing leads, customers, projects, services, billing, payments, support and affiliates.

### 1.2 Current overall assessment

**Assessment: the onboarding redesign is deployed to production on 20 November 2026.** The reviewed release commit is 50ce98936acedd3342934f825b9c5063250eef17 and Vercel deployment dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe is READY with the production aliases assigned. Exact-head GitHub CI #288 passed TypeScript, regression tests and production build. The Vercel production build also passed. Runtime log/error queries returned no records for the selected 15-minute window, but no browser visual review, authenticated portal journey or Paystack test-mode transaction has been completed. Treat deployment as technically successful, not fully end-to-end verified. PM-12 is applied and verified; the legacy 0001–0013 migration-history gap and backups remain deferred. No production schema/data/auth/provider/payment/customer-email action was part of this onboarding release.

### 1.3 Highest-impact findings

| ID | Finding | Severity | Evidence / implication |
|---|---|---|---|
| AUD-001 | GitHub main and production deployment differ only because documentation-only commits followed the deployed application release commit | INFO | Production deployment dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe is READY from application release commit 50ce98936acedd3342934f825b9c5063250eef17. Current main has subsequent documentation-only updates; Git auto-deploy remains intentionally disabled. |
| AUD-002 | Legacy Supabase migration history 0001–0013 is not recorded in the remote ledger | DEFERRED BY OWNER | The repository filenames for all 14 remote records (0014–0024 and PM-08/09) now match the live ledger. Legacy 0001–0013 objects and 0013 execution logs are evidenced, but their remote history rows are absent. Owner explicitly deferred the history-only CLI repair; do not attempt it until the owner re-authorises. Never replay the legacy SQL. |
| AUD-003 | Two public settings views previously ran with owner privileges | RESOLVED IN DATABASE | PM-08 applied: both views now use `security_invoker`, anon receives only the projected base-table columns and id=1 row policies, and authenticated view access is revoked. Verified both views remain readable as anon. |
| AUD-004 | `get_effective_tax_policy(date)` was executable by `PUBLIC`, `anon` and `authenticated` | RESOLVED IN DATABASE | PM-08 revokes execution from PUBLIC, anon and authenticated, retaining service_role only. Verified anon/authenticated cannot execute and service_role can. |
| AUD-005 | Supabase Auth leaked-password protection is disabled | ACCEPTED PLAN LIMITATION | The feature is unavailable on the current Free plan. Owner has declined upgrades; do not upgrade or introduce a third-party password-screening service. Retain strong password policy, rate limits and account recovery protections; revisit only if the owner changes plan constraints. |
| AUD-006 | Paystack live/test mode and key-pair consistency are not independently verified | HIGH / VERIFY | PR #44 is merged and its fail-closed key-pair/environment guard is in source. Environment key names were inventoried with `decrypt=false`; key values and prefixes were not read. No test/live transaction or browser checkout was performed. |
| AUD-007 | Full browser smoke tests and real provider lifecycle tests remain unverified | HIGH | PR #34 lists them as outstanding. This audit did not operate test accounts or initiate transactions/emails. |
| AUD-008 | Backup/restore readiness is not established | DEFERRED BY OWNER | Owner explicitly paused backup work. No GitHub backup secrets were added; secret keys remain in Vercel only. Scheduled backup trigger is removed; do not resume until owner asks. No backup or restore claim is made. |
| AUD-009 | Branch inventory was incomplete at initial takeover; all 42 non-main branches have now been compared with main | LOW — REVIEW COMPLETE | All 42 comparisons returned. Forty-one branches map to PRs; the only unlinked branch is Stage-env (0 ahead, 133 behind). No branch was deleted. |
| AUD-010 | 67 unused indexes and 23 multiple-permissive-policy findings surfaced after PM-09 | MEDIUM / OBSERVE | The 18 Nov 05:00 UTC advisor snapshot reports 67 unused indexes and 23 multiple-permissive policies. The new FK index may be unused because the database is low traffic. Do not remove indexes or combine policies without workload, query-plan and role-isolation evidence. |
| AUD-011 | Public abandoned-checkout resume accepted human-readable order references and returned customer PII | HIGH — FIXED IN SOURCE | PR #39 removes the human-reference lookup, requires a UUID, adds a dedicated shared rate limit, limits selected fields and sets private/no-store caching. UUID remains a bearer capability. |
| AUD-012 | Public tax settings endpoint could fall back to local JSON-backed settings in production | HIGH — FIXED IN SOURCE | PR #39 now returns 503 when Supabase is unavailable in production; local fallback remains development-only. |
| AUD-013 | Standalone server swallowed uncaught exceptions and unhandled rejections | MEDIUM — FIXED IN SOURCE | PR #40 logs and exits on fatal runtime errors so the process can be restarted cleanly. |
| AUD-014 | Vercel Analytics/Speed Insights drafts are stale and include duplicate Analytics work | MEDIUM — DEFERRED | PR #1 and #2 are 158 commits behind main; PR #3 duplicated PR #1 and was closed. Rebase/review only after Vercel Hobby commercial-use eligibility is resolved. |
| AUD-015 | Revoked one-time email smoke-test token remained in Vercel production environment | LOW — INERT | PR #44 work blanked the value and updated its comment. The environment-variable record remains because the connected Vercel controls expose edit but not delete; no usable token remains in the setting. |
| AUD-016 | Backup workflow could report a skipped backup when required secrets were missing | DEFERRED BY OWNER | PR #44 hardened workflow validation, but no backup or restore run has occurred. Owner explicitly paused backup work; schedule and manual triggers remain disabled and no GitHub backup secrets were added. Do not resume without a new instruction. |

### 1.4 Release recommendation

The onboarding redesign is deployed under the owner's explicit 20 Nov 2026 instruction as dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe from commit 50ce98936acedd3342934f825b9c5063250eef17. Do not make further production deployments or promotions without another explicit instruction. PM-12's database schema is applied and its new tables, columns, RLS policies, grants and service-role-only approval RPC were verified in production. The legacy 0001–0013 ledger gap remains unresolved; do not use CLI db push/up/reset or attempt history repair until separately reconciled. Before calling the onboarding journey fully verified, complete browser/mobile smoke tests, controlled client invitation/activation testing and Paystack test-mode verification. Never initiate a live charge. Backup/encryption-key recovery remains deferred under the owner's pause; do not create a backup. This release does not authorise unrelated production changes or future deployments.

---

## 2. Business context and product strategy

### 2.1 Business model

AVIO CLOUD sells and manages digital solutions. The core service categories are:

- **Website design:** public-facing websites and business websites, with a guided enquiry process.
- **Custom development:** dashboards, internal platforms, business systems and bespoke software.
- **Management:** ongoing website, dashboard and custom-system management/support.
- **Affiliate programme:** approved partners introduce leads/customers and earn commissions according to programme settings and financial rules.

The application must support both one-off design/development projects and recurring managed-service relationships without forcing every design enquiry to create a customer portal account.

### 2.2 Business decisions already recorded

These are user-approved product decisions from earlier planning and should be preserved unless the owner changes them:

| Area | Decision |
|---|---|
| Brand | AVIO CLOUD; primary website `aviocloud.space`; canonical app URL configured as `https://aviocloud.space` in Vercel, with root domain redirecting to `www`. |
| Contact | Public enquiries route to `hello@aviocloud.space`; WhatsApp is primary contact channel, number `0692410916`. |
| Account creation | Portal accounts are for ongoing Management clients. Design/custom build enquiries stay in CRM for manual follow-up and possible upsell. |
| Managed-client access | Invitation-based account activation; no public self-registration for managed clients. |
| Affiliate access | Application/approval process; only approved affiliate profiles may use the affiliate portal. |
| Email provider | Resend for transactional system emails. |
| Payment provider | Paystack InlineJS v2 embedded checkout on AVIO CLOUD, with server-side verification and signed webhook settlement. AVIO CLOUD must not collect or store card details. Manual EFT remains an operational option for certain flows. |
| Data source of truth | Supabase PostgreSQL, with RLS and server-side privileged access. |
| Hosting limits | Work within Vercel Hobby and Supabase Free constraints unless the owner explicitly approves an upgrade. |
| Release control | No Vercel production deployment until explicitly authorised. |
| Staging | The current user decision was to skip a dedicated staging branch/environment for this release preparation; compensate with strong read-only preflight, backup, controlled tests and explicit production gates. Revisit this decision if risk changes. |

### 2.3 Design and UX guardrails

Preserve the existing AVIO CLOUD product direction:

- Minimal, premium, Apple/Tesla-inspired UI; dark hero/selected dark sections balanced with lighter content areas.
- Consistent header/navigation and responsive layout; avoid large, unnecessary portal login heroes.
- Public website navigation and copy decisions already made should not be casually rewritten.
- Keep portal layouts and sidebars consistent; avoid unnecessary navigation/search/breadcrumb elements.
- Admin CRM should focus on pipeline, client records and follow-ups; avoid duplicated client lists and redundant tabs.
- Use the approved guided onboarding flows: design/custom enquiries stay in CRM without an account or checkout; managed-service onboarding uses plan selection, customer details, review and secure payment. Keep modal and dedicated checkout entry points consistent.
- Any functional repair must preserve current information architecture and established UI behaviour unless a specific defect requires change.

---

## 3. Product scope and users

### 3.1 User roles

| Role | Purpose | Main access boundary |
|---|---|---|
| Public visitor / prospect | Learn about services, browse work, submit an enquiry or affiliate application | Public marketing pages and explicitly public APIs/data only |
| Admin / operations user | Manage CRM, customers, projects, services, invoices, payments, support, settings and affiliates | Authenticated admin role; server-side role checks plus database RLS |
| Super admin | Manage privileged administration/roles and higher-risk operational actions | Explicit super-admin authorisation; least-privilege controls |
| Managed client | View their own projects, service status, invoices/payment history, documents, notifications and support | Authenticated active client linked by `auth.uid()` to a client profile |
| Affiliate applicant | Submit an application and await a decision | Public application workflow; no affiliate portal access before approval |
| Approved affiliate | View own referrals, commissions, payout history, profile and banking information | Authenticated approved affiliate linked by `auth.uid()`; bank details masked and encrypted |
| Background worker / service role | Execute trusted server-side payment, email, cron and provisioning workflows | Server-only credentials; never exposed to browser clients |

### 3.2 In scope

1. Public marketing and lead capture.
2. Admin CRM and internal operations.
3. Managed-client onboarding and client portal.
4. Affiliate application, approval, tracking, commissions and payouts.
5. Pricing/packages, invoices, VAT/tax calculation and payment ledger.
6. Paystack checkout, webhook verification, refunds/disputes and retryable fulfilment.
7. Transactional email, outbox, delivery tracking and retries through Resend.
8. Support tickets/messages and private client document storage.
9. Scheduled renewals, email processing and follow-up reminders.
10. Security, audit logging, access control, reliability, backups and release operations.

### 3.3 Out of scope unless owner approves

- Replacing the current UI or rebuilding the app from scratch.
- Switching away from Supabase, Vercel, Paystack or Resend.
- Introducing a paid service or plan without approval.
- Enabling self-service client signup for one-off design/custom-build enquiries.
- Making affiliate bank details visible in plaintext in any UI, log or export.
- Deploying code to Vercel or applying unreviewed database migrations.
- Creating a new staging environment while the owner has explicitly chosen to skip staging for this release preparation.

---

## 4. Product Requirements Document (PRD)

Status terms: **Implemented in source** means code appears in current `main`; **Production verified** means the complete live workflow has been tested against the deployed application and live provider/database. A feature may be implemented but not production verified.

### PRD-001 — Public website and lead generation

**Priority:** P0  
**Status:** PARTIAL — current source contains public pages; live conversion flows not fully smoke-tested.

**User story:** As a prospective customer, I can understand AVIO CLOUD's services, review selected work and send a relevant enquiry without creating an account.

**Requirements:**
- Public landing/home page with service discovery and primary project enquiry CTA.
- Website design, managed service, portfolio/work, contact, privacy and terms pages.
- Contact/lead APIs must validate input, normalize email, apply rate limits and persist enquiries to the authoritative CRM source.
- Service-specific modal/form paths should capture the selected service and useful customer context.
- Affiliate code capture should preserve attribution without trusting a user-submitted affiliate identity.
- Public pages must not expose admin, client or affiliate records.

**Acceptance criteria:**
- Main public routes load on desktop and mobile.
- Valid enquiry creates exactly one CRM lead; retries do not silently create duplicates.
- Invalid/oversized payloads are rejected safely; rate limits behave predictably.
- Success and failure states are clear and accessible.
- No public API uses local JSON as production persistence.

### PRD-002 — Authentication, roles and invitations

**Priority:** P0  
**Status:** Implemented in source with merged security work; live role and invite lifecycle requires final smoke tests.

**User story:** As a managed client, admin or approved affiliate, I can securely sign in to the correct portal and recover access without exposing internal identity information.

**Requirements:**
- Supabase Auth is the identity provider.
- Browser login is routed through `/api/portal/auth/login` for application rate limiting and authoritative role resolution.
- Managed-client access is invitation-based. Invitation tokens must be single-use/expiring/invalidated where appropriate and bound to the invited email/profile.
- Existing browser sessions must not hijack an invite activation flow.
- Role routing must handle admin, client, affiliate and multi-role accounts; unauthorised users receive a safe recovery path.
- Password reset uses the server route and Resend transactional outbox; update password only after valid recovery session.
- Password change requires current-password verification (merged PR #24).
- Public endpoints should not disclose whether a user/email exists or whether email confirmation is complete.
- Enforce server-side identity/role checks. Browser metadata is not an authorization source.

**Acceptance criteria:**
- Admin, client and affiliate login tests pass independently.
- Existing-session invitation activation succeeds without redirecting to the wrong portal.
- Expired, used, stale-email and suspended-client invites fail safely.
- Password recovery is idempotent and does not enumerate users.
- Logout clears browser and server-side session state.
- Leaked-password protection is enabled and verified.

### PRD-003 — Admin workspace and CRM

**Priority:** P0  
**Status:** Implemented in source; full live workflow needs operator/browser verification.

**User story:** As an operations admin, I can manage leads from initial enquiry through qualification, proposal, payment and conversion, then manage clients and follow-ups from one workspace.

**Requirements:**
- CRM lead pipeline with canonical stages: New Lead, Contacted, Qualified, Proposal Sent, Awaiting Decision, Awaiting Payment, Won, Lost.
- Lead details, client conversion, stage-history/audit trail and lead activity.
- Client list and client detail with linked services, projects, invoices, payments, documents and support context.
- Follow-up creation, due dates, completion, reminders and automation.
- Pricing/packages and service management.
- Billing/payment admin with invoice creation, EFT recording and receipts where applicable.
- Support desk with canonical status values, role-specific messages and administrative status controls.
- Affiliate management and payout approval.
- Settings for supported configurable business values. Hosted Paystack credentials are environment-managed and read-only in hosted deployments.

**Acceptance criteria:**
- Admin-only operations return denied for non-admin users at server and database layers.
- CRM transitions are atomic and recorded in history.
- Client conversion cannot create duplicate client identities.
- Follow-up automation creates one intended reminder, not duplicates.
- Financial changes are auditable and never silently claim payment success without settlement evidence.

### PRD-004 — Managed-client portal

**Priority:** P0  
**Status:** Implemented in source; post-merge live verification outstanding.

**User story:** As an active managed client, I can see the state of my work and service, review deliverables, access approved documents, check billing and ask for help.

**Requirements:**
- Overview/dashboard for the authenticated client.
- Project pipeline and related deliverables.
- Client approval/revision feedback on supported deliverables.
- Website and management-service information.
- Service requests should prefill a support request and remain in the client portal; a request must not silently activate a service.
- Billing: invoices, payment history and receipts from Supabase ledger.
- Private document download through short-lived signed URLs; only visible documents belonging to the client may be downloaded.
- Profile and notification preference updates.
- Support ticket creation, message thread, canonical statuses and loading/error states.

**Acceptance criteria:**
- Client A cannot read/update client B's profile, project, invoice, payment, support ticket or document metadata/object.
- Non-visible documents cannot be downloaded via guessed object paths.
- Deliverable feedback changes only permitted fields/statuses.
- Support message ownership and sender role are canonical.
- Billing history agrees with the ledger; no synthetic receipts or client-side settlement.

### PRD-005 — Affiliate programme

**Priority:** P1 (financial controls are P0 before activation/payout)  
**Status:** Main has production-source-of-truth work; controlled lifecycle testing outstanding.

**User story:** An interested partner can apply; after approval, they can track referrals and commissions, manage masked banking details and view payouts.

**Requirements:**
- Public affiliate application and referral/click tracking persist through Supabase.
- Application must be reviewed/approved by admin before portal access.
- Archived/suspended affiliates cannot access portal, refer leads or receive payouts.
- Attribute eligible lead/client/email to an affiliate using the configured attribution window and uniqueness constraints.
- Commission calculations use the configured programme settings and financial base; commission reversals/clawbacks must be auditable and mathematically correct.
- Bank account details encrypted using AES-256-GCM with stable dedicated `ENCRYPTION_SECRET`; UI displays masked values only.
- Admin can manage affiliate status, notes, banking review, payout records and export workflows.
- EFT payout requires an explicit admin action and idempotent DB transaction.

**Known programme decision from earlier product planning:** 30-day lock-on-inquiry attribution and 20% net commission (gross divided by 1.15 excluding VAT) were discussed as intended rules. **Current live configured values must be read from `affiliate_settings` before relying on these values**; do not hardcode them from conversation memory.

**Acceptance criteria:**
- Only approved affiliates can access affiliate portal.
- Duplicate attribution is rejected by DB uniqueness rules.
- Affiliate can see only own referrals, commissions, payouts and profile.
- Bank details are never returned unmasked to public/browser routes.
- Reversal and unpaid commission logic cannot double-subtract.
- A payout cannot exceed eligible approved commissions or be applied twice.
- Encryption secret recovery is proven from a secure backup process.

### PRD-006 — Billing, invoices, tax and payment ledger

**Priority:** P0  
**Status:** Financial integrity work merged; provider lifecycle and live reconciliation still require validation.

**User story:** Admin can issue accurate invoices and record payments; customers can pay securely; the system records one authoritative settlement and fulfils only when required financial conditions are met.

**Requirements:**
- Service packages and prices are stored in Supabase.
- Invoice calculations store durable subtotal, VAT/tax, total, due date and relevant tax snapshot values.
- VAT activation depends on configured registration and effective date; current effective policy must be determined by the canonical tax service.
- Invoice corrections must create replacement/superseding relationships rather than overwrite historical financial evidence.
- Payment ledger stores provider, amount, currency, references, status and idempotency keys.
- Paystack hosted checkout amount/currency/owner are derived server-side from the invoice/order, not trusted from browser input.
- Signed webhook and server-side verification are authoritative. Client redirect is not proof of payment.
- Duplicate callbacks/webhook replays must not duplicate payments or fulfilment.
- Direct onboarding fulfillment is atomic and retryable; managed service is activated only after full invoice settlement.
- Refunds/disputes and affiliate commission reversals must be reflected without mutating immutable financial facts incorrectly.
- Manual EFT is recorded by an authorised admin and audited.

**Acceptance criteria:**
- Amount, currency, invoice ownership and payment status validated server-side.
- Each provider event is idempotent.
- No partial direct-order provisioning if a transaction fails.
- Unpaid/partially paid orders remain pending and do not appear active.
- Invoice total, VAT allocation, payment allocation, refund/reversal and affiliate commission sums reconcile.
- Test-mode transaction, webhook replay, failure and refund/dispute paths pass before production activation.

### PRD-007 — Transactional email and notification events

**Priority:** P0  
**Status:** Resend domain and webhook are verified; some messages successfully delivered; complete lifecycle not verified.

**User story:** The system reliably sends invitations, password recovery, payment messages and operational notices, and records provider delivery outcomes.

**Requirements:**
- Resend sends only from the verified AVIO CLOUD sending domain.
- Server places transactional messages in `email_outbox`; workers retry eligible failures and do not send duplicates.
- Signed Resend webhook validates event authenticity and deduplicates by provider event ID.
- Track delivered, bounced, complained and delayed events.
- Email templates must be branded, responsive, escaped and avoid exposing secrets or excessive PII.
- Never put Resend API keys in browser code or DB content tables.

**Acceptance criteria:**
- Invitation and recovery mail successfully delivered and links resolve to the intended canonical domain.
- Signed webhook events update delivery state exactly once.
- Invalid signature is rejected.
- Retry behaviour is bounded and observable.
- Bounce/complaint suppressions are respected and logged safely.

### PRD-008 — Support and document storage

**Priority:** P1  
**Status:** Main includes support workflow and private metadata schema; live portal test and object-level security review remain.

**Requirements:**
- Canonical support status and message-role vocabulary.
- Support ticket belongs to one client; messages belong to a ticket; only ticket participants and admins can access.
- `contracts-and-documents` and `ticket-attachments` must remain private.
- `branding-assets` is public by current bucket configuration and must contain public assets only.
- `client_documents` metadata must be linked to the correct client and storage object.
- Signed download links are short-lived and only issued after ownership/visibility validation.

**Acceptance criteria:**
- Public user cannot read private bucket objects.
- Client cannot guess another client's object key and retrieve content.
- Document metadata and object ownership stay consistent.
- Ticket creation and opening message are atomic or compensated safely.

### PRD-009 — Scheduled automation and operational reliability

**Priority:** P1  
**Status:** Cron routes and schedules exist in `vercel.json`; actual Vercel cron execution and backup workflow still need evidence.

**Requirements:**
- Monthly management renewals processed by one authoritative Supabase-backed worker.
- Transactional email outbox worker runs daily and can retry pending paid-order fulfillment where specified.
- CRM follow-up reminders run daily.
- Cron endpoints require `CRON_SECRET`; invalid requests fail closed.
- Repeated runs are idempotent.
- Encrypted database backup runs on GitHub Actions only when credentials and age recipient are configured; missing configuration must be surfaced clearly rather than treated as a successful backup.

**Acceptance criteria:**
- Schedules and timezone understood; each job has last-run/error visibility.
- Retry/re-run produces no duplicate renewal, email or order fulfillment.
- Backup artifact is encrypted, checksum-verified and restorable in a controlled environment.
- Restore procedure and retention are documented.

### PRD-010 — Security, privacy and auditability

**Priority:** P0  
**Status:** Controls exist but live advisor findings require remediation/review.

**Requirements:**
- RLS enabled for exposed-schema tables and policies reflect explicit role/ownership boundaries.
- `service_role` and provider secrets are server-only.
- Public views/RPCs have explicit least-privilege exposure.
- Avoid unnecessary `SECURITY DEFINER`; where required, set a safe search path, restrict EXECUTE, verify `auth.uid()` and document why definer rights are necessary.
- Password flows are rate-limited and resist enumeration.
- Sensitive data is encrypted/masked and excluded from logs.
- Security headers are applied.
- Financial and administrative state changes are auditable.
- Enable Supabase leaked-password protection.

**Acceptance criteria:**
- Security advisor high/error findings are fixed or formally documented as intentional with explicit exposure rationale and tests.
- Negative access tests prove cross-client/affiliate data isolation.
- Secret scan and bundle checks show no server secrets in browser artifacts.
- Admin/super-admin operations are role-gated and audited.

---

## 5. Application architecture — current source baseline

### 5.1 Technology stack

| Layer | Current source / provider |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Icons / motion | lucide-react, Motion |
| API runtime | Express 4 exposed through Vercel serverless entry point |
| Database | Supabase PostgreSQL 17.11 |
| Identity | Supabase Auth |
| Authorization | Supabase RLS + server-side portal-role checks |
| Object storage | Supabase Storage |
| Payment gateway | Paystack hosted checkout, provider verification and signed webhooks |
| Transactional email | Resend, DB outbox and signed webhook events |
| Hosting / scheduler | Vercel Hobby project and Vercel Cron |
| CI | GitHub Actions; Bun 1.4.4 install/test/build workflow |
| Backups | GitHub Actions workflow using Supabase CLI + age encryption (configuration/run status not verified) |

### 5.2 Runtime entry points

- `src/main.tsx` / `src/App.tsx`: browser application bootstrap and routing.
- `api/index.ts`: Vercel serverless entry; exports `createExpressApp()`.
- `api/contact.ts`: API contact entry (must be checked against central API routing to avoid duplicate/legacy handlers).
- `server/app.ts`: Express application and API route composition.
- `server.ts`: local development server that starts Express and Vite middleware; not the Vercel serverless entry.
- `server/supabase.ts`: server Supabase clients and configuration checks.
- `src/lib/supabase.ts`: browser-safe Supabase client using Vite-prefixed URL and public anon/publishable key.

### 5.3 Main source modules

| Folder / file | Responsibility |
|---|---|
| `src/pages/` | Public pages, login, recovery, activation, policy and terms pages |
| `src/components/` | Shared navigation, footer, modals, pipeline, visual components, theme and password input |
| `src/admin/` | Admin CRM, overview, clients, leads, follow-ups, projects, support, billing, service pricing, affiliates and settings |
| `src/portal/` | Managed client portal and views for overview, projects, services, billing, settings, support and website management |
| `src/affiliate/` | Affiliate login, layout and overview/referrals/commissions/payouts/banking views |
| `src/context/PortalAuthContext.tsx` | Client auth/session/profile and portal login/recovery flow |
| `src/context/ThemeContext.tsx` | Theme preference |
| `server/app.ts` | API composition, public onboarding/payments, integrations and routes |
| `server/portalRoutes.ts` | Portal auth and portal APIs |
| `server/supabasePortalService.ts` | Supabase-backed workflows, financial and CRM data operations |
| `server/emailService.ts` | Resend transactional outbox, webhook lifecycle and worker |
| `server/paystackRoutes.ts` / `paystackPaymentGateway.ts` | Paystack integration and callback/webhook handling |
| `server/rateLimiter.ts` | Application rate limiting; production shared storage uses Supabase-backed hashed counters |
| `server/followupsService.ts` | CRM reminder automation |
| `server/crmAdapter.ts` | Mapping between canonical database lead rows and application objects |
| `server/db.ts` / `server/data/portal-db.json` | Local/development compatibility; must not be production source of truth |
| `shared/financialMath.ts` | Shared financial arithmetic helpers |
| `supabase/migrations/` | Canonical local migration directory for application schema (history currently needs reconciliation) |
| `supabase/production-rollout/` | Additional production rollout SQL files and read-only preflight/verification packages |

### 5.4 Frontend routes observed in `src/App.tsx`

| Route | Destination |
|---|---|
| `/` | Home |
| `/website-design`, `/design` | Website design services |
| `/managed-hosting` | Management services |
| `/work` | Portfolio |
| `/contact`, `/start-project` | Contact/enquiry |
| `/affiliates`, `/affiliate` | Affiliate programme information/application |
| `/login` | Portal login |
| `/affiliate/login` | Affiliate login |
| `/select-portal` | Multi-role portal selector |
| `/access-denied` | Access denied/recovery |
| `/affiliate-activate` | Affiliate activation |
| `/reset-password` | Password reset |
| `/pending-activation` | Pending activation |
| `/privacy-policy` | Privacy policy |
| `/terms` | Terms |
| `/admin/*` | Admin workspace |
| `/portal/*` | Managed-client portal |
| `/affiliate/*` | Affiliate portal (except dedicated login route) |

### 5.5 High-level data flow

```text
Public visitor
  -> React public site
  -> Vercel API / Express
  -> validation + rate limits
  -> Supabase CRM / affiliate / checkout records

Admin / Client / Affiliate browser
  -> Supabase Auth session (login mediated by AVIO API)
  -> browser-safe Supabase public key for permitted RLS access
  -> AVIO server API for privileged operations
  -> Supabase PostgreSQL / Storage

Paystack
  -> hosted checkout
  -> signed webhook + server-side verification
  -> idempotent Postgres settlement
  -> atomic/retryable direct-order fulfilment
  -> email outbox / portal notifications

AVIO server worker / Vercel Cron
  -> renewals / email outbox / follow-up reminders
  -> Supabase authoritative records
  -> Resend delivery events back to webhook
```

---

## 6. Database and storage baseline

### 6.1 Live project identity

- Project: **Avio Cloud**
- Project ref: `pplamrgldcnslslmhdoo`
- Region: `eu-north-1`
- Status reported by Supabase: `ACTIVE_HEALTHY`
- PostgreSQL version: `17.11.0.003`
- All 36 observed `public` tables had RLS enabled at the time of inspection.

### 6.2 Live table inventory and row counts

Point-in-time counts returned by Supabase on 18 Nov 2026. Counts are operational context only and can change; they are not a target data volume.

| Domain | Tables (reported row counts) |
|---|---|
| Identity / access | `admin_users` (1), `client_profiles` (2), `client_invitations` (1), `portal_invitations` (2) |
| CRM | `management_leads` (1), `crm_stage_history` (7), `crm_followups` (3) |
| Catalog / services | `service_packages` (4), `management_services` (0), `service_agreements` (0) |
| Projects | `projects` (0), `project_deliverables` (0) |
| Direct onboarding / billing | `direct_orders` (4), `invoices` (4), `invoice_items` (4), `payments` (0), `checkout_sessions` (4), `webhook_events` (0) |
| Support | `support_tickets` (0), `ticket_messages` (0) |
| Affiliates | `affiliates` (0), `affiliate_applications` (0), `affiliate_clicks` (0), `affiliate_referrals` (0), `affiliate_payouts` (0), `affiliate_commissions` (0), `affiliate_settings` (1), `affiliate_commission_reversals` (0) |
| Notifications / governance | `notifications` (1), `audit_logs` (26), `company_settings` (1) |
| Email | `email_outbox` (3), `email_delivery_events` (5) |
| Documents / rate limiting | `client_documents` (0), `api_rate_limits` (0) |

**Interpretation:** the schema is populated enough for administrative configuration and test records, but many customer-facing workflows have no live records yet. This does not prove that those modules are broken; it means the live business lifecycle has not been demonstrated by existing data counts.

### 6.3 Migration ledger — observed live history

The live Supabase migration list returned these 12 records:

| Live version | Name |
|---|---|
| `20261116232736` | `0014_email_outbox` |
| `20261116234004` | `0015_email_delivery_tracking` |
| `20261117005848` | `0016_harden_is_active_client_search_path` |
| `20261117010353` | `0017_optimize_auth_rls_initplans` |
| `20261117010400` | `0018_index_foreign_key_columns` |
| `20261117011143` | `0019_remove_unneeded_security_definer` |
| `20261117054715` | `retryable_direct_order_fulfillment` |
| `20261117230754` | `0020_client_document_storage` |
| `20261117234022` | `0021_affiliate_referral_uniqueness` |
| `20261117234029` | `0022_affiliate_archive_state` |
| `20261118000630` | `0023_client_support_profile_fields` |
| `20261118001014` | `0024_shared_api_rate_limits` |

**BLOCKER — migration history reconciliation:** repository `supabase/migrations/` contains 0001–0013 and timestamp-named 0020–0024 files, while SQL for 0014–0019 is in `supabase/production-rollout/`. The live ledger lists 0014–0019 as applied but does not show 0001–0013. This may reflect historical manual application or a baseline/ledger convention, but it is not safe to infer. Before any future `supabase db push`, `db pull`, migration repair or manual SQL, build a version-to-file-to-live-object matrix and verify each migration's exact content and checksum/effect. Do not rename or replay migrations until the map is complete.

### 6.4 RLS and grants — observed design

- All 36 public tables inspected had RLS enabled.
- `anon` had no direct SELECT or INSERT privileges on private application tables in the tested grant snapshot; active public package SELECT was the intentional exception.
- `authenticated` access to customer/affiliate/admin tables is mediated by RLS policies.
- `email_outbox`, `email_delivery_events`, `api_rate_limits`, `portal_invitations` and `service_agreements` showed no direct `anon`/`authenticated` table access in the grant check; service role access exists. The outbox and delivery-events tables had FORCE RLS enabled. The absence of policies on these five tables is likely an intentional server-only design, not automatically a vulnerability.
- `support_tickets` and `ticket_messages` grant authenticated insert/select access under RLS policies for client/admin workflows.
- Policies include admin full access and owner-specific read/update rules for clients and affiliates. Cross-role and cross-tenant negative tests are still required.

### 6.5 Supabase advisor findings

**Security advisor:**

| Finding | Count | Current interpretation / action |
|---|---:|---|
| RLS enabled, no policies | 5 | Server-only tables were verified to lack anon/authenticated grants. Document as intentional and add tests/permissions assertion. |
| SECURITY DEFINER views | 2 | High priority. Public settings views are selectable by anon/authenticated and currently lack `security_invoker=true`. Determine supported Postgres 17 design and preserve only intended public fields. |
| Anon can execute SECURITY DEFINER function | 1 | `get_effective_tax_policy(date)` is executable by anon/authenticated; review exact data exposure and switch to a minimal public projection or restricted RPC where appropriate. |
| Authenticated can execute SECURITY DEFINER functions | 5 | `commission_payment_is_settled`, `get_current_affiliate_id`, `get_current_client_id`, `get_effective_tax_policy`, `is_admin`. Some support RLS role resolution and may be intentional; validate body, grants and negative cases. |
| Leaked-password protection disabled | 1 | Enable Supabase Auth protection and test sign-up/password-reset/change behaviours. |

**Performance advisor:**

| Finding | Count | Action |
|---|---:|---|
| Unindexed foreign key | 1 | Add/review index for `client_documents_uploaded_by_fkey` after checking existing query/index plan. |
| Unused indexes | 66 | Observe after real traffic. Do not remove indexes based on a quiet/new database snapshot. |
| Multiple permissive policies | 23 | Review for unnecessary overlap/performance; preserve combined access semantics and regression test before consolidation. |

Health advisor returned no lints in the snapshot.

### 6.6 Public view and SECURITY DEFINER details

The live database introspection observed:

- `public.public_affiliate_settings` exposes only `programme_enabled`, `commission_rate`, and `cookie_duration_days` from the affiliate settings row. It is selectable by anon/authenticated and has no `security_invoker=true` view option.
- `public.public_tax_settings` exposes company name, support email/phone, currency, VAT active flag/rate, effective date and conditionally the VAT registration number. It is selectable by anon/authenticated and has no `security_invoker=true` option.
- `public.affiliate_balance_summary` has `security_invoker=true` and is not anon-selectable.
- `public.get_effective_tax_policy(date)` is a STABLE SECURITY DEFINER function owned by `postgres`, with pinned search path, and anon/authenticated execute rights. Its body returns VAT policy and, when active, VAT registration number.
- `is_admin`, `get_current_client_id`, `get_current_affiliate_id` are SECURITY DEFINER helpers called by RLS policies. Their current function bodies resolve identity by `auth.uid()` and role/status. They need explicit grants/test coverage because they are privilege boundaries.
- `commission_payment_is_settled` checks payment success and caller eligibility before returning a boolean.

Do not simply drop these objects. The correct fix must preserve any required public tax/company/affiliate settings and RLS helper functionality while making the exposure model explicit and least-privileged.

### 6.7 Storage buckets

| Bucket | Public? | Intended use / control |
|---|---|---|
| `branding-assets` | Yes | Public brand assets only. No private/customer documents. |
| `contracts-and-documents` | No | Private client contracts/documents. Existing bucket must be reused, not duplicated. |
| `ticket-attachments` | No | Private support ticket attachments. |

`client_documents` metadata table exists and RLS is enabled. Live metadata row count was 0. Verify object-level policies, signed URL ownership and visibility flags using controlled test files.

---

## 7. Integrations and deployment baseline

### 7.1 Vercel

- Project name: `aviocloud`.
- Plan: Hobby.
- Linked GitHub repository: `netignitespace-design/AVIOCLOUD`.
- Framework: Vite.
- Configured Node version: 24.x.
- Verified project domains: `aviocloud.space`, `www.aviocloud.space`, `aviocloud.vercel.app`.
- `aviocloud.space` redirects to `www.aviocloud.space` with HTTP 308.
- SSO protection is enabled for non-custom domains in project metadata; custom domains are excluded from that SSO mode.

**Deployment state:**
- GitHub current main HEAD: `aee6b5ed60051ddcd06f80671eed59d0062f7c3f` (merge of PR #34, 18 Nov 2026).
- Latest READY production deployment found in the query: commit `814c98ef4e2aac07d60555de057e3c20695ecd88` on `main` (17 Nov 2026).
- Recent deployment attempts on newer release/main work were cancelled; the most recent deployment record was cancelled.
- Therefore current production deployment is behind current GitHub main. New code in PRs #33 and #34 is not considered live until a new READY production deployment and post-deploy smoke evidence exist.
- Several preview builds were READY and some preview attempts returned ERROR; the live production deployment and preview deployments must not be conflated.

**Deployment rule:** do not trigger or promote a Vercel deployment during audit/documentation work. Release requires explicit owner authorisation after gates below.

### 7.2 Vercel production environment variable inventory

Only key names and targets were inspected; values were not decrypted or read.

| Key | Observed? | Notes |
|---|---|---|
| `SUPABASE_URL` | Yes | Production target |
| `SUPABASE_ANON_KEY` | Yes | Production target |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Production target; server-only |
| `VITE_SUPABASE_URL` | Yes | Production target; public config |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Production target; public config |
| `ENCRYPTION_SECRET` | Yes | Production target; comment says stable AES-256-GCM bank-data key and backed up in Supabase Vault. Actual vault backup/recovery was not inspected. |
| `RESEND_API_KEY` | Yes | Production target; sending-only key described in comment |
| `RESEND_WEBHOOK_SECRET` | Yes | Production target |
| `APP_URL` | Yes | `https://aviocloud.space` |
| `CRON_SECRET` | Yes | Production target |
| `PAYSTACK_PUBLIC_KEY` | Yes | Production target |
| `PAYSTACK_SECRET_KEY` | Yes | Production target |
| `PAYSTACK_WEBHOOK_SECRET` | Not seen | Confirm if application expects another alias or a Vercel env entry is missing. |
| `PAYSTACK_ENV` | Not seen | Confirm how gateway test/live mode is selected. |
| `EMAIL_SMOKE_TEST_TOKEN` | Yes | Stale entry remains; comment says revoked after smoke test and pending deletion. Confirm no route uses it, then remove safely. |

Some other variables appear in `.env.example` but were not in the visible Vercel production inventory: `CONTACT_EMAIL`, `PUBLIC_URL`, `GATEWAY_WEBHOOK_SECRET`, `SCHEDULE_SECRET`, `REDIS_URL` and rate-limit tuning variables. Their necessity depends on actual code paths and environment fallback logic. Audit before release; do not create empty/duplicate keys without knowing the application contract.

### 7.3 Resend

- Domain `aviocloud.space`: VERIFIED; sending enabled; receiving disabled; region `eu-west-1`.
- Open tracking and click tracking disabled.
- Enabled webhook endpoint: `https://www.aviocloud.space/api/webhooks/resend`.
- Subscribed events: `email.delivered`, `email.bounced`, `email.complained`, `email.delivery_delayed`.
- Key inventory includes a purpose-named AVIO CLOUD production sending key and older/other account keys. No key values were read.
- Five recent sent transactional emails were listed; all had provider status `delivered`. The sample included test smoke messages, one client invitation and one password-reset email. This supports basic delivery capability but not a complete bounce/retry/complaint test.

### 7.4 Paystack

- Source code and README establish Paystack hosted checkout, server-side verification, signed webhook, idempotent settlement and retryable fulfilment as intended architecture.
- Production env inventory contains `PAYSTACK_PUBLIC_KEY` and `PAYSTACK_SECRET_KEY` key names.
- The expected webhook/mode key names were not visible in the inspected env list. Confirm exact names and configuration without reading secret values.
- No test-mode payment/refund/dispute lifecycle was executed during audit.
- No real payment should be initiated as part of development verification.

### 7.5 Cloudflare / edge rules

Some PR documentation refers to a Cloudflare edge rate-limit rule complementing application-level portal rate limits. **Current Cloudflare zone/rule configuration was not inspected in this audit.** Treat the presence, coverage and effect of edge rules as UNKNOWN until verified.

---

## 8. Source control, branches and draft-work disposition

### 8.1 Current GitHub baseline

- Private repository, default branch `main`.
- Application code baseline before documentation-only PR #41: `fe612be30d683cbf50ff1d1591cdf09e2f5471df`.
- Repository HEAD at PM-06 audit: `a81f52d2f33234e2eb01db486948abf6b5fcd7b6` (docs-only update).
- At PM-06 recheck, PR #1 and #2 remained open drafts; PR #3 was closed after confirming it duplicated PR #1. PRs #39, #40 and #41 were merged; no other open PRs were returned at that snapshot.
- At PM-07 recheck, all 42 non-main branches were compared with main. PR #1/#2 remain open; #3, #30 and #31 are closed unmerged; all other PR-linked branches correspond to merged PRs. Stage-env is the only branch without a PR.

### 8.2 Relevant merged PRs

| PR | Topic | State | Project note |
|---:|---|---|---|
| #42 | Project Master v1.8 and draft PR disposition refresh | Merged 18 Nov | Records duplicate Analytics PR closure and the remaining open draft candidates. Documentation only. |
| #41 | Project Master v1.7 and agent handoff refresh | Merged 18 Nov | Corrected the project version/header and recorded PM-05 fixes and provider state. Documentation only. |
| #44 | Recovery workflow, Paystack key guard and isolated SQL checks | Merged 18 Nov | Exact-head CI passed. Backup job skipped on PR by design; manual/scheduled recovery run still pending required secrets. |
| #40 | Terminate standalone server after uncaught runtime failures | Merged 18 Nov | Fatal errors are logged and the process exits rather than continuing in a potentially inconsistent state; CI passed. |
| #39 | Harden public checkout resume and production tax fallback | Merged 18 Nov | UUID-only order resume, dedicated rate limit, bounded fields, no-store response and fail-closed production tax settings; CI passed. |
| #38 | Live Supabase security/performance and provider audit documentation | Merged 18 Nov | Records PM-04 read-only advisor, grants and environment findings. |
| #37 | Embedded AVIO CLOUD-branded Paystack checkout | Merged 18 Nov | Checkout remains on-site with Paystack-controlled card entry; browser and test-mode payment verification remain outstanding. |
| #34 | Production readiness: client portal, support, affiliate and security hardening | Merged 18 Nov | Current main includes the consolidated set; contains fixes and release gates. |
| #33 | Affiliate portal production source-of-truth and financial integrity | Merged 18 Nov | Source-of-truth, encrypted bank fields, archive state, attribution uniqueness and commission arithmetic work. |
| #32 | Client portal support workflow and in-portal service requests | Merged 17 Nov | Support, service requests, payment history and earlier document storage branch work. |
| #29 | Invitation activation with existing portal session | Merged | Corrects invite activation routing and information exposure. |
| #28 | Atomic/retryable direct-order fulfilment | Merged | DB transaction and retry semantics; migration reported applied. |
| #26 | Password recovery/invitation endpoint hardening | Merged | Rate limits, bounded inputs and generic responses. |
| #25 | Protected portal login | Merged | Login routed via server rate-limited endpoint. |
| #24 | Current password required for password changes | Merged | Adds current-password validation. |
| #23 | Portal rate limits and password-recovery idempotency | Merged | Security hardening. |
| #22 | Paystack webhooks and transactional email routing | Merged | Provider integration hardening. |
| #21 | Restrict invitations for suspended/archived clients | Merged | Prevents ineligible access. |
| #20 | Real browser session after invitation activation | Merged | Correct browser session establishment. |
| #19 | Affiliate auth integration tests in CI | Merged | CI coverage improvement. |
| #18 | Invalidate stale client invitations after email changes | Merged | Invitation email binding. |
| #17 | Remove unnecessary SECURITY DEFINER helpers | Merged | Some helpers adjusted; current advisors still show remaining definer functions/views. |
| #16 | Active legacy client onboarding | Merged | Supports active clients missing Auth link. |
| #15 | RLS init-plan optimisation and FK indexes | Merged | Performance changes. |
| #14 | CRM follow-ups and renewal source isolation | Merged | Scheduled reminder work. |
| #13 | Renewal source of truth and database search path | Merged | Production hardening. |
| #12 | Resend delivery lifecycle tests | Merged | Test coverage. |
| #11 | Direct-order payment confirmation emails | Merged | Email on settlement. |
| #10 | Fail closed for affiliate approval without Supabase | Merged | Security fallback handling. |
| #9 | Client invitations with transactional outbox | Merged | Invitation/email consistency. |
| #8 | Remove temporary email smoke endpoint | Merged | Removes temporary route; stale Vercel env entry still exists. |

### 8.3 Draft PRs and old work

- PR #30 “Auth UI privacy and portal performance improvements”: **closed, unmerged, draft**, described as superseded by #32 and #34.
- PR #31 “Client portal functional audit and repairs”: **closed, unmerged, draft**, described as superseded by #34. Its alternate duplicate document-storage design was intentionally excluded because production already had the private `contracts-and-documents` bucket and `client_documents` schema.
- PR #1 “Install Vercel Web Analytics”: **open, draft**, one commit ahead and 158 commits behind main at PM-06 audit. It adds @vercel/analytics, changes src/App.tsx, and adds a 3,954-line package-lock.json while the current project uses Bun's bun.lock. Do not merge as-is; rebase and review the lockfile/package choice first.
- PR #2 “Install Vercel Speed Insights”: **open, draft**, one commit ahead and 158 commits behind main. It adds @vercel/speed-insights and changes src/main.tsx and bun.lock. It is separate from Analytics but still needs rebase and current-main review.
- PR #3 “Install Vercel Web Analytics”: **closed, unmerged, draft** after its diff was confirmed to duplicate PR #1. The branch remains in GitHub; it was not deleted.
- PR #1 and #2 are not approved for merge. Revisit only after the Vercel Hobby commercial-use eligibility issue is resolved and the branches are rebased/retested. No analytics or Speed Insights integration has been merged or activated by this work.
- PR #30/#31 are closed, not active release candidates. Do not merge either branch wholesale.

### 8.4 Complete branch comparison and disposition (PM-07, 18 Nov 2026)

All 42 non-main branches returned by GitHub were compared against main. The branch/PR mapping is complete; no branch was deleted.

- **Stage-env:** 0 commits ahead and 133 behind main; no unique changes. The owner previously deferred staging. Keep the branch for reference until a staging plan is approved; do not merge or delete it now.
- **Open draft candidates:** PR #1 (Analytics) and PR #2 (Speed Insights), each 1 commit ahead and 158 commits behind at the PM-06 comparison. See §8.3; neither is safe to merge without rebase and plan review.
- **Closed unmerged:** PR #3 (duplicate of #1), #30 and #31 (superseded by later consolidated work). Do not merge these branches wholesale.
- **Merged PR branches:** all remaining PR-linked branches map to merged PRs. Because the repository uses squash merges, their original branch commits can still appear as “ahead” in a graph comparison even though their code is already in main. Use the PR merged state and diff, not ahead/behind counts alone, to decide whether changes are missing.
- **No-PR orphan branches:** none besides Stage-env were returned. Branches associated with merged/closed PRs were retained; no automatic cleanup was performed.

This completes the branch comparison that was incomplete in PM-01. Future branch review is needed only when a new branch/PR appears or the state changes.

---

## 9. Build, CI and quality assurance baseline

### 9.1 Current scripts

`package.json` defines:

- `npm run dev` — `tsx server.ts`
- `npm run build` — `tsc --noEmit && vite build`
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — alias of TypeScript validation; not a true ESLint pass
- `npm test` — sequence of TypeScript regression scripts covering financial integrity, direct-order fulfillment, package pricing, checkout, payment security, CRM, monthly billing, portal auth, rate limits, password recovery, affiliate login/activation/management, admin security, Resend lifecycle, cron schedule, client invitation and support workflow, shared rate limits.

### 9.2 GitHub Actions CI

- Workflow: `.github/workflows/ci.yml`.
- Triggers: pull requests to `main` and manual `workflow_dispatch`.
- Uses Bun 1.4.4 and frozen `bun.lock` install.
- Runs TypeScript validation, regression tests and production build.
- The Actions API query used in the PM-01 audit returned no workflow runs for `main`; it did not prove the CI is disabled.
- PR #39 exact head `90b69950bbf7fd77f07e43a14df36274ef0b0cb4` and PR #40 exact head `ca890345eca84e28f8ba5866a5e7727ef995bfcd` both passed TypeScript validation, regression tests and production build. PR #41/#42 were documentation-only updates and did not require application CI.
- The latest application-code commit remains `fe612be30d683cbf50ff1d1591cdf09e2f5471df`; docs-only commits advanced main to the PM-07 repository head. No CI run was created by the documentation-only merges.

### 9.3 Test coverage limitations

- Test scripts exist in source and PR history references successful runs.
- This read-only project audit did not clone the repository or execute the test suite/build.
- No authenticated browser smoke test was run.
- No live Paystack transaction/refund/dispute test was run.
- No affiliate end-to-end application/approval/commission/EFT test was run.
- Resend delivered sample emails, but failure/retry/bounce/complaint lifecycle not fully tested.
- Document object-level authorization and support ticket cross-client isolation not live browser-tested.

**Next verification rule:** after code changes, run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test`, and `bun run build` in a checked-out workspace or CI. Do not state they passed unless a run result for the exact tested SHA is available.

---

## 10. Risk register and remediation requirements

### P0 — Must resolve before production release

| ID | Risk / question | Required work | Exit evidence |
|---|---|---|---|
| R-001 | Production deployment lags current main | Confirm last READY production deployment and plan one controlled deployment only after explicit authorisation | Vercel production READY deployment SHA equals approved release SHA; smoke test report |
| R-002 | Legacy migration history 0001–0013 is missing from the remote ledger | Deferred by owner. Do not run history repair, `db push`, `migration up`, reset or direct history-table writes until explicitly re-authorised. Preserve the existing evidence and do not replay legacy SQL. | Owner re-authorises the history-only repair; local and remote migration lists are reviewed and aligned without SQL execution |
| R-003 | Public SECURITY DEFINER views/RPCs may bypass intended RLS | RESOLVED for the two settings views and `get_effective_tax_policy(date)` by PM-08; re-open only if new exposed definer views/RPCs appear. | PM-08 post-checks and current advisor snapshot |
| R-004 | Authenticated SECURITY DEFINER role helpers are privileged | READ-ONLY REVIEW COMPLETE; retain the four helpers because RLS needs their narrowly scoped identity checks. Do not blanket-revoke. Continue cross-role and cross-client integration tests under R-009/R-010. | Current function definitions, pinned search paths, `anon=false`, `authenticated=true`, plus existing role tests; cross-user integration still pending |
| R-005 | Leaked-password protection disabled | Accepted Free-plan limitation under current owner direction. Do not upgrade or substitute a paid/custom service. Maintain other password and login controls; revisit only with explicit owner approval. | Owner changes plan decision and enables native protection, or formally accepts the current limit at launch |
| R-006 | Payment secret/mode naming uncertain | Match `PAYSTACK_*` environment names to source implementation; confirm signature verification, test/live mode, callback URL | Redacted env-key checklist; test-mode payment/webhook evidence |
| R-007 | Financial workflows lack full live lifecycle evidence | Test checkout, payment settlement, duplicate webhook, partial pay, failure, refund/dispute, commission reversal and fulfilment in test mode | Reconciliation report with zero unexplained variance |
| R-008 | Backup/restore and bank encryption recovery unverified | DEFERRED BY OWNER. Do not configure secrets, enable triggers, create backups or run restores until the owner asks. Keep the accepted recovery risk visible. | Owner re-authorises a separately scoped recovery exercise |

### P1 — Must resolve before or immediately after controlled launch

| ID | Risk / question | Required work | Exit evidence |
|---|---|---|---|
| R-009 | Client/affiliate operational journeys mostly have no live records | Use controlled test accounts and validate end-to-end role flows | Signed smoke test matrix |
| R-010 | Private document and ticket storage not exercised | Test object policies, signed URLs, visibility, client ownership and ticket attachments | Cross-client/private-object negative tests |
| R-011 | Resend failure lifecycle incomplete | Simulate signed delivered, delayed, bounced, complained, duplicate and invalid-signature events | Event idempotency/retry report |
| R-012 | Scheduled workers may be unobserved | Inspect Vercel Cron history and each worker's failure/duplicate behaviour | Recent successful cron runs; safe rerun evidence |
| R-013 | Cloudflare edge controls unknown | Inspect zone and rate-limit/WAF rules and compare to application limiter | Exported rule inventory and endpoint coverage map |
| R-014 | Old branches not all diffed | Complete branch-by-branch disposition and retain unresolved changes | Branch disposition register with SHA and diff summary |
| R-015 | Stale `EMAIL_SMOKE_TEST_TOKEN` remains | Confirm endpoint removed and token unused/revoked; remove key if supported | No test endpoint; env key removed or formally accepted as inert |
| R-016 | Missing FK index on `client_documents.uploaded_by` | RESOLVED by PM-09 migration `20261118034952`; index existence was verified in production. Advisor may still report it unused on a low-traffic database. | PM-09 post-check confirmed `idx_client_documents_uploaded_by` |
| R-022 | Managed-service catalogue descriptions include operational claims (automated SSL, offsite backups, uptime monitoring and failover) that were not verified against live delivery integrations in this audit | Confirm actual operational controls and package inclusions before relying on those claims in sales or service fulfilment | Provider configuration, monitoring/backup evidence and a documented service runbook |
| R-023 | Vercel Hobby permits only a daily cron schedule in the current configuration; the combined billing/outbox job processes billing once per day and email outbox in batches of 10 | Monitor job duration and outbox backlog; move to a more frequent supported scheduler or approved plan only when volume requires it | Production cron execution history, job duration and email outbox queue age | 
| R-024 | No live Paystack recurring card charge/webhook journey has been executed; current verification uses mocked provider responses and source-level regression tests | Run one owner-approved Paystack test-mode transaction and confirm consent capture, reusable authorization, provider deactivation, webhook settlement and renewal invoice cycle before enabling customer auto-billing | Paystack test-mode card, signed webhook event, invoice/payment ledger and renewal date evidence |

### P2 — Improve after core release confidence

| ID | Risk / improvement | Required work |
|---|---|---|
| R-017 | 67 indexes reported unused | Measure after real traffic; remove only proven unnecessary indexes through reviewed migration |
| R-018 | 23 multiple permissive RLS policies | Consolidate only where logically equivalent and measurable; preserve owner/admin paths |
| R-019 | Cron/workflow observability | Add a simple operational runbook and failure alerting compatible with Hobby/Free limits |
| R-020 | `lint` currently only runs typecheck | Decide whether to add true ESLint or document current quality gate |
| R-021 | Documentation spread across multiple runbooks | Keep this master as entrypoint and link detailed runbooks with current revision dates |

---

## 11. Delivery roadmap and progress tracker

Status at baseline: **NOT STARTED** unless explicitly marked otherwise. “In source” is not the same as “complete”. Owners are roles, not assigned people.

| Work ID | Phase / task | Priority | Owner | Status | Completion evidence |
|---|---|---|---|---|---|
| PM-00 | Adopt this project master as canonical agent entrypoint | P0 | Project Lead | COMMITTED ON DOCUMENTATION BRANCH — DRAFT PR | Owner review and merge of documentation-only PR |
| OPS-03 | Audit and harden Admin Services & Subscriptions / Services Pricing; align renewal engine and service lifecycle | P1 | Project Lead + Developer | IMPLEMENTED IN PR #66; EXACT-HEAD CI PASSED; NOT MERGED | PR #66 CI #305 passed typecheck, regression suite and production build; owner merge/release decision pending |
| PAY-05 | Implement consent-based recurring Paystack billing for monthly/quarterly/annual managed services | P1 | Project Lead + Developer | IMPLEMENTED IN PR #66; MIGRATION APPLIED; CI #370 PASSED; NOT MERGED/DEPLOYED | Perform approved Paystack test-mode lifecycle, browser-check client/admin billing and confirm production cron after authorised release |
| PM-01 | Branch/PR inventory and branch-by-branch diff disposition | P1 | Project Lead + Developer | PARTIAL | All branch refs mapped to SHA, diff, merge/salvage/archive decision |
| PM-02 | Map local migrations to live migration ledger and actual DB objects | P0 | Database Lead | BLOCKED | Full migration reconciliation matrix and safe tooling plan |
| SEC-01 | Fix/restrict public SECURITY DEFINER views | P0 | Database Lead | OPEN | Approved public field list, migration, advisor + negative tests |
| SEC-02 | Review SECURITY DEFINER RPC grants and bodies | P0 | Security Lead | OPEN | Function-by-function access matrix and tests |
| SEC-03 | Enable leaked-password protection | P0 | Supabase Admin | OPEN | Auth dashboard config and password tests |
| PAY-01 | Verify exact Paystack production env contract | P0 | Integration Lead | OPEN | Source-to-env mapping; key names present; no values disclosed |
| PAY-02 | Test Paystack checkout/settlement/replay/refund lifecycle | P0 | QA + Finance | OPEN | Test-mode event ledger reconciles |
| AFF-01 | Verify affiliate approval, attribution, banking encryption and payout | P1 | QA + Finance | OPEN | Controlled end-to-end test, masked/encrypted data checks |
| MAIL-01 | Verify Resend delivery, retry, bounce and complaint handling | P1 | Integration Lead + QA | PARTIAL | Signed webhook lifecycle test report |
| DOC-01 | Verify private documents and ticket attachment access | P1 | QA + Security | OPEN | Cross-client object access tests |
| OPS-01 | Verify Vercel Cron and backup workflow | P0/P1 | Operations Lead | OPEN | Recent cron/backup run and restore drill |
| OPS-02 | Verify Cloudflare edge protection | P1 | Security Lead | UNKNOWN | Rule inventory and rate-limit test matrix |
| QA-01 | Run full CI suite at exact approved source SHA | P0 | Developer | PASSED for PR #52 head | GitHub Actions #226 exact-head CI passed TypeScript, regression tests and production build; rerun after merge only if main changes |
| QA-02 | Browser smoke test: public, admin, client and affiliate | P0 | QA | PARTIAL / OWNER REVIEW PENDING | Preview deployment to be inspected by owner; automated browser tooling unavailable in this work session |
| REL-01 | Build release checklist and rollback plan | P0 | Project Lead + Operations | OPEN | Signed release checklist |
| REL-02 | Deploy approved release to Vercel production | P0 | Owner authorisation required | NOT AUTHORISED | Separate production approval + READY production deployment |
| REL-03 | Post-deploy production smoke test and sign-off | P0 | QA + Owner | BLOCKED until REL-02 | Production smoke test report |
| REL-04 | Create one preview deployment after PR #52 merge for owner visual review | P1 | Project Lead | COMPLETE | Preview `dpl_8apHgRLfA1kTFjzX2dJTWsBEpw8W` reached READY; initial SSO protection applies to non-custom domains |

### 11.1 Phase gates

**Phase 0 — Baseline and control (current):** project master, evidence labels, branch list, environment inventory, risk register and release rules. Exit: owner approves this document as the working baseline.

**Phase 1 — Source control consolidation:** compare all remaining branches, classify draft work and confirm main contains all intended safe changes. Exit: no unknown branch changes; clean PR state.

**Phase 2 — Database reconciliation/security:** map migrations, resolve security advisor findings, enable leaked-password protection and validate RLS. Exit: migration ledger understood; high/error security findings fixed or formally accepted with proof.

**Phase 3 — Integration and operational controls:** verify Paystack env, Resend lifecycle, bank encryption key backup, database backup/restore and cron execution. Exit: integrations operate safely in test mode; recoverability proven.

**Phase 4 — Functional verification:** test public enquiry, admin CRM, invite/auth, client portal, support/documents, billing, affiliate workflows and scheduled jobs. Exit: complete signed smoke test matrix, no critical defect.

**Phase 5 — Release readiness:** exact-SHA CI, migration/preflight package, backup point, deployment plan, rollback/recovery plan and owner sign-off. Exit: formal Go/No-Go.

**Phase 6 — Production deployment:** only after owner authorisation. Deploy approved SHA; verify runtime; no separate unapproved schema/code changes. Exit: production smoke test and release report.

---

## 12. Release checklist — mandatory before any production deployment

### Source and build
- [ ] Approved release SHA is recorded.
- [ ] No unresolved PR or unreviewed branch content remains.
- [ ] TypeScript validation passes on exact SHA.
- [ ] Full regression suite passes on exact SHA.
- [ ] Production build succeeds on exact SHA.
- [ ] Dependency and lockfile state is reviewed.
- [ ] No server-only secrets appear in client bundle/source maps.

### Database
- [ ] Supabase project ref confirmed as intended production.
- [ ] Migration ledger-to-file reconciliation complete.
- [ ] All intended migrations reviewed and ordered.
- [ ] Backup/PITR or encrypted backup checkpoint recorded.
- [ ] RLS/grants/policies/views/functions reviewed.
- [ ] Security advisor error/high findings addressed or explicitly accepted.
- [ ] No unreviewed destructive migration or data rewrite.
- [ ] Post-migration verification SQL prepared and reviewed.

### Integrations
- [ ] Paystack test/live mode explicitly known and correct.
- [ ] Webhook signing secret configured under the exact name used by source.
- [ ] Paystack amount, currency and reference validation confirmed.
- [ ] Resend domain verified and webhook signature configured.
- [ ] Email bounce/delay/complaint/retry handling verified.
- [ ] Encryption key backup/recovery confirmed; no plaintext bank details.
- [ ] CRON_SECRET configured and each cron endpoint protected.
- [ ] Backup workflow has proven recent encrypted output and restore.

### Functional smoke tests
- [ ] Public website / enquiry / CRM lead capture.
- [ ] Admin login, CRM stage changes, lead conversion and follow-ups.
- [ ] Client invitation activation, login, reset, logout and role denial.
- [ ] Client project/deliverable approval and revision feedback.
- [ ] Client documents and private storage ownership.
- [ ] Support ticket/message/status workflow.
- [ ] Invoice generation, EFT recording and receipt history.
- [ ] Paystack checkout, webhook, duplicate replay and refund/dispute test.
- [ ] Affiliate application, approval, attribution, commission and payout.
- [ ] Renewal, email-outbox and follow-up cron jobs.

### Operations and sign-off
- [ ] Vercel project/domain/production target checked.
- [ ] Rollback and database recovery plan understood.
- [ ] No unplanned upgrade or spend required under Hobby/Free assumptions.
- [ ] Owner has explicitly authorised deployment.
- [ ] Post-deploy monitoring owner and first-response plan assigned.

---

## 13. Decision log

| Decision ID | Decision | Current state | Change rule |
|---|---|---|---|
| DEC-001 | Supabase is production source of truth | Active | Change only with owner approval and data migration plan |
| DEC-002 | Managed clients receive invite-based accounts | Active | Do not add open signup without owner approval |
| DEC-003 | Design/custom enquiries remain CRM leads | Active | Do not force portal signup into lead funnel |
| DEC-004 | Affiliate access requires approval | Active | Fail closed if approval/DB state cannot be verified |
| DEC-005 | Resend is transactional email provider | Active | No provider switch without owner approval |
| DEC-006 | Paystack is gateway for hosted checkout | Active | No live payment test during development audit |
| DEC-007 | Existing UI/UX should be preserved | Active | Targeted functional fixes preferred over redesign |
| DEC-008 | Respect Vercel Hobby/Supabase Free constraints | Active | No paid upgrade or new recurring service without approval |
| DEC-009 | No Vercel deployment without owner authorisation | Active | Production deployment requires a new explicit owner instruction for each release |
| DEC-010 | Skip staging for current release preparation | Active, risk acknowledged | Revisit only if a meaningful safety gap requires staging |
| DEC-011 | Do not blindly merge draft branches | Active | Inspect commit/file diffs; salvage selectively |
| DEC-012 | Owner authorised PR #52 merge, one preview and production deployment | PR #52 merged; preview and production deployments READY | Production deployment `dpl_73wjgfqyq7BVBFUomhHPaW2e7asD` serves the verified custom domains; no further deployment without new explicit approval |
| DEC-013 | Services Pricing is the master service/package catalogue; Services & Subscriptions is the client-specific operational assignment and renewal ledger | Active | Do not duplicate catalogue pricing in subscription records; preserve agreed-price snapshots and historical invoices | 
| DEC-014 | Once-off packages must not be attached as recurring subscriptions | Active | Route once-off work through project/order/invoice workflows; recurring service records must have a supported billing interval and scheduled renewal date |
| DEC-015 | Automatic card billing is opt-in only; the client must explicitly consent during a full, service-linked Paystack card payment | Active | No preselected consent; only reusable card authorizations are stored encrypted; no PAN/CVV is stored | 
| DEC-016 | Automatic charges must match the current agreed service amount and currency; price/VAT changes, partial charges, disputes, refunds or repeated failures pause billing and require review/re-consent | Active | Charge only after server verification; idempotent attempt ledger; full settlement advances renewal date; partial settlement does not | 
| DEC-017 | Client opt-out and service cancellation must disable local recurring billing and request provider-side Paystack authorization deactivation | Active | Local disable occurs first; provider deactivation outcome is reported and admin is alerted if Paystack cannot confirm |

---

## 14. Open questions that require evidence, not guesses

1. What is the exact production migration baseline for 0001–0013, and why are they absent from the returned live migration ledger?
2. Are migration files 0014–0019 intentionally outside `supabase/migrations/`? Which exact checksums match live applied versions?
3. What does the current code expect for the Paystack webhook signing secret and test/live mode? Are alternate names used?
4. Is leaked-password protection disabled intentionally for a temporary reason, or simply not enabled yet?
5. Should the public tax endpoint expose the VAT registration number at all? Which public fields are business-approved?
6. Are `public_affiliate_settings` and `public_tax_settings` relying on owner bypass intentionally? Can they be converted safely to security-invoker views or restricted APIs?
7. Are all existing SECURITY DEFINER functions truly required? Which roles should execute each one?
8. Is the stable encryption key backed up and recoverable from Supabase Vault? Has restore been tested?
9. Are GitHub backup secrets configured and has a successful encrypted backup artifact been produced and restored?
10. Are Vercel daily scheduled jobs enabled and executing? What are the last successful run times?
11. Which Cloudflare WAF/rate-limit rules are enabled for public/auth/payment endpoints?
12. Which orphan branches contain unique, useful changes not in current `main`?
13. Does the current release contain any unverified UI regression from the PR #32/#34 consolidation?
14. Does the live custom domain route to the expected current production build and are runtime errors present?
15. Should we add a true lint/static-analysis stage, or keep current CI minimal for Hobby/Free constraints?

---

## 15. Audit evidence and scope limitations

### 15.1 Directly inspected during this audit

- GitHub repository metadata, default branch, recursive main tree, branch names, pull request list, recent commit data, current main HEAD and selected source/configuration files.
- Supabase project identity/status/version, migration ledger, public table inventory and row counts, edge-function inventory, security/performance/health advisors.
- Read-only SQL introspection for RLS/grants, policies, public views, SECURITY DEFINER function grants/definitions and Storage bucket names/public flags.
- Vercel team/project metadata, domains, recent deployments, production READY deployment history and production environment-variable names/targets (no secret values).
- Resend domain status, webhook endpoint/events, API-key names and recent email delivery status (recipient PII intentionally omitted).

### 15.2 Not performed

- No GitHub branch/PR mutation, file edit, commit, merge, branch deletion or issue creation.
- No Supabase DDL/DML, migration, grant/policy/function/view change or production data modification.
- No Vercel deployment, promotion, cancellation or environment change.
- No Resend key/domain/webhook change; no email sent during this audit.
- No Paystack transaction, refund or payout.
- No authenticated browser session or end-user workflow execution.
- No repository checkout/local build/test run during this read-only connector audit.
- Not every orphan branch was diffed because the connected GitHub action call limit was reached during bulk comparison.
- No secret value was retrieved or placed in this document.

### 15.3 How future evidence should be recorded

For every audit or fix, record:

- Date/time and operator/agent.
- Repository + branch + exact SHA.
- Supabase project ref and migration ledger version if relevant.
- Deployment ID and target if relevant.
- Test command or manual test steps.
- Exact result and relevant log/reference.
- Risks or known limitations.
- Whether production changed.



### 15.5 PM-01 — branch and unmerged-work disposition (18 Nov 2026)

**Comparison baseline:** repository `main` at `aee6b5ed60051ddcd06f80671eed59d0062f7c3f`. All 34 non-main branches returned by the repository branch listing were compared against `main`. Pull-request state and PR descriptions were checked to distinguish merged work from stale branch divergence. Squash-merged PR branches can still appear ahead/diverged in a Git graph; merge status was determined from the PR's authoritative `merged_at` state, not raw ahead counts.

#### Work not merged

| PR | Branch / subject | State | Disposition |
|---|---|---|---|
| #35 | `docs/project-master-baseline` — project master, agent instructions and README pointer | Open, draft; 4 commits ahead, 0 behind at audit | Keep as the canonical documentation PR. No application code or provider changes. Review, then merge only when the owner authorises a main-branch change and any deployment consequence is acceptable. |
| #1 | `vercel/install-vercel-web-analytics-nd0h0n` — Web Analytics | Open, draft | Duplicate/older Analytics implementation. Do not merge as-is; rebuild once against current `main` if retained. |
| #3 | `vercel/install-vercel-web-analytics-7l248f` — Web Analytics | Open, draft | Duplicate Analytics implementation. Same functional intent as #1; do not merge alongside #1. |
| #2 | `vercel/install-vercel-speed-insights-ai4was` — Speed Insights | Open, draft | Separate performance telemetry feature. Retain the idea, but refresh against current `main`, verify plan eligibility and test before any merge. |
| #30 | `build/auth-ui-privacy-and-password-visibility` — auth UI privacy and portal performance | Closed, not merged, draft | Explicitly superseded by merged #32 and #34. Do not merge wholesale. Review individual changes only if a concrete gap is found in current `main`. |
| #31 | `fix/client-portal-functional-audit` — broad portal repair and document workflow | Closed, not merged, draft | Explicitly superseded by merged #34; safe portal/support changes were selectively incorporated. Its alternative document-storage migration was deliberately excluded in favour of the existing private bucket and `client_documents` implementation. Do not merge wholesale. |

#### Duplicate telemetry branch notes

- #1 and #3 both add `@vercel/analytics` and mount the React `<Analytics />` component in `src/App.tsx`. They are competing attempts at the same feature, not two independent requirements.
- Both Analytics PRs include an npm `package-lock.json` even though this repository's canonical package manager/lockfile is Bun (`bun.lock`). The PR descriptions and dependency diff also differ in stated package version; treat the branch contents, not the prose summary, as authoritative.
- #2 adds `@vercel/speed-insights` and calls `injectSpeedInsights()` from `src/main.tsx`, with a Bun lockfile change. It is a distinct feature from Web Analytics.
- Current `main` did not contain either Vercel Analytics or Speed Insights integration at the time of this check.
- Do not create/update these feature branches or PRs while the no-deployment hold is in force if the Git integration would automatically generate preview deployments.

#### Branches accounted for

- The other feature/security/portal/payment/email branches map to merged PRs #4–#26 and #28–#29, plus #32–#34. Their work is treated as merged history; do not re-merge those branches merely because their old tips compare as diverged after squash merges and subsequent mainline changes.
- `release/production-readiness-2026-11-18` has no unique commits ahead of current `main`; it is behind after #34 was merged.
- `Stage-env` has zero commits ahead and is 125 commits behind current `main`; it contains no outstanding work to merge.
- No additional unmerged application feature branch without a corresponding PR was identified in the full branch listing.

#### PM-01 conclusion

PM-01 branch inventory and disposition is complete for the branches returned on 18 Nov 2026. The only open merge decisions are #35 (documentation), #2 (Speed Insights) and the duplicate Analytics PRs #1/#3. #30 and #31 are historical closed drafts and should remain closed. No branch was deleted, updated or merged during this audit.

**Vercel plan caution:** official Vercel Hobby documentation describes the plan as intended for personal, non-commercial use. It lists 50,000 included Web Analytics events and 10,000 Speed Insights data points, but those limits do not override the plan's non-commercial restriction. Because AVIO CLOUD is a commercial business application, do not treat these telemetry features as approved for the current Hobby plan; first confirm an eligible commercial plan or another compliant arrangement. Sources checked 18 Nov 2026: [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Web Analytics limits and pricing](https://vercel.com/docs/analytics/limits-and-pricing), [Speed Insights limits and pricing](https://vercel.com/docs/speed-insights/limits-and-pricing).

### 15.4 PM-02 — Supabase migration reconciliation audit (read-only, 18 Nov 2026)

**Status: repository/live migration history is not yet reconciled. Migration execution remains blocked.** This audit used the live Supabase migration ledger, repository migration inventory, live PostgreSQL catalog and selected object/policy checks. No SQL DDL, data, migration history, RLS, storage or Auth settings were changed.

#### Live migration ledger

The production project `pplamrgldcnslslmhdoo` reports these 12 applied migration entries:

| Remote version | Remote name |
|---|---|
| 20261116232736 | 0014_email_outbox |
| 20261116234004 | 0015_email_delivery_tracking |
| 20261117005848 | 0016_harden_is_active_client_search_path |
| 20261117010353 | 0017_optimize_auth_rls_initplans |
| 20261117010400 | 0018_index_foreign_key_columns |
| 20261117011143 | 0019_remove_unneeded_security_definer |
| 20261117054715 | retryable_direct_order_fulfillment |
| 20261117230754 | 0020_client_document_storage |
| 20261117234022 | 0021_affiliate_referral_uniqueness |
| 20261117234029 | 0022_affiliate_archive_state |
| 20261118000630 | 0023_client_support_profile_fields |
| 20261118001014 | 0024_shared_api_rate_limits |

#### Repository migration inventory and drift

- `supabase/migrations/0001` through `0013` exist locally, but none of those versions appears in the live migration ledger. The live database contains the core schema and the principal 0013 objects/functions/indexes, which is evidence that the baseline schema was installed by some route, but not proof that the current files were applied byte-for-byte. Treat these as an **untracked historical baseline**, not as safe pending migrations.
- `supabase/production-rollout/0014` through `0019` exist, but their four-digit filename prefixes do not match the corresponding 14-digit versions recorded remotely.
- `20261117054715_retryable_direct_order_fulfillment.sql` matches its remote version exactly.
- The current repository prefixes for 0020–0024 are `20261118000100`, `20261118000210`, `20261118000220`, `20261118000300`, and `20261118000400`. The remote ledger instead records `20261117230754`, `20261117234022`, `20261117234029`, `20261118000630`, and `20261118001014`. Names are similar, but version prefixes differ. A normal CLI migration diff/list can therefore report false local/remote divergence until this is reconciled.
- The 0020 migration file comment says it was committed but not executed. That statement is stale relative to current production evidence: the live ledger contains 0020 and `public.client_documents` plus its SELECT policy exist. PR #32 originally stated the migration was not applied at merge time; the later live ledger is the current source of truth.
- PR #34 states 0023 and 0024 were applied and verified. The live ledger and the corresponding support-ticket fields/sequence, `api_rate_limits` table and `increment_api_rate_limit(text, integer)` function corroborate that status.

#### Live object verification

Read-only PostgreSQL catalog checks confirmed the presence of:
- 0013-era tax/financial objects, including `company_settings`, `affiliate_commission_reversals`, tax policy and VAT functions, immutable financial helper/trigger functions, and the associated invoice, notification and affiliate idempotency indexes.
- 0014/0015 email outbox and delivery-event tables, plus delivery lifecycle columns on `email_outbox`.
- Retryable direct-order fulfilment functions and `direct_orders` retry/fulfilment columns.
- 0020 `client_documents`, private-document visibility policy and storage-related policy records.
- 0021 affiliate referral uniqueness indexes.
- 0022 affiliate archive columns and index.
- 0023 client profile metadata, support ticket number/description columns, sequence and unique ticket-number index.
- 0024 hashed rate-limit table, expiry index and server-only increment function.

The inspected 0016 `is_active_client()` function has a pinned search path. The two pure helpers changed by 0019 are SECURITY INVOKER in production. These checks confirm selected effects, not a full SQL checksum comparison or a complete behavioural test of every migration.

#### Required disposition — do not execute yet

1. Preserve the live database as the source of truth; do not replay any existing migration file.
2. Treat 0001–0013 as a historical baseline requiring a documented migration-history decision. Do not backfill ledger entries until the exact local/remote CLI behaviour and baseline safety are confirmed.
3. Align the 0014–0019 and 0020–0024 repository migration version prefixes with the actual remote ledger only after reviewing the Git history and confirming each file's intended contents. Renaming a file does not prove its SQL matches what was applied.
4. Verify the 0013 file against live definitions and data effects, especially its VAT allocation/backfill and financial immutability operations, before any baseline repair.
5. Run a local/remote migration list comparison in a disposable environment or non-production clone before changing production migration history.
6. Keep all migration push, repair, reset, pull and apply operations blocked until a reviewed reconciliation plan and backup/restore path are approved.

**PM-02 audit conclusion:** the live schema is substantially consistent with the later migration effects inspected, but migration-history metadata and repository file versions are not synchronized. This is a migration-governance blocker, not evidence that the live schema is missing those objects.

### 15.5 PM-02 — Proposed migration-history reconciliation plan (NOT EXECUTED)

**Objective:** make the Git migration directory and Supabase migration ledger agree with the existing production schema, without replaying already-applied SQL.

#### Phase A — Freeze and capture evidence

1. Freeze migration edits while reconciliation is in progress. No developer or agent may push migrations to production.
2. Record exact GitHub `main` SHA, migration file tree, each migration file blob SHA, and the complete remote migration ledger immediately before work.
3. Obtain a verified logical database backup/export using an approved secure path. Confirm the backup is readable and includes schema, data, functions, triggers, grants, RLS policies and storage metadata where applicable. Do not place database credentials or dumps in GitHub.
4. Record the current schema/catalog snapshot for all public tables, columns, constraints, indexes, sequences, functions, triggers, views, policies, grants and extensions. Capture row counts and key financial invariants for affected tables.
5. Verify the backup/restore route and available restore point. If a reliable backup cannot be obtained and validated, stop before any migration-history mutation.

#### Phase B — Build a migration manifest

1. Enumerate every SQL file in both `supabase/migrations/` and `supabase/production-rollout/`, preserving its Git blob SHA and full Git history.
2. For each migration, extract every schema operation and data operation. Mark destructive, backfill, financial, security, and non-transactional operations explicitly.
3. Map the 0014–0019 files to their exact remote ledger versions:
   - 0014 → `20261116232736`
   - 0015 → `20261116234004`
   - 0016 → `20261117005848`
   - 0017 → `20261117010353`
   - 0018 → `20261117010400`
   - 0019 → `20261117011143`
4. Map 0020–0024 to the exact remote ledger versions:
   - 0020 → `20261117230754`
   - 0021 → `20261117234022`
   - 0022 → `20261117234029`
   - 0023 → `20261118000630`
   - 0024 → `20261118001014`
5. Compare each SQL file's semantics with live catalog state and, where possible, the exact original merge commit/PR diff. Do not assume matching names or object existence proves identical SQL. Record evidence and unresolved differences per migration.
6. Do not alter SQL content simply to make it appear applied. File moves/renames must preserve the exact SQL bytes unless a separately reviewed correction is required.

#### Phase C — Resolve the 0001–0013 baseline

1. Review all thirteen migrations in order and identify their full effects, including any inserts, updates, data backfills, triggers, financial calculations, policies, grants and external assumptions.
2. Compare those effects with the production catalog and relevant data invariants. Object existence alone is insufficient for data migrations.
3. Identify how production was originally bootstrapped (historical Supabase CLI logs, deployment records, operator notes, Git history or provider audit evidence).
4. If all effects are proven present and the exact intended historical baseline is established, propose recording versions 0001–0013 as already applied using the Supabase CLI migration-repair mechanism. This changes migration metadata only; it must not execute their SQL. This is a proposed operation requiring a separate approval.
5. If any effect cannot be proven, do not mark the migration applied. Prepare a narrowly scoped reconciliation migration or documented baseline strategy after assessing data safety. Never replay the entire 0001–0013 sequence against production.

#### Phase D — Non-production validation

1. Use an isolated local PostgreSQL/Supabase environment or an approved disposable Supabase development branch. Do not create a hosted branch until its cost and plan eligibility are known and explicitly approved.
2. Validate that the canonical migration directory lists exactly the intended versions and that the CLI reports the expected applied/pending state.
3. Test a clean database bootstrap from the canonical migration sequence, then compare its schema/catalog with the captured production snapshot.
4. Test migration repair in a disposable copy first. Confirm that repair changes only migration ledger rows and does not execute migration SQL.
5. Run application regression tests, financial invariants, RLS role-isolation tests, and relevant integration tests against the validated schema.
6. If local clean bootstrap cannot reproduce production schema, stop and resolve the difference before production metadata repair.

#### Phase E — Production metadata reconciliation (separate approval required)

1. Confirm backup integrity, exact target project ref, current remote ledger and reviewed migration manifest.
2. Merge the repository-only migration file relocations/renames through a dedicated PR; no application code or SQL behaviour changes in that PR.
3. Run the CLI migration list and confirm that 0014–0024 resolve to the existing remote versions with no pending SQL for those already-applied migrations.
4. Only after the 0001–0013 evidence gate passes, execute the specifically approved `migration repair --status applied` for those historical versions. Do not run `db push`.
5. Re-run migration list and catalog/data invariants. Capture before/after ledger rows and prove that no application SQL ran.
6. Stop immediately if any unexpected pending migration, version collision, checksum/semantic discrepancy, missing object, unexpected data change or CLI ambiguity appears.

#### Explicitly prohibited during PM-02

- `supabase db push`, `migration up`, `db reset`, `db pull` against production, or any schema apply operation.
- Any `migration repair` against production before a separate explicit approval.
- Deleting, squashing or rewriting historical migration files to conceal drift.
- Replaying VAT, financial allocation, affiliate, invoice, payment or other data migrations.
- Creating a paid Supabase branch or changing project plan without cost disclosure and approval.
- Treating a successful migration-list output as proof of schema equivalence.

#### Exit criteria

PM-02 is complete only when (a) every local migration has a documented remote disposition, (b) historical baseline effects are evidenced, (c) clean bootstrap and production schema comparison pass, (d) the migration ledger matches the canonical file versions, (e) backup/restore readiness is evidenced, and (f) no unexplained schema/data drift remains. Production metadata repair and any later SQL migration remain separately authorised actions.

### 15.6 PM-02 Phase A — Backup and recovery readiness audit (18 Nov 2026)

**Status: DEFERRED BY OWNER (18 Nov 2026). No database or provider changes were made.** The evidence gaps below remain unresolved. Owner instruction is to pause backup work and continue only with work that does not require production migration/schema changes. The production migration-history reconciliation gate remains closed until backup and restore readiness is later verified.

#### Verified facts

1. Supabase production project `pplamrgldcnslslmhdoo` is `ACTIVE_HEALTHY`, PostgreSQL 17.11.0.003, region `eu-north-1`.
2. The project is on the Supabase Free plan per the current project operating constraint. Supabase's current Free-plan guidance says automatic daily backups and PITR are not included; Free projects must arrange manual logical exports.
3. Repository workflow `.github/workflows/production-backup.yml` is configured for daily execution at 02:23 UTC and manual dispatch.
4. The workflow requires repository secrets `SUPABASE_DB_URL` and `BACKUP_AGE_RECIPIENT`. It skips the export and emits a warning if either secret is missing.
5. When enabled, the workflow exports database roles, the default application schema and application data, encrypts the three SQL files with age, creates checksums, and uploads an artifact with seven-day retention.
6. The workflow's `supabase db dump` commands exclude Supabase-managed schemas, including `auth` and `storage`. The workflow does not export Storage object bytes. Therefore it is not a complete recovery package for AVIO CLOUD authentication identities, Storage metadata/customizations, and uploaded contract/document/ticket files.

#### Evidence gaps

- The GitHub connector available during this audit did not expose the workflow-run history or repository-secret presence metadata. Secret values must never be read or disclosed. Consequently, secret configuration, successful scheduled runs, artifact existence, and backup freshness remain **unverified**.
- No encrypted artifact was downloaded, decrypted, integrity-checked, or restored into an isolated environment.
- No independent backup of Storage object bytes or Auth users/customizations was verified.
- No restore drill or recovery-time measurement was completed.

#### Phase A decision and stop condition

The current workflow is a useful starting point, but it does not satisfy PM-02's backup/restore gate. Do not run production migration repair, migration push, migration up, reset, or any schema-changing action until all of the following are evidenced:

1. A successful recent encrypted database backup artifact exists and its age/checksum are verified.
2. A controlled restore test succeeds in an isolated disposable PostgreSQL/Supabase environment, including the application schema, data, roles, functions, triggers, grants and RLS policies.
3. Auth users/customizations and Storage bucket/object recovery are covered by separate documented exports or another approved recovery route.
4. The backup and restore procedure, secret ownership, retention, and access controls are documented without placing credentials or dumps in Git.

Backup work is paused at the owner's request. When resumed, inspect GitHub Actions run history and repository secret **names/presence only**, then design the missing Auth/Storage backup coverage. Do not assume the scheduled workflow succeeded merely because the YAML file exists.

#### Sources

- Supabase Free-plan backup policy: https://supabase.com/kb/faqs/platform/free-plan-backups
- Supabase database backup scope and restore guidance: https://supabase.com/docs/guides/platform/backups
- Supabase CLI dump exclusions for managed schemas: https://supabase.com/docs/reference/cli/supabase-db-dump

### 15.7 PM-03 — Embedded Paystack checkout (merged to main; not deployed)

**Owner decision:** customers should remain on the AVIO CLOUD website during online invoice payment, and the checkout surface should follow the AVIO CLOUD UI.

- Confirmed official Paystack InlineJS v2 supports `resumeTransaction(accessCode)` to complete a backend-initialized transaction without leaving the site.
- Existing AVIO CLOUD backend already initializes Paystack server-side and persists the returned access code. The previous redirect was initiated in `src/portal/views/PortalBilling.tsx` by assigning `window.location.href` to the hosted checkout URL.
- Implementation PR #37: https://github.com/netignitespace-design/AVIOCLOUD/pull/37 was merged to `main` at commit `3b72d6954b373b23efb5fb965c4f8e2f473651ba` on 18 Nov 2026. The merge adds Paystack InlineJS v2, an AVIO CLOUD-branded invoice checkout modal, and a manual server-side verification action. The existing webhook and authoritative verification/atomic settlement path remain the source of truth; the browser never marks an invoice paid by itself.
- Exact-commit CI passed TypeScript validation, regression tests and production build. Backend response shape and current official Paystack InlineJS v2 documentation were checked.
- Desktop/mobile browser testing and a test-mode end-to-end payment have NOT been performed. No live payment was initiated and no Vercel deployment occurred. Treat the feature as merged and build-validated, not browser-verified or production-verified.
- Before release, test popup open/cancel/success behaviour on desktop and mobile; manual verification for pending/success/declined transactions; callback/webhook idempotency; old active sessions without access codes; and the test-mode fallback.

### 15.8 PM-04 — Live Supabase security, performance and payment configuration review (18 Nov 2026)

**Status: READ-ONLY AUDIT COMPLETE. No Supabase, Auth, Vercel environment variable or payment configuration was changed.**

#### Security advisor findings rechecked at 02:52 UTC

1. **RLS enabled, no policies — 5 tables:** `api_rate_limits`, `email_delivery_events`, `email_outbox`, `portal_invitations`, `service_agreements`. Follow-up privilege checks show `anon` and `authenticated` have no SELECT privilege on these tables; `service_role` does. These are consistent with intended server-only access and are not evidence of a public data leak.
2. **Two SECURITY DEFINER views — advisor ERROR:** `public.public_affiliate_settings` and `public.public_tax_settings` are SELECT-granted to `anon` and `authenticated`. Read-only definitions show they expose narrow, single-row public projections:
   - Affiliate settings: programme enabled, commission rate, cookie duration.
   - Tax settings: company name, support email/phone, currency, VAT active/rate/effective date, and VAT registration number only when VAT is active.
   The underlying `company_settings` table has no `anon` table grant; authenticated table access is constrained by the admin-only RLS policy. The public views are likely deliberate projections, but their SECURITY DEFINER semantics remain an explicit review item. Do not switch to SECURITY INVOKER without designing the underlying column grants/RLS so the public website continues to receive only the intended fields.
3. **Public SECURITY DEFINER RPC:** `get_effective_tax_policy(date)` is executable by `anon` and `authenticated`. It returns effective tax settings and a VAT registration number only when VAT is active. This appears consistent with public tax calculation/display use, but public exposure should be formally accepted and the RPC's returned fields kept minimal.
4. **Authenticated SECURITY DEFINER helpers:** `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()`, and `is_admin()` are not executable by `anon`; they are executable by `authenticated` and `service_role`. They are used as identity/role helpers and have pinned search paths in the inspected definitions. Keep their caller checks and search-path pinning covered by regression tests.
5. **Leaked-password protection disabled:** Supabase Auth security advisor still reports this warning. The available connected Supabase actions do not expose Auth password-security configuration, so it was not changed. Enable it in the Supabase Auth dashboard after confirming the setting and testing password change/reset UX. This should not invalidate existing sessions, but test before enabling for broad onboarding.

#### Performance advisor findings

- One unindexed foreign key: `client_documents_uploaded_by_fkey` on `client_documents`.
- 66 indexes reported unused.
- 23 tables/actions reported multiple permissive RLS policies.

Do not drop the 66 indexes based only on the unused-index advisor. The database has low observed production volume and recently added schema; index usage statistics may not yet represent real workloads. Consolidate permissive policies only after proving identical authorization semantics and comparing query plans. The missing FK index is a reasonable future migration candidate, but it is not applied because PM-02 remains blocked by the deferred backup/recovery gate.

#### Production Vercel environment-variable inventory (names only)

A current, non-decrypted production environment inventory was checked. Values were not read or exposed.

- Present by key name: `ENCRYPTION_SECRET`, `APP_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_SECRET_KEY`, Supabase URL/anon/service-role variables, and the public Vite Supabase variables.
- `PAYSTACK_ENV` and `PAYSTACK_WEBHOOK_SECRET` are not separate production environment-variable names. This is **not automatically a defect**: current `paystackConfigService` infers test/live mode from the public/secret key prefixes when `PAYSTACK_ENV` is absent, and webhook signature verification falls back to `PAYSTACK_SECRET_KEY` when a dedicated webhook secret is absent. The actual key prefixes/values were not inspected, so the active Paystack mode is still unverified.
- `PAYSTACK_ENABLED` is absent; the current production config defaults to enabled when usable Paystack keys are configured, unless explicitly set false. Verify the actual masked admin config/test-mode status before any payment test.
- `EMAIL_SMOKE_TEST_TOKEN` remains present as a production environment variable. Its Vercel comment says it was revoked after a successful smoke test and is pending deletion. Treat it as stale configuration; verify no source references remain and remove it through Vercel after confirming revocation. It was not read or deleted in this audit.
- `ENCRYPTION_SECRET` has a Vercel comment stating that it is backed up in Supabase Vault under `avio_cloud_bank_encryption_key`. The value was not read. Do not rotate or replace it without a controlled data re-encryption/restore plan.

#### Vercel deployment and checkout status

- `vercel.json` on `main` still contains `"git": { "deploymentEnabled": false }`.
- No deployment record newer than the 18 Nov 2026 merges of PR #37 and PR #35 was found in the recent deployment inventory. The embedded checkout and Project Master are therefore merged to GitHub `main`, not deployed to Vercel.
- PR #37 CI passed TypeScript validation, regression tests and production build. Desktop/mobile browser testing and a Paystack test transaction remain outstanding.

#### PM-04 disposition

- No live database policy, view, function, Auth setting, secret, payment setting, email or deployment was modified.
- Classify the five no-policy tables as server-only based on observed grants; keep under periodic review.
- Keep public projection views and the public tax RPC on the security review list, but do not break the public site by blindly removing their access.
- The actionable provider-side security item is leaked-password protection. The stale smoke-test token is cleanup after revocation verification.
- The unindexed FK is a future migration item. Unused-index and multiple-policy findings are observation/optimization work, not immediate changes.


### 15.9 PM-05 — Application/API security review and release-state recheck (18 Nov 2026)

**Status: CODE-LEVEL REMEDIATIONS MERGED; EXACT-SHA CI PASSED. No production database, provider settings, secrets, customer emails, payments or deployments were changed.**

#### Source-level areas reviewed

Reviewed the current main implementations for the Express API entrypoint, Supabase client boundaries, portal authentication/profile resolution, shared rate limiting, Paystack initialization/verification/webhook processing, Resend outbox/webhook handling, public onboarding and order-resume flows, and the standalone server entrypoint.

#### Remediations merged

1. **Public abandoned-checkout resume — PR #39, merge commit 48f72646876fee397b7d00c32bbf82b34726d1b7.**
   - Previously, GET /api/services/checkout-order/:orderId accepted both a database UUID and a human-readable order reference. The human-reference path could be enumerated and the endpoint returned customer name, email, phone, business and website details without authentication.
   - The route now accepts UUIDs only, returns the same not-found response for non-UUID values, applies a dedicated shared PostgreSQL-backed rate limit (default 5 attempts per 15 minutes in production), selects only the fields required by the resume UI, and sets Cache-Control: private, no-store.
   - The existing UI continues to use the order UUID returned by order creation.
   - Residual security model: the UUID is still a bearer capability for resuming an order. Treat it as confidential; do not expose it in analytics, public links or application logs. A short-lived signed resume token would provide stronger separation but requires a further design.
2. **Production tax settings fail-closed — PR #39.**
   - GET /api/public/tax-settings previously fell back to the local dbManager data store when neither Supabase client was configured, including in production.
   - It now returns HTTP 503 in production when Supabase is unavailable. The local fallback remains available only for development/test.
3. **Fatal standalone server errors — PR #40, merge commit fe612be30d683cbf50ff1d1591cdf09e2f5471df.**
   - The standalone server.ts previously logged uncaught exceptions/unhandled rejections and continued serving requests.
   - It now logs the fatal error and exits with status 1 so the runtime can restart a clean process rather than continue in an unknown state.

#### CI evidence

- PR #39 head 90b69950bbf7fd77f07e43a14df36274ef0b0cb4: TypeScript validation, regression tests and production build all passed.
- PR #40 head ca890345eca84e28f8ba5866a5e7727ef995bfcd: TypeScript validation, regression tests and production build all passed.
- These are exact PR-head CI results. No desktop/mobile browser verification, checkout resume browser test, Paystack test transaction, or production smoke test was performed.

#### Current provider/deployment state rechecked at approximately 03:03 UTC

- At the PM-05 code audit, GitHub main was fe612be30d683cbf50ff1d1591cdf09e2f5471df; PRs #39 and #40 were merged and no other open PRs were returned. PR #41 is a documentation-only update based on that code state.
- vercel.json still has git.deploymentEnabled=false. No deployment was created by these merges.
- The latest READY Vercel production deployment remains on SHA 814c98ef4e2aac07d60555de057e3c20695ecd88. A newer production-target attempt on SHA 1d97c18f5a9cb4bb6060939189081ad5dd9064de is CANCELED. The current main commits are not deployed.
- Both aviocloud.space and www.aviocloud.space are verified on the Vercel project; the apex redirects to www.aviocloud.space with HTTP 308.
- Supabase security advisor findings remain: five server-only tables with RLS and no policies (INFO; anon/authenticated have no SELECT grants), two public SECURITY DEFINER projection views, one public SECURITY DEFINER tax-policy RPC, four authenticated helper functions, and leaked-password protection disabled. No database remediation was performed.
- The production environment inventory still includes EMAIL_SMOKE_TEST_TOKEN. It was not removed because independent revocation confirmation and an authorised environment cleanup were not available. Secret values were not read.
- Paystack test/live mode remains unverified because secret key values/prefixes were not inspected. No test or live payment was initiated.

#### PM-05 disposition and remaining gates

- Code-level fixes above are merged and CI-verified, but not deployed or browser-verified.
- Backup work remains deferred at the owner's request. PM-02 production migration reconciliation and every schema-changing production operation remain blocked.
- Leaked-password protection still requires a manual Supabase Auth dashboard change and follow-up password UX tests.
- Public SECURITY DEFINER views/RPC remain under explicit least-privilege review; do not remove access blindly because the public site uses these projections.
- Confirm stale smoke-token revocation before removing the Vercel environment entry.
- Complete desktop/mobile browser tests and a Paystack test-mode lifecycle before requesting release approval.
- Do not deploy without explicit owner authorisation.


### 15.10 PM-06 — Draft PR and branch disposition refresh (18 Nov 2026)

**Status: REVIEW COMPLETE. PR #3 CLOSED AS A DUPLICATE; PR #1 AND #2 LEFT OPEN AS DRAFTS. No feature code was merged from these branches.**

#### PR comparison evidence

- **PR #1 — Vercel Web Analytics:** open draft, head SHA 283917eb719649d5f749f8c0cd448003855d6cf5, based on old main SHA 6420a40211537362b2df5113c1501db03b64c5ff. GitHub comparison against current main reported 1 commit ahead and 158 behind. It changes package.json and src/App.tsx and adds package-lock.json (3,954 lines). The project currently uses Bun's bun.lock; do not add a second package lockfile without an explicit package-manager decision.
- **PR #3 — Vercel Web Analytics:** same Analytics implementation and same changed-file set as PR #1. A direct branch comparison confirmed the changes duplicate each other. PR #3 was closed on 18 Nov as redundant; its branch was preserved and not deleted.
- **PR #2 — Vercel Speed Insights:** open draft, head SHA 5520802d14ea1dfb4388e7665d0db43b38109e60, based on the same old main SHA 6420a40211537362b2df5113c1501db03b64c5ff. GitHub comparison against current main reported 1 commit ahead and 158 behind. It is a separate feature, changing package.json, bun.lock and src/main.tsx.

#### Disposition

- Do not merge PR #1 or #2 as-is. Both require rebase/review against the current main code baseline and a fresh CI run.
- Keep PR #1 as the single Analytics candidate; PR #3 is closed as its duplicate.
- Keep PR #2 as the separate Speed Insights candidate.
- The existing Vercel Hobby commercial-use eligibility concern remains unresolved. Do not enable Analytics/Speed Insights or deploy these changes until plan eligibility and the user's commercial deployment plan are settled.
- No branches were deleted. No feature code, dependency changes or analytics tracking was added to main.


### 15.11 PM-07 — Complete branch/PR reconciliation (18 Nov 2026)

**Status: ALL 42 NON-MAIN BRANCHES COMPARED WITH MAIN. PR/BRANCH DISPOSITION COMPLETE; NO BRANCHES DELETED.**

#### Comparison method and result

- GitHub returned 43 branches including main, so 42 non-main branch heads were compared with main.
- All 42 comparisons returned successfully. The PR list was then fetched directly and matched against the branch names because the generic open-PR search did not return the open Analytics/Speed Insights drafts reliably.
- One branch has no PR: Stage-env, 0 commits ahead and 133 behind main.
- PR #1 and #2 remain open drafts. PR #3 was closed after its change set was confirmed to duplicate #1. PR #30 and #31 remain closed/unmerged and are superseded by later merged work.
- All other PR-linked branches correspond to merged PRs. Their source branches may still appear ahead/diverged because merges were squashed; this is not evidence that the merged code is missing.
- No branch was deleted, renamed, or force-updated.

#### Final branch disposition

| Group | Branch/PR status | Action |
|---|---|---|
| Current source | main | Keep as source of truth |
| Staging | Stage-env; 0 ahead / 133 behind | Retain; owner deferred staging |
| Analytics | PR #1 open draft; PR #3 closed duplicate | Keep #1 as candidate only; do not merge before rebase and plan review |
| Speed Insights | PR #2 open draft | Keep as separate candidate only; do not merge before rebase and plan review |
| Superseded UI work | PR #30/#31 closed unmerged | Do not merge wholesale |
| Merged feature/security work | All remaining PR-linked branches | Treat as merged; do not cherry-pick merely because original branch commits remain ahead in graph comparisons |

The full PR-to-branch mapping is available from GitHub's PR list. No additional source-control mutation was needed beyond closing PR #3 as a duplicate in PM-06.


### 15.12 PM-08 — Recovery and outstanding-risk remediation (18 Nov 2026)

**Status: PR #44 MERGED; EXACT-HEAD CI PASSED; FIRST BACKUP/RESTORE RUN PENDING. NO PRODUCTION SQL CHANGE OR DEPLOYMENT.**

#### Backup and restore workflow

PR #44 replaces the earlier silent-skip workflow with a required-secret, fail-closed backup pipeline. It requires these GitHub repository secrets:

1. `SUPABASE_DB_URL` — direct database connection URL
2. `SUPABASE_URL` — project API URL
3. `SUPABASE_SERVICE_ROLE_KEY` — server-side Storage export credential
4. `BACKUP_AGE_RECIPIENT` — public age recipient
5. `BACKUP_AGE_IDENTITY` — private age identity used by the workflow to verify/decrypt

The private age identity must also be stored outside GitHub in the owner's password manager/offline recovery store. Never commit it or include it in the release.

The bundle includes Supabase CLI role, application schema and application data exports; Auth users, identities and MFA factor data from managed Auth tables; Storage bucket configuration and downloaded object bytes; an encrypted archive, SHA-256 checksum and backup metadata.

Auth sessions and refresh tokens are deliberately excluded; users must authenticate again after recovery. Storage object metadata is recreated by uploading the backed-up bytes into the isolated local Storage API.

Before publishing the encrypted private GitHub release asset, the workflow decrypts and checks the archive, starts a disposable local Supabase stack, restores roles/schema/Auth/application data, restores Storage buckets and files, and verifies restored tables/users/buckets/objects. It also tests the pending PM-08 public-settings and PM-09 FK-index SQL patches only inside that isolated restore.

**Not yet verified:** GitHub secret presence, first successful scheduled/manual run, artifact/release creation, restore drill result and owner's offline copy of the age identity. The workflow now fails loudly if any required secret is missing. Do not claim backup readiness until the run is green and the owner confirms the age identity is stored independently.

#### Database security/performance patches prepared, not applied

- `docs/sql/pm-08-public-settings-least-privilege.sql` converts both public projection views to `security_invoker`, grants anon only the columns used by the views, adds public row-id=1 RLS policies, and revokes anon/authenticated EXECUTE on `get_effective_tax_policy(date)`.
- Current source review found that the public tax endpoint reads company settings through the server-side Supabase service, not the public RPC. No application source reference to the RPC was found.
- `docs/sql/pm-09-client-documents-uploaded-by-index.sql` adds the missing `client_documents(uploaded_by)` FK index.
- The PR workflow validates the backup helper syntax and workflow YAML only. The actual backup/restore job was skipped on pull requests, so these SQL files have **not yet been executed or tested** against a restored database. The manual backup workflow will apply them only inside the isolated local restore after the five repository secrets are configured. They are not production migrations and have not been applied to production.
- Do not remove the 66 advisor-reported unused indexes or consolidate the 23 multiple-permissive policies blindly. Several policies intentionally combine admin management with owner-specific client/affiliate access.

#### Paystack key-pair hardening

- Merged PR #44 makes production Paystack configuration fail closed if the public key and secret key prefixes indicate different environments, or if optional `PAYSTACK_ENV` conflicts with the pair.
- The admin-safe config response includes a boolean `keyPairConsistent` field and never returns key material.
- Regression coverage checks test/test, live/live, mixed pairs, explicit environment mismatch and placeholder values.
- Actual production key mode remains unverified because secret values were not read. No Paystack transaction was initiated. The change is not live until CI passes, PR merges and a separately authorised deployment occurs.

#### Stale smoke-test token

The Vercel production `EMAIL_SMOKE_TEST_TOKEN` record was edited to an empty value and its comment now states it is disabled/revoked. The environment-variable record could not be deleted because the connected Vercel controls expose no delete operation. It is inert while blank. No deployment was triggered.

#### Free-plan limitation: leaked-password protection

Current Supabase documentation states leaked-password protection is available on Pro and above. The production project remains on Free. This cannot be enabled through the connected controls on the current plan. Do not silently upgrade the project or introduce an unreviewed custom password service. Owner must approve a Supabase plan upgrade before enabling the native control in Auth settings. Until then, this advisor finding remains open.

#### Remaining release gates

- Configure the five GitHub backup secrets and run the manual backup workflow; require a green restore drill and store the age identity independently.
- Complete PM-02 migration-ledger reconciliation before any production migration.
- After the recovery gate, convert the two SQL patches into properly versioned migrations, test again and obtain separate production-change approval.
- Decide whether to upgrade Supabase to Pro to enable native leaked-password protection.
- Confirm Paystack key mode in Vercel without exposing secret values; test only with an approved test key pair.
- Browser-test embedded Paystack checkout and all portal/storage/support/affiliate flows using a preview or local test environment. No Vercel deployment is authorised by this PR.
- Production remains on the older READY deployment; merged source fixes are not live until the owner separately authorises deployment.

### 15.13 PM-09 — Owner-authorised production migrations without backup (18 Nov 2026)

**Status: PM-08 AND PM-09 APPLIED TO PRODUCTION AND VERIFIED. BACKUP WORK PAUSED. NO DEPLOYMENT.**

The owner explicitly instructed that the prepared database migrations proceed without waiting for backup/restore. The risk was acknowledged. No Supabase plan upgrade was approved. Secret keys remain in Vercel and were not copied into GitHub Actions or chat.

#### PM-08 — Public settings least privilege

Applied migration version `20261118034932`, name `pm_08_public_settings_least_privilege`.

- Set `public.public_affiliate_settings` and `public.public_tax_settings` to `security_invoker=true`.
- Restricted both views to anon public reads; authenticated SELECT on the views was revoked.
- Granted anon only the base-table columns needed by the projections.
- Added anon SELECT policies restricted to singleton row `id = 1`.
- Revoked `get_effective_tax_policy(date)` execution from `PUBLIC`, `anon`, and `authenticated`; retained `service_role`.
- Verification: both views report `security_invoker=true`; anon can SELECT both views (one row each); anon cannot read `company_settings.bank_account_number` or `affiliate_settings.min_payout_cents`; anon/authenticated cannot execute the tax RPC; service_role can.

#### PM-09 — Client documents FK index

Applied migration version `20261118034952`, name `pm_09_client_documents_uploaded_by_index`.

- Added `idx_client_documents_uploaded_by` on `public.client_documents(uploaded_by)`.
- Verification: index exists in production.

#### Remaining migration-history work

- The live remote ledger has 14 timestamped records: migrations 0014–0024 plus PM-08 and PM-09.
- Repository source filenames for every one of those 14 remote records now match the live versions after PR #48. PR #50 refreshed the handoff documentation.
- Legacy `0001`–`0013` remain in source but have no corresponding remote history rows. The legacy object inventory and 0013 logs are documented in §15.15 and `docs/database/MIGRATION_LEDGER_RECONCILIATION.md`.
- **Owner decision (18 Nov 2026): migration history repair is deferred.** Do not run `supabase migration repair`, `db push`, `migration up`, reset, replay old SQL or write directly to `supabase_migrations.schema_migrations` until the owner explicitly re-authorises this step.
- Do not let the open history gap block read-only audits, local code fixes or regression-test work that do not require schema changes. Any future schema change still requires a separately reviewed migration and explicit production authorisation.

#### Owner constraints

- Supabase Free remains in use; no upgrade.
- Backup work is paused until further notice. No GitHub backup secrets are to be configured. Secret keys remain in Vercel only. A Vercel metadata comment currently mentions a Supabase Vault copy of `ENCRYPTION_SECRET`; this was not verified and conflicts with the owner direction. Do not inspect, decrypt, create, delete or move any Vault/ Vercel secret until the owner explicitly resolves that discrepancy.
- The backup workflow is PR-validation-only: both schedule and manual dispatch triggers are removed. The production backup/restore job cannot run until the owner explicitly asks to restore a trigger.
- No Vercel deployment, production payment, or customer email was initiated.
- Further production migrations may proceed only after exact SQL review, targeted preflight, and post-migration verification. No destructive or broad replay operations.

### 15.14 PM-10 — Post-migration Supabase advisor recheck (18 Nov 2026)

**Status: PM-08/09 REMEDIATIONS VERIFIED. REMAINING ADVISOR FINDINGS REVIEWED; NO ADDITIONAL SQL CHANGES MADE.**

Security advisor snapshot at 2026-11-18 03:54 UTC:

- No remaining public SECURITY DEFINER view finding was returned for the two public settings views.
- No anon execution finding was returned for `get_effective_tax_policy(date)`.
- Five RLS-enabled tables have no policies: `api_rate_limits`, `email_delivery_events`, `email_outbox`, `portal_invitations`, and `service_agreements`. These are server-only tables; earlier grant review found anon/authenticated have no table SELECT grants. Keep them server-only; do not add client policies merely to silence the advisor.
- Four authenticated-executable SECURITY DEFINER helpers remain flagged: `commission_payment_is_settled(uuid)`, `get_current_affiliate_id()`, `get_current_client_id()`, and `is_admin()`. These are used by authenticated RLS/application authorization paths. Preserve until each caller, identity check, grants and regression tests are reviewed; do not blanket-revoke.
- Leaked-password protection remains disabled and is a Supabase Pro+ feature; owner declined upgrade, so this remains an accepted plan limitation for now.

Performance advisor snapshot:

- 67 unused indexes and 23 multiple-permissive-policy warnings.
- The new `idx_client_documents_uploaded_by` is included in the unused-index count because the project has little workload history. Do not drop it based on this snapshot.
- The multiple-permissive policies mostly combine admin management with client/affiliate owner access. Their OR semantics are intentional until proven otherwise. Do not consolidate them without role-based regression tests and query-plan evidence.

No further production SQL was executed during this advisor recheck.

### 15.15 Migration source reconciliation (18 Nov 2026)

**Status: REMOTE TIMESTAMPED MIGRATIONS 0014–0024 AND PM-08/09 NOW ALIGN WITH REPOSITORY FILENAMES. BASELINE 0001–0013 LEDGER GAP REMAINS OPEN.**

A repository-only reconciliation branch now contains exact-version filenames for all 14 remote ledger entries. The 0014–0019 files were moved from `supabase/production-rollout/` into `supabase/migrations/`; the 0020–0024 local timestamps were corrected to the remote ledger versions. The SQL statements were preserved. No database migration was executed in this phase.

A live catalog inventory of legacy files 0001–0013 found all expected object names: 29 tables, 105 indexes, 21 functions, 21 triggers and three views, with no missing names. This supports that the legacy baseline was applied, but does not prove exact definition equivalence. The actual applied version/time is unknown; source commit times are not a safe substitute. Do not replay these migrations or guess a migration version. The official CLI history-repair step remains pending authoritative historical evidence and a no-replay dry run. See `docs/database/MIGRATION_LEDGER_RECONCILIATION.md`.

### 15.16 Change log


| Version | Date | Change |
|---|---|---|
| 1.0 | 18 Nov 2026 | Initial read-only project takeover, PRD, architecture map, live infrastructure audit, risk register, roadmap and release checklist. |
| 1.1 | 18 Nov 2026 | Completed PM-01 branch/PR comparison, recorded unmerged dispositions, and added Vercel Hobby commercial-use caution. |
| 1.2 | 18 Nov 2026 | Completed PM-02 read-only migration reconciliation audit; documented repository/remote version drift and migration-operation block. |
| 1.3 | 18 Nov 2026 | Added a gated, non-production-first migration-history reconciliation plan; no database or application changes authorised or executed. |
| 1.4 | 18 Nov 2026 | Added Phase A backup/recovery gate findings and recorded the embedded Paystack checkout work in draft PR #37. |
| 1.5 | 18 Nov 2026 | Recorded owner deferral of backup work, successful merge of embedded Paystack checkout PR #37, CI evidence, and the remaining browser/release checks. |
| 1.6 | 18 Nov 2026 | Rechecked live Supabase security/performance advisors, server-only grants, public view/RPC definitions, production environment-variable names, Paystack configuration fallback logic and Vercel deployment state. |
| 1.7 | 18 Nov 2026 | Recorded PM-05 source-level security review, merged checkout-resume and production tax fail-closed fixes (PR #39), fatal server error handling fix (PR #40), exact-SHA CI evidence and refreshed Vercel/Supabase state. |
| 1.8 | 18 Nov 2026 | Rechecked Vercel Analytics/Speed Insights draft PRs, confirmed #1/#3 duplicate implementation, closed #3 without deleting its branch, retained #1/#2 as unmerged drafts, and updated the agent handoff. |
| 1.9 | 18 Nov 2026 | Compared all 42 non-main branches with main, mapped every PR-linked branch to its PR disposition, identified Stage-env as the only orphan branch (133 commits behind), and completed PM-07 without deleting branches. |
| 1.10 | 25 Nov 2026 | Audited admin services/subscriptions and pricing against live Supabase; fixed recurring renewal scheduling/cadence, service status management, client visibility, false environment status display, pricing error handling and package reference counts; exact-head CI #305 passed on PR #66; no merge or deployment. |
| 1.11 | 25 Nov 2026 | Implemented consent-based Paystack recurring billing with encrypted reusable authorizations, card-only consent checkout, linked initial service invoices, monthly/quarterly/annual collection, idempotent retries/webhook settlement, provider-side authorization deactivation, client/admin status visibility and a single daily Vercel Hobby cron. Applied and verified Supabase migration 20261124232558; tables empty and RLS forced. Exact-head CI #370 passed on source head 8e7fe14; no live charge, merge or deployment. |
| 2.0 | 18 Nov 2026 | Prepared fail-closed encrypted backup/isolated restore workflow, Auth and Storage export/restore helpers, Paystack key-pair consistency guard, public settings least-privilege SQL test, missing FK index test, and blanked the revoked Vercel smoke token. Recorded Free-plan leaked-password protection limitation and all unverified gates. |
| 2.1 | 18 Nov 2026 | Merged PR #44 after exact-head CI passed TypeScript validation, regression tests, production build and backup workflow validation. Clarified that the production backup/restore job was skipped on PR and awaits required repository secrets. No deployment or production SQL change. |
| 2.2 | 18 Nov 2026 | Corrected PM-08 evidence: PR validation covered JavaScript syntax and workflow YAML only; the isolated database restore and pending SQL patches had not run. |
| 2.3 | 18 Nov 2026 | Recorded owner-approved PM-08 and PM-09 production migrations and verification, corrected migration-history drift status, and paused backup work at owner request. |
| 2.4 | 18 Nov 2026 | Merged PR #47 after CI passed; added exact-version PM-08/09 migration files, removed the scheduled backup trigger, updated agent rules, and confirmed the key 0013 schema objects exist although its ledger entry is missing. |
| 2.5 | 18 Nov 2026 | Re-ran Supabase security and performance advisors after PM-08/09; documented remaining server-only RLS tables, authenticated SECURITY DEFINER helpers, Free-plan leaked-password limitation, 67 unused indexes and 23 multiple-permissive policies. |
| 2.6 | 18 Nov 2026 | Reconciled repository filenames for all 14 remote timestamped migration records; inventoried legacy 0001–0013 objects (no missing names); documented the unresolved historical baseline ledger entry and safe CLI-only repair requirement. |
| 2.7 | 18 Nov 2026 | Found production Postgres logs recording two successful executions of migration 0013; documented the exact history-only CLI repair for legacy versions 0001–0013 without replaying SQL. |
| 2.8 | 18 Nov 2026 | Completed PM-11 read-only live readiness audit; verified four caller-bound SECURITY DEFINER helpers and server-only grants, reviewed document-storage policies and payment/outbox controls, corrected stale migration/backup handoff status, and recorded remaining end-to-end/provider checks. |

---


### 15.17 PM-11 — Read-only live readiness audit (18 Nov 2026)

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


## 15.12 Portal remediation — draft PR #52 (19 November 2026)

**Baseline:** GitHub `main` at `8f6030abc533d70ab24500036c1384d3db362b0e`.  
**Working branch:** `fix/portal-remediation-2026-11-19`.  
**Review:** [Draft PR #52](https://github.com/netignitespace-design/AVIOCLOUD/pull/52).  
**State:** PR #52 squash-merged to `main` as `b56b976261bfd90a97a4e6ef90e9d106bb704057`; final head `9321fd2a9825623f4b27aa55476fadf136af9c51` passed exact-head CI #230. Preview `dpl_8apHgRLfA1kTFjzX2dJTWsBEpw8W` is READY. After the owner explicitly requested production release, production deployment `dpl_73wjgfqyq7BVBFUomhHPaW2e7asD` was built from the same merged application SHA and reached **READY**. Vercel assigned `www.aviocloud.space`, `aviocloud.space` (308 redirect to www) and `aviocloud.vercel.app`. The temporary Ignored Build Step override (`exit 1`) was restored to `exit 0` immediately after deployment creation. Project SSO protection remains `all_except_custom_domains`, so verified custom domains are not subject to preview SSO.

### Source remediation

The following audit findings have targeted source changes in PR #52:

- **DEF-01 — invoice balances and settlement actions:** zero balances are preserved with nullish fallbacks; Paid invoices display zero due and are excluded from Paystack/EFT actions, including the printable invoice action. Both desktop and mobile billing views were updated.
- **DEF-02 — affiliate CSV export:** replaced the unauthenticated anchor navigation with a Bearer-authenticated, `no-store` fetch, CSV content-type validation and blob download. The server route still requires `requirePortalAuth` and `requireAdminAuth`.
- **DEF-03 — dashboard retry cache:** passes the current session token and the correct cache key to `clearSessionDashboardCache`.
- **DEF-04 — portal selector privacy/accessibility:** removed the email from the sign-out label and added keyboard activation semantics to the role cards.
- **DEF-06 — affiliate data lifecycle:** token guards, no-store fetches, stable callback dependencies, debounced search and abort of stale search requests.
- **DEF-07 — simulated settings saves:** removed fake timeout-based success. The notification and security tabs now state explicitly that these controls are not connected to persistent settings and no changes were saved. No new backend settings endpoint was created.
- **DEF-08 — notification read state:** client/admin UI state is updated only after a successful API response; failures trigger a refresh rather than a false read state.
- **DEF-09 — keyboard interaction:** dashboard navigation rows support keyboard activation. Client rows and follow-up cards no longer rely on clickable non-semantic containers; explicit Profile/Manage actions remain available.
- **DEF-10 — small UI corrections:** services breadcrumb added, linked-record text contrast improved, and the embedded Paystack modal prevents dismissal while verification is running.

**DEF-05 — auth-page design fragmentation is ADDRESSED IN SOURCE.** Login, Reset Password, Affiliate Activation, Pending Activation and Access Denied now use a shared, scoped monochrome authentication surface with light/dark variants, neutral controls and restrained AVIO orange focus accents. The PasswordInput visibility control uses the AVIO accent. CSS is scoped to `.auth-page` and `.auth-card`; public marketing pages are not targeted. Visual correctness still needs browser review.

### Validation and release status

- A new `scripts/test-portal-remediation.ts` regression check was added to the existing `bun run test` chain.
- Exact-head GitHub Actions CI run [#226](https://github.com/netignitespace-design/AVIOCLOUD/actions/runs/44422029024) for SHA `17ca26804a1f3c1b8447a508fe79a0f0f94a8cb8` completed successfully: dependency installation, TypeScript validation, full regression suite (including financial, auth, accessibility, and scoped auth-design checks) and production Vite build all passed.
- Latest backup workflow run [#26](https://github.com/netignitespace-design/AVIOCLOUD/actions/runs/44422029025) completed validation; encrypted backup/restore was **skipped**. No backup was performed.
- Production Vercel build completed successfully: `tsc --noEmit && vite build`; 2,205 modules transformed and static assets emitted. Deployment state verified `READY`.
- Production aliases confirmed: `www.aviocloud.space`, `aviocloud.space`, `aviocloud.vercel.app`.
- Initial Vercel runtime scan (15-minute window, errors/fatal/warnings) returned no log records. This is not proof of zero client-side errors or successful user journeys.
- No browser/Playwright visual verification or authenticated end-to-end workflow verification was performed.
- No Supabase schema, data, RLS, grants, Auth settings or Storage changes were made.
- No migrations, backups, secret reads, customer emails, invitations, payments, refunds or payouts were performed. The Vercel Ignored Build Step setting was temporarily overridden for the production build and restored immediately.
- `vercel.json` confirms Git deployment automation remains disabled. Initial preview `dpl_F3ZPiWgSmvWeFG6VtDXQLEPy7nSK` was cancelled before build. Preview `dpl_8apHgRLfA1kTFjzX2dJTWsBEpw8W` and production deployment `dpl_73wjgfqyq7BVBFUomhHPaW2e7asD` both reached `READY`; production aliases were assigned to `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`. The original Ignored Build Step `exit 0` setting was restored after deployment creation. No further production deployment is authorised without a new instruction.

### Next required steps

1. Owner to verify the live custom production domain and report any portal access errors.
2. Run controlled smoke tests for public enquiry, admin login, client invitation/login, affiliate access, billing display and navigation.
3. Keep migration-history repair and backups deferred until separately authorised; do not run production SQL or schema changes as part of portal smoke testing.
4. Preview environment inventory (decryption disabled) showed no preview-target application variables; preview remains visual-only. Do not copy production secrets into Preview.
5. Initial runtime scan returned no error/fatal/warning log records; continue monitoring after real user traffic. No browser or authenticated end-to-end test has yet been completed.
6. Do not perform another production deployment, promotion or rollback without a new explicit instruction.

---

## 16. Agent handoff — mandatory starting instructions

**You are working on AVIO CLOUD, not a greenfield application.** Read this master before touching code. Preserve existing architecture and UI. Verify current state rather than trusting old claims. Use the current GitHub `main` SHA as the code baseline and live Supabase/Vercel/Resend state as the runtime baseline.

**Current owner direction (19 Nov 2026):** no plan upgrades; backups remain paused; keys remain in Vercel only. PRs #48–#50 are merged. PR #52 portal remediation is merged and deployed to production as READY deployment `dpl_73wjgfqyq7BVBFUomhHPaW2e7asD` from app commit `b56b976`; the production custom domains are assigned. No further production deploy without a new explicit owner instruction. `vercel.json` Git auto-deploy remains disabled. Legacy 0001–0013 objects and the successful 0013 production log executions are evidenced, but the owner has explicitly deferred the history-only CLI repair. Do not run `supabase migration repair`, `db push`, `migration up`, reset, replay legacy SQL or write directly to migration history until the owner re-authorises. All 0014–0024 and PM-08/09 source filenames align with the live ledger. PM-11 reviewed the four authenticated SECURITY DEFINER helpers: their caller checks, pinned search paths and anon-denied grants are intentional; do not blanket-revoke. Five RLS/no-policy tables are confirmed server-only by grants. Client document policies are private and ownership-scoped; the private ticket-attachments bucket is not yet used by the application. The Paystack, outbox and auth source paths contain key controls but still require controlled end-to-end tests. No secret values were read. A Vercel metadata comment about an ENCRYPTION_SECRET copy in Supabase Vault is unverified and conflicts with the owner direction; do not inspect or modify either secret store without clarification. PR #1/#2 remain stale drafts; #3 is closed duplicate. Continue safe source audits and local fixes; never deploy beyond the single owner-authorised preview without new approval.

For each task:
1. Identify the requirement/risk IDs from this document.
2. Read the relevant source modules, migrations and tests.
3. Recheck the live provider state if the change affects production configuration.
4. State the intended effect and blast radius before a mutation.
5. Implement the smallest safe change in an isolated branch/commit.
6. Run relevant tests and exact-SHA CI.
7. Compare expected and actual DB/security/provider behaviour.
8. Update this master, tracker and decision/evidence log.
9. Do not deploy without explicit owner approval.

**Never describe an item as complete without evidence.** Use “implemented in source”, “merged”, “applied in database”, “deployed”, “browser verified” and “production verified” as separate status states.

---

### Release addendum — 19 November 2026: PR #53

- PR #53 (`Consolidate portal settings navigation`) was squash-merged to `main` as `707740709bf58d624ea8e460f4a599acce5c88af`.
- Removed the duplicate Settings item from the client and admin sidebars. The Settings links in the profile dropdowns and their existing routes/pages remain. Affiliate navigation had no duplicate entry and was not changed.
- Exact PR-head CI passed: TypeScript validation, regression tests and Vite production build. The production deployment build also completed successfully.
- Production deployment: `dpl_DAfnStKCZ16y3ANWsdadKpdafX4N`, READY, from the merge commit above. Production aliases assigned: `www.aviocloud.space`, `aviocloud.space`, `aviocloud.vercel.app`.
- The Ignored Build Step was temporarily set to `exit 1` to permit the manually authorised production build, then restored to `exit 0`. Git auto-deploy remains disabled.
- `https://www.aviocloud.space` returned HTTP 200 and the expected application HTML. Deployment-scoped runtime error/fatal/warning scan returned no records. This is not a browser-level verification of authenticated portal interactions.
- No Supabase/database changes, payments, customer emails/invitations, or backup/restore operations were performed.

*End of AVIO CLOUD Project Master v3.7.*


---

## 18. PM-12 — Phase 2 schema implementation draft (19 November 2026)

**Status: IMPLEMENTED AS REVIEW ARTIFACT IN AN ISOLATED BRANCH ONLY. NOT APPLIED TO SUPABASE.**

- Branch: `feat/pm12-project-workspace-schema`, based on the observed `main` SHA `27895e81423067d184f9df188c75addd0b976530`.
- Draft SQL: `supabase/production-rollout/pm_12_unified_project_workspace_schema.sql`.
- Product specification: `docs/PROJECT_WORKSPACE_SPEC.md`.
- The SQL adds client-owned service requests and append-only request events; additive project origin/request/priority/assignee fields; relational weighted milestones; project messages and activity; same-client document/project linkage; Revisions stage alignment; and a service-role-only, invoker-security atomic request-approval function.
- New public tables have RLS enabled, authenticated SELECT-only grants, explicit admin/client visibility policies, no anon access and no browser-side write grants. Historical event/message/activity rows are protected against UPDATE/DELETE by a trigger. Requester-to-client and request-to-project ownership, as well as project/document ownership, are enforced by composite foreign keys.
- Existing projects and documents are preserved; invoice/payment/tax/CRM conversion logic, Auth settings and Storage buckets are untouched.
- This file is deliberately a review SQL artifact under `supabase/production-rollout`, not a numbered Supabase migration. The Supabase skill requires generating formal migration filenames with `supabase migration new`; the CLI/migration-history gate is not being run because legacy migration-history repair remains deferred. Formal migration generation must happen after that gate is explicitly re-authorised.
- No application source code, live database schema/data, RLS, grants, Storage, Auth, provider settings, Vercel configuration, Git auto-deploy, backups, payments, customer emails/invitations, merge or deployment was changed.
- No Strix scan was run; the owner asked to skip Strix for now.
- **Validation status:** The complete SQL draft was applied successfully to an isolated PostgreSQL 17.12 container using a synthetic baseline fixture based on the inspected live table/constraint definitions. The schema application step passed. GitHub Actions PM-12 isolated SQL validation runs #15 and #16 passed against exact tested commit `f6963eb94999c91acbcc128f81a20726f5de5091`. Runtime assertions cover request/project origin consistency; same-client document/project FK enforcement; authenticated SELECT-only and service-role approval grants; client A/client B/admin visibility for requests/events/messages/activity; denial of cross-client, unauthorised-admin and suspended-client approval; append-only UPDATE rejection for request events, project messages and project activity; sequential approval retry idempotency; and a true two-session concurrent approval race returning the same project ID and creating exactly one project. This is isolated PostgreSQL evidence, not a full clone of Supabase Auth/RLS helpers or a live Supabase branch. Production execution remains unapproved.
- **Independent SQL review corrections:** the draft preserves actor UUIDs in append-only history without `ON DELETE SET NULL` FKs (which would attempt forbidden history updates), changes history-parent FKs to `ON DELETE RESTRICT`, and enforces that `origin='client_request'` requires a linked request while `origin='admin_created'` requires no request link. All three corrections are included in the isolated PostgreSQL test runs.
- **Remaining gates:** application API/frontend implementation requires a separate owner go-ahead; formal migration creation/application requires separate approval and resolution of the deferred migration-history gate; production release requires its own approval. Before execution, repeat the live object/stage preflight and confirm recovery-risk acceptance. Do not repair migration history, apply production SQL, merge or deploy without separate approval.

## 18.1 PM-12 — Supabase-specific security review (19 November 2026)

**Review type:** read-only production introspection and advisor review; no PM-12 SQL applied.

### Live preflight and compatibility

- Supabase project pplamrgldcnslslmhdoo is ACTIVE_HEALTHY, PostgreSQL 17.11.0.003.
- Fresh preflight confirms all five PM-12 tables are absent; none of the six proposed projects columns exists; client_documents.project_id is absent; live project count is **0**.
- The existing projects_stage_check is exactly the expected legacy list without Revisions. The PM-12 SQL drops/recreates this named constraint to add Revisions; the zero-row project table means no existing project row requires data conversion.
- Existing identity definitions match the SQL assumptions: client_profiles.user_id is unique and nullable; admin_users.role is constrained to super_admin, admin, operator; admin_users.is_active is the active-state flag.
- Existing get_current_client_id() is SECURITY DEFINER, pinned to search_path=public, pg_temp, and returns only the current user's active client profile. Existing is_admin() is SECURITY DEFINER, pinned to the same path, and checks an active admin_users row. Both use auth.uid() and match the new client/admin RLS predicates. Authenticated users cannot CREATE objects in public, reducing search-path object-shadowing risk. These are existing helper functions; PM-12 adds no new SECURITY DEFINER function.
- Existing project, document and deliverable RLS policies were read and are consistent with the client-profile/admin helper model. Existing grants show authenticated SELECT and server service_role DML on the relevant base tables.

### PM-12 policy and privilege review

- The SQL gives authenticated only SELECT on the five new tables, scoped by explicit owner/admin and visibility RLS policies. anon and PUBLIC receive no table access. The server service_role receives required DML; the approval RPC has EXECUTE revoked from PUBLIC, anon and authenticated, then granted only to service_role.
- The approval function is SECURITY INVOKER, uses a pinned search_path=pg_catalog, public, and verifies the supplied actor against the live client/admin tables. Because server service_role bypasses RLS, every API route must independently verify the bearer session with Supabase Auth and derive actor/client IDs from the verified session; never accept these IDs or role from the request body.
- Supabase's 30 October 2026 Data API change requires explicit grants for new public tables. The PM-12 draft includes explicit authenticated SELECT and service-role DML grants, which satisfy the required table-visibility grants without granting anon or browser writes. The connector does not expose the project's dashboard-level Data API setting, so no global exposure setting was changed or claimed verified. See https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically.
- The three composite parent unique keys (client_profiles(id,user_id), service_requests(id,client_id), projects(id,client_id)) support database-enforced same-owner foreign keys. The unique projects.service_request_id key guarantees one project per request. These are intentional integrity indexes, not candidates for removal. The additional projects(client_id,updated_at DESC) index complements the existing projects(client_id) index for ordered client project reads.
- ON DELETE RESTRICT on request/project history and project-document links intentionally prevents deleting records with audit history or linked documents. The application should archive/close rather than hard-delete business records; a future admin cleanup workflow must explicitly unlink eligible documents only where policy permits.

### Fresh production advisors (baseline only)

- **Security:** 5 INFO findings for server-only RLS/no-policy tables (api_rate_limits, email_delivery_events, email_outbox, portal_invitations, service_agreements); 4 WARN findings for existing authenticated-callable SECURITY DEFINER helpers (commission_payment_is_settled, get_current_affiliate_id, get_current_client_id, is_admin); 1 WARN for leaked-password protection disabled. No new PM-12 objects exist in production, so these are baseline findings, not PM-12 findings. The helper warnings remain documented/intentional; do not blanket-revoke them. Leaked-password protection remains unavailable on the current Free plan; no upgrade attempted.
- **Performance:** 64 INFO unused-index findings and 23 WARN multiple-permissive-policy findings; no unindexed-FK finding returned. These are existing low-traffic/baseline findings. Do not drop indexes or consolidate policies without query/behaviour equivalence tests.
- No isolated Supabase branch was created because branch compute may incur cost and the user has not approved a paid resource. The actual PM-12 tables/policies cannot be exercised against production until a separately approved migration exists. The disposable PostgreSQL suite remains the evidence for the draft's synthetic RLS model, not a substitute for production execution tests.

**Disposition:** read-only Supabase-specific review is complete. No production schema, data, grants, RLS, Auth, Storage, migration history, backup, merge or deployment changed. PM-12 remains a draft review artifact. Application source implementation and production migration are separate approval gates.


## 18.2 PM-12 — Unified client service requests and project workspace (19 November 2026)

**Status: DATABASE SCHEMA APPLIED AND POST-CHECKED IN PRODUCTION; APPLICATION SOURCE COMMITTED TO DRAFT PR #57; NOT MERGED, NOT DEPLOYED, NOT BROWSER VERIFIED.**

- Working branch: `feat/pm12-project-workspace-app`.
- Draft PR: [#57 — unified client service requests and project workspace](https://github.com/netignitespace-design/AVIOCLOUD/pull/57).
- PM-12 schema migration: `20261119045019_pm_12_unified_project_workspace`, applied through the connected Supabase migration operation on 19 Nov 2026.
- Formal migration file: `supabase/migrations/20261119045019_pm_12_unified_project_workspace.sql`.
- Original reviewed SQL artifact SHA: `7115c10c856061c58405af924dcb05cefac76ec4`.
- Legacy PM-02 history gap: versions `0001–0013` remain absent from the remote ledger. The user instructed us to move on rather than block PM-12 on the unavailable CLI repair. Do not run CLI `db push`, `migration up`, reset or history repair until the legacy gap is reconciled.
- No backup was created; the owner’s backup pause remains in effect.

### Database application and verification

- Preflight observed PostgreSQL 17.11, required base tables and identity helpers present, zero existing projects and client documents, no PM-12 table/column collisions, no duplicate `(client_profiles.id,user_id)` pairs, and no unrecognised project stages.
- Supabase recorded migration version `20261119045019` with name `pm_12_unified_project_workspace`.
- Verified all five new tables exist: `service_requests`, `service_request_events`, `project_milestones`, `project_messages`, and `project_activity`.
- Verified additive project columns and `client_documents.project_id` exist.
- Verified RLS is enabled on all five new tables and each has its intended authenticated SELECT policy.
- Verified authenticated receives SELECT only, no anon grants are present, and service_role has server-side DML grants.
- Verified `approve_service_request_and_create_project` is SECURITY INVOKER, executable by service_role and not executable by authenticated.
- Security advisor still reports the pre-existing findings: five server-only RLS/no-policy INFO findings, four existing SECURITY DEFINER helper warnings, and leaked-password protection disabled. No new PM-12 finding was reported in the returned advisor set.
- This was a schema/catalog/grant post-check, not authenticated end-to-end RLS testing.

### Application source implementation

- Added `server/projectWorkspaceRoutes.ts` and registered its routes from `server/portalRoutes.ts`.
- Client service submission uses authenticated `/api/portal/service-requests`, derives client/Auth identity from the verified session, validates the service catalogue/package and applies per-client idempotency.
- Client Projects separates submitted requests from approved projects, supports clarification responses and proposal decisions, and calculates progress from milestone weights.
- Client-safe DTOs omit internal messages/events, actor UUIDs, internal assignment and priority metadata.
- Admin Projects supports the request queue, validated status changes, assignment, manual project creation for existing clients, project stage/priority/owner changes, weighted milestones, client-visible updates and admin-only notes.
- Request approval uses the atomic service-role-only RPC. Admin external approval requires an auditable reason.
- No public marketing pages, CRM prospect conversion, invoice/payment/tax logic, email/invitation workflows or Storage buckets were changed.

### Validation evidence

- AVIO CLOUD CI #44458282645 passed TypeScript, regression tests and Vite build on application source SHA `763547378b23023951ab08bf6e5b0906cb451215`.
- PM-12 isolated PostgreSQL run #44458282639 passed constraints, grants, RLS, ownership, append-only, idempotency and concurrent approval assertions on that same source SHA.
- Backup workflow validation #44458282644 passed its helper/workflow checks; encrypted backup and restore were skipped. No backup was created.
- The subsequent PR commits are documentation/migration-packaging updates; rerun CI against the final PR head before merge.
- No authenticated browser smoke test, production client journey or production admin journey has been run.

### Remaining scope and release gates

1. PR #57 remains draft/unmerged. The app implementation is not in production and must not be described as live.
2. Authenticated client/admin browser tests remain mandatory: request creation, owner isolation, internal-note secrecy, request status lifecycle, approval idempotency, manual project creation, stage updates, milestone-weighted progress and project messaging.
3. Project document linking exists in the schema, but project-file UI is not implemented. Invoice-line/project association remains deferred. Notifications and realtime delivery are not implemented; the initial version uses authenticated refreshes.
4. The legacy PM-02 0001–0013 migration-history gap remains. The PM-12 migration is recorded remotely, but future CLI migration workflows must not be used until the legacy ledger is reconciled.
5. Backups remain paused; no backup/restore was run. Strix remains skipped at the owner's request.

**Release decision: NOT READY TO DEPLOY.** The database prerequisite is complete. The remaining critical gates are final-head CI, authenticated client/admin browser verification, PR review/merge authorization, and a separately authorized Vercel preview/production release.

## 19. PAY-03 — Embedded Paystack checkout (19 November 2026)

**Status: MERGED AND DEPLOYED TO PRODUCTION; EXACT-HEAD CI PASSED; PRODUCTION DEPLOYMENT READY; PAYMENT-PROVIDER BROWSER FLOW NOT VERIFIED.**

### Owner decision

The owner's 19 November instruction supersedes the earlier hosted-checkout decision in §2.2: customers must complete card payment while remaining on AVIO CLOUD. Paystack's secure InlineJS v2 popup/iframe is the approved approach. AVIO CLOUD must not collect or store card details, and no custom card-entry form is to be built.

### Implementation

- Branch: `fix/embedded-paystack-checkout-2026-11-19`.
- Draft PR: [#59 — keep Paystack checkout inside AVIO CLOUD](https://github.com/netignitespace-design/AVIOCLOUD/pull/59).
- Public managed-service onboarding now receives the server-generated Paystack access code and resumes it through InlineJS v2; the former `window.location.href = checkoutUrl` hosted redirect has been removed.
- Client portal invoice checkout continues to use InlineJS v2 and now uses Paystack's `onSuccess`, `onCancel` and `onError` callbacks. A successful callback triggers server-side verification and the existing settlement/fulfilment workflow.
- Server initialization no longer sets a redirect `callback_url` for this inline flow.
- Public checkout APIs return only the access code, transaction reference and necessary session metadata. They no longer return the hosted authorization URL. The authorization URL remains stored server-side in `checkout_sessions` for operational/reconciliation compatibility; no schema change was made.
- Existing active sessions are reused only when they contain an access code. Older active sessions without one are not exposed to customers; the application initializes a fresh transaction and leaves the historical row untouched.
- Placeholder test-mode sessions remain clearly marked as test-pending; they do not create a hosted redirect.

### Preserved controls and scope

Server-side transaction initialization and verification, signed webhook processing, invoice ownership checks, authoritative ZAR amount/currency checks, settlement idempotency and payment fulfilment remain in place. No live charge, refund or payout was initiated. No database/schema/RLS/grant/Auth/Storage change, secret change, customer email/invitation, or backup/restore was performed. The owner approved a temporary ignored-build-step override for preview and production release; it was restored to `exit 0` after deployment. Git auto-deploy remains disabled.

### Validation and release gates

- Source diff inspected against `main` SHA `15c733e26b39667e6043d1a3d7b1f07c3c41ee83`.
- Regression assertions were updated to require no hosted checkout URL in public API responses and to check embedded checkout use in both public onboarding and client billing.
- Exact-head GitHub CI passed for commit `7246aa7eb82b4c3480017c6fd895eeb7bbac7362`: TypeScript validation, configured regression suite, and production build all succeeded. Vercel preview deployment `dpl_AKCm5D9YPgXjL269zYtpcorRWdXW` reached READY. Preview browser interaction and Paystack test-mode payment verification remain outstanding; no payment was initiated.
- PR #59 was merged into `main` as `3eb0befc4cd11bd7b366744f95f8c8d18cb0b147`. Production deployment `dpl_4HeAyutNcwEA2cqv2m9igBfnuzeU` reached READY and Vercel assigned `www.aviocloud.space`, `aviocloud.space`, and `aviocloud.vercel.app`. The temporary ignored-build-step override was restored to `exit 0`; Git auto-deploy remains disabled. No browser or Paystack test-mode transaction was run, so provider checkout behaviour remains unverified in a real browser.

*This addendum records source implementation only; it does not claim the checkout is live or production verified.*


## 20. ONB-01 — Google AI Studio onboarding and checkout redesign (20 November 2026)

### Owner direction

The owner approved a balanced premium-minimal visual direction with adaptive light/dark backgrounds and subtle motion. The aim is to improve the full enquiry-to-managed-client journey, not to replace the existing React/Express/Supabase architecture or weaken payment/authentication controls.

### Source implementation observed

Commit 1f51c9ba8eead6e7de192845fa1bbfaa0a4370fc was pushed directly to main; it is not a pull request and is therefore already committed to the default branch. The commit changes 31 files (7,749 additions / 2,076 deletions).

- **Design/custom enquiry:** src/components/DesignInquiryModal.tsx now presents a four-step flow: service selection, project brief, contact details and review. It posts to the existing /api/design-leads endpoint. No customer account or checkout is created for these enquiries; they remain CRM leads.
- **Managed-service onboarding:** src/components/ManagementOnboardingModal.tsx now uses plan, details, review and payment stages. Custom scoping requests go to /api/management-leads; standard packages use the existing /api/services/checkout-direct order/invoice endpoint.
- **Dedicated checkout:** src/pages/CheckoutPage.tsx adds the /checkout route. Managed Hosting package cards link to this route, while other service CTAs still open the onboarding modal. The two entry points share the new onboarding components but retain separate page/modal state and orchestration.
- **Shared UI:** new components under src/components/onboarding/ provide the stepper, package cards, pricing helpers, order summary, payment panel and confirmation view. OnboardingModalShell.tsx and onboarding styles were updated.
- **Payments:** card checkout resumes the server-issued Paystack access code using InlineJS v2 and sends the returned reference to the existing /api/services/charge-token endpoint for authoritative server-side verification and settlement. EFT is represented as pending; it is not shown as paid. No card fields were added to AVIO CLOUD.
- **Portal orientation:** the client overview gained a first-visit orientation card. The initial copy incorrectly referred to live staging deliverables; the review correction replaces that with capabilities currently represented by the project workspace.
- **Supabase configuration:** server.ts, server/supabase.ts, src/lib/supabase.ts and vite.config.ts add environment-value cleaning and guards intended to prevent public keys being used as service-role credentials. Local-development package/tax fallback is explicitly limited to non-production and non-test environments; production paths remain fail-closed when privileged Supabase access is unavailable.

### Data and scope review

- AI Studio changed tracked server/data/portal-db.json by approximately 3,600 added lines and 654 removed lines. This is local JSON-backed database state, not an onboarding UI artifact. PR #60 restored this file to the exact blob from the pre-AI Studio parent commit ba4a714f5a2123e84386e2934a36067ee0b5cba7; do not deploy the AI Studio-modified version.
- No Supabase migration, production database/schema/data/RLS/grant, Auth, Storage, provider setting, secret, payment, customer email/invitation or backup/restore change was made for ONB-01.
- The new /checkout page and modal remain two entry points for managed onboarding. Their behaviour must be kept aligned and both must be tested.
- The project overview must not promise live staging preview/deliverable functionality that is not currently implemented.

### Validation evidence and release status

- Vercel preview deployment dpl_HX5k7HyCcKJqBfDErFSa2KcKmFuk for exact SHA 1f51c9ba8eead6e7de192845fa1bbfaa0a4370fc reached READY. The build ran bun install (no lockfile changes), tsc --noEmit and vite build; all completed successfully.
- The initial preview attempt dpl_C6xNDtHhKsBdr1RDDRV4BAWA1xEm was cancelled by the intentional Ignored Build Step exit 0. A temporary exit 1 override was used for the successful preview build and then restored to exit 0.
- The original direct-to-main AI Studio commit 1f51c9ba8eead6e7de192845fa1bbfaa0a4370fc had no GitHub Actions run/status. PR #60 then ran exact-head CI #288 on the reviewed tree; TypeScript validation, regression tests and production build all passed.
- No browser visual review, mobile layout review, authenticated client/admin/affiliate journey, invitation-email delivery, EFT reconciliation or Paystack test-mode transaction has been performed. A READY build is not proof of functional or production correctness.
- Production deployment dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe from commit 50ce98936acedd3342934f825b9c5063250eef17 is READY and aliases are assigned. ONB-01 is deployed. The owner explicitly authorised this release. Git auto-deploy remains disabled; Vercel Ignored Build Step was restored to exit 0 after manual release work.

### Remaining acceptance gates

1. COMPLETED — PR #60 merged after exact-head GitHub CI #288 passed.
2. Review both managed-service entry points (/checkout and the modal) for matching package selection, invoice amount, VAT display, EFT pending state, card retry/cancel/error states and invitation confirmation.
3. Verify design enquiries create one CRM lead, preserve referral attribution, and do not create accounts or invoices.
4. Verify server-side order/invoice amount and currency remain authoritative; no browser-supplied amount is trusted.
5. Verify Paystack test-mode checkout in a browser and confirm success is only shown after server-side verification. Do not run a live charge.
6. Verify invitation activation and client first-login flows using controlled test identities; do not send invitations to real customers.
7. Confirm mobile/desktop layouts and remove any copy that promises unsupported staging/file features.
8. COMPLETED — deployed manually to Vercel production as dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe; aliases assigned, aliasError null, and no runtime errors returned in the queried 15-minute window.


### Post-deployment status — 20 November 2026

- PR #60 merged as 50ce98936acedd3342934f825b9c5063250eef17 after CI run #288 passed all checks.
- Production deployment dpl_8kdLEP5rwvNEPQB8ApkAemtbWTCe is READY and assigned www.aviocloud.space, aviocloud.space and aviocloud.vercel.app.
- Vercel runtime log and runtime error queries returned no records in the selected 15-minute window. No HTTP/browser test could be completed through the available web inspection path, and no customer-facing functional flow was exercised.
- Paystack test-mode checkout, invitation activation, CRM lead persistence and mobile/desktop visual review remain outstanding. Do not make a live payment.
- The temporary Vercel Ignored Build Step override was restored to exit 0; Git auto-deploy remains disabled.


## 21. PAY-04 — AVIO-branded card-only public checkout (20 November 2026)

**Status: IMPLEMENTED ON AN ISOLATED BRANCH; EXACT-HEAD CI PASSED; VERCEL PREVIEW READY; NOT MERGED OR DEPLOYED.**

### Owner decision
The owner approved Option A: remove manual EFT from the customer-facing managed-service checkout and present a branded AVIO CLOUD payment step while retaining Paystack-hosted secure card entry. Do not build AVIO CLOUD card-number, expiry or CVV inputs. Paystack InlineJS remains responsible for collecting card details; its secure payment window may still be provider-controlled.

### Source changes
- Branch: `feat/branded-card-only-checkout-2026-11-20`.
- Shared `CheckoutPaymentPanel` is now card-only and uses AVIO CLOUD checkout styling, a clear payment total, card-brand indicators, Paystack security explanation, payment/retry/status states and the existing test-mode simulation control.
- The shared panel is used by both `/checkout` and the management onboarding modal, so both customer entry points receive the same card-only payment experience.
- Removed customer-facing EFT method selection, bank details, bank-reference copy and EFT order-reservation callbacks from both entry points.
- Preserved the existing Paystack access-code initialization, InlineJS resume, server-side transaction verification, webhook and settlement paths. No raw card data is collected by AVIO CLOUD.
- Legacy EFT records, billing reconciliation and historical confirmation compatibility are not deleted or modified. This change removes EFT from new public onboarding only.

### Scope and safeguards
No database/schema/RLS/grant/Auth/Storage changes, secrets or provider settings were changed. No payment, refund, payout, customer email or invitation was initiated. No Vercel project settings or production deployment were changed. Git auto-deploy remains disabled.

### Validation and release gates
- Source changes are committed on the isolated branch; exact-head TypeScript, regression tests and production build are pending PR CI.
- Preview deployment and desktop/mobile visual inspection are pending. A successful build alone will not count as browser verification.
- Confirm the card-only flow on both `/checkout` and the management onboarding modal, including cancellation, retry, pending verification and server-confirmed success.
- Confirm no customer-facing EFT option remains in either new onboarding entry point. Preserve historical EFT/admin reconciliation.
- This work is not merged or deployed. A separate explicit release decision is required before production deployment.


### Post-implementation evidence — 20 November 2026

- Exact-head GitHub Actions CI run #289 passed for source commit `4f840b5bb20bd0e2a6d139f753e24de7b3685906`: TypeScript validation, regression tests and production build all succeeded. The backup/restore job was skipped; no backup was created.
- Vercel preview deployment `dpl_35y8NLnZ716aLsRFPe7MCTFmsdUa` reached READY for that source commit. Preview URL: https://aviocloud-58ugt9oer-netignitespace-designs-projects.vercel.app
- The preview requires the project's Vercel deployment protection/SSO. Automated browser inspection could not access the protected URL; owner visual review on desktop/mobile remains outstanding.
- The Vercel Ignored Build Step was temporarily set to `exit 1` solely to allow this requested preview build and restored to `exit 0` immediately after build initiation. Git auto-deploy remains disabled.
- No production deployment, merge, live payment, database change, secret change, customer email/invitation, backup or restore was performed.


## 22. OPS-03 — Admin Services & Subscriptions / Services Pricing audit (25 November 2026)

**Status: IMPLEMENTED IN SOURCE; COMMITTED ON ISOLATED BRANCH; EXACT-HEAD CI PASSED; PR #66 OPEN / READY FOR REVIEW; NOT MERGED OR DEPLOYED.**

### Scope and source-of-truth findings

- Repository: `netignitespace-design/AVIOCLOUD`.
- Base: `main` SHA `a4f54ca349d8fbdbf9aaa6e4b10418300baea662`.
- Branch: `fix/admin-services-subscriptions-audit-2026-11-25`.
- PR: [#66 — Audit and harden admin services, subscriptions and pricing](https://github.com/netignitespace-design/AVIOCLOUD/pull/66).
- Exact tested code head: `020e90975672eed16e6e4f25d946a3a75361c8ea`; after documentation updates the branch remains ahead of `main` with no behind commits; 11 files changed.
- Services & Subscriptions is backed by `public.management_services`; Services Pricing is backed by `public.service_packages`. They are distinct responsibilities and should remain separate.
- Live `management_services` currently contains **zero rows**. No existing subscription was modified. End-to-end live renewal behaviour therefore remains unverified against a real customer subscription.
- The table has `next_renewal_date`, but no `last_renewal_date` column and no trigger that schedules it. The previous renewal path attempted to write the missing column, advanced all billing intervals by 30 days, and did not check key update errors.
- Live RLS policies were inspected for `management_services`, `service_packages`, `audit_logs`, `company_settings`, `direct_orders` and `invoices`. No RLS, grant, schema or policy changes were made.

### Live package catalogue

The three active package names/prices match the owner's 21 November 2026 approval and remain before VAT:

| Package | Current price | Billing |
|---|---:|---|
| Managed Hosting | R200 | Monthly |
| Website Care | R1,000 | Monthly |
| Systems Management | R5,000 | Monthly |

- Live database row `hosting-essential` contains a double space in its name (`Managed  Hosting`); the DTO now normalizes whitespace for display without mutating the production row.
- `stack-ultimate` is inactive and has one historical direct order and one invoice reference. Keep it inactive; do not delete it.
- Live package counts: 0 subscriptions; direct-order and invoice references are preserved. Package audit history contains 8 entries.
- Company VAT is currently disabled. The package DTO calculates the effective displayed total from the current tax policy (zero VAT while disabled). Legacy raw `total_cents` values still contain 15% calculations; no production data rewrite was performed.
- Operational inclusions described in the package catalogue (automated SSL, offsite backups, uptime/health monitoring, automated failover and emergency support) were not verified against provider configuration or actual delivery processes. Track this as R-022; do not claim those controls were tested.

### Source changes in PR #66

**Services & Subscriptions**
- New recurring service assignments calculate and persist the first renewal date from the service start date.
- Month-end and leap-day dates are clamped safely; monthly, quarterly and annual cycles are preserved.
- Once-off packages are excluded from the recurring subscription selector and rejected by the server-side provisioner.
- Renewal processing no longer writes nonexistent `last_renewal_date`; it checks query, invoice-item and renewal-date update errors.
- Renewal retries can recover an invoice created before a later step failed without duplicating the invoice line item or idempotent notifications.
- Added admin-only status updates for Active, Pending, Suspended and Cancelled, with audit logging and rollback if audit logging fails.
- Admin service rows show client business names and next renewal dates. MRR counts active recurring services only; pending services are counted under Pending Activation.
- Removed the duplicate Managed Production Environments panel. It was derived from the same `management_services` rows and displayed hard-coded SSL/backup/runtime claims that were not stored or monitored by the database.

**Services Pricing**
- Tax-policy and audit-log failures are surfaced; package edits are blocked when authoritative tax policy cannot be verified.
- Package listing now fails safely if reference-count queries fail rather than displaying false zero references.
- Checkout-session metadata is included in package reference counts.
- Package display names normalize whitespace without changing stored records.

### Validation and scope controls

- Exact-head GitHub Actions CI run **#305** passed: TypeScript validation, regression tests and production build. Final documentation-inclusive head `d19feb851e577329d3dd0fa8122d4e55484eeca5` also passed exact-head CI **#309** (TypeScript, regression suite and production build).
- Regression tests now cover recurring date boundaries, once-off package rejection, first renewal-date creation, audited service status updates and package pricing reference behaviour.
- Backup workflow run #164 completed the backup-script/workflow validation job; the encrypted backup/restore job was **skipped**. No backup was created.
- Supabase migration 20261124232558_service_recurring_payment_authorizations was applied as the scoped additive schema required for PAY-05. It created two empty tables with RLS enabled/forced; anon and authenticated have no table privileges and service_role has full access. No existing production rows were changed; no other schema/data/RLS/grant changes were made.
- PR #66 is open and ready for review; it has not been merged. A successful CI build is not browser verification or production verification.

### Remaining acceptance gates

1. Owner review and merge decision for PR #66.
2. Browser review of both admin tabs at the approved source SHA after merge/preview is separately authorised.
3. Controlled test subscription through monthly, quarterly and annual renewal paths; verify invoice, invoice item, idempotency, retry and next renewal date.
4. Verify status transitions (pending → active, active → suspended/cancelled, and reactivation) against controlled test records.
5. Finance can now link an initial invoice to a managed service; the client can opt in to auto-billing while paying it. Automatic invoice creation at service assignment remains a separate business decision and is not enabled.
6. Confirm operational delivery for the package catalogue's SSL, backup, uptime monitoring and failover claims; update package wording or service runbooks only after evidence.
7. Run an approved Paystack test-mode lifecycle before enabling customer recurring billing.
8. No production deployment until a new explicit owner instruction. Keep Git auto-deploy and Vercel release controls unchanged.


## 23. PAY-05 — Consent-based recurring Paystack billing (25 November 2026)

**Status: IMPLEMENTED IN PR #66; PRODUCTION AUTHORIZATION TABLES APPLIED; NOT MERGED OR DEPLOYED; NO LIVE CHARGES.**

### Product and billing behaviour

- Recurring billing applies only to managed services with a supported recurring interval: monthly, quarterly or annual. Once-off services are excluded.
- Finance can create an initial invoice and optionally link it to a managed service. The server verifies that the service belongs to the selected client and that the invoice subtotal matches the current agreed service price. Initial invoices are marked as initial and do not advance the renewal date when paid.
- The client must explicitly tick an unchecked consent box during the initial full Paystack card payment. The checkout is restricted to card when consent is selected. Paying by EFT or card without consent does not create an auto-billing authorization.
- Consent records the version and timestamp. AVIO CLOUD stores only an encrypted reusable Paystack authorization token and masked card details; it does not store card number or CVV. Authorization codes are encrypted with the existing Vercel ENCRYPTION_SECRET.
- The first recurring charge occurs on the service's next scheduled renewal date. Monthly, quarterly and annual dates are calculated from the service interval with month-end/leap-year clamping.
- The renewal worker creates the invoice for the current agreed service price and effective tax policy. It charges only when the saved authorization is active and the exact amount/currency matches the recorded consent. If price/VAT changes, the card is expired, an amount/currency mismatch occurs, a partial payment is returned, or a dispute/refund is recorded, automatic billing is paused and requires review/re-consent.
- A fully settled invoice advances management_services.next_renewal_date; invoice creation or partial payment does not. This applies to verified Paystack settlement and approved manual EFT settlement.
- Each automatic charge uses a private idempotent attempt ledger. Unknown/processing responses are verified before retry; retries are scheduled after 1 day and then 3 days, with auto-billing paused after three unsuccessful attempts. Webhooks and the daily worker use the same settlement path.
- Clients can turn off auto-billing from Portal Billing. The application disables billing locally first and requests Paystack provider-side authorization deactivation. If provider deactivation cannot be confirmed, the client is still protected from further AVIO CLOUD charges and an admin alert is created. Service cancellation also disables local billing and requests provider deactivation; refunds/disputes and unsafe payment states pause authorization.
- Admin Services & Subscriptions displays the auto-billing state and masked card details. Finance invoice builder can link an initial invoice to a managed service.

### Production schema and security

- Supabase migration 20261124232558_service_recurring_payment_authorizations was applied through the Supabase migration tool and appears in the remote migration ledger.
- Created public.service_payment_authorizations and public.recurring_payment_attempts.
- Verified both tables have RLS enabled and forced, zero policies, no anon/authenticated table privileges, and full service_role access.
- Verified constraints: one authorization per service; encrypted token must begin with enc:; Paystack-only provider; ZAR-only currency; attempt number 1–3; unique invoice/attempt, gateway reference and idempotency key.
- Both tables currently contain zero rows. There are zero managed services in production at the time of this audit. No customer payment authorization or payment attempt was created.
- Production Vercel environment contains the required key names for Paystack public/secret credentials, encryption, cron authentication and Resend. Values were not read or copied.

### Scheduling and platform constraints

- Vercel Hobby configuration uses one daily cron at 06:00 UTC (08:00 SAST) at /api/cron/run-daily-operations. It combines renewal billing, email outbox, direct-order fulfillment and follow-up automation to stay within the current cron allowance.
- Billing collection and retries are therefore processed once per day, not continuously. The email outbox batch is 10 per run. Monitor function duration and outbox backlog; higher volume or more frequent billing requires a separately approved scheduler/plan change.
- The daily cron configuration is deployed in Vercel; the first scheduled production execution has not yet been observed. Git auto-deploy remains disabled.

### Validation and remaining gates

- Regression tests cover renewal date arithmetic, retry intervals, encrypted token round-trip, mocked Paystack charge authorization and deactivation endpoints, service-linked invoice constraints, client consent UI, idempotent settlement wiring, RLS migration constraints and the single daily cron.
- Final exact-head CI #375 passed TypeScript validation, the full regression suite and production build on source head dcd4c688d5b30d52cea1a24928956f0096431aa5. The earlier synthetic authorization-token fixture issue was corrected.
- No real Paystack charge, refund, payout or live webhook was triggered. The gateway was tested with mocked HTTP responses only. No customer email was sent by this work.
- Backup workflow run #164 validated workflow scripts; encrypted backup/restore was skipped. No backup was created, consistent with the owner's instruction to keep backups paused.
- PR #66 was squash-merged as db20c2e8c5304cca60f6e75688b42957bf0e1747 and deployed as dpl_2GmfJgWer5dtoQoCmN1y6rmZW2Nh (READY). The first production cron execution has not yet been observed.

### Required acceptance before customer auto-billing is enabled

1. Final exact-head CI #375 passed TypeScript, all regression tests and production build on source head dcd4c688d5b30d52cea1a24928956f0096431aa5.
2. Complete authenticated browser review of both admin tabs, Finance invoice linking, client consent modal and client revoke flow on the deployed production release.
3. Run one controlled Paystack test-mode card payment with a reusable authorization. Verify consent capture, encrypted storage, provider deactivation, signed webhook settlement, invoice payment, attempt idempotency and next renewal date.
4. Run controlled monthly, quarterly and annual test subscriptions and verify retry, partial-payment, price-change, refund/dispute and cancellation behaviour.
5. Observe the first scheduled production cron run. Complete a controlled Paystack test-mode card transaction and full webhook/deactivation lifecycle before treating live auto-billing as fully verified; do not run a real charge during this acceptance work.

## 24. Latest production release — PR #66 (25 November 2026)

### Merge and build evidence

- PR #66, Audit and harden admin services, subscriptions and pricing, was squash-merged to main as db20c2e8c5304cca60f6e75688b42957bf0e1747.
- The final PR head was dcd4c688d5b30d52cea1a24928956f0096431aa5. GitHub Actions CI run #375 passed TypeScript validation, the full regression suite and the production build.
- PR #61 (branded card-only checkout) was already merged before this release and is included in the production code baseline.

### Supabase production state

- Migration 20261124232558_service_recurring_payment_authorizations was applied and recorded before the merge. It created service_payment_authorizations and recurring_payment_attempts.
- The missing foreign-key index was added through migration 20261125001333_add_recurring_payment_authorization_fk_index; the migration ledger and live index were verified.
- Both recurring-billing tables contain zero rows, and management_services contains zero rows. No existing customer records were changed and no payment authorization or attempt was created.
- RLS is enabled and forced on the two new tables. The authorization table denies SELECT to anon and authenticated, while service_role retains access. The tables intentionally have no browser-facing RLS policies.

### Vercel production state

- Production deployment: dpl_2GmfJgWer5dtoQoCmN1y6rmZW2Nh — READY, target production, commit db20c2e8c5304cca60f6e75688b42957bf0e1747.
- Verified deployment aliases: www.aviocloud.space, aviocloud.space, and aviocloud.vercel.app; Vercel reported no alias error.
- Vercel Hobby uses one daily cron at 06:00 UTC (08:00 SAST) for renewals, email outbox, direct-order fulfillment and follow-up automation. The configuration is deployed; the first scheduled execution has not yet been observed.
- The Ignored Build Step was temporarily changed to exit 1 for this explicitly authorised build and restored to exit 0 immediately after build initiation. Git auto-deploy remains disabled.
- The first five-minute production runtime error/fatal scan returned no records. This is limited telemetry evidence, not proof of browser or end-to-end functionality.

### Paystack and customer-billing safeguards

- Vercel production contains the required Paystack public/secret key names, ENCRYPTION_SECRET, CRON_SECRET and Resend key names. Secret values were not read, copied or exposed. The Paystack key pair is treated as configured based on the owner's confirmation and presence of the environment key names; actual provider transaction behaviour was not tested against live credentials.
- Recurring billing requires an explicit client opt-in during an eligible full, service-linked card payment; the checkbox is unchecked by default. Authorization tokens are encrypted; no PAN or CVV is stored.
- No real charge, refund, payout or live webhook was triggered. No customer emails or invitations were sent. Controlled Paystack test-mode transaction and browser acceptance remain outstanding before treating the recurring-payment lifecycle as fully verified.
- With zero managed services and zero saved authorizations in production, this deployment did not initiate or schedule any existing customer charge.

### Deferred items and release boundaries

- Backups and restore drills remain paused by owner instruction. No backup was created; the encrypted backup/restore job was skipped.
- The PM-02 legacy migration-history gap for versions 0001–0013 remains deferred. Do not run history repair, db push, migration up, reset or replay legacy SQL.
- PRs #54, #55 and #58 remain separate stale/draft workspace documentation/schema work and were not merged. PR #55 is a review-only PM-12 schema artifact for work already applied through the merged PM-12 implementation. PRs #1 and #2 remain old, unmergeable Vercel analytics drafts; rebase and review separately before deciding whether to use them.
- Remaining acceptance: authenticated browser review of Admin Services, Services Pricing, Finance invoice linking, client billing consent and revoke flows; controlled Paystack test-mode payment/authorization/deactivation/webhook verification; first scheduled cron observation; and broader post-release client/affiliate/support/storage/email checks.


## 25. Portal UX/UI redesign — Graphite Glass (25 November 2026)

**Status: SOURCE IMPLEMENTED ON ISOLATED BRANCH; EXACT-HEAD CI #384 PASSED; PREVIEW BUILD BLOCKED BY THE EXISTING IGNORED BUILD STEP; BROWSER VISUAL ACCEPTANCE PENDING; NOT MERGED OR DEPLOYED.**

### Owner-approved direction

- One consistent visual identity across Admin, Client and Affiliate portals.
- Refined futuristic with selective expressive details.
- Graphite foundation, electric-blue accent, selective glass surfaces, moderate corner radius and subtle motion.
- Remove grain/noise and rough matte effects entirely.
- Keep both dark and light themes as first-class experiences.
- Preserve portal navigation, routes, business logic, authentication, permissions, database schema and public marketing identity.

### Initial source audit

- `src/index.css` contained a fixed SVG `feTurbulence` noise layer on dark mode (`body::before`), which is the source of the visible grain.
- Portal-specific tokens used orange accents and a monochrome primary button, while shared/global styles also contained the older orange brand palette.
- Shared portal chrome used a frosted top bar, but the shared Card and Modal components were primarily solid; active navigation and focus states used hard-coded orange.
- The multi-role portal selector used separate indigo, emerald and cyan accents, so the three portal entry points did not share one identity.
- The existing ThemeContext already persisted dark/light selection. It was retained.

### Design tokens and behaviour

- Dark background: `#101318`; dark panel: `rgba(28, 35, 45, 0.82)`.
- Light background: `#F4F7FB`; light panel: `rgba(255, 255, 255, 0.86)`.
- Electric blue: `#3984FF`; hover: `#2F70DF`; focus/soft states use low-opacity blue.
- Graphite borders are low-contrast and become slightly stronger on hover/focus.
- Glass is reserved for shared cards, navigation, selected floating surfaces and modal panels. Use blur conservatively with solid fallbacks.
- Keep green, amber and red for semantic success, warning and danger states.
- Motion is limited to short hover/focus/transition feedback and respects `prefers-reduced-motion`.
- Public marketing pages retain their existing orange brand palette; portal-specific styles are scoped to portal surfaces and authentication.

### Source implementation on branch

- Branch: `design/graphite-glass-portals`.
- Initial implementation commit: `cddd9c8b69771ac4091243e4d2ac286f55327704`; latest source commit: `69615b0af14dcf86d0cbb6ef98649a58058c3d44`.
- Removed the SVG grain/noise overlay.
- Added unified graphite/light palette, blue accent, glass material, shadow, focus, reduced-motion and browser fallback tokens.
- Updated shared PortalChrome, Card, Button, FormControls, Modal, Tabs and Badge components.
- Updated Admin, Client and Affiliate layouts, theme toggle, admin/affiliate login surfaces, client login accent, multi-role portal selector, CRM/finance/follow-up screens and shared project pipeline. Audited all 47 portal TSX files and migrated remaining hard-coded orange portal accents to the shared blue token.
- Standardised the multi-role selector's role cards and icon accents.
- No database, RLS, Supabase, payment, email, invitation, customer-data, secret or Vercel setting changes were made.

### Remaining validation and release gates

1. Exact-head CI #384 passed TypeScript validation, the full regression suite and production build on `69615b0af14dcf86d0cbb6ef98649a58058c3d44`.
2. Inspect generated CSS to confirm the Tailwind arbitrary-value classes compile and no portal focus states retain orange.
3. Review every Admin, Client and Affiliate route at desktop, tablet and mobile sizes; check dense tables, charts, forms, modals, empty/loading/error states and navigation drawers.
4. Verify dark and light contrast, keyboard focus, reduced-motion behaviour and backdrop-filter fallbacks.
5. Resolve all visual or functional regressions and repeat CI.
6. Owner visual acceptance of the preview is required before merge/release. No production deployment is authorised by this design task; keep Git auto-deploy disabled and Vercel's ignored build step unchanged.

### Release boundary

This is a front-end-only design refresh. Do not change Supabase schema/data/RLS/grants/Auth/Storage, payment providers, Resend, Vercel environment values or production deployment controls. Do not initiate charges, refunds, payouts, customer emails or invitations. Backups remain paused.


### Post-implementation evidence — 25 November 2026

- PR #67: https://github.com/netignitespace-design/AVIOCLOUD/pull/67 — open, ready for review, not merged.
- Latest source head: `fee9281c250a87df9b826a75c91e2acda36f5a9b`; base `main`: `64d495c116afba0cc99fbe8451353bf45e3289ef`.
- GitHub Actions CI run **#384** passed on the exact latest source head: TypeScript validation, regression tests and production build. CI run #380 caught one stale assertion expecting the previous orange password-focus colour; the test was updated to assert the approved shared blue token, and the complete suite then passed.
- Backup workflow run **#184** validated workflow scripts; the encrypted backup/restore job was skipped. No backup was created.
- A Vercel preview deployment was requested for the exact branch head but was cancelled by the project's existing Ignored Build Step (`exit 0`). No Vercel setting was changed; Git auto-deploy remains disabled. No production deployment or alias change occurred.
- Because no preview was built, visual browser acceptance of authenticated portal routes, desktop/tablet/mobile layouts and dark/light rendering remains pending. Do not bypass the ignored build step or change Vercel settings without separate approval.
- No Supabase/database, authentication policy, payment, email, invitation, customer data, secret, backup or production deployment action was performed.


## 25. Owner-approved portal header and sidebar refinement — 25 November 2026

**Status: implementation in progress on isolated branch** feat/portal-header-and-collapsible-sidebar.

Owner approved a focused front-end change to all three portals: replace the visible breadcrumb/path in the global header with the active page title and description in that exact slot, immediately to the right of the AVIO CLOUD wordmark and on the same horizontal row; remove the duplicate title block from the page body; and add a desktop collapsible sidebar with an icon-only compact state. The mobile drawer remains unchanged. Existing navigation, routes, auth, permissions, data and business logic must remain intact. Graphite Glass styling, light/dark themes and the sticky header are preserved.

No production deployment, Vercel configuration change, database migration, backup, payment, customer email or secret change is authorised by this task. Browser visual acceptance and exact-head CI are required before merge. The current main baseline verified for this task is 42489da31d5cbd3c2ae0ab6334f7a380b1a304a7; the earlier documentation in this file contains stale/conflicting release snapshots and must be reconciled separately before any release decision.


### Validation update — PR #68

Source implementation is complete on `feat/portal-header-and-collapsible-sidebar`, head `0b79407616ef056dfb4daa6fb3baa0750049cd7d`. PR #68 is open as a draft. Exact-head CI run #45529075099 passed dependency installation, TypeScript validation, regression tests and production build. Backup workflow run #45529075153 executed only the PR validation job; its production backup/restore job was skipped. No backup was created. No Vercel preview or production deployment was created, and no browser visual acceptance was performed. Keep the PR unmerged until the owner reviews the visual result. Auto-deploy remains disabled.


## 26. Portal sidebar hover-toggle refinement — 25 November 2026

Owner-approved follow-up to the deployed portal header/sidebar work: remove the permanent toggle from inside the sidebar and place a minimal chevron control in the desktop topbar brand area. It appears on hover and keyboard focus. The brand area and sidebar width transition together; expanded state shows AVIOCLOUD plus the existing role badge, collapsed state shows only “A”. The collapsed preference is shared and persisted in browser local storage across Admin, Client and Affiliate layouts. Navigation remains icon-only with accessible tooltips in the compact state; the mobile drawer is unchanged.

Implementation branch: feat/portal-sidebar-hover-toggle, based on current main commit 42932b400501ef6ca69b7201b92f7404047b3f67. Front-end only. No production deployment, Vercel configuration, Supabase/database, auth, permissions, payment, customer email, secrets or backup changes are authorised by this task. Exact-head CI and visual review are required before merge; production deployment remains a separate approval gate.


---

## 27. Website platform beta foundation — 25 November 2026

**Workstream:** WEB-01 — Client Domains, Hosting and Website Builder  
**Implementation branch:** `feat/website-platform-beta-foundation`  
**Base main SHA:** `2f74496195fe35ec7cdcc08021691074f4dc16b0`  
**Scope:** Client portal visual beta and architecture specification only. No provider integration, database migration, customer data write, Vercel configuration or deployment.

### Current verified baseline

- The live source already contains a client `/portal/website` view and an Admin Websites workspace.
- Client website records are currently derived from `management_services`; this table represents service/subscription state and must not become the domain registry or website-project registry.
- The live Supabase schema has no dedicated domain, DNS, website project, website page, page revision or deployment inventory tables.
- Puck is not installed in the current AVIO CLOUD package manifest.
- The current Vercel project `aviocloud` is the control-plane application (Vite). It is not the dedicated customer website runtime.
- Git auto-deploy remains disabled. No Vercel setting or deployment is changed by WEB-01.
- Vercel Hobby is restricted to personal/non-commercial use under the current terms. Commercial client hosting requires an eligible paid plan. No plan upgrade is authorised by WEB-01.

### Product decisions

1. Keep the existing AVIO CLOUD application as the control plane: client/admin portals, identity, CRM, services, billing, payments and support.
2. Build a separate website runtime Vercel project. Do not publish customer websites from the AVIO CLOUD control-plane project.
3. Use a shared multi-tenant runtime for Puck builder sites. Each tenant has isolated content and verified domain mappings, but shares the same runtime deployment.
4. Use GitHub for runtime, templates and component source versioning. Store Puck content as versioned JSON in Supabase; do not create a GitHub repository or Vercel project for every Puck edit.
5. Support a second mode for bespoke code websites: dedicated GitHub repository and Vercel project with PR previews and explicit production releases.
6. HostAfrica is the intended initial domain reseller, subject to account/API/pricing verification. Domain purchase, hosting and website builder remain independent products that can be bundled.
7. Register domains with the client's own registrant details. AVIO manages the service but does not become the beneficial owner.
8. Payment settlement, registrar registration, DNS verification, Vercel domain assignment, SSL issuance and website publication are separate state transitions. Never infer one from another.
9. Puck is the preferred editor candidate, wrapped in AVIO's own templates and approved component library. The current beta editor is a local-state visual prototype, not Puck, not persistent and not publishable.
10. Do not apply a database migration, connect HostAfrica credentials, create Vercel projects/domains, enable auto-deploy or deploy a preview until the relevant integration, commercial-plan and release gates are approved.

### Beta implementation

- Added `docs/WEBSITE_PLATFORM_BETA_PLAN.md` with architecture, domain lifecycle, data model proposal, Puck strategy, Vercel publishing modes, security controls and delivery phases.
- Added a beta entry point from the existing client My Website page.
- Added a client-facing website-platform workspace with Overview, Domains and Website Builder sections.
- Added a local-state Website Studio visual prototype with selectable/addable content blocks, editable text and desktop/mobile preview.
- The domain lookup explicitly states that HostAfrica is not connected and no availability request is sent.
- Publishing is disabled. The prototype states that edits are temporary and are not saved or published.
- Existing website/service APIs and data structures are not modified.
- No Supabase migration, production data write, secret, payment, customer email, invitation, DNS change, Vercel setting or deployment was performed.

### Architecture and delivery phases

1. Complete the UI beta and review the client journey.
2. Integrate Puck in the existing client portal and generate/commit the correct Bun lockfile; add AVIO component configuration and templates.
3. Add a separate Next.js multi-tenant website runtime with hostname-to-tenant resolution, SSR, draft previews, published revisions and cache invalidation.
4. Design and review additive Supabase tables for website projects, domains, orders, registrant contacts, DNS records, pages, revisions, assets and deployments. Apply only after separate migration approval and reconciliation of the legacy migration-ledger constraints.
5. Implement HostAfrica server adapter, price/availability, invoice settlement, idempotent registration, reconciliation and renewals.
6. Implement Vercel domain assignment, DNS verification and SSL status.
7. Add custom-coded website provisioning through GitHub repositories and Vercel projects.
8. Approve commercial Vercel plan and cost model before client-facing production hosting.

### Release gates and known blockers

- Vercel Hobby commercial-use restriction blocks commercial client hosting on the current plan.
- The HostAfrica reseller account, current API schema, actual reseller pricing and account restrictions must be verified before live domain integration.
- The current production migration-ledger history gap 0001–0013 remains deferred; no migration repair or bulk CLI operation is permitted.
- Backups remain paused. No backups or restore drills may be started.
- No Vercel preview/production deployment is authorised by WEB-01. Existing auto-deploy and ignored-build-step controls must remain unchanged.
- The beta must pass exact-head TypeScript, regression and production-build CI. A READY build alone is not proof of browser acceptance.


### Post-implementation evidence — PR #72

- Draft PR: https://github.com/netignitespace-design/AVIOCLOUD/pull/72.
- Exact source head: `67ff42d3a9fe48cb0af19a921f0e1ba17f0b8f1d`.
- GitHub Actions CI run **#395** passed on the exact head: dependency installation, TypeScript validation, regression tests and production build.
- Backup workflow run **#195** completed its validation job successfully; the encrypted backup/restore job was skipped. No backup was created.
- PR remains a draft. No Vercel preview was requested or created because the current plan is Hobby, commercial hosting is restricted, and the project’s existing manual deployment controls remain in force.
- No browser visual acceptance has been performed. The UI is implemented in source but not yet previewed in a browser.
- No Supabase schema/data/RLS/auth/storage change, provider credential, HostAfrica request, Paystack transaction, customer email/invitation, DNS action, Vercel project/domain/setting change or deployment occurred.


## 28. Website platform architecture decision and implementation update — 25 November 2026

**Workstream:** WEB-01 — AVIO Website Studio and customer website hosting  
**Implementation branch:** `feat/website-platform-beta-foundation`  
**Current PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/72  
**Scope:** Client portal UI and architecture documentation only.

### Owner-selected architecture (supersedes earlier Vercel/shared-runtime proposal)

- Keep AVIO CLOUD as the control plane: existing client/admin portals, authentication, CRM, billing, support and provider orchestration.
- Use Puck as the embedded visual editing engine, wrapped in AVIO's own components, templates and client experience.
- Each client website receives its own private GitHub repository and independently deployable Cloudflare target.
- Save creates a draft/revision in AVIO. Explicit Publish validates and commits the approved site state to that client's repository.
- Cloudflare builds and deploys that repository. AVIO records commit/deployment identifiers and displays real status in the client portal.
- Clients never need GitHub or Cloudflare accounts. AVIO owns the integration and support experience.
- A failed deployment must not replace the last successful live deployment. Rollback must select a known-good revision.
- Cloudflare project/Worker/build/hostname quotas and unit costs must be tested before scaling; do not assume Workers for Platforms is equivalent to independent static-site builds.

### Current implementation in PR #72

- Refined the Website Platform workspace into Overview, Website Builder, Domains and Hosting areas.
- The overview explains the intended save → GitHub version → Cloudflare build/deploy flow and labels integrations as pending.
- Refined Website Studio into a three-column workspace: pages/sections and approved components, responsive website canvas, and selected-element properties.
- Added local-only section add/select/edit/remove interactions and desktop/mobile canvas controls.
- Save draft and Publish remain disabled; no changes persist and no GitHub or Cloudflare action is triggered.
- Existing client portal routes, authentication, website/service APIs and data structures remain unchanged.
- Updated `docs/WEBSITE_PLATFORM_BETA_PLAN.md` to replace the earlier Vercel/shared-runtime proposal with the selected Cloudflare/per-client-repository architecture.

### Verified package baseline

- The current AVIO CLOUD `package.json` does not include `@puckeditor/core`. The upstream Puck GitHub repository exists, but Puck is not yet installed or integrated into this application.
- Confirm the actual package manager and lockfile workflow before installing dependencies. Do not hand-edit lockfiles.

### Boundaries and remaining work

- This update does not install Puck, persist editor content, provision repositories, configure Cloudflare, connect HostAfrica, change DNS, apply Supabase migrations or modify provider credentials.
- No production deployment, merge, backup, payment, customer email or Vercel setting change is authorised.
- Next steps: confirm package manager and Puck compatibility; implement real Puck config; design and review website project/page/revision schema; implement draft persistence and RLS; provision repositories through a least-privilege GitHub App; prove Cloudflare deployment on a non-customer test site; validate custom-domain quotas and unit costs.
- PR #72 was merged to `main` on 25 November 2026 as commit `e408b429de79cd2d4d528b15ab99762ba30c3747`; it remains a UI/architecture milestone with save and publish disabled.


---

## 29. Website Studio editor and persistence foundation — 26 November 2026

**Workstream:** WEB-02 — Elementor-style AVIO Website Studio  
**Implementation PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/77  
**Production integration PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/78  
**Implementation branch:** `fix/avio-studio-editor-layout`  
**Integration branch:** `feat/avio-website-studio-complete-workspace`

### Implementation status

- PR #77 was marked ready and squash-merged into the integration branch on 26 November 2026.
- Merge commit: `f005d7ae1305c1eb33dae5a71061d274708ab261`.
- PR #77 adds the expanded Puck editor workspace, responsive dock/panel layout, contextual inspector, device previews, zoom, undo/redo, save shortcut, component library, page settings, templates, revision history UI and authenticated Website Studio API routes.
- API hardening includes revision ownership checks before snapshot reads, optimistic concurrency, UTF-8 byte-size enforcement (80 KiB), improved schema-drift errors and domain validation.
- Added `scripts/test-website-builder-contract.ts` and chained it into the repository test script.
- Added `docs/website-builder-persistence-and-publishing.md` and migration `supabase/migrations/20261125010000_website_builder_core.sql`.

### Verification evidence and limitations

- Preview deployment for source head `f849f9da2535fecc9c130c472e2568119a4ebe3f` reached Vercel **READY** at https://aviocloud-pnwg9yraw-netignitespace-designs-projects.vercel.app.
- TypeScript validation and Vite production build passed for that preview.
- Full repository test suite, new contract test execution, route-level security tests and browser visual acceptance have **not** been completed.
- No GitHub Actions workflow runs were returned for the implementation or integration commits at the time of this update.
- Production Supabase audit previously confirmed the Website Studio tables and migration-history record were absent.
- Owner declined a paid Supabase development branch. No paid branch or other new paid Supabase resource was created.
- Migration `20261126010146_website_builder_core.sql` was applied to live Supabase on 26 November 2026 and is recorded in the production migration ledger as version `20261126010146`, name `website_builder_core`. The original filename `20261125010000_website_builder_core.sql` was removed so the repository migration version matches the live ledger.
- No Storage bucket, upload/download API, customer GitHub repository provisioning, Cloudflare deployment integration, custom-domain setup, payment, customer email, secrets or production database changes were performed.

### Main-branch release and production deployment

- PR #78 was the first promotion attempt. GitHub rejected its squash merge with HTTP 405 because the integration branch conflicted with a separate Puck integration commit on `main`. No production source was overwritten.
- To preserve the existing main-branch Puck work, a clean release branch was created from the then-current `main` and the Website Studio files were integrated without force-pushing.
- PR #79 (https://github.com/netignitespace-design/AVIOCLOUD/pull/79) was conflict-free and squash-merged to `main` on 26 November 2026.
- Production source commit: `feee4697520e7429d4e33fd115ec02a4ea6f3be9`.
- Vercel production deployment: `dpl_EEidwBNaJnLocT9r4Wdc35XuuFuY` — **READY**, target `production`, aliases `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`, `aliasError: null`.
- The exact production build ran `tsc --noEmit && vite build`; Bun dependency installation completed with no lockfile changes, TypeScript passed and Vite built successfully. Vite emitted a non-blocking warning that the main JavaScript chunk is larger than 500 kB.
- PR #78 was an obsolete conflicted promotion attempt and was closed on 26 November 2026; PR #79 is the successful release PR.
- Git auto-deploy remains disabled; the production deployment was explicitly triggered for the merged `main` commit. No Vercel project settings were changed.

### Live Supabase migration and security verification — 26 November 2026

- **Project:** Avio Cloud, `pplamrgldcnslslmhdoo`, region `eu-north-1`, Postgres `17.11.0.003`, project state `ACTIVE_HEALTHY`.
- **Migration:** `20261126010146_website_builder_core` — applied successfully through Supabase migration tooling and confirmed in `list_migrations`.
- Created `public.website_sites`, `public.website_pages`, `public.website_page_revisions`, and `public.website_assets`; all were absent before application.
- All four tables have both `relrowsecurity=true` and `relforcerowsecurity=true`.
- No RLS policies were created intentionally. This is a server-only data model: verified grants show `anon` and `authenticated` have no SELECT or INSERT privileges, while `service_role` has the required table access. The Data API cannot use these tables with public or signed-in client roles.
- `public.save_website_page_revision(uuid, integer, jsonb, text, uuid)` is `SECURITY INVOKER` (not SECURITY DEFINER), has `search_path=public, pg_temp`, and has EXECUTE denied to `PUBLIC`, `anon` and `authenticated`; only `service_role` can execute it.
- The application API is mounted behind `requirePortalAuth`; admin/client portal role checks and site ownership checks remain in the server route. The service-role key must remain server-side and must never be sent to the browser.
- Production smoke tests: initial page revision plus save to revision 2 passed; stale revision write returned the expected conflict; oversized 82 KB JSON was rejected; temporary test site rows were deleted and a follow-up query confirmed zero leftover smoke-test sites.
- Security advisor now reports the four new RLS-enabled/no-policy tables as INFO findings (expected for this server-only design). It also reports pre-existing server-only tables with the same lint, four existing SECURITY DEFINER RPCs executable by authenticated users, and leaked-password protection disabled. Those unrelated Auth/RPC findings were not changed in this migration and require a separate review.
- Performance advisor identifies six unindexed `created_by`/`updated_by` foreign keys on the new tables. These are non-security performance advisories; add indexes in a separate tracked migration if/when needed.
- No existing AVIO table, client row, payment, invoice, CRM, affiliate or Auth record was altered by this additive migration. No Storage bucket was created and no asset upload is enabled yet.
- The master file previously recorded backups as paused. No new backup or restore point was created or verified as part of this migration; the change is additive and the smoke-test data was removed. Do not claim a fresh backup exists.

### Remaining verification and limitations

1. The full repository regression suite and the new Website Studio contract test were not run. No GitHub Actions workflow runs were returned for the release head.
2. Browser visual acceptance and authenticated end-to-end journeys have not been performed.
3. Supabase production has the core Website Studio tables and migration-history record; see the live migration and security verification above. The native site-manifest revision RPC and the private `website-assets` Storage bucket are separate extensions and are not installed. Native page persistence uses the existing page revision API; site-wide manifest writes and asset uploads must fail closed until their own schema/storage work is separately reviewed and approved.
4. No paid Supabase branch was created. No Storage bucket, upload endpoints, GitHub customer repository provisioning, Cloudflare publishing, customer domains, payments, customer emails or secrets were changed.
5. Keep database migration, Storage, Cloudflare publishing and customer website hosting disabled until separately tested and approved.


---

## 30. Website Studio blank-screen fix — 26 November 2026

**Issue:** The client Website Studio could render a blank workspace after its initial loading state.

**Root cause verified in source:** `PortalWebsiteStudioBeta` registered its keyboard-save `useEffect` after conditional early returns (`loading` and missing site/page). When the async workspace load completed, the component rendered a different number/order of hooks, violating React's Rules of Hooks and potentially throwing `Rendered more hooks than during the previous render`.

**Fix:** Moved the keyboard-save effect above every conditional return so hook registration remains stable during loading, empty-state and editor renders. No data model, API contract, Supabase schema, environment variable, payment or customer data was changed.

**Release evidence:**

- PR #80: https://github.com/netignitespace-design/AVIOCLOUD/pull/80 — squash-merged to `main`.
- Merge commit: `c98341d33b3cb0f6b25be97af68a5d5e24c464c5`.
- Preview build `dpl_6m1ownjr4xKVnUXrBEYmdKEJNQfV` reached READY after TypeScript and Vite production build passed.
- Production deployment `dpl_H4CV78Ty9SMRMwk2srBnWgVYAepU` reached READY, target `production`, with aliases `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`; `aliasError` is null.
- Vite still reports the existing non-blocking JavaScript chunk-size warning (>500 kB).

**Remaining acceptance:** No authenticated browser session was available to exercise the Studio after deployment. The fix removes the confirmed hook-order failure, but a real signed-in browser check of site loading, editor mount, save/reload and revision history is still required. Runtime error aggregation returned no server-side errors for the checked window; this does not capture client-side React exceptions.



---

## 31. AVIO-native Website Builder implementation and CI hardening — 26 November 2026

**Workstream:** WEB-02 — AVIO-owned native Website Studio engine  
**Architecture baseline:** [Native Builder Roadmap](avio-native-builder-engine-roadmap.md)  
**Implementation PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/86  
**Implementation branch:** `feat/avio-native-builder-engine-foundation`  
**Current source head at this update:** `7c0bcec4aba897c8de9e113d7e09c3e417e3ff0e`  
**Latest source CI:** #809 is validating the Cloudflare static-assets publisher and rollback contract. CI #798 passed all stages on the preceding asset-export revision.  
**Documentation checkpoint:** `315048826bbe27254cf05dcc76a98baa712b3159` (Cloudflare adapter implementation status).  
**Documentation checkpoint:** `a15ee4e4bcbea551982597c26e5d12000098ae67`; CI #754 passed on that documentation-updated revision.  
**PR status:** Open, draft; not merged.

### Current repository and production baseline

- Current `main`: `5c53e7b2811028f4c7446b760c3fa56030db7b8f` (PR #84, native rail/site-part library).
- Current verified Vercel production deployment: `dpl_53zKXBjL9NG9wXRPxNHd1b8BTRDN`, **READY**, target `production`, source commit `5c53e7b`, aliases `www.aviocloud.space`, `aviocloud.space`, and `aviocloud.vercel.app`.
- PR #86 is based on the current main commit and is the active native-engine implementation. No Vercel preview deployment exists for its branch; no preview or production deployment was created during this work.
- PR #83 (AVIO-owned inline editing foundation) and PR #84 (tool rail/site-part templates) are already included in main. PR #85 records the native architecture and 15-phase delivery programme. PR #86 is the implementation branch.
- Puck remains isolated on `/portal/website/studio-legacy` for compatibility. The active `/portal/website/studio` route is being moved to the AVIO-native engine. Do not remove the legacy route or Puck dependency until legacy document compatibility and cutover gates are satisfied.

### Native engine implementation now present in PR #86

- Versioned AVIO page document and site-manifest contracts with component registry, slots, validation, and bounded document limits.
- Command-based editing, inverse operations, bounded undo/redo history and edit coalescing.
- AVIO-native page/site renderer and static multi-page export path.
- Native canvas selection, inline text editing, component insertion, HTML drag/drop, layer operations and responsive base/tablet/mobile styles.
- Native page management, design tokens, global header/footer symbols, ten header templates, ten footer templates and reusable section templates.
- Legacy Puck document importer; native editor modules do not depend on Puck runtime state or renderer.
- Authenticated server API extensions for site manifest and assets are present in source, but fail closed when their separately approved schema/storage dependencies are unavailable.

### Fixes and evidence from this implementation session

1. Added explicit accessible names to native page-navigation buttons (`Open page {title}`) to avoid ambiguity with the page-delete button.
2. Corrected browser-test selectors so legacy Puck page navigation and native AVIO page navigation are tested against their respective controls.
3. Fixed a persistence bug where a page-order-only difference was treated as a site-manifest content change. Ordinary page edits now compare manifest content without derived `pageOrder`, so a page-only save does not call the not-yet-installed manifest revision endpoint.
4. Reordered the save sequence so a genuine site-manifest change is attempted before page persistence. If the manifest schema is unavailable, the operation fails before saving the page rather than leaving a misleading partial page save.
5. Added browser regression coverage asserting a page-only save does not call the site-manifest endpoint.
6. Added native subtree copy/paste with fresh IDs for every copied node, plus Ctrl/Cmd+C and Ctrl/Cmd+V shortcuts.
7. Fixed undo/redo selection continuity: undoing a pasted node selects its former parent; redoing a recreated node selects the restored node.
8. Added responsive inspector inheritance states and reset controls. Tablet inherits desktop, mobile inherits tablet then desktop, and reset removes only the active breakpoint override.
9. Added a fail-closed browser test proving unavailable site-manifest storage returns an actionable error before any page write is attempted.
10. Corrected private media access: authenticated asset listing and upload finalisation now issue one-hour signed read URLs instead of public bucket URLs.
11. AVIO page documents now store the asset ID and alt text, not the expiring signed preview URL; the editor resolves the current signed URL at render time and refuses stale URL fallback when an asset resolver is present.
12. Expanded the component inspector for Section, Container, Spacer, Divider and Progress, including constrained numeric controls and colour pickers. Added Progress to the Add library.
13. Added browser acceptance coverage for the new component-specific inspector controls.
14. Added tablet/mobile workspace drawers: tool panels open from the compact rail, canvas selection opens the inspector, and a toolbar toggle controls inspector visibility.
15. Added Video and Map to the Add library. Empty embed placeholders are permitted, while non-empty URLs remain restricted to secure YouTube/Vimeo and Google Maps embed hosts.
16. Added native page History panel backed by the existing revisions API, including refresh, revision notes/timestamps and restore confirmation.
17. Connected native restore to the server restore endpoint; restoring a version creates a new revision and leaves later history intact.
18. Added browser acceptance for native revision listing and restoring version 1. CI #781 passed TypeScript, regression, browser smoke tests and production build on the history implementation.
19. Added a stale-write browser scenario that forces a 409 revision conflict and verifies the user's unsaved edits remain in the editor; CI #783 is validating it.
20. Static site export now resolves asset IDs to durable deployment URLs or packages validated private image bytes under `/assets/{assetId}/{filename}`; missing referenced assets fail the export.
21. Server-side media finalisation downloads the uploaded private object and validates its actual image signature, size and declared MIME type before registering it.
22. Export tests verify binary asset packaging, stable URL resolution, missing-asset failure and MIME-signature mismatch rejection.
23. Audited the connected Cloudflare account read-only: Free Website plan, active `aviocloud.space` zone, no Workers deployed, and Workers Build minutes limit not reached. No DNS or Cloudflare resources were changed.
24. Added `docs/avio-cloudflare-publishing-architecture.md` describing private per-client GitHub repositories, Workers Static Assets direct upload, versioned deployments, rollback, domains and release gates.
25. Implemented `server/cloudflareStaticAssetsPublisher.ts`: Cloudflare asset-session upload, assets-bound Worker versions, explicit 100% deployment, previous-version capture and guarded rollback. It has no live credentials and is not yet wired to a publish route.
26. Added mocked publisher tests for initial Worker creation, subsequent version uploads, asset reuse, release markers, deployment promotion and rollback. CI #809 is validating this module.

### CI and validation status

- CI run #739 passed TypeScript, regression tests, browser smoke tests and production build after the page-navigation and page-only-save fixes.
- CI run #741 passed all stages on the documentation-updated branch revision.
- CI run #746 initially exposed a selection-state issue after undoing a pasted node. Undo/redo selection recovery was fixed.
- CI run #748 passed all stages with native subtree copy/paste and responsive inheritance/reset controls.
- CI run #749 exposed a strict-mode test selector ambiguity and a test-order issue after deliberately creating unsaved global design changes. The colour-field selector was made exact and page deletion was moved before the intentional manifest-save failure.
- **CI run #751 passed all stages on exact source head `252f201585200cd975e49b1173f2891545b32be8`**: TypeScript validation, full regression suite, browser smoke tests and production build.
- **CI run #759 passed all stages on exact source head `85534ce7edf5dd25aa0868f9c0901f00ddca61bc`** after the private-asset signed URL change: TypeScript, full regression suite, browser smoke tests and production build.
- CI #761 failed only in browser smoke tests because two new native-lab tests did not initialise the required authenticated test mocks; TypeScript and regression tests passed. The test setup was corrected before CI #770.
- CI #770 is validating the responsive workspace drawers, mobile inspector access and component-specific inspector browser coverage on the corrected test setup.
- CI #772 failed only because the mobile inspector close-control fix had not yet landed; the corrected close-control implementation passed CI #777.
- **CI #781 passed all stages** on the native revision-history implementation: TypeScript, full regression suite, browser smoke tests and production build.
- **CI #783 passed all stages** on the native revision-history and stale-write implementation; HTTP 409 conflicts preserve unsaved editor changes.
- **CI #790 passed all stages** on the static asset resolver implementation: TypeScript, regression, browser smoke tests and production build.
- **CI #798 passed all stages** on source head `b8e624da312f139476416dc3c93ee05ed42f5be4`: TypeScript, full regression suite, browser smoke tests and production build. This includes binary private asset packaging and actual image signature verification.
- The encrypted-backup workflow's validation-only job passed on the preceding branch update; the encrypted backup/isolated restore job was **skipped**. No backup or restore point was created. Backups remain paused under owner instruction.
- No authenticated customer browser session, production data migration, production Storage change, customer repository provisioning, Cloudflare deployment, domain/DNS change, customer email, payment, secret or Vercel setting change was performed.

### Production schema and release boundaries

- The existing core Website Studio schema migration `20261126010146_website_builder_core` is already applied to production and recorded in the live migration ledger; it provides the server-only site/page/revision/asset-metadata tables and page revision RPC.
- The native site-manifest revision RPC/migration and private `website-assets` bucket are not installed. Do not apply migrations, create buckets or alter RLS/storage policies as part of this implementation without separate approval and the required migration review.
- The six existing created_by/updated_by foreign-key index advisories remain tracked for a separate performance decision; do not add a production migration casually.
- GitHub client-repository provisioning and Cloudflare publishing remain unimplemented. No customer GitHub repositories, Cloudflare projects or deployments were created.
- The production control-plane deployment remains on main commit `5c53e7b`. PR #86 must not be merged or deployed until exact-head CI, browser acceptance, security review and explicit owner release approval are complete.

### Next implementation priorities

1. Complete authenticated manual acceptance on an explicitly approved preview, including page reload, revision restore and legacy conversion; keep merge and deployment gated.
2. Complete browser acceptance for legacy import, native page navigation, page create/delete, inline editing, page-only save/reload, revision restore and stale-write handling.
3. Improve native canvas interaction beyond HTML5 drag/drop: pointer/touch handling, slot-aware movement and context actions. Keep touch alternatives available through layer selection and move controls.
4. Expand the inspector further with richer typography, spacing presets, component-specific layout controls and better responsive diagnostics.
5. Review and test the site-manifest and asset-storage migrations in an isolated environment before requesting any production approval.
6. Build the provider-neutral publishing adapter and test GitHub-per-client-repository → Cloudflare deployment on a non-customer test target. Keep customer publishing disabled until quotas, costs, rollback and domain handling are proven.
7. Keep Puck isolated until conversion fixtures and customer-document compatibility are proven; only then plan its removal.

**Safety:** This update is source/documentation work on the PR #86 feature branch. It does not authorise merge, production deployment, database migration, Storage creation, customer-data conversion, backup/restore, provider configuration or customer publishing.


## 31.1. Owner-directed Puck removal and native Builder release audit — 26 November 2026

**Owner instruction:** Audit the repository and open PRs first, merge only work that belongs in the approved native Builder, remove Puck completely from the active product, and implement the agreed AVIO-owned Builder. The owner also authorised a production release of the Builder updates once the required validation and release gates pass.

### Repository and PR disposition

- PR #84 is already merged to main as `5c53e7b2811028f4c7446b760c3fa56030db7b8f`; its icon rail and 10 header/10 footer presets are retained as prior history, not a separate merge candidate.
- PR #86 (`feat/avio-native-builder-engine-foundation`) is the active implementation. It contains the AVIO-native document model, registry, command/history engine, renderer, editor canvas, responsive styles, global theme/parts, templates, legacy-document conversion, private asset flow, static export and Cloudflare publisher adapter.
- PR #86 was not merge-ready at audit: CI #813 failed TypeScript at `server/githubWebsiteRepository.ts:152` because an apostrophe terminated a single-quoted string. This was corrected on the feature branch. A subsequent CI #817 began on the earlier Puck-removal revision; the later engine-neutral importer commits require a fresh exact-head run. No merge has been performed.
- PR #85 is a documentation-only earlier architecture proposal. The newer PR #86 includes the current architecture decision, roadmap and Cloudflare publishing architecture; do not merge duplicate/outdated planning docs separately. Reconcile/close PR #85 as superseded after the native implementation is accepted.
- PRs #74, #75 and #76 are older Puck-based editor-shell experiments. They are not merge candidates; the native editor replaces their runtime approach. Close as superseded after PR #86 is accepted. Preserve their useful visual ideas only where already represented in the native UI.

### Puck removal performed on PR #86 branch

- Removed `@puckeditor/core` from `package.json` and `bun.lock`.
- Deleted `src/portal/views/PortalWebsiteStudioBeta.tsx`, `src/portal/views/website-studio.css` and `src/portal/website-builder/websitePuckConfig.tsx`.
- Removed the `/portal/website/studio-legacy` route and lazy import from `src/portal/PortalApp.tsx`.
- Retired Puck-only browser tests. The active `/portal/website/studio` route remains the AVIO-native editor.
- Renamed the legacy converter entry point to `importLegacyWebsitePage` and its stored source marker to `legacy-website-builder`. This is a data-compatibility converter only; it imports no Puck package and must remain until existing saved documents have been safely converted/verified.
- Do not confuse removal of the Puck runtime with conversion of existing customer page data. No production data was rewritten.

### Verified native foundation and remaining gaps

- The native branch has document/manifest validation, component registry, command-based edits, undo/redo, inline editing, drag/drop, responsive breakpoints, reusable section/header/footer templates, global theme/parts, page navigation, history/restore, stale-write protection and static HTML export.
- Existing core Website Studio site/page/revision schema is applied in production. The native manifest revision RPC and private `website-assets` Storage bucket are not installed; manifest writes and uploads must fail closed until separately approved and installed.
- Current native client setup creates a site for the authenticated client, but an admin/client-assignment workflow is still needed. The admin API requires an explicit client ID; do not leave the admin UI posting without one.
- Page creation/selection/deletion are present; complete page rename, duplicate, reorder, slug editing, homepage assignment and site-level navigation management.
- SEO metadata, favicon/social image settings, forms/enquiry routing, redirects, 404 handling, custom-domain onboarding and deployment status/rollback UI remain to be completed.
- Asset UI/API code exists, but production upload cannot be considered active without the private Storage bucket, RLS/storage policy review, ownership tests, quotas and signed-URL lifecycle verification.
- The publisher currently targets Cloudflare Workers Static Assets, which current Cloudflare guidance recommends for new static websites and apps. Keep the publishing interface provider-neutral so existing Pages deployments can be maintained or deliberately supported. Test against an AVIO-owned non-customer target before enabling customer publishing.
- GitHub repositories and Cloudflare projects must be owned/managed by AVIO; customers should interact only with AVIO CLOUD. No customer repository, Cloudflare project, live deployment or DNS change was created in this audit.

### Validation and release state

- CI #813 failed TypeScript validation; the syntax defect was fixed on the feature branch. CI #817 started on an earlier commit and is not evidence for the latest branch head. Obtain a fresh exact-head CI result after the last source/documentation update.
- No local checkout/build/browser test was run in this session. Do not claim local test execution.
- No production migration, Storage bucket, production data write, customer repository provisioning, Cloudflare resource change, payment, email, secret read, backup or DNS change was performed.
- The owner authorised the Builder production release, but merge/deployment remains gated on exact-head CI, security review, a preview/manual browser acceptance and confirmation that Git-linked Vercel behavior will not cause an unintended release. Verify READY deployment and aliases before calling it live.

### Next Builder delivery order

1. Run fresh exact-head CI and repair all failures.
2. Complete admin client/site selection and the full page manager (rename, duplicate, reorder, slug, homepage).
3. Complete global navigation/footer and design-system controls, plus page/site SEO and form configuration.
4. Finalise secure media storage design and obtain scoped approval for the required production schema/Storage work; do not bypass the missing bucket.
5. Align publishing to Cloudflare Pages for static sites; retain Workers adapter for advanced apps. Implement immutable releases, preview, explicit publish, deployment status and rollback.
6. Add domain verification/SSL, redirect/404 and operational monitoring workflows.
7. Complete security and browser acceptance, merge PR #86, then perform the explicitly authorised Builder production release.

**Status:** Puck runtime removal is implemented on the PR #86 feature branch, not yet merged or deployed. The native Builder foundation is in progress; it is not yet a complete production publishing platform.


## 31.2. Admin Website Studio and passing native Builder validation — 26 November 2026

- Added admin route `/admin/website-studio` that mounts the same AVIO-native editor as the client portal.
- Admin Studio loads the admin client list, selects a client, scopes the website list to that client, allows switching websites and sends the selected `clientId` when creating a website. Admin → Websites/Services now links to the Studio.
- The website-builder request helper explicitly sends the selected portal role header based on the admin/client route so multi-role sessions do not accidentally use the wrong server role.
- Updated `scripts/test-website-builder-contract.ts` to test the native editor, Puck removal, admin route and client-selection contract instead of reading deleted Puck files.
- Latest validated source head: `e27293e05cf6599b3897f44dbd73779d818c0683`. GitHub CI run #824 (`45813900467`) passed TypeScript, regression, Playwright browser smoke tests and production build.
- Created Vercel preview `dpl_Fo7yXpkartEMrLJeYb1a59hTRCkh`, state READY. URL: https://aviocloud-2e25457uq-netignitespace-designs-projects.vercel.app. The preview is protected by Vercel SSO; an unauthenticated inspection reached the Vercel login page, so owner manual review is still outstanding.
- The preview did not change production aliases. Main remains `5c53e7b2811028f4c7446b760c3fa56030db7b8f`; production deployment remains `dpl_53zKXBjL9NG9wXRPxNHd1b8BTRDN`.
- PR #86 remains open/draft and has not been merged. The user authorized a Builder production release after release gates, but not production database migrations or Storage changes.
- Remaining work: page rename/duplicate/slug/reorder/homepage actions; manual admin workflow review; manifest/asset migrations and private bucket policy review; GitHub repository provisioning endpoint/auth validation; Cloudflare release API integration and immutable release history; preview/publish/rollback UI; domains, SSL, SEO, redirects and form destinations.


## 2026-11-26 production release checkpoint

- PR #86 was merged to `main` using squash merge. Merge commit: `a99a0013d2e766175b7ca59aa1ed38aaa0f3d0cd`.
- Vercel production deployment `dpl_3anGKVSJ5Ner5QAeZgL2yN6C9WTY` reached `READY` and now owns `aviocloud.space`, `www.aviocloud.space`, and `aviocloud.vercel.app`. Deployed source is the merge commit above.
- Public production homepage was fetched successfully after deployment. This confirms the new build is serving, not the authenticated portal workflow.
- The latest GitHub Actions runs for the final branch head failed before any job steps started: GitHub reports runner ID 0, empty steps, and no logs. This is an Actions runner allocation/startup failure, not a source test result. Earlier CI run #824 on the preceding feature head passed TypeScript, regression, browser smoke and production build. Vercel's production build on the merged head completed successfully.
- Puck runtime package, editor/config and stylesheet were removed in the merged PR. The engine-neutral legacy document importer remains solely to preserve older saved page data.
- No Supabase migration or Storage bucket was applied. The new schema extension is source-only and gated. Global manifest persistence and private media uploads remain unavailable until migration and bucket rollout is separately reviewed and authorised.
- No Cloudflare Pages/Workers project, customer GitHub repository, DNS record, custom domain, or customer site deployment was created. The native publishing adapter and architecture are foundations; full release lifecycle is still outstanding.
- Next: test admin and client Studio on production using an authorised account; verify page create/rename/duplicate/delete/homepage/reorder APIs; plan the separately approved schema/Storage rollout; finish Cloudflare release, preview/publish/rollback, domains/SSL and SEO/forms workflows.


## 2026-11-26 — Production API outage recovery

The 26 November native Builder production release caused the Vercel API function to fail at invocation time. Four independent API checks returned `FUNCTION_INVOCATION_FAILED` while the static homepage still loaded. Production traffic was rolled back to the previous READY deployment (`dpl_53zKXBjL9NG9wXRPxNHd1b8BTRDN`, source `5c53e7b2811028f4c7446b760c3fa56030db7b8f`). Post-rollback checks: system status 200 (`supabaseConnected: true`), public payment key 200, login 401 for a deliberately invalid diagnostic account, and `/auth/me` 401 without a token. These are expected responses and prove the backend handler is reachable again.

Vercel runtime logs identified the exact failure: `ERR_MODULE_NOT_FOUND` for `/var/task/src/portal/website-builder/engine/types`, imported by `document.js`. The first patch missed a mixed value/type import in `document.ts`; the final PR #87 head adds `.js` to that import and all other runtime imports in the server-side Builder validator dependency graph. The contract test now guards these paths. This is a targeted source fix; it does not change the database or account records. Keep production on the rollback deployment until PR #87's exact source head is built and the four endpoint smoke checks pass on that deployment. GitHub Actions status is currently unavailable/empty for the PR head; do not report automated tests as passing.


## 2026-11-26 — API fix deployed and production verified

The exact runtime error was captured in Vercel logs: `ERR_MODULE_NOT_FOUND` for `/var/task/src/portal/website-builder/engine/types`, imported by `document.js`. This caused the API application module to exit with code 1 at startup, which surfaced as `FUNCTION_INVOCATION_FAILED` for every `/api/*` route. PR #87 fixed the complete server-side Builder validation import graph by adding explicit `.js` extensions, including the mixed value/type import in `document.ts`, and added regression contract assertions.

PR #87 merged to main as `95fd1e538dcf03ea9b9283e9de84b7f698c6c531`. Production deployment `dpl_FxBct8augrdFLhCKC92eNxXrvo5J` reached READY and was promoted to the production aliases. Post-promotion smoke checks against `aviocloud.space`: `/api/system/status` 200 and Supabase connected; `/api/payments/public-key` 200 with live configuration; `/api/portal/auth/login` 401 for a deliberately invalid diagnostic account (expected and confirms the login handler now reaches auth); `/api/portal/auth/me` 401 without a bearer token (expected). `/admin` renders Admin Sign In and `/login` renders Client Sign In.

The temporary rollback to `5c53e7b` restored service while the fix was prepared. Production now runs the repaired Builder release. No production data, credentials, RLS policies, migrations, payments, customer emails, secrets or DNS were changed. GitHub Actions did not provide an exact-head run; Vercel production build and preview/production runtime smoke checks were used instead. A real owner/client sign-in using their own credentials remains the final user-side confirmation; no credentials were collected or submitted during diagnostics.

---

## 32. RES-01 — Resources, Articles, SEO & Content Management System (27 November 2026)

**Status: IMPLEMENTED IN SOURCE IN WORKSPACE ONLY. NOT COMMITTED, NOT MERGED, NOT APPLIED TO PRODUCTION SUPABASE, NOT DEPLOYED.**

### Architecture and deliverables

- **Shared domain & sanitization layer (`shared/resources.ts`, `shared/resourcesSeed.ts`):**
  - Canonical DTOs, reserved slug guard, slug normalization (`slugifyResourceTitle`), image/canonical URL validators, word-count reading time calculation, allowlist XSS HTML sanitizer (`sanitizeResourceHtml` stripping `<script>`, `<iframe>`, `<svg>`, inline event handlers, and `javascript:` links), and `Africa/Johannesburg` (SAST, UTC+02:00) <-> UTC scheduling utilities (`parseResourceScheduleToUtcIso`, `formatSastDateTime`, `describeCronPublishWindow`).
  - Seeded 10 original South African business guides grounded in verified AVIO CLOUD ZAR pricing (`R7,000+` websites, `R15,000+` custom systems, `R200 / R1,000 / R5,000` monthly management excl. VAT) with zero fabricated metrics, paired with 4 bespoke editorial cover assets under `public/resources-covers/*.jpg`.
- **Database schema (`supabase/migrations/20261127010000_resources_cms.sql` — NOT YET APPLIED TO PRODUCTION):**
  - Forward-only SQL creating `public.resource_articles`, `public.resource_article_revisions`, and `public.resource_publication_logs` with FK indexes, GIN tag index, and `public.handle_updated_at()` update trigger.
  - Enables and forces RLS on all three tables. `resource_article_revisions` and `resource_publication_logs` remain server-only (`service_role`). Public `anon`/`authenticated` `SELECT` on `resource_articles` is strictly column-scoped and gated by `status = 'published' AND published_at IS NOT NULL AND published_at <= timezone('utc'::text, now())`.
- **Backend APIs, Cron Publishing & SEO (`server/resourcesService.ts`, `server/resourcesRoutes.ts`, `server/portalRoutes.ts`, `server/app.ts`, `vercel.json`):**
  - Public endpoints: `GET /api/public/resources`, `GET /api/public/resources/:slug`, `GET /sitemap.xml` (`/api/sitemap.xml`), and `GET /robots.txt` (`/api/robots.txt`). `vercel.json` rewrites `/sitemap.xml` and `/robots.txt` before the SPA fallback without altering `crons` or `git.deploymentEnabled`.
  - Admin endpoints under `/api/portal/admin/resources*` enforce `requirePortalAuth` and `requireAdminAuth`, audit actions to `audit_logs`, write revision snapshots and publication logs, and fail closed (`503`) in production if `SUPABASE_SERVICE_ROLE_KEY` is unavailable (using `localDevResourcesStore` strictly in non-production when Supabase is unconfigured).
  - Automated publishing integrates `publishDueScheduledArticles(supabase)` into the existing once-daily Hobby cron `/api/cron/run-daily-operations` (`0 6 * * *` = `06:00 UTC` / `08:00 SAST`) with conditional optimistic status updates for idempotency and duplicate safety.
- **Admin Portal CMS UI (`src/admin/AdminLayout.tsx`, `src/admin/AdminPortal.tsx`, `src/admin/AdminResources.tsx`, `src/admin/resources/*`):**
  - Mounted under `/admin/resources` (`Resources & SEO` sidebar entry). Includes dashboard stats, honest `08:00 SAST / 06:00 UTC` daily cron notice + manual queue trigger, article filters/search/sorting, multi-select **Bulk Schedule Modal** (`BulkScheduleModal.tsx`) with per-article SAST date/time assignment and review summary, monthly/timeline **Editorial Calendar** (`EditorialCalendarView.tsx`) in `Africa/Johannesburg`, and rich editorial/SEO **Article Editor** (`ArticleEditorView.tsx`) with Edit/Split/Preview modes, revision history, and unsaved-changes guard.
- **Public Hub & SEO (`src/pages/ResourcesPage.tsx`, `src/pages/ResourceArticlePage.tsx`, `src/components/SEOHead.tsx`, `src/components/Footer.tsx`, `src/App.tsx`, `src/index.css`):**
  - Renders `/resources` (spotlight, search, category filters, pagination, `CollectionPage` + `BreadcrumbList` JSON-LD) and `/resources/:slug` (`.avio-article-prose` sanitized article body, share actions, related guides, `Article` + `BreadcrumbList` JSON-LD, OpenGraph/Twitter tags, canonical link).
  - Public `Resources` link added strictly in `src/components/Footer.tsx`; `src/components/Header.tsx` untouched.

### Verification, final release audit & release gates (27 November 2026)

- Added `scripts/test-resources-cms.ts` covering sanitization, SAST/UTC scheduling, seed integrity, Header/Footer nav constraints, RLS migration predicates, admin RBAC, draft/scheduled/archived isolation, bulk scheduling, daily cron idempotency, and dynamic XML sitemap/robots output; wired into `package.json` `"test"`.
- **Final Release Audit (27 November 2026) — bugs found & hardened:**
  1. **HTML sanitizer & URL validation (`shared/resources.ts`):** Updated `sanitizeResourceHtml` to iterate paired dangerous element removal (`<script>`, `<iframe>`, `<svg>`, etc.) to a fixed point before stripping unpaired dangerous tags (blocking nested `<scr<script></script>ipt>` reconstruction), added HTML-entity decoding plus backslash/control-char rejection in `isSafeHref`/`isSafeImgSrc`/`validateFeaturedImageUrl`/`validateCanonicalUrl`, and stripped unsafe link `href` attributes to `<a rel="nofollow noreferrer">` rather than dead `#invalid-link` anchors.
  2. **Aligned payload & database bounds (`shared/resources.ts`, `server/resourcesService.ts`, `supabase/migrations/20261127010000_resources_cms.sql`):** Aligned `MAX_RESOURCE_BODY_HTML_LENGTH = 80_000` cleanly inside `server/app.ts`'s `express.json({ limit: '100kb' })` envelope and added SQL `CHECK` bounds (`octet_length(body_html) <= 524288`, `cardinality(tags) <= 12`, `cardinality(related_article_ids) <= 6`).
  3. **Query limits, related lookup & cron lifecycle (`server/resourcesService.ts`):** Added `.limit(500)` caps on list/calendar reads, targeted lookup for explicitly pinned `relatedArticleIds` beyond top-50 published articles, explicit clearing of `published_at` when scheduling/rescheduling so re-scheduled articles never inherit stale timestamps, and best-effort non-blocking `cron_failed` log writes on cron exceptions.
  4. **SEO & mobile portal hygiene (`src/components/SEOHead.tsx`, `src/App.tsx`, `src/admin/AdminPortal.tsx`, `src/admin/AdminLogin.tsx`, `server/resourcesService.ts`, `src/admin/AdminResources.tsx`, `src/admin/resources/EditorialCalendarView.tsx`):** Normalized trailing slashes on canonical URLs to match `sitemap.xml`, added `noindex={true}` to the `App.tsx` 404 fallback and admin login/access-denied views, disallowed auth/checkout utility paths in `robots.txt`, and added mobile responsive filter widths and calendar grid horizontal scroll.
  5. **Dependency & regression review:** `bun audit` reported `0` vulnerabilities across 271 packages. `scripts/test-website-builder-contract.ts` fails solely on a pre-existing unrelated drift at line 80 (`PortalWebsiteStudioNativeBeta.tsx:629` passes `site.manifest_revision !== undefined ? setHomepage : undefined` instead of unconditional `setHomepage`); unrelated code was intentionally not modified.
- **Remaining gates before production live use:**
  1. Execute `supabase/production-rollout/03_readonly_resources_cms_preflight.sql` (100% read-only) against production Supabase `pplamrgldcnslslmhdoo` and confirm `PREFLIGHT PASS` (all baseline dependencies present, zero `resource_*` object collisions, and `20261127010000` not already recorded).
  2. Owner review and explicit authorization to apply `supabase/migrations/20261127010000_resources_cms.sql` as a **single targeted migration** (never `db push` / `migration up` / `migration repair` while `PM-02` remains deferred), followed by an owner-approved one-time seed/import for the 10 initial South African guides (`0` rows created by DDL alone).
  3. Git commit/PR review, exact-head CI, resolution of the unrelated pre-existing `test-website-builder-contract.ts:80` mismatch if full-suite CI blocks merge, and explicit owner authorization for production Vercel deployment.
  4. Live production browser verification of `/resources`, `/resources/:slug`, `/sitemap.xml`, `/robots.txt`, authenticated `/admin/resources`, and the first live `06:00 UTC / 08:00 SAST` cron tick.

### Production migration preflight & compatibility verification (27 November 2026)

- **Workspace reconciliation:** Confirmed current workspace includes the 41-check post-audit Resources CMS suite (plus new check `15b` below = 42 checks total, superseding earlier 37-check references).
- **Static & codebase preflight across all 8 dimensions (`supabase/migrations/20261127010000_resources_cms.sql`):**
  1. **Existing schema compatibility:** Reuses `public.admin_users(id)`, `auth.users(id)`, `public.handle_updated_at()`, `gen_random_uuid()`, and `public.audit_logs` cleanly; zero collisions across `0001`–`20261126010200`.
  2. **Table, index, trigger, policy & constraint conflicts:** Unique names across all 3 tables (`resource_articles`, `resource_article_revisions`, `resource_publication_logs`), 12 indexes (every FK column covered), 1 trigger (`set_resource_articles_updated_at`), and 1 policy (`"Public can read published resource articles"`).
  3. **RLS & least-privilege grants:** `ENABLE` and `FORCE ROW LEVEL SECURITY` on all 3 tables. Revision/log tables are `service_role`-only (will emit 2 expected Supabase Security Advisor `INFO` notices for RLS-enabled/no-policy server tables, matching `email_outbox` and `website_sites`). `resource_articles` grants column-scoped `SELECT` (20 columns) to `anon, authenticated` gated by `status = 'published' AND published_at IS NOT NULL AND published_at <= timezone('utc'::text, now())`.
  4. **Application-to-database compatibility fix (`server/resourcesService.ts`):** `server/app.ts` resolves public queries via `getSupabaseAdmin() || getSupabaseClient()`. Previously, `listPublicResources` and `getPublicResourceBySlug` selected `CANONICAL_RESOURCE_SUMMARY_COLUMNS` / `CANONICAL_RESOURCE_ARTICLE_COLUMNS`, which included `scheduled_at`, `author_id`, `created_by`, and `updated_by` (columns intentionally omitted from the `anon, authenticated` `GRANT SELECT`). Added `CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS` and `CANONICAL_PUBLIC_RESOURCE_ARTICLE_COLUMNS` matching the exact 20 granted columns and guarded them with check `15b` in `scripts/test-resources-cms.ts`.
  5. **Non-blocking operational notes:** `recordSupabaseRevision` computes `nextRev` in application code (safe under single-admin sequential saves; concurrent writes to the same article could hit `UNIQUE (article_id, revision_number)`), and migration DDL seeds `0` rows by design.
- **Read-only production SQL preflight artifact:** Added `supabase/production-rollout/03_readonly_resources_cms_preflight.sql` (100% read-only `SELECT` and diagnostic `DO $$` checks, zero writes/DDL/DML/PII) because this isolated sandbox has no `.env`, database credentials, `psql`, or `supabase` CLI to inspect live `pplamrgldcnslslmhdoo`.

---

## 33. WEB-03 — Website Builder Production Readiness Audit & Staged Roadmap (27 November 2026)

**Audit mode:** Read-only code, schema, contract, and test inspection. Zero production deployments, database migrations, GitHub repositories, Cloudflare projects, or provider credentials were modified or created.

### Verified local test baseline (27 November 2026)

- **Passing locally (`npx tsx`):**
  - `scripts/test-avio-native-builder-engine.ts` — passed (18 assertion blocks).
  - `scripts/test-avio-native-builder-commands.ts` — passed.
  - `scripts/test-avio-native-renderer.ts` — passed.
  - `scripts/test-avio-native-export.ts` — passed.
  - `scripts/test-cloudflare-static-assets-publisher.ts` — passed (mocked `fetch` contract).
  - `scripts/test-github-website-repository.ts` — passed (mocked `fetch` contract).
- **Failing locally (`npx tsx`):**
  - `scripts/test-website-builder-contract.ts` — fails at line 80 (`assert.ok(nativeStudio.includes('onSetHomepage={setHomepage}'))`) because `src/portal/views/PortalWebsiteStudioNativeBeta.tsx:629` gates `onSetHomepage` behind `site.manifest_revision !== undefined ? setHomepage : undefined` while `20261126010200_website_builder_native_extensions.sql` remains unapplied in production.

### Puck removal audit

- `package.json` and `bun.lock` contain zero `@puckeditor/*` dependencies.
- Retired Puck files (`src/portal/views/PortalWebsiteStudioBeta.tsx`, `src/portal/views/website-studio.css`, `src/portal/website-builder/websitePuckConfig.tsx`) and `/portal/website/studio-legacy` route are removed.
- `src/portal/website-builder/engine/legacyImport.ts` is an engine-neutral JSON compatibility converter with zero Puck imports.
- **Residual Puck drift found:**
  - `src/portal/views/PortalWebsitePlatformBeta.tsx:106-110` still renders live client-facing copy stating *"A visual editor built around Puck... Puck integration pending. Puck will power the editing canvas."*
  - `supabase/migrations/20261126010146_website_builder_core.sql:141` retains comment `'Multi-page Puck documents with separate draft and published snapshots.'`.

### Database, API, renderer & publishing audit findings

1. **Production Schema Split (`20261126010146` applied vs. `20261126010200` unapplied):**
   - Production only has `website_sites`, `website_pages`, `website_page_revisions`, `website_assets`, and `save_website_page_revision`. Because `20261126010200_website_builder_native_extensions.sql` is unapplied, site manifest saves (`PUT /sites/:siteId/manifest`), homepage reassignment, page reordering, private Storage bucket `'website-assets'`, and `website_site_repositories` / `website_releases` / `website_deployments` / `website_site_domains` are unavailable in production.
   - `PortalWebsiteStudioNativeBeta.tsx:616` only guards manifest editing on `site.manifest_revision !== undefined`, while `AvioNativeEditor.tsx` enables Site Parts and Design tabs by default (`siteManifestEnabled = true` when omitted or truthy) and fails on save with HTTP `503` if unapplied.
2. **Bugs identified in unapplied migration `20261126010200_website_builder_native_extensions.sql`:**
   - **Manifest size mismatch:** `save_website_site_manifest` line 32 rejects manifests `> 81920` bytes (80 KB), whereas `src/portal/website-builder/engine/site.ts:64` (`250 KB`) and `server/websiteBuilderRoutes.ts:172` (`256 * 1024`) allow up to 250/256 KB.
   - **Missing AVIF MIME type:** Storage bucket `'website-assets'` (`20261126010200:186`) allows `['image/jpeg', 'image/png', 'image/webp', 'image/gif']`, omitting `'image/avif'` permitted by `engine/assets.ts:8` and `server/websiteBuilderRoutes.ts:248`.
   - **Missing FK indexes:** Six `created_by`/`updated_by` foreign-key index advisories from `20261126010146` plus `website_site_repositories.created_by`, `website_releases.created_by`, `website_deployments.release_id`, and `website_deployments.created_by` in `20261126010200`.
   - **Asset alt-text omission:** `PortalWebsiteStudioNativeBeta.tsx:551` hardcodes `altText: ''` on asset upload finalization, with no UI field to edit asset `altText`.
3. **Renderer & Static Export Gaps (`AvioPageRenderer.tsx`, `publishedStyles.ts`, `export.tsx`):**
   - **CSS class mismatches:** `AvioPageRenderer.tsx:256,265` outputs `.avio-native-video` and `.avio-native-map`, whereas `publishedStyles.ts:2` only defines responsive rules for `.avio-native-embed--video` and `.avio-native-embed--map` (16:9 aspect ratio broken in static export). `AvioPageRenderer.tsx:247` renders `<span>` inside `.avio-native-progress__track` without class `.avio-native-progress__value`.
   - **Export HTML gaps:** `export.tsx:180` renders an unstyled `404.html` (missing `AVIO_PUBLISHED_STYLES` and theme CSS variables); `renderPage` ignores `document.settings.linkColor`, omits `og:url`/`og:image`/Twitter card/`noindex` metadata, and `AvioNativeEditor.tsx` exposes zero UI for `site.settings` (`domain`, `language`, `faviconUrl`, `description`).
   - **Responsive grid & editor UX gaps:** `Grid` has no default mobile column collapse in `publishedStyles.ts`; `RichText` (`AvioPageRenderer.tsx:214`) renders plain `<p>` without inline formatting despite registry copy; drag-and-drop is desktop HTML5-only (no touch/pointer DnD); there is no autosave/`beforeunload` prompt, no in-studio multi-page Preview mode, and no site page-picker in Link fields or Forms component.
4. **GitHub & Cloudflare Pipeline Status + Architectural Decision Gate:**
   - `server/githubWebsiteRepository.ts` and `server/cloudflareStaticAssetsPublisher.ts` are standalone unit-tested modules not mounted to any Express route, release builder, worker/job queue, or environment configuration loader (`websiteBuilderRoutes.ts` has zero publish/release/repo/deploy/domain endpoints).
   - `PortalWebsite.tsx` and `PortalWebsitePlatformBeta.tsx` do not load `website_sites`, `website_releases`, or `website_deployments` (Platform Beta remains static placeholder UI). `AdminWebsites.tsx` only manages `management_services` subscriptions with a link to `/admin/website-studio`, lacking site/release/deployment/domain oversight.
   - **Architectural alignment required:** `cloudflareStaticAssetsPublisher.ts` implements **Cloudflare Workers Static Assets Direct Upload**, whereas the client-platform brief refers to **Cloudflare Pages per client connected to private GitHub repos**. Before Stage 3, confirm whether AVIO commits exports to the private GitHub repo as source-of-truth and deploys via Workers Static Assets Direct Upload (no per-repo Cloudflare GitHub App dependency) or switches to Cloudflare Pages Direct Upload / Git-connected Pages.

### Approved staged development sequence

- **Stage 1 (Exact Next Implementation Task — source-only, zero prod DB/provider writes):**
  - Remove stale Puck copy in `PortalWebsitePlatformBeta.tsx` and DB comment drift in docs/future migration notes.
  - Fix `scripts/test-website-builder-contract.ts:80` alignment with `PortalWebsiteStudioNativeBeta.tsx` capability gating, tighten dual-role route guard, and expose `altText` on asset upload/inspector.
  - Fix `AvioPageRenderer.tsx` / `publishedStyles.ts` / `export.tsx` parity bugs (`.avio-native-embed--video`/`.avio-native-embed--map`/`.avio-native-progress__value`, `404.html` styling, `document.settings.linkColor`, mobile `Grid` collapse, `site.settings` editor UI for SEO/domain/language/favicon).
  - Add editor autosave/`beforeunload` guard and distraction-free multi-page Preview mode.
  - Patch unapplied `20261126010200_website_builder_native_extensions.sql` (`256 KB` manifest cap alignment, `'image/avif'` Storage bucket MIME type, FK indexes) without executing it in production.
- **Stage 2:** Author read-only preflight + obtain explicit owner approval to apply `20261126010200_website_builder_native_extensions.sql` cleanly in production; verify persistent site manifests, homepage/reorder RPCs, and private `'website-assets'` signed upload/delete lifecycle.
- **Stage 3:** Build server publishing orchestrator (`POST /api/portal/website-builder/sites/:siteId/preview`, `/publish`, `/rollback`, `/releases`, `/deployments`) writing immutable `website_releases`, committing deterministic exports via `GitHubWebsiteRepository`, deploying via the confirmed Cloudflare adapter, updating `PortalWebsite.tsx` / `PortalWebsitePlatformBeta.tsx` with real site/deployment state, and adding an end-to-end mocked publishing pipeline test suite.
- **Stage 4:** Custom domain onboarding (`website_site_domains`), DNS verification & SSL lifecycle tracking, redirect rules, Forms submission routing (reusing existing AVIO lead/support/email channels), and Admin Website Platform Oversight dashboard in `src/admin/`.

---

## 34. WEB-03 Stage 1 — Editor, Contract, Renderer & Migration Stabilization (27 November 2026)

### Status Separation

- **Implemented in workspace source:** Yes (uncommitted in `/app/applet`; zero live DB/Storage/GitHub/Cloudflare side effects).
- **Committed / Merged:** No (sandbox has no `.git` / GitHub CLI push transport).
- **Applied in database:** **No** (`supabase/migrations/20261126010200_website_builder_native_extensions.sql` remains **unapplied**; already-applied `20261126010146_website_builder_core.sql` was not altered).
- **Deployed / Live-provisioned / Browser-verified:** **No** (`vercel.json` untouched; zero Cloudflare Workers, Workers Builds, Storage buckets, or GitHub repos created).
- **Verified locally (`npx tsx` + TypeScript/build checks):** Yes — exact results recorded below.

### Confirmed Target Hosting Architecture

1. **One private GitHub repository per client website** (source repository).
2. **One dedicated Cloudflare Worker per client website** using **Workers Static Assets** for hosting and **Cloudflare Workers Builds** for GitHub-connected builds and deployments.
3. **Supabase** for AVIO project metadata, drafts, revisions, and deployment records.
4. **Operational isolation:** clients interact only within AVIO CLOUD; saving drafts never deploys; publishing is explicit; **Live** status is reported only after verified production deployment.

### Stage 1 Changes Completed

1. **Stale Puck Copy & Contract Alignment:**
   - Updated `src/portal/views/PortalWebsitePlatformBeta.tsx` to describe AVIO Website Studio and AVIO's native engine with zero Puck wording.
   - Aligned `scripts/test-website-builder-contract.ts` with `PortalWebsiteStudioNativeBeta.tsx` fail-closed capability gating (`site.manifest_revision !== undefined`).
2. **Dual-Role Guard, Asset Alt-Text & Fail-Closed Studio Wiring:**
   - Updated `PortalWebsiteStudioNativeBeta.tsx` (`path.startsWith('/admin/')` dual-role scoping, synchronous `dirtyRef`/`savingRef` for page-switch auto-flush, `siteManifestEnabled={site.manifest_revision !== undefined}`, fail-closed manifest save check, `pageRevision`/`manifestRevision`, `onLoadPreviewPage`, `altText` forwarding on upload, `updateAssetAlt`).
   - Updated `server/websiteBuilderRoutes.ts` (`isAdmin`/`isClient` strict `portalAccess` + `X-Portal-Role` + `req.clientUser.role` scoping; added `PATCH /website-builder/sites/:siteId/assets/:assetId` for `alt_text` updates with UUID validation, `canAccessSite`, and fresh 1-hour signed preview URLs).
3. **Renderer, Style & Static Export Parity:**
   - Updated `AvioPageRenderer.tsx` and `publishedStyles.ts` to emit and style `.avio-native-progress__value`, `.avio-native-embed--video` + `.avio-native-video`, `.avio-native-embed--map` + `.avio-native-map`, `document.settings.linkColor` (`--avio-color-link`), and automatic mobile (`<= 767px`) single-column `Grid` collapse (`.avio-native-grid:not([data-avio-mobile-grid="true"])`) ordered cleanly before explicit mobile overrides.
   - Updated `document.ts` (`isSafeAvioCssColor`, `settings.title`/`seoDescription`/`noIndex`/`linkColor` validation), `site.ts` (`256 * 1024` manifest cap aligned across client/server/SQL, `isValidAvioSiteDomain`, `settings` validation for `description`, `language`, `faviconUrl`, `socialImageUrl`, `domain`), and `export.tsx` (styled `404.html` using `AVIO_PUBLISHED_STYLES` + theme vars, `og:url` / `og:image` / Twitter card tags, `noIndex` `robots` meta tag + `sitemap.xml` exclusion, bare domain HTTPS canonical normalization).
4. **Editor UX Reliability & Preview Mode:**
   - Added pure `src/portal/website-builder/engine/draftRecovery.ts` (`buildAvioDraftStorageKey`, `serializeAvioLocalDraft`, `parseAvioLocalDraft`, `evaluateAvioLocalDraftRecovery`).
   - Updated `AvioNativeEditor.tsx`, `AvioNativeSiteWorkspace.tsx`, and `native-editor.css` with debounced autosave (pausing on error), `beforeunload` warning when dirty/saving, `localStorage` draft recovery banner with stale-revision conflict warning, auto-flush save on page switch/create, multi-page full-screen **Preview** overlay (`AvioSiteRenderer`), **Site settings** panel, `PageRoot` `noIndex` checkbox, and inline asset `altText` editing.
5. **Unapplied Migration `20261126010200_website_builder_native_extensions.sql` Reconciled (Not Executed):**
   - Raised `save_website_site_manifest` manifest limit from `81920` to `262144` (256 KB).
   - Added `'image/avif'` to `'website-assets'` `allowed_mime_types`.
   - Added 10 missing FK indexes (`website_sites.(created_by, updated_by)`, `website_pages.(created_by, updated_by)`, `website_page_revisions.created_by`, `website_assets.created_by`, `website_site_repositories.created_by`, `website_releases.created_by`, `website_deployments.(release_id, created_by)`).

---

## 35. WEB-03 Stage 1.1 — Full-Screen Website Studio Workspace (27 November 2026)

### Status Separation

- **Implemented in workspace source:** Yes (uncommitted in `/app/applet`; zero live DB/Storage/GitHub/Cloudflare/Vercel changes).
- **Committed / Merged / Deployed / Applied in DB / Live-Browser-Verified:** **No** (sandbox only; next gate is Stage 2 DB preflight + owner review).
- **Verified locally (`npx tsx` + TypeScript/Vite build):** Yes.

### Full-Screen Shell & Portal Integration

1. **Client & Admin Portal Chrome Bypass (`PortalLayout.tsx`, `AdminLayout.tsx`, `AdminPortal.tsx`):**
   - `PortalLayout.tsx` (`immersive` prop used on `/portal/website/studio` and `/portal/website/studio/native-lab`) and `AdminLayout.tsx` (new `immersive` prop enabled on `/admin/website-studio` in `AdminPortal.tsx`) bypass `PortalTopBar`, `PortalSidebar`, `PortalMobileDrawer`, and centered `max-w-6xl` padded containers to render a true `h-[100dvh] w-full overflow-hidden` workspace after authentication, role verification (`hasClientRole` / `hasAdminRole`), and `AdminErrorBoundary` protection.
   - Outer `html`/`body` overflow is locked cleanly while immersive mode is active and restored on unmount, Exit, or browser Back/Forward navigation.
2. **Accurate Exit Routing & Role Separation (`RouterContext.tsx`, `PortalWebsiteStudioNativeBeta.tsx`, `PortalWebsiteStudioNativeLab.tsx`):**
   - `RouterContext.tsx` exposes `previousPath` tracking the most recent non-studio, non-login path so Exit returns to the user's prior portal context when role-appropriate, falling back deterministically to `/admin/websites` (Admin) or `/portal/website/platform` (Client).
   - Admin mode preserves the compact `.avio-native-admin-sitebar` (Client selector, Website selector, `+ New website`) directly above `.avio-native-editor` inside `.avio-native-admin-workspace`.
3. **Graphite Glass Editor Chrome, Responsive Layout & Canvas Isolation (`AvioNativeEditor.tsx`, `native-editor.css`):**
   - Updated `.avio-native-editor`, `.avio-native-topbar`, `.avio-native-admin-sitebar`, `.avio-native-left-panel`, `.avio-native-inspector`, `.avio-native-editor-setup`, and `.avio-native-preview-overlay` to AVIO CLOUD's dark Graphite Glass aesthetic (`#0b0e13` / `#121720`, `#3984ff` blue accent, hairline glass surfaces, subtle reduced-motion-safe transitions, zero grain/matte texture).
   - Consolidated device preview controls (`desktop` / `tablet` / `mobile`) and zoom controls into `.avio-native-topbar`, added desktop left-panel collapse (`is-left-collapsed`) to the `56px` rail, and scoped tablet (`<=1100px`) / mobile (`<=720px`) drawers relative to `.avio-native-workspace` (`position: absolute; inset-block: 0`) with a dismissible backdrop so banners/admin bars never misalign drawers.
   - Preserved `.avio-native-canvas-frame` and `.avio-native-preview-frame` isolation (`#ffffff`, `color-scheme: light`, client theme tokens) so edited sites render with accurate contrast.

---

## 36. WEB-03 Stage 2.1 — Migration Reconciliation Following Production Preflight (27 November 2026)

### Status Separation

- **Implemented in workspace source:** Yes (`supabase/migrations/20261126010200_website_builder_native_extensions.sql`, `supabase/production-rollout/04_website_builder_native_extensions_rollout_and_rollback.md`, `scripts/test-website-builder-contract.ts`).
- **Applied in production Supabase (`pplamrgldcnslslmhdoo`):** **No** (migration remains **unapplied**; zero production SQL, DDL/DML, Storage, GitHub, or Cloudflare mutations performed).
- **Committed / Merged / Deployed:** **No** (source-only in `/app/applet`).
- **Verified locally (`npx tsx` + TypeScript/Vite build):** Yes.

### Reconciled Changes & Decisions

1. **Preserved Target Capabilities & Limits:**
   - Kept the `262144`-byte (256 KB) manifest payload limit in `public.save_website_site_manifest(...)`, matching `site.ts` and Express routes.
   - Kept `'image/avif'` alongside `image/jpeg`, `image/png`, `image/webp`, and `image/gif` in private Storage bucket `'website-assets'` (`public = false`, `20971520`-byte limit).
   - Preserved server-only security posture across all 4 extension tables (`ENABLE` + `FORCE ROW LEVEL SECURITY`, zero browser policies, `REVOKE ALL ... FROM public, anon, authenticated`, `GRANT ALL ... TO service_role`) and `SECURITY INVOKER` + pinned `set search_path = public, pg_temp` on all 4 SQL functions.
2. **Resolved Contradictory Release Deletion Rules (Archival / Retention Model):**
   - Changed `website_releases.site_id` and `website_deployments.site_id` foreign keys from `ON DELETE CASCADE` to **`ON DELETE RESTRICT`** (matching `website_deployments.release_id` `ON DELETE RESTRICT`), removing the collision where cascading a site or client deletion would invoke `DELETE` on `website_releases` and fail inside `trg_website_releases_immutable` (`42501`).
   - Added nullable `archived_at timestamptz` to `public.website_sites` and `public.website_releases`, added `'archived'` to `website_releases.status`, hardened `prevent_website_release_snapshot_mutation()` to also guard `new.id is distinct from old.id`, and revoked function execute from `public, anon, authenticated`.
   - Sites without releases/deployments (such as creation-failure cleanup) can still be deleted cleanly; sites with any release or deployment record enforce archival (`status = 'archived'`, `archived_at = now()`) rather than destructive deletion.
3. **18-FK Audit & 10 Non-Partial Covering B-Tree Indexes:**
   - Confirmed 8 FKs are already covered by unique/composite constraints (`website_sites.client_id`, `website_pages.site_id`, `website_page_revisions.page_id`, `website_assets.site_id`, `website_site_repositories.site_id`, `website_releases.site_id`, `website_deployments.site_id`, `website_site_domains.site_id`) and verified zero `project_id` columns or indexes exist on `website_sites`.
   - Added/reconciled the 10 missing FK indexes (`idx_website_sites_created_by`, `idx_website_sites_updated_by`, `idx_website_pages_created_by`, `idx_website_pages_updated_by`, `idx_website_page_revisions_created_by`, `idx_website_assets_created_by`, `idx_website_site_repositories_created_by`, `idx_website_releases_created_by`, `idx_website_deployments_release_id`, `idx_website_deployments_created_by`) as full non-partial B-tree indexes (`indpred IS NULL`) so Supabase Performance Advisor clears cleanly.
4. **Atomic Rollout & Explicit Rollback Plan:**
   - Wrapped `20261126010200_website_builder_native_extensions.sql` in `begin; ... commit;`.
   - Documented exact created/altered objects, zero destructive impact on the live `1` site / `1` page / `5` revisions / `0` assets, Storage & RLS posture, post-apply verification SQL, and explicit post-usage rollback limitations (preserving immutable releases, deployments, and uploaded assets) in `supabase/production-rollout/04_website_builder_native_extensions_rollout_and_rollback.md`.

---

## 37. WEB-03 Stage 2.2 — Archive Lifecycle & Migration Compatibility Verification (27 November 2026)

### Status Separation

- **Implemented in workspace source:** Yes (`server/websiteBuilderLifecycleService.ts`, `server/websiteBuilderRoutes.ts`, `src/portal/views/PortalWebsiteStudioNativeBeta.tsx`, `src/portal/website-builder/engine/AvioNativeEditor.tsx`, `src/portal/website-builder/engine/native-editor.css`, `scripts/test-website-builder-archive-lifecycle.ts`, `scripts/test-website-builder-contract.ts`, deduplicated constraint in `supabase/migrations/20261126010200_website_builder_native_extensions.sql`).
- **Applied in production Supabase (`pplamrgldcnslslmhdoo`):** **No** (`20261126010200` remains **unapplied**; zero production SQL, Storage, GitHub, Cloudflare, or Vercel changes made).
- **Committed / Merged / Deployed / Live-Browser-Verified:** **No** (sandbox only).
- **Verified locally (`npx tsx` + TypeScript/Vite build):** Yes.

### Summary of Changes

1. **Explicit Website Archive, Restore & Empty-Draft Deletion (`server/websiteBuilderLifecycleService.ts`, `server/websiteBuilderRoutes.ts`):**
   - Sites with `website_releases` or `website_deployments` rows are protected by `ON DELETE RESTRICT` + `trg_website_releases_immutable` and cannot be hard-deleted (`DELETE /api/portal/website-builder/sites/:siteId` fails closed with `409 SITE_REQUIRES_ARCHIVE`).
   - Added `POST /api/portal/website-builder/sites/:siteId/archive` (sets `website_sites.status = 'archived'` and `archived_at`, transitions `website_releases` lifecycle columns `status = 'archived'` + `archived_at` without touching immutable snapshot columns, and leaves `website_deployments` and `website_site_repositories` untouched) with safe pre-migration fallbacks (`42P01`, `PGRST205`, `42703`, `PGRST204`).
   - Added `POST /api/portal/website-builder/sites/:siteId/restore` returning an archived website to `status = 'draft'` (`archived_at = null`) while keeping historical release and deployment records intact.
   - Kept empty draft deletion (`DELETE /api/portal/website-builder/sites/:siteId` + `POST /website-builder/sites` creation rollback cleanup) operational for sites without releases or deployments.
   - Blocked (`409 WEBSITE_ARCHIVED`) all edit, draft-preview, revision-restore, media-write, and `POST /api/portal/website-builder/sites/:siteId/publish` routes while a site is archived, and tightened `isClient` in `server/websiteBuilderRoutes.ts` to enforce `X-Portal-Role` dual-role isolation.
2. **Studio Archived Workspace & Settings Controls (`PortalWebsiteStudioNativeBeta.tsx`, `AvioNativeEditor.tsx`, `native-editor.css`):**
   - Added **Archive website** and **Delete empty draft** controls in **Site settings**, prevented loading draft pages/editor when `site.status === 'archived'`, and added an explicit **Archived Website** view offering **Restore website** and **Exit Studio**.
3. **Final Migration Check & Automated Regression Coverage:**
   - Removed the redundant `unique (site_id, domain)` constraint on `public.website_site_domains` in `20261126010200_website_builder_native_extensions.sql` (uniqueness enforced by `domain text not null unique`, `site_id` FK indexed by `idx_website_site_domains_site`).
   - Added `scripts/test-website-builder-archive-lifecycle.ts` (registered in `package.json` `"test"`), exercising HTTP Express routes with `requirePortalAuth`, immutable release protection, deployment/repo preservation, archived-site blocks, restore re-enabling edits, pre-migration fallbacks, cross-client/dual-role/RBAC enforcement, and creation-failure rollbacks.








---

## 38. Readiness hardening — PAY-01, PM-12, MAIL-01 (10 December 2026)

**Status at documentation update:** source changes implemented on isolated branch `fix/readiness-hardening-2026-12-10`; not merged, not deployed, no production database/provider changes. Exact-head GitHub CI is the validation gate. Main baseline: `0d5ba9e1a9fdcfb50b05fda4c0e19dd92f236924`.

### 38.1 PAY-01 — Paystack production database authority

- Production Paystack initialization now returns HTTP 503 immediately if the Supabase service-role client is unavailable. The check occurs before invoice lookup, local JSON fallback, ownership resolution or provider contact.
- Local JSON fallback remains limited to isolated tests and local development; production checkout cannot be authorized from `dbManager`.
- Client invoice ownership resolution uses the active `client_profiles` row linked to the verified Supabase Auth UUID when Supabase is present. Local JSON ownership mappings are permitted only in development/tests; hosted production uses Supabase exclusively.
- Regression test `scripts/test-paystack-initialize-fail-closed.ts` asserts the production handler returns 503 and never calls the provider when Supabase is unavailable.
- No Paystack request, charge, refund, payout or live webhook was performed.

### 38.2 PM-12 — client-visible milestone progress

- `mapProject` now derives client progress percentage and configured state from the same filtered client-visible milestone rows returned to the client.
- Admin views retain the full milestone calculation.
- Regression test `scripts/test-project-workspace-progress.ts` covers mixed internal/client-visible milestones and internal-only milestones.

### 38.3 MAIL-01 — Resend retry and webhook recovery

- The email worker checks `next_attempt_at` before attempting delivery and includes due-time in the conditional atomic claim.
- Duplicate idempotent enqueue requests no longer trigger an immediate provider attempt; the existing row's delivery state is returned and the scheduled worker remains responsible for retry timing.
- Resend requests use a bounded 15-second abort timeout.
- Duplicate webhook events no longer return before outbox reconciliation. Existing event IDs are checked against the persisted message ID/type, and replay re-applies the delivery state without inserting another event.
- `scripts/test-email-outbox-hardening.ts` covers future-vs-due retry eligibility, timeout signal, and duplicate enqueue backoff. `scripts/test-resend-webhook-lifecycle.ts` adds a partial-failure/replay recovery case.
- No recipient records or message bodies were queried; no customer email was sent.

### 38.4 Validation and release boundary

- **Current validated source head:** `5f1def321b1331bce4997f1218b65b5fcfcea632` on `fix/readiness-hardening-2026-12-10`.
- **Exact-head CI run:** #48543685834 — TypeScript validation passed; full regression suite passed; Website Studio browser smoke tests passed; production build passed.
- **Backup workflow:** #48543688199 — backup script and workflow syntax validation passed; encrypted backup/restore job was skipped. No backup was created.
- Earlier CI failures were dispositioned: the Paystack resolver call signature and affiliate-click fixture were corrected; Website Studio dirty-state/page-delete behavior was hardened; the browser test's native-dialog handler and schema-gated design-controls expectation were corrected.
- **PR:** #88, draft, open. **Merged:** no. **Deployed:** no. **Production verified:** no.
- No production SQL/migrations, payment operations, payouts, customer emails, invitations, secrets, backups or restores were performed. No local test/typecheck/build execution is claimed; the validation evidence is GitHub Actions.
- Vercel Git deployment remains disabled in repository configuration; no Vercel settings or deployment actions were changed.
- Global Website Studio design tokens remain intentionally unavailable while `20261126010200_website_builder_native_extensions.sql` is unapplied. The browser test now asserts that disabled state rather than attempting a write against an absent schema.
- Do not merge or deploy without separate explicit owner approval.

### 38.5 Next work

1. Review the complete PR diff once more and validate the documentation-only commit on its exact head.
2. Complete targeted negative tests for client document object-level access and cross-client isolation; existing route review shows client-scoped reads, but production object access has not been verified.
3. Continue read-only source review of privileged database functions, grants, RLS policies, Storage policies, affiliate commission/reversal lifecycle, and CRM reminder scheduling.
4. Complete the production launch checklist for Supabase service-role availability, Paystack webhook configuration, Resend sender/webhook configuration, and Vercel Hobby cron behavior without exposing secrets.
5. Obtain separate owner approval for any production preflight requiring access beyond repository source. Do not apply migration repair 0001–0013 or `20261126010200` as part of this task.
6. Keep PR #88 draft until the owner approves the reviewed changes. Passing CI does not authorize merge, migration, or deployment.

### 38.6 Additional source hardening completed

- **Website Studio:** save-conflict UI keeps the unsaved indicator visible; destructive page actions use the synchronous dirty-state reference; page deletion refreshes the authoritative server page list. E2E coverage verifies the confirmation dialog, DELETE request, list removal, and intentionally disabled global design controls while the schema extension is absent.
- **Email outbox:** new rows receive an immediate `next_attempt_at`; worker selection includes legacy NULL timestamps; the atomic claim accepts NULL as immediately due; duplicate enqueue cannot bypass retry backoff; Resend requests have a 15-second timeout. Tests cover immediate delivery, scheduled retry, NULL timestamp worker pickup, and duplicate enqueue behavior.
- **Resend webhook recovery:** duplicate event replay reconciles incomplete outbox updates, rejects event-ID reuse with conflicting message/type data, and does not insert a second event.
- **Affiliate attribution:** management and design leads require a valid server-issued click ID instead of trusting a referral code alone. Client capture accepts hyphenated codes, retries failed click tracking without extending the original attribution window, and preserves first-touch attribution. Reused pending direct-checkout orders retry a referral write that failed during the original request.
- **Affiliate commission replay:** audit and notification recovery uses the persisted commission financial snapshot rather than recalculating with potentially changed settings.
- **CRM follow-up reminders:** a failed reminder marker write no longer falsely increments the sent count; a later run confirms the existing notification and reconciles the marker without duplicating it.
- New focused regression scripts are registered in `package.json` for Paystack initialization, project progress visibility, email outbox hardening, referral click capture, follow-up reminder recovery, and the existing Resend webhook lifecycle. Exact-head CI run #48543685834 passed the full chain.


### 38.7 Production preflight and conditional release authorization — 10 December 2026

- Read-only production preflight is recorded in `supabase/production-rollout/05_production_preflight_and_migration_reconciliation.md`.
- Live Supabase has 46 public tables, all RLS-enabled. The ledger contains 19 timestamped migrations, latest `20261126010146_website_builder_core`.
- Legacy migrations 0001–0013 are non-timestamped and not present in the ledger. Object-name inventory reconciliation found all 29 declared tables, 21 functions, 105 indexes and 21 triggers present. Eight absent policy names are explicitly dropped by later hardening SQL. Because several legacy files changed substantially after their first commit, do not replay, timestamp-copy or blindly mark them applied.
- Pending migrations: `20261126010200_website_builder_native_extensions.sql` and `20261127010000_resources_cms.sql`. Read-only preflight found no target-object collisions and all dependencies present. Apply in version order after owner production tests; the Resources CMS migration creates no seed content.
- Company settings VAT remains disabled with registration/effective date absent. Do not enable VAT without verified registration and effective-date data.
- Vercel Hobby production domains are verified; `aviocloud.space` redirects to `www.aviocloud.space`. Git deployment is disabled; manual deployment is required. Production env variable names are present, with no secret values read.
- Live deployment commit `95fd1e5` is behind main `0d5ba9e` by three commits. PR #88 head `6163b9c` is 51 commits ahead of main and includes the release candidate. Tests run against the current production domain do not test PR #88.
- Latest PR head CI #48552175665 passed TypeScript, regression, browser smoke and production build. Backup workflow #48555140522 skipped backup/restore; no backup exists. Supabase Free has no automatic daily backups; obtain a manual CLI dump/off-site copy or explicit owner acceptance before production DDL.
- Supabase advisors report no critical findings. Leaked-password protection remains disabled and must be enabled manually in Dashboard before final launch. Reviewed SECURITY DEFINER warnings and multiple permissive policies are documented in the production preflight report.
- Owner authorized the conditional release sequence. Wait for owner confirmation that production tests passed before applying targeted migrations, merging, or deploying. No production writes or deployment have yet occurred.


### 38.8 Owner production smoke-test handoff

- Safe baseline checklist: `supabase/production-rollout/06_owner_production_smoke_test_checklist.md`.
- The owner’s production tests run against the currently deployed commit `95fd1e5`, not the PR candidate. Do not interpret a successful baseline test as verification of PR #88.
- Do not manually invoke the daily operations cron: it performs monthly renewals, email outbox delivery, direct-order fulfilment, follow-up reminders and scheduled resource publishing.
- Resend domain `aviocloud.space` is verified with sending enabled. The production webhook is enabled for delivered, bounced, complained and delivery-delayed events; all nine retained events succeeded.
- Paystack public/secret environment variable names are present, but no live transaction/provider call was made.
- Owner test completion is the next gate. After the owner reports pass/fail, reconcile failures, then apply only the two pending timestamped migrations in order, verify, merge PR #88 and manually deploy.


---

## 39. Readiness audit continuation — live advisor and release-gate review (11 December 2026)

### 39.1 Scope and change boundary

- Read-only inspection of the Supabase project status, public table/RLS inventory, Supabase Security Advisor, Performance Advisor and Health Advisor.
- Reviewed PR #88's changed-file inventory and targeted patches for Paystack initialization/ownership, project milestone visibility, affiliate attribution/commission replay, Resend outbox/webhook recovery, CRM reminder recovery, and Website Studio browser coverage.
- Reviewed GitHub Actions validation run #48552175665: TypeScript validation, full regression suite, Website Studio browser smoke tests and production build all completed successfully.
- No source-code changes, SQL execution, migration, provider mutation, secret inspection, payment, payout, customer email, invitation, backup, restore, merge or deployment was performed in this audit.

### 39.2 Current read-only Supabase observations

- Project `pplamrgldcnslslmhdoo` reported `ACTIVE_HEALTHY`; PostgreSQL 17.11.
- Public schema inventory returned 46 tables; all 46 report RLS enabled.
- Security Advisor returned four authenticated-executable SECURITY DEFINER warnings:
  - `commission_payment_is_settled(uuid)`
  - `get_current_affiliate_id()`
  - `get_current_client_id()`
  - `is_admin()`
- These warnings do not by themselves prove an exploitable defect. Their function bodies, pinned search paths, grants and intended caller boundaries still need a targeted source/grant review. Do not revoke access blindly: some helpers may be intentionally used by RLS policies.
- Eleven RLS-enabled tables have no policies: `api_rate_limits`, `email_delivery_events`, `email_outbox`, `portal_invitations`, `recurring_payment_attempts`, `service_agreements`, `service_payment_authorizations`, `website_assets`, `website_page_revisions`, `website_pages`, and `website_sites`. This is consistent with a possible service-role-only design, but table grants were not inspected; verify that `anon` and `authenticated` have no direct privileges before treating this as closed.
- Leaked-password protection remains disabled (warning). Existing Free-plan constraint is unchanged; no plan upgrade or third-party substitute is proposed.
- Performance Advisor currently reports 23 multiple-permissive-policy warnings, 6 unindexed foreign keys (all on Website Studio creator/updater references), and 72 unused indexes. These are optimization/inventory findings, not authorization proof. Do not remove or consolidate policies/indexes without query-plan and role-isolation evidence.
- Health Advisor returned no issues. Advisor status was complete for security and health.

### 39.3 PR #88 review disposition

- The reviewed changes materially improve fail-closed Paystack initialization, client invoice ownership resolution, client-visible project progress, email retry timing/atomic claims, duplicate webhook replay recovery, referral first-touch capture, commission replay snapshots, and CRM reminder idempotency.
- Latest recorded validation run #48552175665 passed all four substantive gates (TypeScript, regression, browser smoke, production build). Earlier browser-test failures were followed by a corrected successful run; do not treat the earlier failure as the current CI result.
- No merge/deployment authorization is inferred from passing CI. PR #88 remains subject to owner review and the existing explicit release gate; verify live PR state before any disposition.

### 39.4 Remaining blockers and next actions

1. Review the four SECURITY DEFINER functions and effective grants; confirm whether authenticated execution is required by policies or clients, then prepare the smallest safe source/migration proposal. No production SQL or grant changes in this run.
2. Verify effective table privileges for the eleven no-policy tables; preserve service-role-only boundaries where intended.
3. Complete negative tests for client document object-level access, signed Storage URL ownership, cross-client and cross-affiliate isolation. Production object access has not been exercised.
4. Finish source review and tests for affiliate reversal/refund adjustments, payout eligibility/approval, and concurrent commission/payout handling. PR #88's commission replay work does not constitute payout lifecycle sign-off.
5. Extend CRM tests for stage transitions, assignment boundaries, rescheduling, cron overlap and failed notification recovery.
6. Verify Paystack webhook signature/idempotency, Resend webhook secret/configuration presence (without reading values), and Vercel Hobby cron/runtime limits through safe configuration inspection. Do not invoke the daily operations cron because it can perform financial, email and publishing work.
7. Keep launch status **NOT SIGNED OFF** until owner acceptance of the current production baseline and separate approval for any production migrations, payment/provider tests, merge or manual deployment.

### 39.5 Explicit deferred items

- Migration repair for 0001–0013 remains deferred and must not be attempted.
- `20261126010200_website_builder_native_extensions.sql` and other pending migrations remain unapplied unless separately authorized.
- Backups remain paused; no backup/restore readiness claim is made.
- No production SQL, payment/payout, customer email, invitation, secret read, merge or deployment was performed.


---

## 40. Readiness audit continuation — function grants and service-only table boundaries (12 December 2026)

### 40.1 Scope and evidence

- Rechecked live Supabase project status and current Security, Performance and Health issue feeds. Project remains `ACTIVE_HEALTHY`; Security and Performance checks completed; Health returned no issues.
- Read-only catalog query inspected the four SECURITY DEFINER function definitions, pinned search paths and effective `anon`/`authenticated` EXECUTE privileges. No function or grant was changed.
- Read-only privilege checks covered all eleven RLS-enabled/no-policy tables identified in Section 39. No application rows or secrets were queried.
- Supabase Edge Function inventory returned zero deployed Edge Functions.
- Rechecked PR #88: open, draft, unmerged, mergeable; head `0c26921e025f30d017f8d3eff64b7c50adc14fc5`. Changed-file inventory remains scoped to readiness hardening, regression tests and documentation. No merge or deployment performed.

### 40.2 SECURITY DEFINER function review — PARTIAL / NO IMMEDIATE GRANT CHANGE

All four functions deny `anon` execution and permit `authenticated` execution. The inspected bodies are identity-scoped:

- `get_current_affiliate_id()` resolves only the approved, non-archived affiliate row for `auth.uid()`.
- `get_current_client_id()` resolves only the active client profile for `auth.uid()`.
- `is_admin()` returns whether the current `auth.uid()` has an active admin row.
- `commission_payment_is_settled(uuid)` returns a boolean only when the commission belongs to the current affiliate, or the caller is an admin/service role; the payment must be successful.

All four functions are SECURITY DEFINER. Their search paths are pinned, but three use `public, pg_temp`; the commission helper uses `pg_catalog, public, pg_temp`. Table and function references in the inspected bodies are schema-qualified; the Auth identity helper is called as `auth.uid()`. No unqualified application-table reference was observed. These findings reduce obvious search-path and cross-account exposure concerns but do not replace negative role tests. The four Advisor warnings remain open as intentional authenticated-callable privileged helpers pending policy dependency and cross-user tests. Do not revoke EXECUTE blindly because RLS policies may depend on these helpers.

### 40.3 Eleven no-policy tables — DIRECT ACCESS BOUNDARY VERIFIED

Catalog privilege checks returned no direct SELECT/INSERT/UPDATE/DELETE table privileges for either `anon` or `authenticated` on all eleven tables: `api_rate_limits`, `email_delivery_events`, `email_outbox`, `portal_invitations`, `recurring_payment_attempts`, `service_agreements`, `service_payment_authorizations`, `website_assets`, `website_page_revisions`, `website_pages`, and `website_sites`. Their no-policy state is therefore consistent with the intended privileged-server-only access boundary. RLS remains enabled. This check does not assess indirect access through SECURITY DEFINER functions or server API routes; those remain separate controls.

### 40.4 Current advisor and repository status

- Security Advisor still reports one leaked-password-protection warning and four authenticated SECURITY DEFINER warnings. The Free-plan limitation remains accepted; no upgrade attempted.
- Performance Advisor still reports 23 multiple-permissive-policy findings. No policy consolidation or index removal is justified without workload/query-plan and authorization evidence.
- Health Advisor returned zero issues.
- No deployed Supabase Edge Functions were listed; the application currently relies on its server/API and database/cron paths for these workflows.
- PR #88 remains open, draft and unmerged. The latest recorded successful exact-head CI evidence remains run #48555668587 (TypeScript, regression suite, Website Studio browser smoke tests and production build). This audit did not start a new workflow or claim a fresh local build.

### 40.5 Remaining blockers / next actions

1. Inspect and test Storage bucket/object policies and signed URL issuance for cross-client document access; table privilege checks do not prove object isolation.
2. Run targeted negative tests for cross-client invoices/projects/documents and cross-affiliate commission/referral/payout visibility, using non-production fixtures or isolated test doubles only.
3. Review commission reversal/refund and payout eligibility/approval/concurrency paths; no payout lifecycle sign-off yet.
4. Extend CRM stage/assignment/reschedule/cron-overlap tests and inspect Vercel Hobby scheduled execution boundaries without invoking the operational cron.
5. Verify Paystack webhook signature/idempotency and Resend webhook/outbox behaviour from code/tests only; do not initiate transactions or send messages.
6. Keep PR #88 draft and launch status **NOT SIGNED OFF** pending owner review and the existing release gates.

### 40.6 Safety boundary

- No production writes, DDL, migrations, storage changes, provider mutations, payments, payouts, customer emails, invitations, secret reads, backups/restores, merge or deployment were performed.
- Migration history repair 0001–0013 remains deferred. Backups remain paused. Vercel Hobby and Supabase Free constraints remain unchanged.


### 40.7 Storage policy inspection and current PR gate

- Read-only inspection of `storage.objects` found one authenticated SELECT policy for `contracts-and-documents`: access is allowed to admins, or where a matching `client_documents` row is visible to the client, its `storage_bucket` and `storage_path` match the object, the first path folder matches the client profile ID, and the profile's `user_id` matches `auth.uid()`.
- Authenticated INSERT/UPDATE/DELETE policies for this bucket are admin-only. No broad authenticated client upload/delete policy was observed.
- This is a sensible row-level object boundary on inspection, but signed-URL issuance, exact object path generation and negative cross-client download tests remain unverified. Do not mark document access fully signed off.
- The latest GitHub PR response reports #88 still open and draft, unmerged, with `mergeable=false`. Treat this as a merge blocker until the current base/head conflict state is understood and resolved on the branch; do not force-update or merge as part of this audit.
- No GitHub Actions run was returned for documentation commit `a71a4c027cc1fdfc6aeecaf2ff406a617e7d81ee`. The prior successful exact-head CI run remains evidence for its earlier code head only, not this documentation-only commit.


---

## Production release checkpoint — 2026-12-23

### Merged source changes

The following changes are merged to `main`. Each was validated on its exact PR head with TypeScript validation, the full regression suite, browser smoke tests, and the production build:

- PR #94 — AVIO CLOUD readiness and Website Studio release candidate.
- PR #102 — Website Studio schema-gated control and revision-conflict E2E assertions.
- PR #104 — Resend outbox worker fencing and compare-and-set webhook transitions.
- PR #105 — client tenant-isolation and signed-URL regression coverage.
- PR #106 — explicit Paystack webhook signing secret; removed shared sandbox fallback.
- PR #107 — server-only project-deliverable writes; client UPDATE policy removed in a forward migration.
- PR #108 — Resources CMS publication history retained when an article is hard-deleted.
- PR #109 — affiliate commission history fails closed when reversal-ledger reads fail.

These merges changed source and tests only. They did not apply database migrations or deploy to production.

### Live database preflight

The production schema was inspected read-only. Current Website Builder data: 1 site, 1 page, 5 page revisions, 0 assets.

- The four existing Website Builder core tables have RLS enabled and forced.
- `anon` and `authenticated` have no table privileges on those core tables; `service_role` retains access.
- Required baseline dependencies for the pending extensions and Resources CMS exist.
- The Website Builder extension tables, Resources CMS tables, Website Enquiries table, and private `website-assets` bucket are absent.
- The `project_deliverables` table currently has no effective UPDATE privilege for `authenticated`; PR #107 additionally removes the inert client UPDATE policy and records the intended server-only boundary.
- The latest applied Website Builder migration remains `20261126010146_website_builder_core`.

### Pending production migrations

Apply only after the release gates below, in dependency order:

1. `20261126010200_website_builder_native_extensions.sql`
2. `20261127010000_resources_cms.sql` — publication log FK uses `ON DELETE SET NULL`.
3. `20261220090000_website_enquiries.sql`
4. `20261223090000_restrict_project_deliverable_client_updates.sql`

Do not replay or repair migration history 0001–0013. Do not run `supabase db push` while that historical gap remains unresolved.

**Migration-history note:** the Supabase MCP `apply_migration` operation generates its own server timestamp rather than accepting the repository file version. If it is used, capture each returned ledger version and rename the corresponding repository migration file to that exact version before any future CLI push. Do not use `migration repair` as a shortcut. See the upstream issue: https://github.com/supabase/mcp/issues/241.

### Production release gates

- Backups are paused. The rollout requires either a verified manual backup or an explicit owner risk acknowledgement to proceed without one. No backup or restore was run.
- Complete the owner production smoke-test checklist before production schema writes.
- Apply the pending migrations sequentially and verify the migration ledger and RLS/grants after each.
- Run Supabase security advisors after the schema changes.
- Deploy the exact merged `main` SHA to Vercel production only after migration verification.
- Verify production deployment status, custom-domain routing, public homepage, and available portal health checks. No live payment, payout, customer email, or backup/restore action is authorized by this checkpoint.

### Remaining product boundaries

Website Studio global design persistence, private media upload lifecycle, publishing orchestration, preview/rollback lifecycle, and custom-domain SSL lifecycle remain unverified until the native extension is applied and the corresponding end-to-end workflows are implemented and tested. Keep these controls fail-closed. Do not present these capabilities as provisioned or verified.

Keep Vercel Hobby and Supabase Free. Do not upgrade either plan. Keep the existing public-site infrastructure claims unchanged until separately reviewed.


### Public baseline smoke check — current production

Live public fetches returned HTTP 200 for the apex and canonical www homepage, `/website-design`, `/managed-hosting`, `/work`, `/contact`, `/portal`, and `/portal/login`. The portal entry routes resolve to the sign-in page. No sign-in was attempted, so Admin, Client and Affiliate authenticated workflows remain unverified. No payment, payout, customer email, or form submission was performed. Existing public infrastructure claims remain unchanged and unverified, as requested, pending separate review.


---

## Production migration execution checkpoint — 2026-12-23

**Authoritative current state:** the four targeted migrations below have been applied successfully to production Supabase project `pplamrgldcnslslmhdoo`. The owner explicitly accepted proceeding without a fresh backup; backups remain paused and no backup/restore was run.

| Repository migration file | Supabase ledger version | Result |
|---|---:|---|
| `20261223074612_website_builder_native_extensions.sql` | `20261223074612` | Applied |
| `20261223074622_resources_cms.sql` | `20261223074622` | Applied |
| `20261223074632_website_enquiries.sql` | `20261223074632` | Applied |
| `20261223074641_restrict_project_deliverable_client_updates.sql` | `20261223074641` | Applied |

The original source timestamps were replaced with the exact MCP-generated ledger versions. Do not re-run these migrations, do not run `supabase db push` until the historical `0001–0013` gap is separately reconciled, and do not use migration repair as a shortcut.

### Post-migration verification

- Existing Website Builder data remains unchanged: 1 site, 1 page, 5 revisions, 0 assets.
- Native extension tables and private `website-assets` bucket exist.
- Native extension tables have RLS enabled + forced and zero browser-facing policies.
- Resources CMS tables exist with RLS enabled + forced; public/authenticated reads are column-scoped to article fields, and author identity columns are not exposed.
- Website Enquiries exists with RLS enabled + forced, no anon/authenticated table privileges, and zero existing rows.
- `project_deliverables`: authenticated retains SELECT but has no UPDATE/INSERT/DELETE; service_role retains write access. The client UPDATE policy is removed.
- No live payment, payout, customer email, CRM lead, enquiry, or customer record was created or changed.

### Release boundary

Production application deployment remains a separate step. Public unauthenticated routes were smoke-checked and returned HTTP 200. Authenticated Admin, Client and Affiliate workflows were not exercised because no test-account credentials were supplied; do not claim those paths are verified. Keep Website Studio publishing, custom-domain SSL and other provider integrations marked unverified until their full workflows are implemented and tested.


---

## Website Studio full-screen entry and navigation friction — 2026-12-23

**Workstream:** WEB-03 — Studio workspace usability  
**Branch:** `fix/website-studio-fullscreen-entry-2026-12-23`  
**Status:** Implemented in source; exact-head CI and browser verification pending. Not merged or deployed.

### Owner-reported issues

- Website Studio did not occupy the full browser page consistently when opened.
- Reaching Studio required navigating through the general website workspace or Services & Subscriptions page.

### Source changes

1. The shared `.avio-immersive-portal` shell is now fixed to the viewport (`inset: 0`, `100vw`, `100dvh`) with a high stacking order, hidden overflow and overscroll containment. Both Client and Admin immersive routes use this shell, so the editor no longer depends on a parent portal container's width or height.
2. Client portal navigation now exposes a dedicated **Website Studio** item linking directly to `/portal/website/studio`. The existing **My Website** route remains available for service and infrastructure details.
3. Admin navigation now exposes a dedicated **Website Studio** item linking directly to `/admin/website-studio`. The existing Services & Subscriptions route and its Studio shortcut remain available.
4. Client and Admin Studio routes use the dedicated `website-studio` navigation identity.
5. Extended `scripts/test-website-builder-contract.ts` to assert the fixed viewport shell, direct Client/Admin navigation entries and route identities.

### Validation and release boundary

- Source/diff review: pending final branch comparison.
- Exact-head TypeScript, full regression suite, Website Studio browser tests and production build: pending GitHub Actions.
- Signed-in browser acceptance at desktop and mobile sizes: not performed; requires an authenticated test session.
- Committed / merged / deployed / production browser-verified: no / no / no / no.
- No Supabase schema, data, RLS, grants, Auth, Storage, provider settings, DNS, payments, payouts, customer email, backup/restore or Vercel deployment changes were performed.
- Existing authentication, role checks, site ownership and Studio APIs are unchanged.

### Next steps

1. Review the final diff and exact-head CI.
2. Verify the Studio occupies the full viewport at desktop and mobile widths and that body scroll is restored on Exit/Back.
3. Verify Client and Admin can open Studio directly from their navigation without passing through the website overview.
4. Continue builder improvements only after the full-screen and entry-point acceptance checks pass.


### Multi-website client account model — 2026-12-23

**Requirement:** One client/user account can own multiple websites. Website Studio must never assume one website per account.

**UX direction**
- The client enters Studio once and sees a website selector scoped to their authenticated account.
- The selector switches between that account's sites without returning to the website overview.
- Each website retains its own pages, assets, design manifest, revisions, enquiries, archive state and publishing lifecycle.
- Creating another website is available from the Studio site bar. Names are distinguishable by default; the user can rename them later.
- Admins first select a client account, then see only that client's websites in the website selector.
- Switching sites while the current page has unsaved changes remains blocked until the user saves; do not silently discard work.
- Empty accounts receive a clear create-first-website state; archived sites remain selectable and restorable.

**Source implementation in WEB-03 branch**
- The website selector is now visible in both Client and Admin Studio, including the archived-site state.
- Admin selection remains two-level (Client, then Website); client selection is account-scoped.
- Creating a website sets the selected account context and assigns a distinguishable default name for additional sites.
- Contract tests assert selector presence, account-scoped filtering and first-site account context.

**Validation boundary:** exact-head CI and authenticated multi-site acceptance tests are pending. Verify with at least two websites under one client account and at least two different client accounts; confirm pages/assets/enquiries/status remain isolated when switching. No production data or schema was changed.


### Multi-site switching isolation hardening — 2026-12-23

- Website Studio now clears the previous site's enquiry panel state whenever a different site workspace is loaded, including archive/restore transitions.
- Enquiry requests are guarded by the currently selected site ID. A delayed response from the previous site cannot repopulate the new site's enquiry list or clear its loading state.
- Client/site switching checks the synchronous dirty and saving refs, not only React state, reducing the window where a rapid click could bypass the unsaved-work guard.
- The New Website action is disabled when the synchronous dirty ref is set.
- Contract assertions cover enquiry isolation, stale-response rejection and synchronous dirty-state blocking.

**Validation boundary:** source and contract assertions updated on the WEB-03 branch. Exact-head CI and authenticated multi-site browser acceptance remain pending. No database, production data, deployment or provider changes were made.


### Multi-site workspace load race protection — 2026-12-23

- Added a monotonically increasing workspace-load token. When a user selects another website, responses from older page/asset loads are discarded before they can update the active editor state.
- Starting a new website flow or switching an admin to a client with no sites invalidates outstanding workspace loads.
- Added a contract assertion for stale workspace-load rejection.

This complements the site-ID enquiry response guard. It prevents a rapid site switch from allowing an earlier website's page or asset response to replace the currently selected website's workspace. Exact-head CI and authenticated browser verification remain pending; no production or database changes were made.


## Product direction — Studio usability and customer domain management (23 December 2026)

The owner has authorised project-lead execution, including merge and production deployment when a change is verified and release-safe. Apply the normal CI, source review, tenant-isolation and production release gates; do not treat broad product authority as permission to expose credentials or run untested registrar, DNS, payment, transfer or customer-data operations.

The active Studio UX work adds a guided starting point for empty pages, complete editable page layouts, complete multi-page website starters, clearer named-page creation, direct Studio entry and multi-site account switching. Studio interaction requirements are in `docs/WEBSITE_STUDIO_AND_DOMAIN_MANAGEMENT_ARCHITECTURE.md`; registrar, DNS and domain lifecycle architecture is in `docs/domain-platform-architecture.md`.

Domain management is a new product workstream. The current schema has `website_sites.primary_domain` plus `website_site_domains` for custom-domain verification and SSL lifecycle metadata. It does not yet provide a complete registrar inventory, domain purchase/transfer workflow or DNS-zone/record manager. Customer website publishing is designed around Cloudflare Workers Static Assets (with Cloudflare Pages as an allowed provider); Vercel hosts the AVIO portal. Build a provider-independent model that separates registrar, authoritative DNS and website hosting. Support three clearly distinct journeys: buy a new domain, connect an existing domain without transferring it, and transfer a domain to AVIO. DNS zone import, nameserver changes and record editing must be explicit and audited. Provider credentials remain server-only and are not connected until the selected reseller and API are verified.

HOSTAFRICA Domain Reseller is the leading candidate from preliminary public-docs research, not a selected or connected provider. Confirm the exact reseller product/API and complete technical/commercial review before committing. Do not claim domain purchase, transfer, DNS editing or TLS automation is available until implemented and tested.

**Domain release gates:** additive schema review; tenant-isolation tests; ownership TXT verification; DNS record validation and conflict preview; idempotent provider operations; registrar/DNS adapter contract tests; Paystack one-time checkout/fulfilment review; audit log and reconciliation; test-provider acceptance. The current project constraints remain: Vercel Hobby and Supabase Free; no provider upgrades. Backups remain paused; any production schema release must explicitly document the no-backup risk and have an approved rollout/rollback plan.


### Studio guided page creation — 2026-12-24
- Added a quick-create page flow directly inside the Studio "Start here" panel. A customer can name a page without navigating to the separate Pages panel, then immediately use a complete page layout or drag editable sections into the canvas.
- Reused the existing save-before-page-switch behaviour; the new flow saves dirty work before requesting page creation.
- Added focused visual treatment for the quick-create panel and a contract assertion that protects this low-friction entry point.
- Complete page layouts and complete multi-page website starters remain distinct choices: page layouts populate the current page; website starters create a connected multi-page site with global parts.

### Domain and DNS platform direction — 2026-12-24
- Added [Domain Platform Architecture](./domain-platform-architecture.md), defining provider-neutral registrar, DNS, transfer, import, verification, lifecycle, audit and security boundaries.
- HOSTAFRICA Domain Reseller is the first candidate based on its published custom API and advertised domain/DNS management capabilities. It is not hard-coded; confirm reseller account access, exact API coverage, TLD terms and sandbox behaviour before integration.
- Existing `website_site_domains` is only custom-domain verification/SSL metadata. It is not sufficient for domain inventory, registrar orders, DNS zones/records or transfers.
- No registrar credentials, DNS zones, customer domains, DNS records or nameservers were changed. No domain migration or provider API call was performed.


### Browser acceptance corrections — 2026-12-24
- The first Playwright run exposed two test failures. The multi-site test was selecting the labelled wrapper instead of the actual `Select website` control; the test now targets the real select element.
- The section-template drag test exposed an HTML drag-and-drop mismatch: template cards advertise `effectAllowed = copy`, while the canvas previously requested `dropEffect = move`. The canvas now requests `copy` for component/template drags and `move` only for existing node reordering.
- Added a contract assertion to prevent this mismatch returning.
- Previous head: TypeScript and regression passed; browser smoke failed on those two issues. The fixes are committed and require a fresh exact-head CI run before merge.


### Preview publishing orchestration — staged foundation (23 December 2026)

**Implementation branch:** `feat/website-studio-publishing-v2-2026-12-23`  
**Source PR being superseded:** #112  
**Release mode:** preview-only; disabled by default.

The first publishing foundation adds:
- GitHub App RS256 JWT signing and short-lived installation tokens.
- Private per-site GitHub repositories and deterministic static export commits.
- Validated website snapshots, private release storage, content hashes and idempotent release/deployment reservations.
- Cloudflare Workers Static Assets preview deployments with a per-release bearer token, release-marker verification and ledger-verified rollback.
- Rate limiting and failure-state persistence.
- An additive migration for deployment idempotency, provider version tracking and the private `website-releases` bucket.

**Security hardening:** GitHub installation tokens are explicitly requested with only `administration:write` and `contents:write`, required for private repository creation and export commits. Provider credentials remain server-only and are not added by this branch.

**Live schema preflight (read-only, 23 December 2026):**
- `website_releases`: 0 rows.
- `website_deployments`: 0 rows; 0 queued/building rows and no duplicate active deployments.
- `website-releases` Storage bucket: not present.
- `website_releases`, `website_deployments` and `website_sites` have RLS enabled and forced with no direct client policies.
- Migration `20261223090000_website_publishing_orchestration_safeguards.sql` is not in the production migration ledger and has not been applied.

**Activation boundary:** the API route is feature-gated by `WEBSITE_STUDIO_PREVIEW_PUBLISHING=true`. It must remain unset until the migration is reviewed/applied, scoped GitHub App and Cloudflare credentials are deliberately configured, and an isolated preview deployment is tested. This workflow does not attach custom domains, alter DNS, publish to customer production domains, send emails or process payments.

**Operational limitation:** preview publishing currently runs synchronously inside a Vercel Hobby function (maximum configured duration 300 seconds). The migration's stale-reservation recovery prevents a timed-out attempt from permanently locking a site, but the initial release should use conservative export limits and be monitored. A durable asynchronous worker/queue is a required scale improvement before large releases or high-volume use.

**Production migration safeguard:** backups remain paused. The migration is additive and the current release/deployment tables are empty, but production application still requires an approved no-backup risk decision and a documented feature-flag/forward-recovery plan. Do not run the migration as part of a routine deployment.


### Studio production release and domain workspace foundation — 23 December 2026

**Website Studio UX:** PR #114 was merged and deployed to production. The immersive full-screen Studio, direct Client/Admin entry, multi-website switching, guided page creation, searchable page layouts/sections and drag-and-drop section insertion are live. Production deployment: `dpl_ASAuiNCbuBt5UWwyL9i7uc8qYKpD` (READY).

**Preview publishing API:** PR #115 was merged and deployed to production. It adds the private per-site repository and protected Cloudflare Workers preview foundation, but the feature remains disabled by default. Production deployment: `dpl_EtFb2c9oUVh6zettgt7QvsRXJoBG` (READY). The migration `20261223090000_website_publishing_orchestration_safeguards.sql` is in the repository but has not been applied. No GitHub App or Cloudflare provider credentials were added.

**Domain workspace UI:** the current branch adds a Client domain workspace with:
- a read-only, tenant-scoped inventory view backed by the existing `website_site_domains` table;
- distinct flows for buying a new domain, connecting an existing domain and transferring a domain;
- per-domain Overview, DNS Records, Nameservers, SSL/Security and Activity panels;
- explicit provider-pending states and server-side feature gates. No availability lookup, purchase, transfer, DNS edit or nameserver change can run in this stage.
- The inventory API explicitly excludes `verification_token` and `provider_zone_id`; it scopes domains through the authenticated client's website IDs.

**Next activation gates:** implement and test the Cloudflare DNS/Worker custom-domain adapter and the selected registrar adapter; complete the domain inventory/operation schema migration; configure provider credentials server-side; test in isolated zones/sandbox; then enable operations only after explicit rollout approval. Registrar candidate remains HOSTAFRICA Domain Reseller, pending technical confirmation. Cloudflare is the provisional DNS and customer-site hosting layer. Backups remain paused; production migrations require explicit no-backup risk acceptance.


**Domain feature flags:** `DOMAIN_REGISTRAR_ENABLED`, `DOMAIN_MANAGEMENT_ENABLED` and `CLOUDFLARE_DNS_MANAGEMENT_ENABLED` are documented in `.env.example` and remain blank/off. The current stage exposes only a read-only inventory and explicit no-op/503 responses for provider actions. No EPP authorisation code is collected by the UI.


### Studio builder navigation and guided-start refresh — 23 December 2026

The next Studio UX pass addresses discoverability and the long, crowded Start panel:

- Replace the icon-only rail with labelled Lucide tools and a clearer order: Start, Pages, Blocks, Layers, Site parts, Media, Design, History and Settings.
- Give Start four focused modes: Page, Full website, Sections, and Header & footer.
- Keep page creation in one place. The Pages panel's New page action opens the guided Page mode instead of duplicating the form.
- Put page naming before page-layout import; make the action explicitly say Import full page.
- Search page layouts, complete website starters, sections, headers and footers within their own mode.
- Make section insertion explicit with Add section while preserving drag-and-drop.
- Add visual website-starter previews and dark-theme styling for consistency.

Validation is pending on the rebased branch. The production website_sites.manifest_revision column was confirmed present by read-only schema inspection, so the complete-website starter capability is available in the current database. No database or production data changes are part of this UX refresh.


Domain workspace routing and admin client scope — 24 December 2026

The domain manager existed as a component and as a tab inside the Website Platform beta, but it was not exposed as a dedicated destination in either portal. This made the feature difficult to discover and left administrators without a direct operations entry point.

Implemented on `feat/admin-domain-workspace-2026-12-23`:

- Add **Domains & DNS** to the client workspace navigation at `/portal/domains`.
- Add **Domains & DNS** to admin navigation at `/admin/domains`.
- Load the shared domain manager lazily in both portal routes.
- Add an authenticated, admin-only client directory endpoint backed by `client_profiles`.
- Keep admin inventory scoped by the selected `clientId`; client inventory remains scoped to the authenticated client's `website_sites.client_id`.
- Add contract assertions and an admin browser test that switches between two clients and verifies that the first client's domain is no longer displayed.

The existing Website Platform beta Domains tab remains available for backward compatibility.

Provider readiness is deliberately unchanged: registrar availability/purchase, transfers, DNS mutation, nameserver changes and Cloudflare zone operations remain disabled until the registrar and DNS providers are configured and separately validated. This change does not request provider credentials, alter DNS, perform purchases/transfers, or change production data/schema.


### Domain DNS management implementation — 24 December 2026

- The domain workspace now has a server-side Cloudflare DNS adapter for list/create/update/delete of A, AAAA, CNAME, MX and TXT records.
- Every DNS operation resolves the domain record to its owning website before provider access. Client requests must match the authenticated client profile; admins use the admin portal and selected client inventory.
- Cloudflare zone ID and zone name are checked against the domain before each operation. Provider tokens remain server-side in CLOUDFLARE_API_TOKEN.
- Assigned nameservers are read from the verified Cloudflare zone and displayed for manual registrar configuration. AVIO does not silently change registrar nameservers.
- DNS changes remain disabled until CLOUDFLARE_DNS_MANAGEMENT_ENABLED=true, the server-side Cloudflare token is configured, and a verified provider zone ID exists for the domain.
- Registrar purchase, transfer, renewal and domain import still require the HOSTAFRICA Domain Reseller API endpoint/call models and reseller credentials. Do not enable registrar operations before the exact API contract and payment/idempotency safeguards are tested.


### Domain workspace implementation and security review — 24 December 2026

- Admin and client portal navigation now exposes a dedicated Domains & DNS workspace. Admins must select one client before the server returns that client's sites/domains; clients are always scoped by the authenticated client profile.
- Existing-domain onboarding creates a high-entropy TXT ownership challenge, expires/rotates it after 48 hours, and creates/attaches a Cloudflare zone only after public DNS verification.
- Cloudflare's DNS discovery scan is surfaced as a review queue. Customers explicitly select records before importing; mail-related MX/TXT records are not silently discarded.
- DNS record CRUD is available for A, AAAA, CNAME, MX and TXT. Scanned record types outside that validated editor remain importable but read-only.
- Nameservers are displayed for manual registrar changes. AVIO does not automatically switch registrar nameservers.
- Domain routes use the portal role-specific rate limiters, no-store response headers, server-only provider tokens, explicit domain-to-site ownership checks and Cloudflare zone/account identity checks.
- DNS operations are fail-closed until DOMAIN_MANAGEMENT_ENABLED, CLOUDFLARE_DNS_MANAGEMENT_ENABLED, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are configured in Vercel server-side environment variables.
- HOSTAFRICA reseller purchase, transfer and renewal remain disabled pending the reseller panel's authenticated Calls/Models reference and reseller API credentials. No action paths or request models are guessed.

Read-only Supabase security review (24 Dec 2026):
- No critical security issues reported by Supabase.
- 18 RLS-enabled/no-policy tables have no direct anon/authenticated table grants. This includes website_sites and website_site_domains; their service-role-only access is intentional and server routes enforce tenant ownership.
- Four SECURITY DEFINER functions are executable by authenticated users; their definitions were reviewed. They are identity/role helpers or a commission-settlement predicate, have fixed search_path settings, and are not executable by anon.
- Remaining findings: leaked-password protection is disabled; 22 multiple-permissive-policy performance warnings remain. No health findings were reported. Do not bulk-change policies without a per-table authorization review.


### Client Websites and Domains & DNS workspace — 27 December 2026

Implementation is tracked in [Client Websites and Domains & DNS workspace](./client-website-domain-workspace.md) and draft PR [#126](https://github.com/netignitespace-design/AVIOCLOUD/pull/126), branch `feat/client-websites-domain-workspace-2026-12-27`.

- Phase 1 audit confirms the prior `/portal/website` view was service/hosting-oriented rather than the canonical multi-site `website_sites` inventory. The existing website-builder API is the source of truth and already enforces client ownership.
- Phase 2 replaces the client Websites landing view with the authenticated multi-site inventory, real site status, domain metadata, search/filter controls and contextual actions. Existing service agreements remain available at `/portal/website/services`.
- Phase 3 improves Domains & DNS context, preserves selected website/domain state, and blocks DNS/nameserver reads until provider readiness and ownership verification are confirmed. Registrar transactions and the customer-facing domain activity feed remain unavailable and are not represented as functional.
- Phase 4 carries `siteId` and `domainId` between My Websites, Website Studio and Domains & DNS. Studio honours the requested website on initial load.
- Phase 5 adds contract and Playwright coverage for multi-site selection, deep links, domain connection context and pre-verification DNS gating.

The My Websites **Create website** action now opens Studio's explicit new-site state (`?new=1`) instead of reopening the first existing site. Selecting a domain updates the URL so the selected `siteId`/`domainId` survives refresh; a new connection selects the newly created pending domain. DNS deletion confirmations explain likely website/email impact.

Initial CI run #1255 typechecked successfully but its regression suite found one legacy support-workflow assertion still reading the old Websites component after service functionality was moved to `PortalWebsiteServices.tsx`; that assertion now reads the preserved service view. CI run #1265 passed TypeScript validation, regression tests, browser smoke tests and production build after the duplicate-heading selectors were corrected. Exact-head CI run #1277 then passed TypeScript validation, regression tests, browser smoke tests and production build, including the no-cross-site-fallback and admin client-context reload journeys.

The final two UI-only refinements after run #1277 distinguish a primary domain from an attached alias and explain why a connect action is unavailable when AVIO's managed DNS provider is not configured. Exact-head CI run #1281 on commit `5b358bc696d2fe4bec9ef862d4e9173d7e13b004` passed TypeScript validation, regression tests, browser smoke tests and production build.

A Vercel preview deployment was created for that same tested commit and reached `READY`: [Preview](https://aviocloud-fcvwwqm8o-netignitespace-designs-projects.vercel.app). The Vercel project applies SSO protection to non-custom-domain deployments, so the preview requires access through the Vercel team. This is a preview deployment only; the production alias and production deployment were not changed.

Backup workflow runs #1065, #1077 and #1081 passed script/YAML validation; encrypted backup and isolated restore were skipped as required.

The implementation is ready for owner browser testing on the preview. The PR remains draft and unmerged pending that testing. No production schema/data, DNS, registrar, payment, customer email, secret, Vercel setting or production deployment action was performed. Production release remains separate and requires explicit authorization.


### Website Studio canvas-first editor redesign — 27 December 2026

**Workstream:** WEB-03 — Simplified, canvas-first Website Studio UX  
**Implementation PR:** [#127](https://github.com/netignitespace-design/AVIOCLOUD/pull/127)  
**Branch:** `feat/website-studio-canvas-first-editor-2026-12-27`  
**Base main:** `942223a6a83a31aca39169cd4c6be03aa92a62a9`

The owner approved replacing the crowded multi-panel builder experience with a simpler Divi-inspired, canvas-first workflow. The accepted direction is one compact top toolbar, the website page as the dominant workspace, contextual floating controls, and insertion-point section pickers. The AVIO document engine and existing persistence/publishing boundaries remain intact.

**First implementation pass (in source on the draft branch):**
- Removes the permanent left tool rail and permanent right inspector from the workspace layout.
- Uses a floating inspector for the currently selected element.
- Adds a compact More menu for secondary tools, opening one utility panel at a time.
- Adds accessible Add section insertion controls between top-level page elements.
- Adds a section-picker dialog with the existing reusable section templates and a blank-section option; selected sections are inserted at the chosen page position.
- Keeps the existing document command/history engine, page/site renderer, authenticated save/revision APIs, media adapter and responsive preview. No schema or migration change is required for this UI pass.

**Current validation:** PR #127 source commit `f1ed75b92c4202d9d23190872b2223f60bada5f7` passed CI run [#52151877552](https://github.com/netignitespace-design/AVIOCLOUD/actions/runs/52151877552): TypeScript validation, regression tests, the full Playwright browser suite, and the production build all passed. The browser suite covers canvas-first editing, section insertion, contextual inspector behaviour, global parts, mobile layout, and multi-site switching. The multi-site release blocker was traced to the website selector being hidden by the redesign CSS; the selector is visible again and client website selection is scoped to the active client's account. The native-editor save/delete browser test also passed on this run.

**Release boundary:** the owner has explicitly approved merging and deploying PR #127 to `https://aviocloud.space` once release gates pass. This approval is scoped to this Website Studio release only. No database migration/schema change, production data mutation, provider/DNS change, payment action, customer email action, secret change, or Vercel project-setting change is part of this work. The encrypted backup/restore drill remains skipped under the existing paused-backup instruction.


### Website Studio workspace simplification and theme switcher — 27 December 2026

**Implementation branch:** `feat/website-studio-clean-toolbar-theme-switcher-2026-12-27`  
**Base:** `eb6d45e53c807c2186f46f6fe2b477b5463e0910` (PR #127 production release)

Owner-approved follow-up to the canvas-first Studio release:
- Remove the top Client/Website selector and New website bar from the builder, including loading, archived and active workspace states. Multi-site selection and website creation remain in the My Websites inventory before entering Studio.
- Remove the Website enquiries toolbar and inline enquiry panel from the builder. Move enquiry review and status management into a dedicated Website enquiries workspace, linked from each website card in My Websites and from the admin website-management navigation.
- Add the existing account-level light/dark theme toggle to the persistent Studio toolbar. Light mode now changes the Studio chrome, panels, controls and canvas desk while preserving the website canvas preview's own design/background.
- Add Playwright coverage for the simplified builder chrome, theme persistence and light/dark editor color-scheme changes. Update the My Websites deep-link test to assert that Studio receives the selected site without exposing a second selector.

This is code-only UI work. No database/schema/data, DNS, provider, payment, customer-email, secret or Vercel setting changes are included. Exact-head CI run [#52155087838](https://github.com/netignitespace-design/AVIOCLOUD/actions/runs/52155087838) passed TypeScript validation, the full regression suite, Playwright browser smoke tests and the production build on source commit `c86cdbcd6f2a726f8a34f05905b72acee04d4135`. Vercel preview `dpl_FiDoBTdzB8QBav9qRUd4x75yqAqq` is READY at https://aviocloud-iirevuslt-netignitespace-designs-projects.vercel.app; non-custom preview URLs are SSO-protected by the existing project policy. Production release requires a separate explicit owner instruction.

### Website Studio renderer-backed template previews — 27 December 2026

**Workstream:** WEB-04 — Real previews for page layouts, sections and website starters  
**Implementation branch:** `feat/website-studio-real-template-previews-2026-12-27`  
**Base:** `7046c956579b40ae90c8699aea14228b32e9fe0d`

This follow-up keeps Website Studio as a continuous product priority after the canvas-first and toolbar simplification releases.

Implemented in source:
- Replaces decorative wireframe placeholders in the Page, Sections, Header & footer, and Full website template browsers with actual AVIO renderer output.
- Page-layout cards compose their real editable section templates into a preview-only AVIO page document.
- Section/header/footer cards render the same native document subtree that the insert action uses.
- Website-starter cards render the starter's homepage with its shared header and footer, so customers can inspect the actual site structure before building it.
- Preview document IDs are deterministic, isolated and never persisted. Previews are non-interactive and do not call save, manifest, asset-write, provider or publishing APIs.
- The existing insertion/build actions and document format remain unchanged; this is a preview-only UX improvement with no database migration.

Playwright coverage now checks that all page layouts, section templates and complete website starters render through the AVIO page renderer and expose their actual template content.

**Validation boundary:** exact-head CI is required before the change is ready. No test/build pass is claimed until GitHub Actions completes. This branch is source-only and must not be merged or deployed without a separate explicit release decision. No production database, storage, customer content, payment, DNS, provider, email, secret or Vercel setting was changed.


### Website Studio responsive layout controls — 27 December 2026

**Workstream:** WEB-05 — Complete responsive layout controls in the native inspector  
**Implementation branch:** `feat/website-studio-real-template-previews-2026-12-27`

- Expands the existing breakpoint-aware style inspector so customers can edit the responsive CSS properties already supported by the AVIO renderer: display/position, width constraints, height constraints, grid-template columns, flex direction/wrapping, item/content alignment, overflow, aspect ratio and image fit.
- All new controls write to the currently selected Desktop, Tablet or Mobile breakpoint through the existing document command/history path. Existing inheritance and per-property reset behaviour is preserved.
- Extends the authenticated Website Studio Playwright journey to set a mobile-only minimum width and verify that the saved native document retains the mobile override independently from the tablet font-size override.
- No schema or migration change is required. No production data, provider, DNS, payment, customer email, secret, Vercel setting or deployment action is included.
- Exact-head CI is required after the complete batch; this entry does not claim a test/build pass until the workflow completes.


### Website Studio media-reference deletion guard — 27 December 2026

**Workstream:** WEB-06 — Prevent deletion of media still used by any page or shared site part

- Asset deletion now checks every page document currently loaded in the multi-page Studio workspace, in addition to the active document and shared header/footer parts.
- The reference check is a pure engine helper with regression coverage for non-active pages, shared global parts and genuinely unused assets.
- This closes a destructive edge case where a valid asset reference on another page could be missed when deleting from the Media Library.
- No storage schema, bucket, API, customer data or production setting change is required. The existing authenticated asset-delete route remains the only deletion path.
- Exact-head CI must pass after the complete source batch; no production release is implied.


### Website Studio media-library usability — 27 December 2026

**Workstream:** WEB-07 — Search, accessibility triage and asset metadata

- Media search matches both filenames and alternative text.
- A filter separates all images, images missing alternative text, and images with descriptions.
- The library summarizes total images and missing alternative-text count, and exposes dimensions/file size on each card when available.
- Empty-library and no-results states now describe the actual action the user can take.
- The upload input resets after selection so the same file can be selected again after a prior upload attempt.
- No storage schema, bucket, provider, or production configuration changes are included.


## Website Studio drag-and-drop hardening — 27 December 2026

- The native canvas already supports dragging blocks and section templates from the Studio panel, as well as repositioning existing nodes; drops are validated against component slot compatibility and use the normal editor command/history path.
- Added Playwright coverage for dragging a Heading block from Blocks onto a compatible canvas section and verifying the layer tree gains exactly one node.
- Retain click-to-add and the section picker as non-drag alternatives. Keep this source-only in PR #130; no production release or infrastructure change is implied.


## Website Studio autosave race protection — 27 December 2026

- Autosave captures the exact document/site snapshot sent to the server. If the user edits again while that request is in flight, the editor marks the newer work as still needing save and preserves its local recovery draft rather than clearing it when the older request completes.
- Contract regression assertions cover the in-flight edit guard. This remains source-only in PR #130; no production save or data operation was run.


## Website Studio media replacement clarity — 27 December 2026

- The Media Library now detects when an Image component is selected and explicitly explains that choosing an asset replaces that image without changing the page layout. When no image is selected, it explains that choosing an asset inserts a new image into a compatible section.
- Asset actions expose matching accessible labels and visible replacement/insert hints. Contract coverage protects the distinction.


## Website Studio global layout editing — 2026-12-28

- Extended the native Navigation and Footer components with a validated nested content slot for sections, containers, explicit rows and columns, stacks, grids, flex layouts, and approved content components.
- Added explicit Row and Column nodes: rows accept columns only, columns accept nested layout/content, and rows stack vertically on mobile.
- Empty columns retain a visible minimum drop zone in the editor so they can receive the first child by drag-and-drop.
- The native renderer now renders that nested content inside a dedicated full-width region of each global site part.
- Legacy global-part documents are normalized with newly declared empty slots when opened for editing; persisted data is only updated through the existing site-manifest save path.
- Global header/footer editing now uses the same canvas selection, insertion, drag-and-drop, move and history command handlers as page content. The immutable temporary page root and the global part root remain protected from invalid moves, sibling insertion and paste operations.
- Added browser coverage for inserting a section and heading into a global header, editing its navigation brand, and confirming the nested content remains visible after leaving global-part edit mode.
- No database migration, production data write, provider setting, or production deployment is included in this work.


## Website Studio links and anchor destinations — 2026-12-28

- Button and footer link destinations are validated using the shared safe-URL policy, blocking script/data protocols, protocol-relative URLs, control characters and backslash-based URLs while allowing supported HTTP(S), relative, fragment, mailto and tel destinations.
- Sections and containers support validated, page-unique HTML anchor IDs that render as real fragment targets with a scroll offset for sticky headers.
- The inspector labels button destinations clearly and explains supported destination formats.
- Added browser coverage for setting a section anchor and following a button fragment link in draft preview.
- No external link navigation, customer email, phone call, production data, or production deployment is triggered by the editor tests.


## Website Studio draft form safety — 2026-12-28

- The native Contact form block is available in the Content blocks panel.
- Contact forms rendered on the interactive editor canvas or in draft preview use a non-form field group with a disabled button. No form element, live action endpoint or submit-capable control exists in those modes, so user-driven and programmatic submission paths are unavailable.
- Preview mode is propagated through sections, containers, rows, columns, stacks, grids, flex layouts, and global header/footer content slots.
- Published rendering retains the allowlisted website enquiry endpoint and normal POST behaviour.
- Browser coverage checks inert forms inside nested page layouts and the global footer.
- No production form endpoint, database, migration, or enquiry data was changed.


## Website Studio section and container sizing — 2026-12-28

- Section background now renders on the full-width section surface.
- Section content width constrains a centered inner content wrapper while preserving the full-width section background.
- Container maximum content width now renders as a fluid container with a centered max-width cap.
- Browser coverage verifies section background, section content width and container max width through the inspector.
- No database, migration, production content, or deployment changes.


## Website Studio nested drag-and-drop verification — 2026-12-28

- Added browser coverage for moving an existing Heading in the global footer into a nested Row/Column slot by drag-and-drop.
- The same test verifies Undo restores the original parent slot and Redo reapplies the move.
- This validates moving existing content in an editable global part, not only dragging a new block from the palette.


## Website Studio navigation/footer link editing — 2026-12-28

- Navigation and Footer link textareas now retain partial lines as local drafts while the user types.
- Complete entries are validated and committed on blur; incomplete or unsafe entries stay visible with an inline error instead of disappearing.
- Saving/autosaving and exiting global-part editing are blocked while an active document contains unfinished link drafts.
- Pending link drafts also contribute to the editor's dirty state, allowing the parent workspace's page/site navigation guards to block switches before the Save handler is reached.
- Helper text documents the supported destination formats: relative paths, section anchors, `mailto:`, `tel:`, and full HTTPS URLs.
- Browser coverage checks partial text retention, incomplete-entry protection, valid commit, and rendered header/footer link destinations.


## Website Studio visual layout and editor programme — 2026-12-28

**Workstream:** WEB-08 — Visual layout system and professional editor workflow  
**Implementation branch:** `feat/website-studio-visual-layout-system-2026-12-28`  
**Programme specification:** [Website Studio visual layout programme](./website-studio-visual-layout-programme.md)

The owner approved the complete five-phase programme, including the Section → Row → Columns → Modules model, contextual hover/focus plus controls, responsive layout editing, reusable design features, editing safeguards, accessibility assistant, design assistant and page-performance indicators. The Layers navigator must remain hidden by default and open only when explicitly requested; the canvas remains the primary workspace.

The 28 December read-only source audit confirmed the native AVIO document engine, component registry, slot validation, command/history system, renderer, responsive styles, drag-and-drop, autosave/recovery, and global header/footer editing are already present. Row and Column nodes already exist in the registry and global-part editing. This programme extends the current engine rather than replacing it.

**First source batch on `feat/website-studio-visual-layout-system-2026-12-28`:** added equal/unequal row-column layout presets, contextual row insertion at the end of sections, editable column widths with safe registry validation, default mobile stacking with mobile overrides, compact hover/focus section plus controls, and a Playwright acceptance test. Exact-head CI and browser validation are pending. These changes are not merged, deployed or production-verified. No database migration, production data, DNS/provider, payment, customer email, secret or Vercel setting change was made.

**Release boundary:** owner approval covers the programme scope, not a production deployment or production schema/data operation. Preview validation and owner testing must precede a separate release decision.


### Follow-up implementation batch — diagnostics and editor navigation

- Added a collapsible layer tree; the Layers panel remains closed by default and opens only when requested.
- Added searchable block discovery to reduce time spent scanning the module list.
- Added page-level accessibility checks for missing image alternative text, unnamed buttons, heading-level skips, multiple H1 headings and explicit low-contrast colour pairs.
- Added optional, rule-based design suggestions. They do not modify content automatically and are not presented as an AI review.
- Added page-performance indicators based on media-library file sizes/dimensions, component count, nesting depth and embed count. These are risk indicators, not a Lighthouse score.
- Added unit-test coverage for the diagnostics and browser coverage for the new panels and collapsible layers.

**Validation:** Vercel preview build for commit `d9fe795fc27bad73bdbe9aec112b2fae2ba8ee71` reached READY; the build command `tsc --noEmit && vite build` completed successfully. GitHub Actions CI failed before the job exposed any steps or logs; a retry did the same. Therefore the Playwright and regression suites have not been confirmed as executed. Do not mark browser tests as passed. Preview only; no production deployment.


### Follow-up implementation batch — reusable sections, design tokens and touch access

- Added a site-scoped saved-section library stored inside the existing versioned site manifest settings; no database schema or migration was introduced.
- Saved sections are limited to 30 entries and 60 nodes each, must be valid Section-rooted AVIO document subtrees, reject locked/missing/circular content, and receive fresh node IDs when inserted.
- Added reusable section regression tests and a browser acceptance test for saving/inserting a section and viewing the expanded global design token controls.
- Expanded site design controls to include brand colours, heading/body fonts, section spacing, default and named content widths, radii and shadows. Changes remain gated by the existing manifest-enabled flag.
- Increased touch insertion targets to 44px on touch devices and retained keyboard focus-visible affordances. Layers remains closed by default.
- No production schema, content, or deployment changes.

**Validation:** Vercel preview deployment for `3a578e98e17c05dffbe89be2673bf0dbd7c43c56` reached READY; TypeScript compilation and Vite production build completed successfully. The preview HTML responds HTTP 200. GitHub Actions CI still fails before any job steps are exposed (empty step list and no downloadable job log), so unit/regression and Playwright tests are not confirmed as executed. Keep PR #158 open and do not merge or deploy to production until this CI execution problem is resolved and the browser acceptance suite passes.


### Follow-up implementation batch — responsive style reuse

- Added inspector actions to copy and paste all responsive styles (desktop, tablet and mobile) between elements.
- Paste uses the existing command/history batch so the three breakpoint updates undo and redo as one operation.
- Added Playwright coverage for applying a font-size style to one heading and reusing it on another.
- Grouped style reuse actions separately from element copy/duplicate/delete to keep the inspector controls legible.

**Validation:** The preview build for the preceding source batch reached READY. The current style-reuse changes require a fresh preview build. GitHub Actions remains unable to expose job steps/logs, so browser tests are not yet verified.


### Follow-up implementation batch — layer reordering

- Added drag handles to movable entries in the Layers navigator.
- Dropping in a compatible container inserts the element into that container; dropping near the top or bottom of a layer reorders it before or after that layer.
- Locked nodes and the page root are not draggable; existing command validation still enforces slot compatibility, lock rules and cycle prevention.
- Added Playwright coverage for reordering sections from the Layers navigator.
- Touch users retain the inspector's Move up, Move down and Move into controls.

**Validation:** Vercel preview for the latest source commit is building; TypeScript completed and Vite bundling is in progress. GitHub Actions CI again failed before exposing any steps or logs, so Playwright remains unverified.


### Validation checkpoint — 28 December 2026

- Vercel preview deployment for source commit `40c23fed3f517d12699165320ff788aac3b45012` reached READY. TypeScript validation and the Vite production build completed successfully.
- Preview route access is protected by Vercel authentication and the AVIO client portal sign-in; no browser-level editor interaction was completed in the external inspection session.
- GitHub Actions CI run `52297703358` failed before the job exposed any steps. The job log endpoint returned 404 because no downloadable log blob exists. A retry reproduced the same pre-step failure.
- Unit/regression and Playwright suites therefore remain unverified. Keep PR #158 in draft; do not merge or deploy to production until GitHub Actions execution is restored and browser acceptance tests pass.


## Website Studio follow-up implementation — 28 December 2026 (WEB-08)

**Active branch:** `feat/website-studio-professional-builder-2026-12-28`  
**Pull request:** [#159 — global header/footer layout editing and design controls](https://github.com/netignitespace-design/AVIOCLOUD/pull/159)  
**Current implementation commit:** `56f8b5a166f4ff080f1f76f352e5112fe8444fa3`

- Added a direct **Add section or layout** action while editing a shared global header/footer. It inserts blank or templated sections into the global Navigation/Footer content slot, never beside the temporary PageRoot wrapper.
- Added site-scoped section background image selection from the website media library, with cover/contain and focal-position settings. The renderer uses the existing asset resolver and asset deletion guards now account for background references in page and global-part documents.
- Added button hover background/text colour controls, validated hex values, visible keyboard focus, and reduced-motion-aware transitions. Normal button styles remain controlled by the responsive style inspector.
- Added/updated renderer and asset-lifecycle regression assertions and Playwright coverage for creating a nested section/two-column layout inside a global header.
- No database migration, production data change, provider/DNS/payment change, secret exposure, or production deployment.

**Validation checkpoint:** Vercel preview deployment `dpl_4fyvHv7vhLkvjCQumqQPm6xRpbXP` for exact head commit `56f8b5a166f4ff080f1f76f352e5112fe8444fa3` reached READY. The build executed `tsc --noEmit && vite build` successfully. GitHub Actions runs `52311410870` (CI) and `52311410858` (encrypted-backup validation) failed before exposing any job steps; both were rerun and failed the same way, and the job-log endpoint returned no downloadable log blob. Unit/regression and Playwright execution are therefore not confirmed. Keep PR #159 in draft and do not merge or deploy to production until the GitHub Actions runner issue is resolved and browser/regression validation passes.


## Website Studio and app-shell performance follow-up — 28 December 2026

- The latest Website Studio feature batch is in draft PR #159. It includes global section insertion, site-scoped section image backgrounds, button hover/focus styling, Call to action and Testimonial modules.
- Vercel preview deployment `dpl_AX5Mi615jUJ3cqFehv1vRe51Cdth` for commit `6bfbc6d647fb0e393527a9025af1f3ce1619aa9e` reached READY; `tsc --noEmit && vite build` completed successfully.
- Replaced the app shell's JavaScript motion runtime with a lightweight CSS route transition that honours `prefers-reduced-motion`. The Vercel preview build reduced the main JS chunk from 618.73 kB (179.27 kB gzip) to 493.36 kB (138.28 kB gzip), a 125.37 kB / 40.99 kB gzip reduction. The main chunk is now below Vite's 500 kB warning threshold; the full build completed successfully.
- GitHub Actions CI and encrypted-backup validation continue to fail before job steps/logs are available. Unit/regression and Playwright suites remain unverified; no production release is authorised by this workstream.


### WEB-08 — Gallery module and current validation checkpoint (28 December 2026)

- Added a responsive Gallery content module with 2–4 columns, image spacing, original/square/4:3/16:9 ratios, and mobile/tablet layout changes.
- Gallery images are selected from the active website's media library; each item supports alt text and captions. Duplicate assets are blocked within one gallery.
- Asset lifecycle checks now include Section background and Gallery references in both page documents and global site parts, preventing deletion of referenced images.
- Accessibility diagnostics flag missing Gallery image alt text. Performance diagnostics count Gallery image bytes and flag oversized files.
- Added renderer assertions for Gallery asset resolution, alt text, caption rendering and deletion protection, plus diagnostics assertions for missing alt text and large gallery images.
- Fixed Gallery registry/renderer typing after the first preview build exposed strict TypeScript errors; the corrected source passes the subsequent Vercel build.

**Validation:** Vercel preview deployment `dpl_EGNmBAa6e6VnuzLmDZ9YdSVGwir4` for commit `2ac2f57a8c692bc1a05d51c206727bfaabad2643` reached READY. The build command `tsc --noEmit && vite build` completed successfully. Main JavaScript remains 493.36 kB minified (138.27 kB gzip), below the 500 kB warning threshold. GitHub Actions runs `52313510817` (CI) and `52313510857` (encrypted-backup validation) failed before any steps/logs were available. Regression and Playwright suites remain unverified. PR #159 remains draft; no production deployment.


### WEB-08 — regression and browser-validation checkpoint (28 December 2026)

- Added `test:website-studio` to run the Website Studio document contract, archive lifecycle, native engine/commands, renderer, export, diagnostics and reusable-section suites.
- Added `test:e2e:website-studio` as a focused Playwright command for the Website Studio browser spec.
- Ran all eight targeted unit/regression groups in a temporary Vercel preview build. All eight reported PASS, including Gallery rendering, asset deletion protection, missing-alt diagnostics and large-image performance checks.
- Attempted the 21-test Playwright Website Studio spec in the Vercel build environment. Chromium downloaded, but browser processes closed during launch because the build image lacks required OS libraries. `playwright install --with-deps` cannot install them because `apt-get` is not available in that environment. Browser assertions were therefore not executed.
- Restored the normal package build command to `tsc --noEmit && vite build`. The two test scripts remain available; no temporary test/browser install command remains in the production build.
- Final normal preview deployment `dpl_6BjRwaB1pgyniWRSzo6ojuBrRnex` for source commit `b8c541361de4bccfe41d4d8f1fed852f49e84c26` reached READY. TypeScript and Vite production build passed; main JS remains 493.36 kB (138.27 kB gzip).
- GitHub Actions CI and encrypted-backup validation continue to fail before job steps/logs are available. PR #159 remains draft and has not been merged or deployed to production.


### WEB-08 — Accordion and Pricing table modules (28 December 2026)

- Added an Accordion module with up to 20 editable question/answer items. It uses native details/summary elements and supports independent or single-open behaviour.
- Added a Pricing table module with plan name, price, billing period, description, feature list, validated action URL, and optional featured badge.
- Added both modules to the Content blocks panel, inspector editing, registry validation, responsive renderer and styles.
- Added renderer assertions for accessible disclosure markup, question text, pricing content, feature list and featured badge.
- Fixed two missing boolean-validator references found by the targeted regression suite and corrected the test fixture to include its existing CTA/Testimonial nodes.
- The full eight-group Website Studio regression suite then passed on the source commit. The normal build command was restored and the final preview build completed successfully.

**Validation:** Preview deployment `dpl_761BdGPy5SR79VSbGrN8J4aBnjd2` for commit `4211ff365997888b277d4b817cab813fe87b6f03` reached READY with the normal command `tsc --noEmit && vite build`. The main JS bundle is 493.36 kB (138.29 kB gzip). All eight targeted regression groups passed on the same source code in temporary test mode. Browser-level Playwright remains blocked by unavailable OS browser dependencies in Vercel; GitHub Actions jobs still fail before job steps/logs. Package build command is restored; test scripts remain available. PR #159 remains draft, not merged or deployed to production.


## Follow-up batch — Divi-style canvas controls and direct global-part editing (28 December 2026)

- Added a compact contextual toolbar that appears when hovering a canvas element. It provides Edit, Duplicate, Move up, Move down and Delete actions, with accessible labels and keyboard focus styling.
- Routed selection of shared header/footer elements on the normal page canvas into the correct global-part editor. This removes the previous selection barrier that made those site-wide elements feel uneditable from the canvas.
- Kept shared global-part nodes protected from destructive actions on the composed page. Inside the dedicated header/footer editor, nested sections and elements can be edited, duplicated, reordered and deleted while the global Navigation/Footer root remains protected.
- Canvas deletion uses the existing document command/history path, so it remains undoable. No database schema, production data or customer records were changed.
- Added Playwright assertions for direct header/footer entry and undoable deletion of a section from the canvas.

**Validation:** Preview deployment dpl_AkrPK3pJJDKhE2ty7qEbYJor8Fs7 for source commit 088a7628befcec937b04fd09be1d3ee1f4602519 reached READY. The standard TypeScript and Vite production build passed. GitHub Actions CI failed before exposing runner steps or logs, and the available Vercel build image cannot launch Chromium because required OS libraries are missing; the new Playwright interactions are therefore added but not yet executed. This change remains in draft PR #160 and has not been deployed to production.


## Website Studio visual-builder experience upgrade — owner-approved, 28 December 2026

**Workstream:** WEB-08 — Visual layout and professional editor workflow  
**Implementation branch:** feat/website-studio-builder-experience-2026-12-28  
**Status:** In progress; isolated source work only. No merge, production deployment, database migration, production data mutation or Vercel project-setting change.

### Scope accepted by the owner
The owner approved a coordinated upgrade inspired by Elementor and Divi 5, focused on an easier modern visual editing experience: universal visual alignment, flexible nested layout containers, direct column/grid manipulation, contextual canvas actions, clearer element styling, reusable design presets, responsive controls, accessibility, performance and browser-level acceptance. This supersedes a series of isolated small editor changes; all work must remain coherent with the existing AVIO native document engine.

### Source implementation started
- Added validated document style properties for four independent margin/padding edges and flex-item controls (grow, shrink, basis, order, align-self and justify-self); the current document schema version remains unchanged.
- Added shared **Content / Layout / Style / Advanced** inspector tabs.
- Added visual Flex/Grid controls for supported Containers and Columns, plus direction, alignment, distribution, gaps and wrapping for applicable layout nodes.
- Added visual text alignment and individual item alignment controls.
- Added linked/unlinked four-edge padding and margin editors.
- Added direct pointer-based column resizing with local drag preview, keyboard Arrow adjustment and one final undoable batch command for the adjacent column pair. Width values are stored at the selected responsive breakpoint.
- Added responsive CSS handling to pair Column width with flex-basis, matching the renderer's flex column sizing behaviour.
- Added site-scoped reusable style presets for element types. Presets contain desktop/tablet/mobile style maps, are capped at 40 per site and validated with the existing AVIO document validation path before applying or saving.
- Added static contract assertions, document-engine and renderer tests, and Playwright cases for column resizing, alignment, spacing and preset reuse. These tests still require exact-head execution before being marked passed.

### Architecture and safety
- Existing AVIO page-document schema and site-manifest persistence are retained; no database migration or production data change was made.
- Style properties remain validated by the central document whitelist. Presets validate through a temporary AVIO node/document using the same component registry and document validator.
- Preset settings are stored per-site in the existing manifest settings object, not in a cross-site shared store.
- Edits use existing document commands/history for undo/redo. Column drag does not persist incremental pointer events.
- Browser testing and published-output parity are still release gates. A preview build or TypeScript pass alone does not prove pointer behaviour, save/reload or multi-site isolation.
- Production deployment requires a separate explicit owner release approval.

## Website Studio visual-builder implementation record — 28 December 2026

**Workstream:** WEB-08 — Visual layout and professional editor workflow  
**Implementation branch:** feat/website-studio-builder-experience-2026-12-28  
**Draft PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/163  
**Release state:** Source implementation available in preview; not merged and not deployed to production.

### Delivered
- Shared Content / Layout / Style / Advanced inspector.
- Visual text, parent and individual alignment controls; Flex direction, alignment, distribution, wrapping and gaps.
- Block/Flex/Grid modes on supported Containers and Columns.
- Direct pointer and keyboard resizing for Row column pairs and Grid column tracks, including nested Grid-enabled Container/Column nodes. Drag previews stay in the canvas and final proportions commit through the existing undo/history command path at the active breakpoint.
- Four-edge linked/unlinked margin and padding controls.
- Visual typography, background/gradient, borders, radius, shadow, opacity, image-fit and button hover/focus controls.
- Site-scoped theme-token selection for colour, typography, spacing, width, radii and shadows.
- Validated per-site responsive style presets (maximum 40 per website).
- Drag/drop insertion that follows the parent's horizontal or vertical layout axis.
- Responsive Column width-to-flex-basis handling, nested Grid mobile fallback and locked-node drag protection.
- Existing contextual canvas toolbar, optional Layers drawer, save/recovery and multi-site boundaries retained.

### Validation
- All eight test:website-studio regression groups passed in preview deployment dpl_8f9d6MucM9DSbivPU7ugxQiF4Eix at commit fef83facc4f8c83922b6733d0ed87e5bbc8a79a0.
- TypeScript and Vite production build completed successfully in that validation preview; deployment reached READY.
- The temporary test-only package.json build hook was then removed and the normal tsc --noEmit && vite build command restored.
- Playwright browser tests are present but have not been executed in a usable browser. The current CI tooling did not expose usable runner steps/logs. Do not treat drag pointer behaviour, keyboard resizing, editor save/reload or published browser parity as browser-verified.

### Compatibility and safety
- Existing page document schema version remains unchanged; new CSS properties are added to the validated style-property allowlist.
- Presets are stored per-site in the existing manifest settings and checked by the existing document validation path.
- No database migration, production data mutation, provider/DNS change, Vercel project-setting change or production deployment occurred.
- Production release still requires explicit owner approval after browser testing.

### Follow-on scope, not included in this delivery
A full class selector system, synchronised reusable component instances, Grid row-height resizing and a complete generic pseudo-state editor for every module are not included. Current style presets and saved sections are not synchronised components.


## Website Studio post-release UX follow-up — 29 December 2026

**Production release:** PR #163 was squash-merged to `main` as `a92959d7979a5d4fe8e2c3cfd26515cac9da7aad`. Vercel deployment `dpl_3YRSjjpwhtAEatp1ZE97soio22Q2` reached `READY` with production aliases `www.aviocloud.space`, `aviocloud.space` and `aviocloud.vercel.app`. The production homepage returned HTTP 200. The runtime error query returned no errors in its selected one-hour window. These observations do not prove that authenticated editor interactions work correctly.

### Owner feedback and source audit

After reviewing the release, the owner reported that the Studio had improved but the building experience remained poor. The follow-up audit identified that the existing editor still depends on a hover toolbar, inspector and separate Blocks panel for common workflows. More importantly, every canvas node was marked as an HTML drag source; this allows a move gesture to compete with selecting text and interacting with nested content. The current canvas can also outline multiple ancestors while hovering a nested element.

The next iteration therefore addresses the interaction model before adding more style controls.

### Isolated implementation branch

**Branch:** `fix/website-studio-direct-canvas-editing-2026-12-29`

Committed source changes on this branch:

- Existing canvas nodes are no longer draggable surfaces. Existing-node movement starts from an explicit drag grip in the contextual toolbar; locked and protected nodes retain their guards.
- Common editable text elements expose an **Edit text** action in the canvas toolbar. The existing double-click shortcut and command/history editing path are retained.
- An **Add element** toolbar action opens the Blocks panel while preserving the selected element as the insertion context.
- Hover feedback is limited to the deepest hovered AVIO node, reducing overlapping nested outlines.
- Canvas selection positions the contextual toolbar, including after a click/tap; toolbar placement falls below nodes near the top edge.
- Playwright coverage is updated for contextual text editing, contextual insertion and handle-only drag initiation/movement.
- The current native page/site document structure and site-manifest storage are unchanged; no database migration or production data mutation is included.

### Validation status and remaining work

These follow-up changes are source-only and are not yet approved for production. The next validation step is an exact-head Vercel preview build, followed by the targeted Website Studio Playwright suite and review of the live authenticated editor workflow. Existing GitHub Actions CI and encrypted production-backup runs have shown failures with unavailable step logs; they remain unresolved and must not be represented as passed.

Acceptance must include selection without accidental drag, Edit text, Add element insertion into the intended compatible container, intentional movement with the grip, Layers-based movement, undo/redo, save/reload, responsive breakpoints and multi-site isolation. The user should review the preview before any separate production release decision.

No production database, customer data, Vercel project setting, DNS/provider configuration, payment, customer email or secret was changed in this follow-up.


## Website Studio follow-up — direct section spacing (29 December 2026)

- Carried section spacing work forward on the current production baseline rather than merging stale PR #161.
- Added top/bottom spacing handles to editable Sections, pointer drag previews, responsive breakpoint commits, keyboard adjustment, and touch-friendly styling.
- Changes use the existing validated style model, command history and autosave path. Published output does not render editor handles.
- Added static renderer assertions and Playwright pointer/keyboard coverage. Coverage also includes nested-container propagation, global header/footer editing, responsive save/reload, and undo/redo expectations. Protected global-part sections keep handles hidden in the composed page editor and expose them only in dedicated header/footer edit mode.
- No database migration, production data mutation or production deployment.

**Validation pending:** Exact-head Vercel preview build and available browser test execution. Keep this branch isolated until those checks and review are complete.


## Website Studio redesign — template library and global design system (29 December 2026)

**Workstream:** WEB-09 — Website Studio end-to-end experience redesign  
**Owner decisions:** Both full-page and section libraries; balanced visual direction with optional expressive styles; full Studio experience scope.  
**Implementation branch:** `feat/website-studio-redesign-library-system-2026-12-29`  
**Draft PR:** https://github.com/netignitespace-design/AVIOCLOUD/pull/173  
**Dependency chain:** PR #169 (base `main`) → PR #172 (base PR #169 branch) → PR #173 (base PR #172 branch). All three remain open drafts. Merge order must be preserved.

### Implemented in this batch

- Added a versioned native template envelope (`AVIO_TEMPLATE_SCHEMA_VERSION = 1`). Every existing `createAvioTemplateSubtree` call now routes through envelope validation before returning the editable native subtree.
- Added a template-library metadata/filter contract and an audit function that validates section, header, footer, page-layout and complete website-starter compositions through the existing document/site validators.
- Added category and style filters to the page-layout, full-website, section, header and footer libraries, with reset and empty-result behaviour.
- Added a dedicated live-preview dialog with an explicit insert/build action. Previewing does not modify the active page or site manifest.
- Replaced decorative section-picker wireframes with renderer-backed previews of the actual editable template.
- Expanded the built-in section collection with Services, Products, Portfolio and Blog/Journals layouts.
- Added Portfolio, Blog and Products page layouts.
- Added Creative Studio and Product Brand four-page website starters.
- Extended global site themes with validated background/gradient tokens, glass surface presets, a blur token and additional shadow/glow tokens.
- Added `backdropFilter` to the safe native responsive style contract, document allowlist and renderer CSS-property map.
- Added curated heading/body font pairings and site-wide background/effect token controls to Site Design. Section styling can apply global background tokens, custom CSS gradients and backdrop blur.
- Added `scripts/test-website-studio-template-library.ts` and included it in `test:website-studio`.

### Validation evidence

- Live production Vercel deployment rechecked: `dpl_C3ZGr14kfCYHcFQ3cHPnC5B7rT2f`, READY, main commit `5199dc712b5a347705ef4f0f7dbe2730ab495e79`. Production aliases remain assigned. No production deployment was created by this work.
- Live Supabase migration ledger rechecked read-only. Latest recorded migration is `20261223074641` (`restrict_project_deliverable_client_updates`). No database operation or migration was performed.
- Full `test:website-studio` regression script passed in a preview build for code commit `43b843e47ae7b5bd1fcad392394f68b2677f118c`. This includes the template/theme contract test, all five global design presets, built-in element style presets, persisted favourite/recent filters, and entrance/hover metadata plus undo tests. The later container-query/device-preview changes were not included in that test run. The audit reported 18 sections, 10 headers, 10 footers, 7 page layouts and 5 complete website starters.
- Standard production build command (`tsc --noEmit && vite build`) passed on source head `696f0b596237716ae534769076aa6a33ee883f69`, before the container-query/device-preview changes. That earlier preview `dpl_3B9EniPsuShJnQouhjq8sGU3bQCw` is READY at https://aviocloud-ofqg1qbua-netignitespace-designs-projects.vercel.app/portal/website/studio. A new preview request for the latest branch was rejected by Vercel with HTTP 403; no CLI fallback is available. Latest branch head `7c955b9cd2b4f8c462985a71ff431278eb931ec6` is therefore not build-verified.
- GitHub Actions minutes are exhausted until 1 January 2027. Playwright browser tests have not been executed for this head; the protected preview still requires an authenticated team member for manual browser acceptance.

### Remaining programme work

- Complete the redesigned editor workspace and responsive layout manipulation, including stronger contextual controls and hierarchy/layers workflows.
- Expand the icon library and reusable component collection, and add richer global component management for shared headers, footers and other reusable blocks.
- Validate the new container-query responsive preview and device-width controls once preview deployment access is available; then complete saved-section preview/management and icon/global component libraries.
- Complete quality/performance/accessibility checks, authenticated browser acceptance and exact-head Playwright execution when Actions minutes are available.
- Review and test the complete stacked PR chain in dependency order.

### Release boundary

Source implementation and preview only. PR #173 remains draft and unmerged. No production database/schema/data, customer content, payment, email, DNS, provider setting, secret, Vercel project setting or production deployment was changed. Production release requires a separate explicit owner approval after preview review.


## WEB-09 follow-up implementation checkpoint — 29 December 2026

**Current branch:** feat/website-studio-redesign-library-system-2026-12-29  
**Draft PR:** #173 — https://github.com/netignitespace-design/AVIOCLOUD/pull/173  
**Current source head at checkpoint:** 855ec414b3285a42d9418aaa4159cd45c8e0a9c9

### Implemented in source after the initial WEB-09 batch

- Added a curated 47-icon library as framework-neutral metadata plus an isolated Lucide renderer. The new native Icon component is registered in the document contract, renders through the AVIO renderer, and exposes accessible label, icon name, size, stroke width and colour controls in the inspector.
- Added icon-library browsing in Add anything, including categories, search and click-to-insert behaviour.
- Added saved-section live previews using the actual native page renderer, including desktop/tablet/mobile width controls. Preview is separate from insertion and does not mutate the page.
- Added saved-section Preview, Insert and Remove actions in both the Add panel and Start/Templates library.
- Added a per-website reusable component library in the existing site-manifest settings JSON. Any unlocked non-root native element/layout (excluding PageRoot, Navigation and Footer) can be saved, previewed, inserted as a fresh independent copy into a compatible slot, and removed from the library. Existing page instances remain unchanged when a library entry is removed.
- Added native preview document wrappers for reusable components, including a synthetic Row wrapper when the saved root is a Column.
- Saved section/component previews resolve media references through the existing per-site asset list.
- Added regression assertions for icon validation, saved-section preview validity, reusable-component cloning and Column preview wrapping; added Playwright cases for icon insertion, saved-section preview without mutation and reusable-component preview/insertion.

### Validation and evidence state

- The exact source head is 855ec414b3285a42d9418aaa4159cd45c8e0a9c9. New regression and Playwright tests are committed but have not been executed on this exact head.
- Earlier evidence remains historical only: Website Studio regression suite passed on 43b843e47ae7b5bd1fcad392394f68b2677f118c; standard TypeScript/build passed on 696f0b596237716ae534769076aa6a33ee883f69. Neither validates the new icon/component code.
- GitHub Actions minutes remain exhausted until 1 January 2027. Existing Vercel READY previews target earlier commits. No current-head preview build or authenticated browser acceptance is confirmed at this checkpoint.
- PR #173 remains open, draft and stacked on PR #172. Merge order remains #169 → #172 → #173.
- No production database/schema/data/RLS/grants/Auth/Storage, payment, DNS, customer email, secrets, Vercel project settings or production deployment were changed.

### Remaining WEB-09 work

- Complete deeper workspace and layout manipulation refinements, including clearer hierarchy/layers workflows and stronger contextual controls.
- Decide whether reusable components should support linked/synchronised instances. Current My components are copy-on-insert reusable library entries; they are not linked instances. Existing shared global header/footer parts remain the site's synchronised global parts.
- Complete full accessibility, keyboard, responsive, performance and large-document review.
- Execute the Website Studio regression suite, production build and Playwright browser tests on the exact PR head when CI capacity is available; obtain authenticated owner preview acceptance.
- Preserve the release boundary: preview-only until exact-head validation and separate owner production approval.


### WEB-09 exact-head build checkpoint — 29 December 2026

- A Vercel preview was created for branch feat/website-studio-redesign-library-system-2026-12-29 at exact source head 4b1dbe84789bb214652e2fef5618b3c325add0fc.
- Preview deployment dpl_FbQExnn6K3K9Bumb3b7t8QGPSKx8 reached READY: https://aviocloud-24icna1my-netignitespace-designs-projects.vercel.app/portal/website/studio.
- Standard build command tsc --noEmit && vite build passed on that exact head; Vite transformed 2,253 modules and completed the production build.
- The immediately preceding preview exposed TS2367 in the new My components filter. The redundant comparison was removed because the enclosing branch already excludes components mode; the subsequent exact-head TypeScript/build passed.
- This is a preview build only. The URL is subject to Vercel SSO. No authenticated browser acceptance or Playwright run is confirmed. GitHub Actions minutes remain exhausted until 1 January 2027.
- Latest PR #173 head is 4b1dbe84789bb214652e2fef5618b3c325add0fc; PR remains open/draft and stacked on #172. No merge or production deployment occurred.
- No database/schema/data/RLS/grants/Auth/Storage, DNS, provider settings, payments, customer emails, secrets or Vercel project settings were changed.


### WEB-09 workspace structure mode — 29 December 2026

- Added an editor-only Wireframe toggle in the top toolbar.
- The renderer now exposes node-type metadata and a wireframe class that outlines native page nodes, reduces image/video emphasis and removes visual background treatments for structure-focused editing.
- Wireframe mode is passed through both page and site renderers; it does not alter the saved document, site theme or published output.
- Added a Playwright regression case for enabling/disabling wireframe mode and asserting the renderer state. This test is committed but not yet executed.
- Preview deployment dpl_DLYKBvFww1P12GVh7x5rJdea1bhE for source head 5616b416f5933e6a14a014d06418afdef862f274 reached READY; standard tsc --noEmit && vite build passed. Preview URL: https://aviocloud-q13wnrppq-netignitespace-designs-projects.vercel.app/portal/website/studio.
- No production deployment or data/schema changes.


### WEB-09 hierarchy navigation follow-up — 29 December 2026

- Added a breadcrumb path above the canvas showing the selected node's ancestry from PageRoot to the current element.
- Parent crumbs are clickable and select that ancestor in the editor, opening the inspector and closing the Add panel. This reduces dependence on manually expanding Layers for nested layouts.
- Added Playwright coverage for adding a heading, navigating from the heading to its Page ancestor and verifying the current selection crumb.
- Preview deployment dpl_7jhbu24CjCNC9pKRpARAqSBUdiwy reached READY for code head 0dfe31292a01c38bd1e1e39eac5e5face96ed1ab; standard tsc --noEmit && vite build passed. Preview: https://aviocloud-p7dseb6xs-netignitespace-designs-projects.vercel.app/portal/website/studio.
- The new browser test is committed but not run; authenticated browser acceptance and the full regression suite remain outstanding.

## 38. Website Studio 2.0 — approved PRD and Phase 0 / Phase 1 initial implementation (29–30 December 2026)

**Workstream:** WEB-10 — AVIO Website Studio 2.0, Divi-informed redesign  
**Specification:** [AVIO Website Studio 2.0 PRD](./AVIO_WEBSITE_STUDIO_2_PRD.md)  
**Owner decision:** Full PRD approved on 29 December 2026.  
**Implementation PR:** [#174](https://github.com/netignitespace-design/AVIOCLOUD/pull/174) — open, draft, stacked on PR #173.  
**Branch:** `feat/website-studio-2-phase0-2026-12-30`  
**Current source head:** `a9c1eda1a190e4fc2fb80f3af0f8687c07b93ba5` (PRD and project-documentation updates follow as separate commits).

### Product direction

The objective is a canvas-first, beginner-friendly native website builder with advanced layout and design control. The approved programme preserves the AVIO-owned document engine, renderer, command/history system and persistence APIs. It does not attempt to clone every Divi feature or replace the builder runtime.

### Initial implementation in PR #174

- Adds first-class website and page selectors in the editor toolbar. Website choices are scoped to the active client; both selectors are guarded against unsaved changes and in-progress saves.
- Simplifies the workspace rail to Library, Pages, Add, Layers (Advanced), Media and Design; secondary tools are grouped under Tools. The mobile toolbar wraps into compact rows and hides the page selector to avoid horizontal overflow.
- Separates Add (individual layout/content elements) from Library (sections, saved sections, page layouts, website starters, site parts and saved blocks).
- Renames copy-based reusable components to **Saved Blocks**, explicitly stating that each insertion is an independent copy. Linked components/slots remain a separate planned system.
- Adds pointer-captured touch/pen drag support for canvas nodes while retaining mouse HTML drag-and-drop.
- Stabilises the portal workspace save callback and prevents the editor's initial hydration effect from treating every server page-revision increment as a fresh document load.
- Fixes a pre-existing duplicate suite terminator in the Website Studio Playwright spec; aligns navigation helpers and adds multi-site and touch-drag scenarios.

### Validation

- Exact PR source head `4e194c51a5b60f282cd654a63991a0dbe6ca568f`: the full `test:website-studio` unit/contract suite passed in an isolated Vercel validation build; TypeScript and Vite production build passed.
- Playwright test discovery parses the spec and lists 47 scenarios, including website/page switching, mobile toolbar and touch reordering.
- Browser execution was attempted in the Vercel build environment. Chromium could not launch because required OS libraries are absent and `apt-get` is unavailable. The browser suite is not marked as passed.
- Exact PR preview deployment for the source/documentation checkpoint is READY. Preview-only; no production deployment or production schema/data changes.
- GitHub Actions runner capacity is exhausted until 1 January 2027. Full browser acceptance remains a release gate.

### Merge and release boundary

PR #174 depends on PR #173; preserve stack order #169 → #172 → #173 → #174. All are still drafts/unmerged at this checkpoint. No production deployment, production database migration, customer-data mutation, DNS/provider change, payment action, customer email, secret or Vercel project-setting change is authorised by this PRD approval. Production release requires separate explicit approval.
