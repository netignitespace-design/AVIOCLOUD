# AVIO CLOUD — Cloudflare Publishing Architecture

**Status:** Design verified against the connected Cloudflare account and current API schema. No Cloudflare resources, DNS records, customer repositories or production deployments were created.

## Goal

Customers work only inside AVIO CLOUD. AVIO owns the GitHub and Cloudflare integrations, deploys customer websites, manages domains and retains rollback control. Customers never need their own GitHub or Cloudflare accounts to publish a site.

## Current verified account state

- The connected Cloudflare account is on the **Free Website** plan.
- The `aviocloud.space` zone is active in that account.
- The account currently has **no Workers scripts**.
- The Workers Builds account limit reports that the build-minute limit has not been reached.
- No Worker, Worker domain, R2 bucket, customer hostname or deployment was created during this audit.
- No DNS record, nameserver, SSL or production setting was changed.

This is an account snapshot, not a guarantee of future quotas or pricing. Before onboarding customers at scale, verify Workers request limits, script limits, static-asset limits, domain limits and the cost of custom hostnames against the intended 1,000-site operating target.

## Hosting choice (Confirmed Target Architecture — 27 November 2026)

AVIO CLOUD's confirmed target hosting architecture is:

- **One private GitHub repository per client website** under AVIO's GitHub account as the versioned source repository.
- **One dedicated Cloudflare Worker per client website** using **Workers Static Assets** for hosting.
- **Cloudflare Workers Builds** for GitHub-connected builds and deployments.
- **Supabase** for AVIO project metadata, drafts, revisions, and deployment records.
- **Strict isolation & lifecycle:** clients interact exclusively inside AVIO CLOUD (never directly in GitHub or Cloudflare); saving drafts never triggers a deployment; publishing is an explicit user/admin action; and a site is marked **Live** only after the production deployment has been verified.

During **Stage 1 (27 November 2026)**, this target architecture was recorded without modifying `server/githubWebsiteRepository.ts` or `server/cloudflareStaticAssetsPublisher.ts`, and without provisioning any GitHub repositories, Cloudflare Workers, or Workers Builds connections. Notice that `server/cloudflareStaticAssetsPublisher.ts` currently implements direct asset-upload Worker APIs; **Stage 3** will reconcile/connect Workers Builds GitHub triggers alongside release persistence (`website_releases` / `website_deployments`) once explicitly authorized.

Reference sequence previously audited against the Cloudflare Workers API:

1. AVIO builds a validated static export from the native page documents and global site manifest.
2. AVIO writes the exact export into that customer's private GitHub repository and records the commit SHA.
3. Cloudflare Workers Builds (or approved Workers Static Assets deployment flow) builds/uploads static assets and creates a versioned Worker deployment.
4. AVIO verifies the deployed site before marking the release **Live** or attaching/changing a hostname.

Relevant Cloudflare references:

