# Website Studio publishing provider setup

## Current release boundary

The production publishing endpoint remains deliberately disabled (HTTP 501) until the server-side orchestration workflow is implemented, reviewed, and tested. The GitHub repository and Cloudflare Workers Static Assets adapters are not, by themselves, a complete publishing workflow.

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

- GitHub App: repository administration only where required to create private repositories; repository contents read/write for publishing. Limit installation access to the AVIO-owned account.
- Cloudflare: Workers Scripts read/write and Workers Deployments read/write for the intended account. Avoid account-wide unrelated permissions.
- Use dedicated provider credentials. Rotate them if they have been exposed.

## Activation gates

Before removing the HTTP 501 publishing guard:

1. Implement server-side GitHub App JWT signing and short-lived installation-token exchange.
2. Add an orchestration service that loads and validates the site's saved manifest, pages and private media using the service-role Supabase client.
3. Generate a deterministic immutable export and SHA-256 digest.
4. Persist a prepared immutable release and queued deployment record before contacting Cloudflare.
5. Publish the release, then verify the deployed release marker over HTTPS before marking it ready.
6. On any failure, persist a sanitized error and leave the previous production deployment untouched.
7. Add idempotency protection so duplicate requests cannot create conflicting releases or publish twice.
8. Implement rollback from a previously verified deployment version and record the rollback as a new deployment event.
9. Test missing credentials, invalid manifests, missing media, provider timeouts, concurrent requests, failed verification and rollback with mocked provider APIs.
10. Run the full CI suite and a preview-only provider test before any production activation.

## Rollback and operational safety

A failed publish must not automatically roll back by blindly selecting the latest provider version. The orchestration layer must identify the last known-good deployment from AVIO's own deployment ledger and verify that the referenced provider version belongs to the expected site Worker.

No customer DNS records or custom domains are changed by this initial publishing release. Custom-domain verification and SSL provisioning remain a separate follow-up project.

## Current state

The current production endpoint returns `PUBLISHING_STAGE_3_PENDING`. The presence of provider adapters and database tables does not mean that publishing, rollback, domain verification or SSL provisioning is active.
