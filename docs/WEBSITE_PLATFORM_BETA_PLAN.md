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

**Website runtime — separate Vercel project**
- A dedicated multi-tenant rendering application, separate from the AVIO CLOUD portal project.
- One shared codebase serves many builder websites using the request hostname to resolve the published website and tenant.
- Start with a Next.js runtime so Puck's React renderer, server rendering, metadata and dynamic routing can be handled cleanly.
- Use a wildcard AVIO preview domain for draft previews after the hosting plan and domain setup are approved.
- Add customer custom domains to the runtime through Vercel's domain APIs, verify DNS, and wait for Vercel's domain/SSL status before marking the website live.
- Do not deploy customer content as a new Vercel build for every Puck edit.

### 3.2 Two publishing modes

**Mode A — AVIO Website Builder (Puck / shared runtime)**
- One shared runtime deployment serves all builder websites.
- Puck page data is structured JSON stored in Supabase, not source code committed to a per-client GitHub repository.
- Each save creates a draft revision; publish creates an immutable published revision and switches the runtime to it.
- GitHub versions the builder/runtime source, shared components, templates and release code.
- Supabase stores tenant page content, settings, assets metadata, revisions, domain mappings and publish state.
- Use server-side rendering and tenant isolation. Never trust a client-supplied tenant ID when the hostname can be resolved server-side.

**Mode B — Custom-coded AVIO Websites**
- A client project can have a dedicated GitHub repository and Vercel project.
- Git branches and pull requests provide code review and preview deployments.
- Production deployments are explicit release actions; client portal shows deployment status and published URL.
- This mode is for bespoke React/Next/Astro/static websites that need code-level freedom or isolation.
- Do not force every Puck website into a dedicated repository or Vercel project.

This hybrid approach gives AVIO a low-cost path for repeatable builder sites while retaining the existing GitHub-to-Vercel workflow for custom builds.

## 4. Domain registration and management flow

1. Client enters a domain in the AVIO portal.
2. Backend validates and normalises the domain, then asks the HostAfrica domain reseller API for availability and current wholesale pricing.
3. AVIO computes and displays its retail registration price, renewal price, term and any required add-ons before checkout.
4. Client confirms registrant details and accepts registration/renewal terms. The client is the registrant/beneficial owner; AVIO is the reseller/technical manager.
5. Existing AVIO invoice and Paystack InlineJS flow creates and settles the order. EFT remains pending until an authorised admin records and verifies it.
6. Only after authoritative settlement does a server worker submit the HostAfrica registration request.
7. The worker stores the registrar order/domain references, result, nameservers and renewal date; uncertain outcomes are reconciled with HostAfrica before retrying.
8. The client sees the domain only as active after registrar confirmation.
9. DNS connection to Vercel is a separate operation: add the domain to the correct Vercel runtime/project, present required DNS records, verify domain ownership, and confirm SSL issuance.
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

All exposed tables require RLS with client ownership predicates and admin policy boundaries. Provider credentials remain server-only in Vercel environment variables. Do not put registrar or Vercel tokens in Supabase rows or browser code.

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

## 8. Vercel plan and commercial gate

Vercel's Hobby plan is restricted to personal/non-commercial use. Commercial client hosting requires a Pro or Enterprise plan. The current Vercel project is on Hobby per the project baseline. The platform can be developed as source and a local beta prototype, but commercial client sites must not be launched on Hobby. The owner has previously deferred plan upgrades until launch; no upgrade is authorised by this task.

Before commercial beta:
- Confirm Pro/Enterprise eligibility and the actual billing owner.
- Review current Vercel for Platforms product requirements and pricing.
- Create a separate runtime project, domain strategy and usage alerts.
- Establish per-client cost allocation and margins.
- Test domain verification and SSL issuance end-to-end.

## 9. Delivery phases

1. **Foundation and UX beta:** client portal entry, domain storefront concept, Studio prototype, architecture and admin workflow specification.
2. **Puck integration:** install Puck, AVIO component config, template system, page JSON storage, draft autosave and immutable revisions.
3. **Website runtime:** separate multi-tenant runtime, tenant/hostname resolution, SSR, preview domains, published revision lookup and cache invalidation.
4. **Domain integration:** HostAfrica API adapter, price/availability, order state machine, invoice/Paystack integration, registrar reconciliation and renewal jobs.
5. **Vercel domain integration:** custom-domain creation, DNS instructions/verification, SSL status and production mapping.
6. **Custom-code deployments:** GitHub repo/project provisioning, PR previews, manual production release and client-visible status.
7. **Commercial launch:** Vercel plan and cost model approval, legal/domain terms, monitoring, support and controlled client onboarding.

## 10. Security, reliability and release gates

- All registrar and Vercel actions execute server-side.
- Use idempotency keys and explicit operation states for registration/renewal/transfer.
- Verify invoice settlement server-side before domain registration.
- Reconcile provider outcomes after timeouts; never blindly retry an uncertain registrar order.
- Enforce RLS and cross-client negative tests for every new record.
- Resolve hostname to a single verified tenant/domain mapping; reject unverified or conflicting mappings.
- Sanitize Puck JSON against the approved component schema. Do not permit arbitrary scripts, HTML injection, server component references or untrusted code execution.
- Maintain draft and published revisions separately; support rollback to a prior published revision.
- Publish only after the domain is verified and the target revision passes validation.
- Record domain, DNS, publish, deployment and billing events in an auditable history.
- Keep all Vercel auto-deploy controls unchanged. No production deployment or database migration is included in the beta foundation.

## 11. Acceptance criteria for this foundation

- Client can open the beta website-platform workspace from the existing My Website page.
- Domains, hosting and websites are presented as separate but connected services.
- Domain lookup explicitly states that no live availability request is made.
- Website Studio demonstrates adding/selecting/editing content blocks and desktop/mobile preview.
- Publish is disabled and the interface clearly states that edits are temporary and not persisted.
- Existing client website/service views and portal navigation continue to work.
- No production data, schema, credentials, provider settings, payments, customer communications or deployments are changed.
