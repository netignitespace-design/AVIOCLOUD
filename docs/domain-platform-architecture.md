# AVIO CLOUD — Domain, DNS and registrar platform architecture

**Status:** Cloudflare DNS onboarding and reviewed record-import workflows are implemented in source and remain disabled until server-side provider configuration is present. HOSTAFRICA registrar transactions remain pending provider API documentation and credentials.
**Owner:** AVIO CLOUD engineering
**Last updated:** 23 December 2026

## Product outcome

A client should be able to manage the domain lifecycle from AVIO CLOUD without needing to visit a registrar control panel for ordinary operations:

1. Search availability and pricing, register a new domain, and renew it.
2. Import an existing domain without transferring its registration.
3. Transfer a domain registration to AVIO CLOUD's reseller account when the customer explicitly requests it.
4. Connect a domain to one of the customer's websites.
5. Edit DNS records and nameservers when the active DNS provider supports those operations.
6. See verification, transfer, renewal, DNS propagation and SSL status with clear next actions.

The interface must distinguish **registrar**, **DNS host**, and **website host**. They are separate services and may be different providers.

## Provider research and integration candidate

HOSTAFRICA's current Domain Reseller programme advertises a custom API as well as WHMCS and Blesta modules. Its reseller documentation describes domain registration, transfers, renewals, domain administration, DNS-zone management, nameservers and DNS record models. The custom API guide documents a reseller-specific endpoint and a time-sensitive request token derived from the reseller API key, account email and current UTC hour.

References reviewed 24 December 2026:
- HOSTAFRICA Domain Reseller: https://hostafrica.co.za/reseller-program/domain-reseller/
- HOSTAFRICA custom Domain Reseller API setup: https://help.hostafrica.com/article/hostafrica-domain-reseller
- HOSTAFRICA reseller package overview: https://hostafrica.co.za/blog/reseller/getting-started-domain-reseller-package/

**Decision:** Treat HOSTAFRICA Domain Reseller as the first integration candidate, not a hard-coded dependency. Confirm the actual reseller product, API access, supported TLDs, DNS endpoints, rate limits, IP allowlisting, pricing, credit requirements and support terms before enabling production transactions. The separate HOSTAFRICA VPS public API is not the same integration as its Domain Reseller API.

## Domain lifecycle and UX

### A. Buy a domain
- Search a normalized domain name and supported TLDs.
- Display availability, registration price, renewal price, transfer price, term, taxes and any paid add-ons separately.
- Recheck availability and price immediately before checkout.
- Require registrant contact details and the required TLD-specific declarations.
- Create an idempotent order and reserve the requested domain operation.
- Confirm provider completion before marking the domain active.
- Never report a domain as registered from an order-accepted or payment-success response alone.

### B. Import / connect an existing domain
- "Import" means adding a domain the customer already owns to AVIO's control panel. It does **not** transfer the registration.
- Verify control using a unique TXT challenge (or a supported alternative). Do not rely on a user-entered domain name alone.
- Let the customer connect the verified domain to one website.
- Show the exact DNS records and nameserver choices needed for the chosen hosting configuration.
- Preserve the existing registrar and DNS provider unless the customer separately requests a change.
- Offer an optional transfer-in flow as a separate action.

### C. Transfer a domain to AVIO
- Explain transfer eligibility, lock status, authorization/EPP code, registrant email approval, expiry timing and any registry-specific restrictions.
- Capture explicit customer authorization before submitting a transfer.
- Keep existing authoritative nameservers and DNS records intact through the transfer wherever supported.
- Poll or process provider events until the registry confirms completion.
- Do not promise immediate completion; display provider/registry state and expected next action.

### D. DNS and nameserver management
- DNS record editing is available only when AVIO has control of the authoritative DNS zone through a supported provider.
- If the domain remains on an external DNS host, AVIO can display connection instructions and verification status, but must not present non-functional edit controls.
- Support common record types first: A, AAAA, CNAME, MX, TXT, CAA, SRV and NS, subject to provider capabilities.
- Validate owner/name, type, target/value, TTL, priority and record-specific constraints server-side.
- Protect apex records, CNAME exclusivity, MX priorities, SPF/DKIM/DMARC TXT records, verification records and provider-managed records.
- Require confirmation for nameserver changes and show their impact on website, email and other DNS services.
- Provide an audit trail, previous-value view and safe rollback where the provider supports it.

## Architecture boundaries

