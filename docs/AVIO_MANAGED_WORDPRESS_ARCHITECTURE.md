# AVIO CLOUD Managed WordPress — Architecture & Delivery Plan

**Status:** Architecture proposal and implementation plan  
**Owner:** AVIO CLOUD  
**Baseline:** `5199dc712b5a347705ef4f0f7dbe2730ab495e79`  
**Scope:** Add managed WordPress as a second website engine alongside AVIO Website Studio.

## 1. Product decision

AVIO CLOUD will be a multi-engine website management platform. A customer can own multiple websites and choose an engine for each:

- **AVIO Studio:** the existing native document/editor and static publishing pipeline.
- **WordPress:** a separately hosted dynamic PHP application with its own WordPress database and persistent media storage.

Both engines remain under the same AVIO customer portal, website inventory, domain-management experience, support and billing. Do not merge the WordPress runtime into the AVIO Studio renderer or treat the Vercel control-plane project as customer website hosting.

## 2. Current verified baseline

- The production control plane is the existing React/TypeScript/Vite + Express application on Vercel.
- Supabase project `pplamrgldcnslslmhdoo` is healthy and remains AVIO's control-plane database.
- The current production website model includes `website_sites`, `website_pages`, `website_page_revisions`, `website_assets`, `website_releases`, `website_deployments` and `website_site_domains`.
- `website_sites` currently contains native-builder data such as `manifest` and `manifest_revision`; the native publishing workflow is provider-specific and should remain unchanged.
- The connected Cloudflare account has the active `aviocloud.space`, `accountingbuddy.co.za` and `morrismsomi.co.za` zones.
- The Cloudflare account has no current Containers entitlement on its Free Website setup. The Containers API reports that Workers Paid is required.
- Cloudflare Containers disk is ephemeral by default; sleeping instances restart from the image. Snapshots are immutable and R2/FUSE persistence is not a suitable default WordPress database/uploads design.
- The connected Cloudflare for SaaS custom-hostname quota endpoint reports that no quota is allocated to the AVIO zone. Do not assume SaaS custom-hostname onboarding is enabled.
- No WordPress runtime, WordPress database, customer WordPress installation, hosting server or new Cloudflare resource has been provisioned for this programme.

## 3. Hosting architecture

### 3.1 Control plane and runtime separation

**AVIO control plane**
- Vercel: existing portal, admin interface and server APIs.
- Supabase: customer/site ownership, provider resource references, operation history, plan metadata and status.
- GitHub: private version-controlled repository for AVIO-managed custom themes, MU plugins, deployment configuration and release artifacts.
- Cloudflare: DNS where AVIO manages the zone, edge proxy/CDN, TLS edge termination, WAF and cache rules where applicable.

**WordPress runtime**
- A conventional Linux VPS or managed PHP hosting service that supports PHP-FPM, Nginx/Apache, MariaDB/MySQL and persistent block storage.
- Persistent WordPress application files and uploads; never store WordPress production content only in a container's ephemeral filesystem.
- A database service with a separate database and least-privilege database user for each WordPress site.
- A reverse proxy and per-site PHP runtime with resource limits and explicit hostname routing.
- Off-host backups for database and files, with tested restore procedures.

Supabase Postgres is not the WordPress database. WordPress core requires a supported MySQL/MariaDB database. Supabase remains the AVIO metadata/control-plane store.

### 3.2 Initial provider candidate

**Preferred pilot stack to validate first: HostAfrica Linux VPS + CloudPanel Community Edition + WP-CLI.**

