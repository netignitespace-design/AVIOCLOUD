# Website Studio UX and Domain Management Architecture

**Status:** Product/engineering plan; implementation is staged.  
**Date:** 23 December 2026  
**Scope:** Website Studio experience, domain ownership, registrar integration, DNS and website publishing.

## 1. Product direction

AVIO CLOUD should make common website tasks obvious without exposing every advanced control at once. The builder remains a visual, editable system rather than a code-only template importer.

### 1.1 Website creation and editing journey

1. A client opens **Website Studio** directly from the portal.
2. The client selects one of their websites. Admins select the client first, then the client's website.
3. The website workspace opens with clear page/site context and one obvious **Edit website** action.
4. In **Pages**, the user creates a page and gives it a name.
5. An empty page opens the **Start here** panel:
   - **Complete page layouts** — insert a pre-composed, editable page such as Landing, About, Services or Contact.
   - **Sections** — add individual blocks and drag them into the page.
   - **Complete website starters** — build a connected multi-page site with shared header/footer.
   - **Blank page** — start with an empty canvas and build from scratch.
6. Every imported layout remains native AVIO content: text, images, sections, buttons and layout containers can be selected and edited. Applying a layout over existing content requires confirmation and is undoable.
7. Advanced tools (layers, responsive breakpoints, design tokens, assets, SEO, history and global site parts) remain available, but are not the first decision a new user has to make.

### 1.2 Interaction principles

- Use plain labels ("Start", "Pages", "Sections", "Site settings") instead of developer language.
- Prefer searchable, visually distinct template cards with real thumbnails and a short description.
- Keep page-level and website-level templates separate and label what each action will create.
- Show a clear selected page, website and save state at all times.
- Provide inline editing for common text and image changes; keep detailed controls in the inspector.
- Support drag-and-drop and click-to-add equally. Dragging must never be the only way to use a feature.
- Keep undo/redo, autosave status, preview and mobile/tablet breakpoints visible.
- Use contextual empty states, keyboard accessibility, visible focus, reduced-motion support and touch-friendly controls.
- Never discard dirty work silently. Confirm destructive replacement and preserve undo history.

### 1.3 Current implementation batch

The current Website Studio branch introduces:
- A full-viewport Studio shell and direct portal navigation.
- Client-scoped multi-website switching and admin client-then-website selection.
- Stale response protection for website/page/asset and enquiry loading.
- A guided **Start here** panel for empty pages.
- Complete editable single-page layouts (Landing, About, Services, Contact).
- Drag-and-drop insertion of complete section-template subtrees onto compatible canvas targets, with click-to-add retained as an accessible alternative.
- A clearer named-page creation action directly in the Start panel, without first opening Pages.
- A searchable page-layout and section-template library.
- Existing complete multi-page website starters remain available in the same starting area.

The following remain future UX work: true template preview thumbnails, page-level starter previews before applying, first-run onboarding for existing sites, and a fully responsive mobile builder interaction review. The Start panel now includes direct named-page creation and a search field that filters page layouts and section templates.

## 2. Domain product model

Domains are account-owned resources, not fields that belong exclusively to one website. One client can own multiple domains and multiple websites; one website may have one primary domain and additional aliases.

The existing `website_sites.primary_domain` field should remain as a compatibility field during rollout. The current `website_site_domains` table stores custom-domain verification and SSL lifecycle metadata (`site_id`, domain, verification token/status, SSL status and provider zone ID); it is not a registrar inventory or a DNS-zone/record manager. New domain ownership, registrar orders and DNS zone data should be added through a reviewed additive model and reconciled before removing or repurposing either existing structure.

### 2.1 Three distinct customer journeys

- **Buy a new domain:** search availability, show a final ZAR quote and renewal price, collect registrant/contact details, accept terms, take payment, register through the chosen registrar, verify registration, configure DNS, bind to a website and provision TLS.
- **Connect a domain they already own:** keep the existing registrar, verify ownership with a DNS TXT challenge, import or create DNS records, then either point A/AAAA/CNAME records or change authoritative nameservers. No registrar transfer is required.
- **Transfer a domain to AVIO:** check transfer eligibility, request the EPP/Auth code, confirm registrant email and transfer lock rules, collect any required payment, submit the transfer through the registrar adapter and track pending/complete/failed states. Transfer is not the same as importing DNS or moving website files.

The UI must explain these paths separately. "Import domain" must not imply that a registrar transfer, DNS import and website migration are the same operation.

## 3. Provider-independent architecture

### 3.1 Separate registrar, DNS hosting and website hosting