### Provider-neutral application services
- `DomainCatalogService`: availability, TLD rules, pricing and quote expiry.
- `DomainOrderService`: idempotent registration, renewal and transfer orders.
- `DomainInventoryService`: client-owned domain records, ownership verification and site attachment.
- `DnsZoneService`: zones, records, nameservers, validation and change history.
- `DomainLifecycleWorker`: asynchronous polling, retries, provider events and reconciliation.
- `DomainAuditService`: actor, customer, domain, action, before/after state, provider reference and outcome.

### Provider adapter contract
Define a provider interface before implementing a vendor:
- `checkAvailability`
- `getQuote`
- `registerDomain`
- `getDomain`
- `renewDomain`
- `startTransfer`
- `getTransferStatus`
- `getNameservers` / `updateNameservers`
- `getDnsZone` / `listDnsRecords` / `createDnsRecord` / `updateDnsRecord` / `deleteDnsRecord`
- `verifyDomainControl` where supported

Every adapter must declare its capabilities per TLD and operation. The UI must be capability-driven; do not assume all registrars support the same records, transfers or nameserver operations.

### Suggested data model (future migration; not applied)
- `domain_provider_accounts`: provider identifier, status and non-secret account metadata. Never store API keys or reseller passwords here.
- `client_domains`: normalized FQDN, client owner, registrar, registration/expiry state, registrant profile reference, transfer lock/status and verification state.
- `domain_site_bindings`: domain-to-site relationship, primary/redirect role and validation state.
- `dns_zones`: provider zone identity, authoritative state, DNSSEC state and sync cursor.
- `dns_records`: normalized record data, provider record ID, TTL, priority, proxy state and sync version.
- `dns_change_events`: immutable actor/action/before/after/provider-result audit log.
- `domain_orders`: quote snapshot, operation, idempotency key, customer approval, payment reference, provider reference and lifecycle status.
- `domain_transfer_jobs`: transfer state, required action, provider/registry response and retry schedule.
- `domain_verification_challenges`: challenge hash, expiry, attempt count and verified timestamp.

The existing `website_site_domains` table contains `site_id`, `domain`, `verification_token`, `verification_status`, `ssl_status`, `provider_zone_id`, `verified_at` and timestamps. It is custom-domain verification/SSL metadata, not a registrar inventory or DNS zone/record model. `website_sites.primary_domain` remains a compatibility field. Both `website_site_domains`, `website_sites` and `website_deployments` currently have RLS enabled and forced with no direct client policies (default deny); keep provider-sensitive access server-side. Treat the existing `verification_token` as sensitive and never return it in general client responses. New ownership challenges should store a hash of a high-entropy token with expiry/attempt limits. Extend or replace existing structures only through a reviewed, reversible migration after schema design and data reconciliation.

### Credential and API security
- Store provider secrets only in Vercel server-side environment variables or an approved secret manager; never in Supabase tables, browser bundles, logs, error messages or client-visible API responses.
- Use least-privilege reseller credentials, source-IP allowlisting where available, rotation and revocation procedures.
- Generate time-sensitive provider request authentication at request time; never cache a derived hourly token.
- Enforce authenticated client ownership and admin role checks on every domain, zone, record and order endpoint.
- Rate-limit availability checks and mutations; validate all input on the server.
- Use idempotency keys for purchases, renewals, transfers and DNS mutations.
- Treat provider webhooks as untrusted until signature/authenticity is verified; reconcile final state against provider APIs.
- Audit every nameserver and DNS mutation. Require step-up confirmation for high-impact changes.

## DNS safety and customer experience

- Before changing nameservers, inspect and export the existing zone when possible.
- Warn customers to copy MX, SPF, DKIM, DMARC, verification and service records before switching DNS providers.
- Offer a preflight checklist and compare the proposed zone against the current records.
- Never silently change nameservers as a side effect of buying a domain or connecting a website.
- Use conservative TTL defaults and explain propagation; do not claim that DNS updates are instant.
- Provide a domain health panel: registration, renewal date, registrar, DNS provider, nameserver delegation, website target, verification, SSL and outstanding actions.
- Provide renewal reminders and customer-controlled auto-renew only after payment authorization and provider support are proven.

## Delivery phases

1. **Foundation:** provider adapter types, domain inventory model, ownership verification, audit contract, lifecycle state machines and threat model.
2. **Read-only UI:** domain list, import/connect workflow, current registrar/DNS/expiry details, verification status and DNS diagnostics. No registrar credentials required.
3. **DNS management:** provider adapter and zone/record UI; mutations disabled until provider capability and authoritative-zone ownership are confirmed.
4. **Registrar commerce:** availability, quotes, checkout, registration, renewals, transfers, provider event reconciliation and customer notifications.
5. **Operations:** renewal automation, failed-payment handling, registrar outage recovery, support tooling, audit review and disaster-recovery exercises.

