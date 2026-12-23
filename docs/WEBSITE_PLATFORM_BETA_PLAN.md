# AVIO CLOUD Website Platform — Beta Architecture & Delivery Plan

**Document:** AVIO-WEB-001  
**Status:** Proposed architecture / UI beta foundation  
**Owner:** AVIO CLOUD  
**Repository baseline:** `netignitespace-design/AVIOCLOUD`  
**Baseline main SHA:** `2f74496195fe35ec7cdcc08021691074f4dc16b0`  
**Scope:** Client-facing domains, hosting and website-builder experience, plus the publishing platform required to serve customer websites.

## 1. Product objective

Build a self-service website platform inside AVIO CLOUD. A client should ultimately be able to register or transfer a domain, choose hosting, create or manage a website, preview changes, publish, and manage renewals and support from one client account.

The beta must be visually demonstrable before real registrar, payment, DNS, database or publishing actions are enabled. Every non-live action must be clearly labelled; the beta must not imply that a domain has been checked, registered, paid for, hosted or published when it has not.

## 2. Verified current-system baseline

- AVIO CLOUD is an existing React 19 + TypeScript + Vite 8 application with Express API routes, Supabase Auth/Postgres, Paystack InlineJS, Resend and Vercel.
- The current client portal already has `/portal/website` and an Admin Websites view.
- The existing client website view reads `/api/portal/websites` and `/api/portal/services`. The server currently derives website-like records from `management_services`; that table is a service/subscription record, not a dedicated domain or website inventory.
- The current Supabase schema has `client_profiles`, `management_services`, `service_packages`, `direct_orders`, `invoices`, `payments` and `projects`. It does not currently have dedicated domains, DNS records, website projects, page revisions or deployment records.
- Puck is not currently installed in the AVIO CLOUD package manifest. The beta editor screen is a visual interaction prototype only; it is not the Puck editor and it does not persist content.
- The current Vercel project is `aviocloud`, framework Vite, and is the AVIO CLOUD control application. It must not be treated as the customer website runtime.
- Git auto-deploy remains intentionally disabled. No deployment, Vercel configuration change, production database change, secret change or provider write is authorised by this beta foundation.

## 3. Recommended platform architecture

### 3.1 Separate the control plane from the website runtime

**Control plane — existing AVIO CLOUD application**
- Public marketing site, admin workspace and client portal.
- Client identity, service catalogue, invoices, payments, support and audit history.
- Registrar and Vercel provider orchestration through server-only APIs.
- Website project and publishing administration.

**Customer website runtime — Cloudflare**
- AVIO CLOUD remains the control plane; customer website hosting is separate from the portal deployment.
- Each client website receives an independent GitHub repository and independently deployable Cloudflare target.
- The client edits structured page data in Puck. AVIO validates it against the approved component schema and commits the approved website state to that client's repository on explicit Publish.
- Cloudflare builds and deploys that repository. AVIO records commit and deployment identifiers and displays real status in the client portal.
- Draft saving and publishing are separate operations. Queue and serialize deployments per site, coalesce rapid edits, use idempotency keys and preserve the last successful live deployment if a new build fails.
- Custom domains are attached only after the Cloudflare custom-hostname model, quotas, pricing, DNS verification and SSL lifecycle have been proven.

### 3.2 Publishing modes

**Mode A — AVIO Website Studio (Puck + per-client repository)**
- Puck is the editing engine, not the website host or deployment source of truth.
- Supabase stores AVIO control-plane records: site ownership, drafts, immutable revisions, repository identifiers, domain mappings and deployment metadata.
- The approved published revision is committed to the client's private GitHub repository. That repository is the version-controlled source for the deployed website.
- Cloudflare builds and deploys the existing target for that client; edits do not provision a new target.

**Mode B — Bespoke custom-coded websites**
- Custom-coded client sites also receive an individual GitHub repository and independently deployable Cloudflare target.
- AVIO engineers retain code-level control, review changes and trigger explicit releases. Clients do not receive GitHub or Cloudflare access.
- The same portal displays deployment status and support information; the visual editor can be omitted for sites that are not builder-managed.