These are different provider roles and may be fulfilled by different vendors:
- **Registrar:** domain availability, purchase, renewal, transfer, registrant contact and registrar lock.
- **Authoritative DNS provider:** DNS zones, records, nameservers and DNSSEC.
- **Website hosting/publishing:** origin hosting, custom-domain verification, routing and TLS certificates.

AVIO must not assume that buying a domain automatically means AVIO controls DNS or hosts the website.

### 3.2 Adapter boundaries

Define server-only interfaces before selecting a reseller:
- `DomainRegistrarAdapter`: search, quote, register, transfer eligibility, transfer submit/status, renew, lock/unlock, registrant contacts, auth-code retrieval and registrar nameserver changes.
- `DnsProviderAdapter`: zone create/read/import, record list/create/update/delete, authoritative nameservers, DNSSEC status and provider operation status.
- `WebsiteDomainPublisher`: verify domain ownership, attach/detach domain to a website, check propagation, provision/renew TLS and report deployment state.

Provider identifiers and external resource IDs are stored as metadata, not embedded in UI logic. The selected registrar may be HostAfrica or another reseller only after API capability, reseller terms, TLD coverage, pricing, renewal policy, transfer support, webhook quality and support are reviewed.

Credentials must be stored only in server-side environment/secret management. Never store provider API keys in Supabase rows, browser bundles, logs or customer-visible responses. No provider integration is active until credentials are deliberately connected and tested.

### 3.3 Suggested data model

Create an additive, migration-reviewed model (final names to be aligned with repository conventions):
- `client_domains`: domain ID, client owner, normalized FQDN, registrar provider, registrar external ID, lifecycle status, expiry/renewal dates, auto-renew preference, registrant contact reference, verification status, created/updated timestamps.
- `domain_site_bindings`: domain ID, website site ID, role (primary/alias/redirect), canonical flag and lifecycle status. Enforce one primary domain per site and prevent one active domain being bound to unrelated clients/sites.
- `domain_dns_zones`: domain ID, DNS provider, provider zone ID, zone status, nameserver set, DNSSEC state and last sync timestamp.
- `domain_dns_records`: zone ID, type, normalized name, value/content, TTL, priority, weight/port where applicable, provider record ID, proxied/managed flags and sync state.
- `domain_operations`: idempotency key, operation type, requested actor, status, provider reference, safe error code, retry count and timestamps. Never persist credentials or raw auth codes in operation logs.
- `domain_audit_events`: actor, domain, action, redacted before/after summary and timestamp.

Use unique normalized domain constraints, tenant-scoped server authorization, foreign keys and indexes. RLS should be enabled and forced; browser roles should not write provider-sensitive tables directly. All writes go through authenticated server routes and server-side adapters.

### 3.4 DNS editor requirements

Support A, AAAA, CNAME, MX, TXT, CAA, SRV and NS records with type-specific validation. Show record name/host, value/target, TTL, priority where applicable, and whether AVIO manages the record.

- Validate hostnames, record values, TTL bounds and type-specific constraints server-side.
- Prevent invalid apex CNAMEs unless the selected DNS provider supports ALIAS/ANAME flattening.
- Warn before editing records used for mail (MX, SPF, DKIM, DMARC), verification or existing services.
- Make nameserver changes a separate, high-impact action with an explicit impact warning.
- Use safe record previews, confirmation for destructive changes, audit history and provider sync status.
- Show pending propagation as pending; never claim DNS has propagated based only on a successful API write.
- Support import from provider API or standard zone-file upload with parse preview and conflict report. Do not blindly overwrite an existing zone.
- Keep registrar nameserver settings distinct from records inside an authoritative DNS zone.

### 3.5 Ownership, security and reliability

- Verify domain ownership with a one-time random TXT token before enabling site binding or privileged DNS actions.
- Check tenant ownership on every read/write; admins must have an explicit audited admin path.
- Use server-side role checks, request validation, rate limits and idempotency for registrar/DNS operations.
- Do not expose EPP/Auth codes after initial secure entry; encrypt short-lived transfer secrets if retention is unavoidable and delete them after use.
- Protect against SSRF by never fetching arbitrary customer-supplied URLs from the server; DNS and provider operations must use validated provider APIs.
- Preserve MX/TXT records by default when importing a zone. Provide conflict previews and rollback snapshots.
- Treat provider timeouts as unknown/pending, not success. Use an operation queue with retries and reconciliation.
- Keep a complete, redacted audit trail for purchases, transfers, renewals, nameserver and DNS changes.

## 4. Customer-facing domain lifecycle

Recommended status progression:
- `draft` → `ownership_pending` → `verified`
- `registration_pending` → `registered` → `dns_pending` → `dns_active`
- `website_binding_pending` → `ssl_pending` → `active`
- Separate branches: `transfer_pending`, `renewal_due`, `expired`, `suspended`, `failed`.

