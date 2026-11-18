# AVIO CLOUD — Project Master, Product Requirements & Technical Audit

**Document ID:** AVIO-PM-001  
**Version:** 1.0 — Initial read-only takeover baseline  
**Audit snapshot:** 18 November 2026 (South Africa, Africa/Johannesburg)  
**Repository:** `netignitespace-design/AVIOCLOUD` (private)  
**Default branch:** `main`  
**Current main HEAD:** `aee6b5ed60051ddcd06f80671eed59d0062f7c3f`  
**Supabase project:** `pplamrgldcnslslmhdoo` (Avio Cloud, eu-north-1)  
**Vercel project:** `aviocloud` (Hobby plan)  
**Status:** Baseline audit completed from connected read-only sources. No code, database, GitHub, Resend or Vercel changes were made during this audit.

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

**Assessment: substantial product implementation exists, but production release readiness is not yet established.** The repository has a broad application surface and recent production-hardening work has been merged. The live Supabase database is healthy and has all 36 observed public tables with RLS enabled. Resend domain sending is verified and delivery events are connected. However, the current production Vercel deployment is behind `main`, important live Supabase security advisories remain, migration-history alignment needs careful reconciliation, and key end-to-end business workflows still require controlled live verification.

### 1.3 Highest-impact findings

| ID | Finding | Severity | Evidence / implication |
|---|---|---|---|
| AUD-001 | GitHub `main` is newer than the latest READY Vercel production deployment observed | BLOCKER | Main is `aee6b5e`; latest READY production deployment found is `814c98e` from 17 Nov 2026. Merged PR #33/#34 work is not yet confirmed live. |
| AUD-002 | Supabase migration history is not aligned obviously with the repository migration layout | BLOCKER | Live migration ledger shows 12 records from 0014 through 0024, while repo contains 0001–0013 plus non-standard production-rollout 0014–0019 files. Do not run migration push/pull/apply until mapped. |
| AUD-003 | Supabase security advisor reports two public SECURITY DEFINER views | HIGH | `public_affiliate_settings` and `public_tax_settings` are publicly selectable and have no `security_invoker=true` option. Their intended public fields must be preserved while correcting semantics. |
| AUD-004 | Supabase exposes `get_effective_tax_policy(date)` as SECURITY DEFINER to `anon` and `authenticated` | HIGH | RPC returns tax configuration including VAT registration number when active. Public exposure may be intentional but needs explicit least-privilege design. |
| AUD-005 | Supabase Auth leaked-password protection is disabled | HIGH | Live security advisor warning. Enable and test before wider client onboarding. |
| AUD-006 | Paystack production environment key inventory does not show `PAYSTACK_WEBHOOK_SECRET` or `PAYSTACK_ENV` | HIGH / VERIFY | Visible production env key names include public and secret Paystack keys, but not these two names. Confirm code naming and any alternate configured secret before test transactions. |
| AUD-007 | Full browser smoke tests and real provider lifecycle tests remain unverified | HIGH | PR #34 lists them as outstanding. This audit did not operate test accounts or initiate transactions/emails. |
| AUD-008 | Backup workflow's activation and restore readiness are unknown | HIGH | Workflow requires `SUPABASE_DB_URL` and `BACKUP_AGE_RECIPIENT`; run history/secrets cannot be confirmed through this audit. |
| AUD-009 | Branch inventory contains many branches, but not every orphan branch was diffed against current main | MEDIUM | Branches and PRs were enumerated; bulk comparison exceeded connector limits. No branch was deleted or merged. |
| AUD-010 | 66 unused indexes and 23 multiple-permissive-policy findings surfaced in performance advisor | MEDIUM / OBSERVE | Low record counts/recent schema mean these must be reviewed with workload evidence, not removed blindly. |

### 1.4 Release recommendation

Do not deploy the current `main` to Vercel yet. Do not push or apply database migrations yet. First complete the P0/P1 work in the roadmap: reconcile migration history; resolve or formally accept the security exposure model; verify the Paystack environment contract; verify backup and encryption-key recoverability; then execute controlled end-to-end smoke tests against a safe test configuration. Deployment remains owner-authorised only.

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
| Payment provider | Paystack hosted checkout with server-side verification and signed webhook settlement. Manual EFT remains an operational option for certain flows. |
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
- Keep the existing modal-led enquiry flow and service selection patterns unless usability evidence demonstrates a problem.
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