This is the owner's selected architecture. It replaces the earlier shared-runtime/Vercel proposal.

## 4. Domain registration and management flow

1. Client enters a domain in the AVIO portal.
2. Backend validates and normalises the domain, then asks the HostAfrica domain reseller API for availability and current wholesale pricing.
3. AVIO computes and displays its retail registration price, renewal price, term and any required add-ons before checkout.
4. Client confirms registrant details and accepts registration/renewal terms. The client is the registrant/beneficial owner; AVIO is the reseller/technical manager.
5. Existing AVIO invoice and Paystack InlineJS flow creates and settles the order. EFT remains pending until an authorised admin records and verifies it.
6. Only after authoritative settlement does a server worker submit the HostAfrica registration request.
7. The worker stores the registrar order/domain references, result, nameservers and renewal date; uncertain outcomes are reconciled with HostAfrica before retrying.
8. The client sees the domain only as active after registrar confirmation.
9. DNS connection to the correct Cloudflare customer-site target is a separate operation. Present required DNS records, verify hostname ownership and confirm SSL issuance.
10. Renewals, transfers, registrant contact changes, DNS edits and expiry notices are tracked independently from hosting and builder subscriptions.

A paid invoice is not proof of successful registration. A registered domain is not proof that DNS is connected. A connected domain is not proof that a website is published.

## 5. Puck editor direction

Puck is the preferred candidate because it is an embeddable, MIT-licensed React editor with configurable components and fields. AVIO should own the component library, templates, data schema, storage and rendering.

The client-facing editor should be branded as AVIO Website Studio and should expose only supported components:
- Hero / header / navigation
- Text and image
- Service and pricing cards
- Gallery
- Testimonials
- Contact / WhatsApp CTA
- FAQ
- Footer
- Blog/article blocks (later)

The beta prototype demonstrates the editor layout but is not Puck and does not save or publish. The actual Puck package must be added with a regenerated and committed `bun.lock`; do not hand-edit the lockfile or bypass frozen-lockfile CI.

## 6. Proposed data model (design only; not applied)

Use additive, owner-scoped records. Proposed tables:

- `website_projects`: client_id, project name, mode (builder/custom), status, runtime/project references, primary domain, created/updated timestamps.
- `website_domains`: client_id, website_project_id nullable, domain, registrar/provider, registrar_domain_ref, registrant_contact_ref, status, registration/renewal dates, auto_renew, verification state, metadata.
- `domain_orders`: client_id, invoice_id, domain, operation (register/transfer/renew), term, provider request/idempotency references, status, provider response metadata, completed timestamps.
- `domain_contacts`: client_id, contact type, validated registrant details, privacy/consent metadata; avoid exposing contact PII to other clients.
- `dns_records`: website_domain_id, record type/name/value/TTL, provider reference, sync status, changed_by, timestamps. Do not store secrets in DNS metadata.
- `website_pages`: website_project_id, route/slug, title, page data JSON, draft/published revision IDs, SEO metadata.
- `website_revisions`: website_page_id, immutable page data snapshot, revision number, author, change note, status and timestamps.
- `website_deployments`: website_project_id, provider, provider_project_ref, deployment_ref, target, status, preview/production URL, commit SHA, created/ready timestamps.
- `website_assets`: website_project_id, private/public storage object metadata, ownership and alt text.

Reuse existing `client_profiles`, `invoices`, `invoice_items`, `payments`, `service_packages`, `management_services`, `audit_logs` and `notifications` where their existing semantics fit. Do not overload `management_services.domain` as the domain registry.

All exposed tables require RLS with client ownership predicates and admin policy boundaries. GitHub App, Cloudflare and registrar credentials remain server-only in the AVIO backend secret store. Do not put provider tokens in Supabase rows, client repositories or browser code.

## 7. Beta scope and non-goals