Reasons:
- Existing AVIO operational familiarity with HostAfrica's domain services.
- HostAfrica lists South African VPS locations and its C4 plan at 2 vCPU, 4 GB RAM and 100 GB NVMe for R430/month recurring (the current first-month promotion shows R215 until 31 December 2026; verify checkout price and VAT before ordering).
- HostAfrica's public API supports VPS catalogue/order, encrypted root-password retrieval, service details, firewall rules, monitoring, snapshots and scheduled backups.
- CloudPanel Community Edition is free and supports Ubuntu 24.04, PHP, MySQL/MariaDB, per-site users, WordPress and CLI site/database/certificate management. WP-CLI can complete the WordPress install after CloudPanel creates the site and database.
- This avoids introducing a paid control-panel licence or a Vercel/Supabase plan upgrade for the first pilot.

Important limits:
- API access requires a HostAfrica account and bearer token. The token has the same privileges as the account owner; it must be treated as a high-privilege secret.
- Ordering VPS services through the API requires a verified payment method configured for automated payments.
- The public API's DirectAdmin hosting operations expose WordPress inspection/configuration and database/site management functions, but the documented list does not establish a one-call WordPress installation endpoint. The first managed WordPress pilot should therefore use a controlled VPS bootstrap process rather than assume an undocumented installer.
- No VPS order, payment method, token, DNS update or paid add-on is authorised by this document.

Alternatives for comparison:
- Virtarix Johannesburg VPS with an HTTP/JSON VPS management API.
- Hetzner Cloud for price/performance, with its current locations outside South Africa.
- A managed WordPress provider if it offers a documented provisioning/management API and acceptable per-site economics.

Final provider selection requires a cost, region, API, support, backup, SLA and resource-capacity review. HostAfrica's documented create-order flow also requires automated payment setup; its encrypted root-password retrieval and subsequent server bootstrap need a secure, resumable runner. Keep the provider behind an adapter so AVIO is not locked to HostAfrica.

### 3.3 WordPress tenant isolation

Pilot architecture:
- One isolated WordPress runtime/container per site.
- One persistent file volume per site.
- One database per site and a dedicated database user with access only to that database.
- Per-site PHP memory, CPU, process and storage limits.
- No customer SSH or host-level access.
- No shared writable WordPress code directory.
- Separate staging and production environments only when their extra resource cost is justified.

A shared VPS is a cost-efficient pilot, not equivalent to a dedicated VM per customer. Container/process isolation, filesystem permissions, network policies and database grants must be tested. If the risk profile or customer workload requires stronger isolation, move that customer to a dedicated VPS.

## 4. Cloudflare and domain strategy

### Initial launch
- Keep Cloudflare as the DNS/edge layer, not the PHP or MySQL runtime.
- Give each WordPress runtime a stable origin hostname.
- For domains whose DNS is not managed by AVIO, initially support a documented A-record connection to the origin IP and issue origin TLS using ACME/Let's Encrypt.
- Where a customer's domain is already proxied through Cloudflare, support a tested proxied-origin configuration with strict TLS and correct Host header routing.
- Do not change nameservers or existing DNS records without explicit per-domain approval.
- Do not make Cloudflare for SaaS custom hostnames a launch dependency until the feature is enabled and quota/cost is confirmed.

### Later scale
- Request/enable Cloudflare for SaaS custom hostnames if its onboarding, validation, quota and pricing suit AVIO's customer count.
- Its published non-Enterprise plan documentation describes 100 included hostnames and $0.10/month for each additional hostname, but the current AVIO zone has no allocated quota. Recheck the actual account before relying on this.
- Support customer apex domains and third-party DNS carefully; document any CNAME, ALIAS/ANAME, A-record or nameserver requirements per provider.

## 5. GitHub's role

GitHub is the version-control and deployment source for AVIO-maintained code, not the live WordPress content database.

Store:
- AVIO custom theme and child-theme source.
- MU plugins and AVIO-specific integrations.
- Deployment manifests and environment-independent configuration.
- Reviewed release history and rollback metadata.

Do not commit:
- WordPress database dumps containing customer content or personal data.
- Uploads/media libraries.
- wp-config.php, database credentials, salts, API tokens or other secrets.
- Customer-generated content as the only durable copy.

