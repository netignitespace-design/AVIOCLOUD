# Website Studio publishing provider setup

## Current release boundary

The publishing route is wired to the server-side preview orchestrator but remains disabled by default (HTTP 503) until the additive database migration, provider configuration and isolated preview validation are complete. The GitHub repository and Cloudflare Workers Static Assets adapters are not, by themselves, a complete publishing workflow.

Do not enable customer publishing by adding credentials alone.

## Required server-only configuration

Configure these values in the Vercel project for the intended deployment environment only:

| Variable | Purpose |
|---|---|
| `GITHUB_APP_ID` | GitHub App numeric ID |
| `GITHUB_APP_INSTALLATION_ID` | Installation ID for the AVIO-owned repository account |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App PEM private key |
| `GITHUB_REPOSITORY_OWNER` | AVIO-owned GitHub account or organisation |
| `GITHUB_REPOSITORY_OWNER_TYPE` | `user` or `organization` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account that will host customer Workers |
| `CLOUDFLARE_API_TOKEN` | Scoped token for managing Workers and static assets |

Never prefix these variables with `VITE_`. Never place provider credentials in Supabase rows, browser bundles, logs, client-visible API responses, or customer repositories.

## Minimum permissions

- GitHub App: grant only `Administration: write` (required to create private repositories) and `Contents: write` (required to commit exports). Installation tokens explicitly request only `administration:write` and `contents:write`. Limit installation access to the AVIO-owned account.
- Cloudflare: Workers Scripts read/write and Workers Deployments read/write for the intended account. Avoid account-wide unrelated permissions.
- Use dedicated provider credentials. Rotate them if they have been exposed.

## Activation gates

Before enabling the preview publishing feature flag:

1. [x] Implement server-side GitHub App JWT signing and short-lived installation-token exchange. Tokens are validated, never logged, and requested with a bounded timeout.
2. [x] Add an orchestration service that loads and validates the site's saved manifest, pages and private media using the service-role Supabase client.
3. [x] Build a validated static export from persisted Website Studio manifest/page records and private media bytes; compute a deterministic SHA-256 digest. Supabase loading and release persistence remain pending.
4. [x] Persist a prepared immutable release and queued deployment record atomically before contacting Cloudflare, with per-site idempotency and one-active-deployment enforcement.
5. [x] Deploy to the AVIO Workers.dev preview endpoint and verify the release marker over HTTPS.
6. [x] On failure, persist sanitized status and either restore the last ledger-verified version or remove a Worker created by the failed first publish. Before deployment, the publisher checks whether the Worker already exists and requires both its active 100% provider version ID and active deployment ID to match the last ledger-verified AVIO deployment. An existing Worker without matching AVIO ledger identifiers is never overwritten or deleted.
7. [x] Add database safeguards for request idempotency and one in-flight deployment per site. The additive migration is proposed in this PR and has not been applied to production.
8. [x] Implement rollback from a previously verified deployment version and record the rollback as a new deployment event.
9. [x] Add mocked orchestration tests for disabled publishing, invalid idempotency keys, successful preview publishing, duplicate requests, failed verification, first-deployment cleanup and ledger-verified rollback. Snapshot validation, missing-media, asset integrity and deterministic digest tests are also included.
10. [ ] Run the full CI suite and a preview-only provider test before any production activation.

## Rollback and operational safety

A failed publish must not automatically roll back by blindly selecting the latest provider version. The orchestration layer must identify the last known-good deployment from AVIO's own deployment ledger and verify that the referenced provider version belongs to the expected site Worker.

No customer DNS records or custom domains are changed by this initial publishing release. Custom-domain verification and SSL provisioning remain a separate follow-up project.

## Current state

The publish route is now wired to the preview orchestrator but returns `503 PREVIEW_PUBLISHING_DISABLED` unless `WEBSITE_STUDIO_PREVIEW_PUBLISHING=true` is explicitly set. The feature flag is currently unset/false. The migration is proposed in this PR only and has not been applied to production. No provider credentials were added and no provider operation has been run. Production domains, custom-domain verification and SSL provisioning remain out of scope.


## Preview orchestration implementation status

The server-side preview orchestrator now has a disabled-by-default feature gate
(`WEBSITE_STUDIO_PREVIEW_PUBLISHING=true` is required). It loads the saved site,
page drafts and private media through the service-role Supabase client; builds
the static export; reserves the immutable release/deployment atomically using
`reserve_website_release_and_deployment`; stores release files in the private
`website-releases` bucket; commits to an AVIO-owned private GitHub repository;
deploys to the site's AVIO Workers.dev preview endpoint; and verifies the
release marker over HTTPS.

If verification fails after a deployment, it rolls back only to a version
recorded in the AVIO deployment ledger and verifies the previous release marker.
A successful rollback is recorded as a new deployment event. If no prior
ledger-verified version exists, the new unverified Worker is deleted.

The additive migration in this PR has not been applied to production. The
preview feature flag is not enabled in production, provider credentials are
not configured by this PR, and the public production website/custom domains
are not targeted by this workflow. Run the orchestrator's mocked tests and
full CI before enabling it in an isolated preview environment.


## Request protection

The preview publish endpoint is rate-limited to five attempts per authenticated
portal user per hour by default. Production uses the shared Supabase-backed
rate-limit store; `RATE_LIMIT_WEBSITE_PUBLISH_MAX` can lower or raise the
threshold without changing the database reservation guarantees.


## Preview access protection

Workers.dev previews are protected by a per-release 256-bit random bearer token
stored as a Cloudflare `secret_text` binding. The first authorized preview
request exchanges the token for an HttpOnly, Secure, SameSite cookie; the
Worker requires that cookie for all site assets and pages. The non-sensitive
`/_avio/release.json` marker remains public so AVIO can verify the active
release. The asset binding runs the Worker first and authenticated responses
are marked private/no-store to avoid shared-cache leakage.

The bearer URL is stored only in the server-only `website_deployments.preview_url`
field and returned to the authenticated site owner. Treat it like a password:
do not log it or publish it. Each new release rotates the token; a rollback
restores the previous release's preview URL and token.


## Stale invocation recovery

The reservation RPC expires abandoned `queued`/`building` deployment rows
after ten minutes (twice the Vercel Hobby five-minute function ceiling), marks
their prepared releases failed, and frees the per-site active-deployment guard.
The old provider version remains untrusted; the next publish uses the last
ledger-verified version as its rollback target. A retry with the same
Idempotency-Key returns the final failed result and requires a new key.