## Release gates

- Automated tests for cross-client IDOR, IDNA normalization, DNS record validation, duplicate/idempotent orders, retry safety and stale provider events.
- Sandbox tests for each supported TLD and each advertised API capability.
- End-to-end tests for register, import, transfer, DNS changes, nameserver changes, renewal and rollback.
- Explicit no-downtime migration plan for any existing customer DNS zone.
- No live customer registration, transfer, renewal, nameserver or DNS operation until provider credentials are connected, sandbox evidence passes, customer-facing terms/pricing are reviewed and the production release is explicitly approved.

## Current hosting-plan constraints (reviewed 23 December 2026)

The current project constraint is Vercel Hobby and Cloudflare Free; do not propose an upgrade as an implementation prerequisite. Customer websites currently publish through Cloudflare Workers Static Assets, while Vercel hosts the AVIO portal application.

- The current AVIO publisher creates one Cloudflare Worker per customer website. Cloudflare Workers Free allows **100 Workers per account** and **100 custom domains per zone**. With one Worker per site, treat 100 customer websites as the initial account capacity ceiling and enforce it before provisioning. Source: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Pages is an alternative static publishing target: Free allows **100 projects per account**, **100 custom domains per project**, **500 builds per month**, and **one concurrent build**. This is not an unlimited free hosting tier. Source: https://developers.cloudflare.com/pages/platform/limits/
- Cloudflare for SaaS offers **100 included custom hostnames** on Free, with a maximum of **50,000** and **$0.10 per additional hostname**. A shared Worker routing by request hostname may scale domain attachment without one Worker per customer, but requires a proof-of-concept, usage-cost review and security design. Workers for Platforms dispatch namespaces are not available on the Free tier. Sources: https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/ and https://developers.cloudflare.com/use-cases/saas/
- Vercel documents a limit of **50 custom domains per project** on Hobby. This applies to the AVIO portal project, not customer domains while the current customer-site publisher remains on Cloudflare Workers. Source: https://vercel.com/docs/plans/hobby
- Vercel static outbound IPs are a Pro/Enterprise feature. Without static IPs, Vercel does not publish a fixed egress range for allowlisting. HOSTAFRICA's reseller API guide describes optional source-IP allowlisting; before using it from Vercel Hobby, confirm that leaving the allowlist disabled is acceptable. If mandatory, use a separately operated fixed-egress service only if it fits the no-upgrade budget and is approved. Do not weaken provider authentication. Sources: https://vercel.com/docs/networking/static-ips and https://help.hostafrica.com/article/hostafrica-domain-reseller
- Cloudflare Free zones created on or after 1 September 2024 have a default **200 DNS-record per-zone quota**. Read usage from the API and enforce the provider quota before writes. Source: https://developers.cloudflare.com/dns/manage-dns-records/
- Cloudflare's bulk zone onboarding guidance limits creation to **25 domains per 10 minutes**. If more than 50 domains are pending nameserver activation and pending outnumber active zones, further additions are blocked until activation catches up. Queue bulk imports, throttle zone creation and show a pending-nameserver state instead of retrying aggressively. Source: https://developers.cloudflare.com/fundamentals/manage-domains/add-multiple-sites-automation/
- Cloudflare full/primary DNS setup requires the domain to use the assigned Cloudflare nameservers. The nameserver change is at the registrar; it is not an editable DNS record and must be shown as a separate high-impact step. Source: https://developers.cloudflare.com/dns/zone-setups/full-setup/

These limits affect capacity planning, domain connection UX and the registrar/DNS adapter design. Recheck current provider documentation before release because vendor plans and quotas can change.


**Reseller funding and payment implication:** HOSTAFRICA states that reseller purchases are charged from a pre-funded reseller account balance, and the reseller sets its own retail prices. This means customer Paystack payment and registrar registration are two separate financial operations. Before enabling purchases, AVIO needs a reseller-credit ledger and low-balance control, an idempotent order saga, and a defined refund/reconciliation path if customer payment succeeds but the registrar rejects or cannot complete the registration. Never treat a successful Paystack payment as proof that the domain was registered. Source: https://hostafrica.co.za/reseller-program/domain-reseller/.


### Worker custom-domain binding and DNS safeguards