Backups of database and uploads belong in private off-site object storage with retention and restore verification. R2 is a candidate after its account configuration, access policy and cost are reviewed.

## 6. AVIO data model and API design

Keep existing native Studio records and APIs compatible. Add an explicit website engine discriminator (defaulting existing records to `avio`) and separate hosting/runtime records.

Proposed additive model:
- `website_sites.platform`: `avio` or `wordpress`; existing sites default to `avio`.
- `website_hosting_instances`: site ID, provider, region, resource reference, runtime type, origin hostname, status, plan code, health-check timestamps and lifecycle metadata. No provider passwords or API tokens.
- `website_hosting_operations`: append-only provision, suspend, resume, update, backup, restore and delete operation records with idempotency key, state, timestamps and sanitized diagnostics.
- Optional WordPress-specific metadata only where it cannot be represented safely in the generic hosting record.

Security requirements:
- RLS enabled on every exposed table; server-only provider references and operations are accessed through authenticated AVIO APIs.
- Every operation checks site ownership and admin privilege on the server.
- Provider credentials remain in server-side secret storage, never Supabase rows or browser bundles.
- Do not expose WordPress administrator passwords. Prefer short-lived, signed, one-time admin login handoff after the WordPress integration is hardened.
- Audit destructive operations and require explicit confirmation for delete, restore-overwrite, domain cutover and plan changes.
- Preserve multi-site-per-client support.

No production schema changes are part of this architecture document. Any migration requires its own reviewed migration, read-only preflight, owner approval and post-change verification. The existing legacy migration-ledger reconciliation restriction remains in force.

## 7. Provisioning and operations lifecycle

Target state machine:

`requested → validating → queued → provisioning_host → configuring_runtime → creating_database → installing_wordpress → hardening → attaching_domain → verifying → ready`

Failure handling:
- Every stage is idempotent and resumable.
- Keep a per-site operation lock.
- Record provider request IDs and sanitized error codes.
- Do not mark a site Ready until WordPress health, database connectivity, HTTPS, hostname routing and admin access have been verified.
- A failed first install is cleaned up only when the created resources are positively correlated to the AVIO operation.
- Restore is a separate operation with an explicit target backup and confirmation.

Vercel Hobby functions are not a durable long-running worker. Provisioning must be asynchronous and recoverable, using a durable operation ledger and a worker/runner that can resume after process interruption. Do not introduce a paid Cloudflare Workers plan solely to run the queue.

## 8. Delivery phases

### Phase 0 — architecture and provider readiness
- [x] Audit connected Cloudflare, Supabase, Vercel and GitHub accounts read-only.
- [x] Confirm current website tables and native publishing architecture.
- [x] Verify Cloudflare Containers entitlement and disk lifecycle.
- [x] Verify Cloudflare for SaaS quota is not currently allocated.
- [x] Confirm Cloudflare R2 is not enabled on the current account; dashboard activation is required before backup-bucket provisioning.
- [x] Research local VPS provider API options and HostAfrica's published recurring plan prices.
- [x] Validate CloudPanel Community Edition support for Ubuntu 24.04, site-level users, WordPress and CLI management.
- [x] Confirm HostAfrica publishes VPS ordering, encrypted root-credential retrieval, firewall, monitoring, snapshot and scheduled-backup API operations.
- [ ] Confirm HostAfrica account/API access, product catalogue, region, pricing and automated-payment prerequisites.
- [ ] Select the first pilot server size and monthly operating budget.

### Phase 1 — engine-aware website foundation
- [x] Add `website_sites.platform` with an `avio` default, preserving all existing websites.
- [x] Add server-side provider-neutral hosting contracts, lifecycle states, terminal-state protections and idempotency-key validation.
- [x] Add an additive migration for hosting-instance and hosting-operation ledgers. It is committed in PR #165 but has **not** been applied to production.
- [x] Add the engine badge to the customer website inventory; existing sites continue to display AVIO Studio by default.
- [x] Add a dedicated hosting-contract test and include it in the standard build command.
- [ ] Add server-side authorization, operation APIs, audit logging and a durable provisioning runner.
- [ ] Add a WordPress option in the create-website flow, hidden/disabled until provisioning is ready.
- No production migration or customer-facing WordPress activation yet.