The dashboard should show the next required action rather than just a raw status. Example: "Add this TXT record at your current provider to prove you own example.co.za."

## 5. Purchase and billing safeguards

- Domain search may be public, but registration must use a final server-generated price quote with currency, initial term, renewal price, VAT treatment and provider terms.
- Lock the quote to the checkout session and re-check availability immediately before registration.
- Use Paystack only after the existing payment architecture is reviewed for one-time domain purchases and idempotent fulfilment. A successful payment webhook must not cause duplicate registrations.
- Make registration, renewal and transfer operation retries idempotent.
- Clearly disclose renewal price and renewal date before purchase; auto-renew must be an explicit customer choice.
- Do not run live registrar, DNS, transfer or payment operations until provider credentials and test-mode acceptance are approved.

## 6. Delivery sequence

1. **Studio UX:** complete and release the full-screen/multi-site navigation and guided page-start experience after CI and browser checks.
2. **Builder usability:** add visual template previews, page starter previews, search/filter, contextual onboarding, simplified inspector groups and mobile interaction testing.
3. **Domain foundation:** review existing custom-domain/publishing code, select canonical data model, write migration plan and server-only provider interfaces.
4. **Connect existing domain:** ownership TXT verification, DNS import preview, nameserver/record management behind provider adapters, website binding and TLS status.
5. **Registrar integration:** compare reseller APIs and terms, then connect one provider with test credentials. Add search/quote/purchase/renewal/transfer only after test coverage.
6. **Operations:** audit log, retries/reconciliation, expiration reminders, renewal controls, domain health monitoring and support workflows.

## 7. Decisions intentionally left open

- Final registrar/reseller vendor and API product.
- Whether AVIO hosts authoritative DNS itself or uses a managed DNS provider.
- Domain reseller pricing, markup, VAT presentation and renewal margin.
- Which TLDs are offered at launch.
- Whether initial release supports registrar transfer or only connect-existing-domain.
- TLS/publishing provider and exact certificate lifecycle.

No provider credentials, DNS changes, purchases, transfers, payment operations or production schema changes are included in this architecture document.


## 8. Preliminary South African reseller assessment (23 December 2026)

Public vendor documentation was reviewed as an initial screening exercise. This is not a final contract or API acceptance.

### HOSTAFRICA Domain Reseller — preferred first candidate

- HOSTAFRICA documents a custom implementation API, separate from its WHMCS/Blesta modules. The reseller panel exposes API Docs with Information, Calls and Models tabs; the Models include Nameservers, Contacts and DNS Records.
- Its public API guide identifies operations for register, transfer, renew, DNS, nameservers, lookup and pricing.
- Authentication uses a reseller username and a time-sensitive token generated per request from the API key, account email and current UTC hour. This means the API key must remain in server-side secret storage and the token must be generated at request time; never cache or send it to the browser.
- Public reseller information states no minimum number of domains, an upfront reseller-credit wallet, and a R299 setup fee. The published ZAR table currently lists .co.za at R85 per year to register and R85 per year to renew. These prices and setup terms must be reconfirmed directly before commercial approval.
- HOSTAFRICA states that DNS zones can be edited and domains registered, transferred and renewed through its domain administration interface. API-level DNS and nameserver operations still need to be tested with the reseller account before committing to a provider adapter.
- The Domain Reseller integration panel includes an optional source-IP allowlist. Vercel Hobby functions use dynamic outbound IPs; Vercel static egress IPs are only available on Pro/Enterprise. Therefore, do not enable the HOSTAFRICA IP allowlist for a Vercel Hobby integration unless AVIO first introduces a separate fixed-egress gateway. The reseller must confirm that the per-request time-sensitive HMAC token is sufficient when the allowlist is left empty. If IP allowlisting is mandatory, HOSTAFRICA may not fit the current no-upgrade hosting constraint.

### Domains.co.za — comparison candidate

- Its reseller API is documented as REST with JWT authentication and includes domain lifecycle operations.
- Its public reseller page currently advertises .co.za at R89, no monthly fee, a minimum of 25 domains within 90 days and a minimum R250 top-up.
- Its reseller control panel offers nameserver changes and Premium DNS. The exact API coverage for DNS-zone record CRUD and event polling should be confirmed from its API reference.

### Decision

HOSTAFRICA is the leading candidate for an early AVIO reseller launch because its published offer has no domain-volume minimum and its custom API documentation explicitly references DNS records and nameservers. The R299 setup fee and prepaid reseller-credit model must be included in the margin and cash-flow calculation. Domains.co.za remains a fallback if its API, support or commercial terms prove better after a technical test.