- Use Cloudflare Workers **Custom Domains** for hostnames whose active DNS zone is on Cloudflare. The domain must have an active Cloudflare zone and an existing Worker; Cloudflare creates the required DNS record and provisions the TLS certificate automatically. Do not pre-create a competing CNAME for the same hostname.
- A hostname with an existing CNAME cannot be attached as a Worker Custom Domain until the conflict is resolved. Show the conflicting record and require the client to review it; never delete it automatically.
- Reassigning a hostname already attached to another Worker requires Cloudflare's `override_existing_origin: true`. Do not set this by default. Require an explicit, audited admin action after verifying the existing binding and intended site.
- Cloudflare issues a certificate for the exact hostname, which may appear in public Certificate Transparency logs. Explain this before activation.
- For DNS records, use the Cloudflare DNS Records API for list/create/update/delete. Enforce record-type conflicts (A/AAAA cannot coexist with CNAME at the same name; NS cannot coexist with other types), normalize internationalized names to Punycode, and show a before/after confirmation for destructive edits.
- Source: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/ and https://developers.cloudflare.com/api/dns/records/methods/create/.


**HOSTAFRICA request authentication contract:** send the reseller account email in the `username` header and a fresh `token` header calculated as Base64(HMAC-SHA256(apiKey, `email:UTC-hour`)), where the UTC hour uses the provider's documented `yy-mm-dd HH` format. Generate it for every request; never persist the raw API key in the database or cache the derived token. Source: https://help.hostafrica.com/article/hostafrica-domain-reseller.



## Implemented Cloudflare DNS onboarding slice — 24 December 2026

The current source implementation adds the following behind explicit feature flags:

1. A client/admin requests to connect an existing domain to a selected website.
2. The server checks that the selected website belongs to the authenticated client (or is accessible to an authenticated admin).
3. AVIO creates a high-entropy TXT ownership challenge and stores it against the pending domain record.
4. The owner adds the TXT record at the current DNS host. AVIO checks the public TXT answer before creating or attaching a Cloudflare zone.
5. AVIO starts Cloudflare's DNS discovery scan. The owner reviews discovered records and explicitly selects which records to import.
6. AVIO shows the assigned Cloudflare nameservers. The owner changes nameservers manually at the current registrar only after confirming website and email records.

Server configuration is server-only: CLOUDFLARE_DNS_MANAGEMENT_ENABLED, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. The token is never returned to the browser. Grant only the Cloudflare permissions needed for zone read/create and DNS record read/write (Zone:Read, Zone:Edit, DNS:Read and DNS:Edit, plus Account:Read for zone creation); do not use a global API key. No Cloudflare zone is created until the TXT ownership challenge passes. No registrar nameserver change is automated.

The domain workspace supports server-side list/create/update/delete for A, AAAA, CNAME, MX and TXT records. Other scanned records can be reviewed/imported, but are read-only in the current editor until record-specific validation and forms are implemented. Every DNS API request checks the domain-to-website relationship and the Cloudflare zone identity before provider access.

**Not yet implemented:** HOSTAFRICA availability search, quote/pricing, registration, registrar transfer, renewal, registrant-contact management, domain event reconciliation and payment idempotency. These operations must stay disabled until the actual Domain Reseller API Calls/Models documentation and reseller account credentials are available. Do not confuse the separate HOSTAFRICA VPS API with the Domain Reseller API.


### HOSTAFRICA reseller credentials and API contract gate

The custom reseller API guide identifies the API base URL as `https://my.hostafrica.com/modules/addons/DomainsReseller/api/index.php`. Each request uses a `username` header containing the reseller login email and a time-sensitive `token` header. The documented token is Base64 of the hexadecimal HMAC-SHA256 output using the API key as the HMAC key and `<email>:<UTC yy-mm-dd HH>` as the message. Generate it for every request; never cache it. The reseller API key is found in the Domain Reseller area under Integrations.

The API guide puts the exact Calls and Models reference inside the authenticated reseller panel. Those call names and payload models are not public in the help article. Do not guess the register, transfer, availability, pricing, renew, nameserver or DNS action paths. Obtain the actual Calls and Models export from the reseller panel before implementing the transaction adapter.

The reseller account also uses prepaid credit. Registration and renewals must be checked against reseller balance and current TLD pricing before the customer is charged. API credentials must be added only as Vercel server-side environment variables:
- HOSTAFRICA_DOMAIN_RESELLER_ENABLED
- HOSTAFRICA_DOMAIN_RESELLER_API_URL
- HOSTAFRICA_DOMAIN_RESELLER_USERNAME
- HOSTAFRICA_DOMAIN_RESELLER_API_KEY

Never paste the API key into source code, browser storage, client-visible settings or chat. If the reseller API requires source-IP allowlisting, confirm whether Vercel Hobby's egress can satisfy the requirement before enabling it.