### Phase 2 — isolated WordPress pilot
- Build and harden the server bootstrap image.
- Install Ubuntu 24.04, CloudPanel, Nginx, PHP-FPM and MariaDB; restrict CloudPanel/SSH administration.
- Install a small AVIO host agent for allowlisted, resumable CloudPanel/WP-CLI operations.
- Provision one AVIO-owned test WordPress site on a non-customer hostname.
- Verify upgrades, resource limits, origin TLS, file persistence, database isolation, logs and recovery.
- Do not use customer data or existing production domains for the pilot.

### Phase 3 — Cloudflare integration
- Automate DNS only for AVIO-controlled test zones after approval.
- Implement origin/edge TLS validation, proxy configuration, cache exclusions for wp-admin, login, cart and authenticated paths.
- Test WAF/rate limiting without breaking WordPress APIs or legitimate admin sessions.
- Add custom-hostname SaaS only after account entitlement and quota are confirmed.

### Phase 4 — AVIO customer management
- Add WordPress website cards, runtime status, admin handoff, PHP/WordPress versions, storage/traffic usage and maintenance notices.
- Add controlled plugin/theme update workflows, staging and restore.
- Keep customer-visible controls aligned with actual provider state.

### Phase 5 — backups, monitoring and launch
- Automated database + uploads backups to private off-site storage.
- Retention policy, encryption, integrity checks and restore drills.
- Health checks, disk thresholds, resource alerts, malware/security update policy and incident runbooks.
- Pricing model based on measured per-site cost, support effort and capacity.
- Launch only after security review, failure recovery and operational acceptance tests pass.

## 9. Explicit non-goals and safety boundaries

- Do not replace or destabilise the existing AVIO Studio publishing pipeline.
- Do not run WordPress on the Vercel AVIO control-plane project.
- Do not use Supabase Postgres as the WordPress MySQL database.
- Do not use Cloudflare Containers as the initial production WordPress runtime.
- Do not purchase a VPS, enable paid services, add payment methods, change provider plans, create customer hosting resources, change customer DNS or apply production migrations without the relevant owner approval.
- Do not deploy this programme to the live AVIO CLOUD application until a separate release approval is given.


## 10. Pilot cost and backup assumptions

- **HostAfrica C4:** public pricing currently lists R430/month recurring for 2 vCPU, 4 GB RAM and 100 GB NVMe. The page shows a first-month promotional price of R215 through 31 December 2026. Treat R430/month as the recurring budget figure and confirm final checkout amount/VAT before ordering.
- **CloudPanel Community Edition:** no licence fee. Server capacity, backups, support and operations remain chargeable/operational costs.
- **HostAfrica backups/snapshots:** the VPS page lists backup storage as an add-on and snapshots as separately priced. Do not assume they are included in C4.
- **Cloudflare R2:** current free tier is 10 GB-month, 1 million Class A and 10 million Class B operations monthly, with no egress fee. The connected account currently returns an API error instructing that R2 must first be enabled in the dashboard. Standard storage pricing changes to $0.0185/GB-month for new pay-as-you-go subscriptions on/after 1 January 2027. Set storage limits/alerts before storing customer backups.
- The C4 machine is a **single pilot server**, not a promised production capacity for a fixed number of customer sites. Measure real CPU, RAM, storage and database load before selling shared capacity. A larger C5 (4 vCPU, 8 GB RAM, 200 GB NVMe) is listed at R860/month recurring and is a later scale option, not the initial order.
- No VPS, paid add-on, R2 bucket, subscription or payment method has been created or changed.