Before implementation is bound to either provider, obtain the reseller API reference and written confirmation of:
- allowed source IP and authentication/token rotation requirements;
- TLD coverage, registration/renewal/transfer prices and any setup/wallet minimums;
- availability lookup, register, transfer, renew, lock, contact update, nameserver update and DNS record operations;
- DNS zone import/export, record CRUD, DNSSEC and API polling/webhooks;
- API rate limits, idempotency semantics, error codes, sandbox/test mode and support escalation;
- .co.za registry-specific eligibility, registrant requirements and transfer rules.

Do not use a personal domain account API key as the production reseller credential. The correct product is the dedicated Domain Reseller account and its API integration credentials.


## 9. DNS and publishing stack assessment

### 9.1 Provisional stack for the pilot

The existing AVIO stack makes this a practical starting architecture, subject to account/plan and API tests:

- **Registrar:** HOSTAFRICA Domain Reseller for registration, renewals and transfers.
- **Authoritative DNS:** Cloudflare zones for customers who choose AVIO-managed DNS.
- **Website hosting/publishing:** Cloudflare Workers Static Assets for the current per-site publishing path; Vercel hosts the AVIO portal application. The existing deployment ledger supports `cloudflare-workers` and `cloudflare-pages` providers.
- **Customer billing:** existing Paystack integration, only after domain checkout and idempotent fulfilment are separately reviewed.

This keeps the registrar, DNS provider and website host independently replaceable. A customer can also connect an existing domain without transferring the registration.

### 9.2 Cloudflare DNS capability and limits

Cloudflare's API supports zone creation and DNS record create/update/delete operations. A new zone is pending until the domain's nameservers are changed to the Cloudflare-assigned pair (or a supported partial/CNAME setup is completed). The normal full-setup nameservers are assigned by Cloudflare; customers copy those values to their registrar rather than editing the assigned pair in AVIO.

For Cloudflare Free zones created on or after 1 September 2024, the published DNS record quota is 200 records per zone. AVIO should display current usage and reject writes cleanly before a quota is exceeded. API tokens should be least-privilege and scoped to the zones/account required for the service; never use a Global API Key.

### 9.3 Cloudflare customer-site publishing capacity

The current publishing orchestrator deploys one Cloudflare Worker with Static Assets per website. Cloudflare Workers Free allows 100 Workers per account; custom domains are limited to 100 per zone. With one Worker per site, treat 100 customer websites as the initial account capacity ceiling and enforce it before creating a new Worker. Do not silently exceed the account limit or create a second Cloudflare account to evade it.

Cloudflare Pages is an alternative: Free accounts allow 100 Pages projects, 100 custom domains per project, 500 builds per month and one concurrent build. This may fit static sites but has a different build/deployment model and should be evaluated against the existing Worker publisher before changing providers.

For a larger SaaS domain footprint, Cloudflare for SaaS documents 100 included custom hostnames on Free and a maximum of 50,000, with additional hostnames priced at $0.10 each. A shared Worker that routes requests by hostname could reduce the one-Worker-per-site constraint, but it needs a tested architecture and cost review. Workers for Platforms dispatch namespaces are not available on the Free tier, so do not design around them without an explicit plan change.

Vercel Hobby's 50-custom-domain-per-project limit applies to the AVIO portal project, not the current customer-site publishing path. It is not the customer website domain ceiling while client sites publish through Cloudflare Workers.

### 9.4 Recommended connection flow

1. Create/verify the domain record in AVIO and verify ownership with a TXT challenge.
2. If AVIO-managed DNS is selected, create the Cloudflare zone and import/scan the current DNS records.
3. Show a record-by-record import preview. Preserve MX, SPF, DKIM, DMARC, CAA and existing verification records; flag conflicts instead of overwriting them.
4. Display Cloudflare's assigned nameservers and either update them through the registrar adapter (if the domain is held at HOSTAFRICA) or guide the customer to update them at their existing registrar.
5. Wait for authoritative NS and DNS verification. Do not report active merely because the API accepted the change.
6. Attach the verified hostname to the correct per-site Cloudflare Worker Custom Domain (or the selected Pages project). Verify the provider returned the expected hostname/zone binding and certificate state.
7. Mark the domain active only after ownership, DNS routing and TLS checks all pass.

If the customer keeps DNS with their current provider, AVIO can only support the exact external-DNS records returned by a tested Cloudflare custom-hostname/SaaS mode. Otherwise, explain that AVIO-managed DNS requires moving authoritative nameservers to Cloudflare. In either case, never show editable DNS controls unless AVIO controls the authoritative zone.