### Beta now
- Client portal website-platform entry point.
- Domain storefront and management visual flow, explicitly marked as not connected.
- Website Studio visual interaction prototype.
- Clear separation between websites, domains and hosting.
- Admin-side oversight design to be added after client UX review.
- Architecture documentation, provider flow, data model and release gates.

### Not enabled in beta
- No live HostAfrica availability lookup or registration.
- No real domain purchase, transfer, renewal or DNS write.
- No Paystack checkout for domains.
- No production Supabase schema or data changes.
- No Vercel project/domain creation or deployment.
- No customer website publication.
- No Puck package integration until its dependency and lockfile can be installed and validated in CI.

## 8. Cloudflare platform and commercial gate

Cloudflare is the selected hosting direction for customer websites. The existing AVIO CLOUD control-plane application remains on its current Vercel setup; this work does not move or redeploy that application.

Before production provisioning, verify against current Cloudflare documentation and the actual AVIO account: Workers Builds support for repository-per-client provisioning; the selected Pages/Workers Static Assets deployment model; Worker/project/build/API/concurrency quotas; Cloudflare for SaaS custom-hostname eligibility and limits; SSL lifecycle; and pricing at 100, 500 and 1,000 sites. Model build usage, assets, requests, CPU, logs and per-client margins.

Do not assume Workers for Platforms is a drop-in replacement for independent static-site builds. Verify its execution and deployment model before selecting it. No Cloudflare plan upgrade or paid add-on is authorised by this task.

## 9. Delivery phases

1. **Foundation and UX beta:** client portal entry, domain storefront concept, Studio prototype, architecture and admin workflow specification.
2. **Puck integration:** install Puck, AVIO component config, template system, page JSON storage, draft autosave and immutable revisions.
3. **Draft persistence:** owner-scoped website projects/pages/revisions, RLS, asset handling, autosave, immutable revisions and preview access; review migrations separately before applying.
4. **GitHub orchestration:** least-privilege GitHub App, private repository provisioning, validated content commits, commit history and safe rollback.
5. **Cloudflare deployment adapter:** prove repository-to-build-to-deployment on a non-customer test site; add queueing, per-site serialization, retries, idempotency, status reconciliation and last-good deployment protection.
6. **Domain integration:** HostAfrica API adapter, price/availability, order state machine, invoice/Paystack integration, registrar reconciliation and renewal jobs.
7. **Cloudflare custom domains:** custom-hostname creation, DNS verification, SSL status and production mapping.
8. **Admin operations and commercial launch:** site inventory, deployment logs, usage/cost alerts, support and controlled client onboarding after quotas and unit economics are proven.

## 10. Security, reliability and release gates

- All registrar, GitHub and Cloudflare actions execute server-side.
- Use idempotency keys and explicit operation states for registration/renewal/transfer.
- Verify invoice settlement server-side before domain registration.
- Reconcile provider outcomes after timeouts; never blindly retry an uncertain registrar order.
- Enforce RLS and cross-client negative tests for every new record.
- Resolve hostname to a single verified tenant/domain mapping; reject unverified or conflicting mappings.
- Sanitize Puck JSON against the approved component schema. Do not permit arbitrary scripts, HTML injection, server component references or untrusted code execution.
- Maintain draft and published revisions separately; support rollback to a prior published revision.
- Publish only after the domain is verified and the target revision passes validation.
- Record domain, DNS, publish, deployment and billing events in an auditable history.
- Keep AVIO CLOUD's Vercel auto-deploy controls unchanged. No customer Cloudflare deployment or production database migration is included in the UI beta.

## 11. Acceptance criteria for this foundation

- Client can open the beta website-platform workspace from the existing My Website page.
- Domains, hosting and websites are presented as separate but connected services.
- Domain lookup explicitly states that no live availability request is made.
- Website Studio demonstrates adding/selecting/editing content blocks and desktop/mobile preview.
- Publish is disabled and the interface clearly states that edits are temporary and not persisted.
- Existing client website/service views and portal navigation continue to work.
- No production data, schema, credentials, provider settings, payments, customer communications or deployments are changed.