- [Workers Static Assets — Direct Upload](https://developers.cloudflare.com/workers/static-assets/direct-upload/)
- [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
- [Workers Platform Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers API — Static asset upload session](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/assets_upload_session/)
- [Workers API — Worker domains](https://developers.cloudflare.com/api/resources/workers/subresources/domains/)

### Direct-upload API sequence

The account API schema exposes these operations:

- `POST /accounts/{account_id}/workers/scripts/{script_name}/assets-upload-session`
- `POST /accounts/{account_id}/workers/assets/upload?base64=true`
- `PUT /accounts/{account_id}/workers/scripts/{script_name}` with the completed asset JWT in Worker metadata
- `GET /accounts/{account_id}/workers/scripts/{script_name}/versions`
- `GET /accounts/{account_id}/workers/scripts/{script_name}/deployments`
- `POST /accounts/{account_id}/workers/scripts/{script_name}/deployments` to route traffic to an exact version
- `PUT /accounts/{account_id}/workers/domains` to attach a hostname in a zone owned by the account

Use `html_handling: auto-trailing-slash` for folder-based page routes and `not_found_handling: 404-page` for the exported 404 page. Confirm the exact assets-only Worker version/deployment behaviour in an isolated preview before implementing production promotion.

## Per-customer isolation

- Create one **private GitHub repository per customer website** under AVIO's organisation.
- Use a deterministic, validated Worker name derived from the AVIO site ID; never use untrusted customer input directly as a Worker identifier.
- Keep the customer website export and release history in GitHub. A deployed Worker is the hosting target, not the only copy of the website.
- Keep provider credentials exclusively in AVIO server-side secrets. Never send a Cloudflare API token, GitHub App private key or Supabase service-role key to the browser.
- Give the GitHub integration only the repository permissions required to create/update customer repositories and commit website output.
- Apply per-site ownership checks, publish permissions, rate limits, deployment locks and audit records before allowing a publish action.

The connected GitHub organisation's ability to create customer repositories and the final GitHub App permission model still need a separate permission audit. Do not create customer repositories until that audit and release approval are complete.

## Static export and private media

The native export now supports:

- `index.html`, `{slug}/index.html`, `404.html`, and optional `sitemap.xml` / `robots.txt`.
- Asset IDs resolved to durable URLs supplied by the deployment pipeline.
- Binary private image bytes packaged under `assets/{assetId}/{safeFilename}`.
- Failure when a referenced private asset is missing.
- Server-side image signature, MIME and size validation before media metadata is registered.

Editor preview URLs are short-lived signed URLs. They must never be committed to GitHub or used in a public website export. The publish process must download the private asset bytes through the trusted server and package them into the deployment artifact, or resolve them to a durable public asset origin.

## Deployment state machine

Persist each deployment as a durable record and make each stage idempotent:

`queued → validating → exporting → committing → uploading_assets → creating_version → deploying → verifying → live`

Failure states must retain the failed stage and diagnostic context. Rollback should:

1. Read the last known-good deployment record.
2. Verify that its Cloudflare Worker version still exists.
3. Create a deployment routing 100% of traffic to that exact previous version.
4. Verify the public response and asset paths.
5. Mark the failed deployment as rolled back without deleting its GitHub commit or audit record.

Use an idempotency key based on site ID, page/site revision and export manifest hash. Only one active deployment per site should be allowed. Keep the previous live version until the new version has passed verification.

A dedicated `website_deployments` persistence model and the required migrations/API routes are still to be designed and tested. Do not apply database migrations to production as part of this phase.

## Domains

Initial previews can use a dedicated hostname under AVIO's own zone after a preview-only Worker has been approved.

For production domains:

- Hostnames inside `aviocloud.space` can be attached through the Worker Domains API once the Worker exists.
- A customer's external domain is not automatically attachable just because AVIO owns `aviocloud.space`.
- External customer domains require a deliberate Cloudflare for SaaS/custom-hostname design or a separately agreed DNS/zone migration. Do not require customers to move DNS by default without evaluating the trade-offs.
- Do not change the existing `aviocloud.space` DNS or current Vercel production aliases during the builder implementation.

## Release and approval gates

Before a real customer deployment:

- Complete the provider permission and quota audit.
- Create an isolated preview Worker and a non-customer test repository only after explicit approval.
- Prove initial deploy, second deploy, failed deploy, rollback, asset delivery, 404 behaviour, trailing-slash behaviour and custom-domain verification.
- Confirm that GitHub commits and Cloudflare versions can be correlated and audited.
- Confirm per-site cost and account limits at realistic traffic and storage levels.
- Keep production promotion and DNS changes behind a separate owner approval.

## Adapter implementation status

The server-side `CloudflareStaticAssetsPublisher` module is now implemented on the PR #86 feature branch. It:

- Creates a Workers Static Assets upload session and hashes file contents using Cloudflare's 32-hex-character SHA-256 manifest format.
- Uploads changed files in the Cloudflare-provided batches using the short-lived upload JWT; it also handles the documented empty-bucket response where the session JWT is already the completion token.
- Creates an assets-bound Worker module that delegates requests to `env.ASSETS.fetch(request)`.
- Uses the initial Worker upload only to create the Worker, then uploads later versions without promoting them until the explicit deployment call.
- Creates a 100% deployment for the selected version, records the previous live version ID, and exposes a rollback operation that validates the target version belongs to that Worker.
- Adds a unique AVIO release marker to ensure each deployment has an identifiable release asset.

The publisher is currently a tested server-side module only. It is **not wired to a public route, deployment database, GitHub repository provisioning or any live Cloudflare resource**. It has not been called with a real Cloudflare API token. The first real test must use an approved isolated preview Worker.

**Current phase:** the native export, private asset packaging and Cloudflare API adapter foundations are being built and tested in PR #86. The Cloudflare account has only been inspected read-only. No live publishing is enabled.