## 12. Owner decision update — 25 November 2026

The initial shared-runtime/Vercel recommendation is superseded. The owner selected an independent private GitHub repository and independently deployable Cloudflare target for each client website. Clients interact only with AVIO CLOUD.

Client journey: open Website in the client portal; edit approved AVIO components in Puck; save a draft/revision in AVIO; explicitly Publish; AVIO validates and commits the approved site state to that client's repository; Cloudflare builds/deploys; AVIO records the actual provider state and shows it in the portal. Failed builds must leave the last successful deployment live. Rollback selects a known-good revision.

The current AVIO CLOUD package manifest does not include Puck. The upstream Puck GitHub repository being available does not mean it is integrated. This repository uses Bun (`bun.lock`, and CI installs Bun); add Puck with Bun and commit the generated lockfile. Never hand-edit the lockfile. No Puck install, database migration, repository provisioning, Cloudflare target, custom hostname, DNS write or provider secret is included in this UI milestone.

## 13. Tenant-aware customer website enquiries — implementation gate

The first source-only schema increment is
`supabase/migrations/20261220090000_website_enquiries.sql`. It introduces a
private `website_enquiries` table linked to both the website and its owning
client profile. It includes constrained contact/message fields, a small
structured form-data payload, source path and origin host, an owner-facing
workflow status, optional idempotency key, and client/site chronological
indexes. RLS is enabled and forced; browser roles receive no table privileges,
and only the server's service role receives table access.

This migration is not applied to the live Supabase project. It is only the
storage foundation, not a complete enquiry feature. Before enabling customer
forms, the implementation must also provide:

- A public submission endpoint that resolves the request Origin/Referer to an
  exact verified, SSL-active website domain and a published site. It must never
  trust a client ID, site ID, recipient email or owner identity supplied by the
  browser.
- Strict field validation, honeypot handling, request throttling, bounded
  payloads, safe text handling and duplicate-submission protection.
- Authenticated portal list/detail/status endpoints that verify site ownership
  on every request, plus cross-tenant negative tests.
- A clear privacy/retention policy and a deliberate notification/outbox design.
  No customer notification email is sent by this schema change.
- End-to-end tests for unknown domains, pending SSL, unpublished sites, spam,
  malformed input, duplicate submissions, and cross-client access.

The existing `/api/website-enquiries` AVIO marketing funnel remains unchanged
until the tenant-specific path is implemented and verified end to end.

### 13.1 Tenant enquiry service and portal inbox

The source branch now includes:
- `server/websiteEnquiryService.ts`: validates submitted name/email/message, bounds optional fields, rejects honeypot submissions, accepts only secure origins, resolves an exact verified + SSL-active domain to its owning published site, derives `site_id` and `client_id` exclusively from database records, and stores the enquiry with a per-site idempotency key.
- `POST /api/website-builder/enquiries`: public, contact-rate-limited endpoint. It is separate from the AVIO marketing funnel and does not send email.
- Authenticated `GET /website-builder/sites/:siteId/enquiries` and `PATCH /website-builder/enquiries/:enquiryId/status`: portal endpoints check website ownership before returning or changing customer enquiry data.
- Website Studio includes an enquiry panel to list submissions and manage statuses.

The native ContactForm default now targets the AVIO-hosted tenant endpoint, while previously saved documents with an explicit AVIO marketing endpoint remain unchanged. Native form posts receive a plain HTML success/error response; API clients receive JSON. The service uses the exact secure Origin (or Referer only when Origin is absent), verified + SSL-active domain mapping and published-site status before storage. The portal inbox is available in Studio for authenticated site owners. No customer notification email is sent; that needs an outbox design and explicit rollout approval. The migration remains unapplied. Before production enablement, test actual browser submissions from preview and published custom domains, confirm deployment CSP/form-action behaviour, and perform a cross-tenant access review.
