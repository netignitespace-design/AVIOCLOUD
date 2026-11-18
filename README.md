# AVIO CLOUD

AVIO CLOUD is a South African digital services platform for website design, custom development, and ongoing website and systems management.

> **Project / AI agent entrypoint:** Before planning or changing this project, read [AGENTS.md](AGENTS.md) and the complete [AVIO CLOUD Project Master](docs/PROJECT_MASTER.md). The master contains the PRD, product decisions, architecture map, live audit snapshot, security and deployment findings, risks, roadmap, progress tracker and release checklist. Refresh all live state before relying on its dated snapshot.

## Application architecture

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS.
- **API:** Express routes exposed through Vercel serverless functions.
- **Database and authentication:** Supabase Auth and PostgreSQL.
- **Authorization:** Supabase Row Level Security plus server-side portal-role checks.
- **Private files:** Supabase Storage. Client documents use the existing private `contracts-and-documents` bucket and `public.client_documents` metadata table.
- **Payments:** Paystack hosted checkout, provider-side verification, signed webhooks, idempotent settlement and retryable service fulfillment.
- **Email:** Resend through the transactional email outbox and signed delivery webhooks.
- **Scheduling:** Vercel Cron endpoints for renewals, email-outbox processing and CRM follow-up reminders.

Supabase PostgreSQL is the production source of truth. Local JSON persistence exists only for development compatibility and must not be used as a production fallback for financial, identity, client or affiliate records.

## Main application areas

| Area | Purpose |
|---|---|
| Public website | Service discovery and new enquiries |
| Admin workspace | CRM, clients, projects, support, invoices, payments, settings and affiliates |
| Client portal | Projects, deliverables, websites, services, billing, documents and support |
| Affiliate portal | Referrals, commissions, payout details and performance |

## Local development

Requirements: Node.js 20 or later and npm.

```bash
npm install
cp .env.example .env
npm run dev
```

The Vite/Express development server uses port 3000 by default.

## Validation

```bash
npm run typecheck
npm test
npm run build
```

The `lint` script currently aliases TypeScript validation; it is not a separate ESLint run.

## Environment configuration

Use deployment environment variables for hosted environments. Never commit secrets or place service-role, Paystack secret, Resend, cron or encryption keys in `VITE_*` variables.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Server-side Supabase project URL |
| `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` | Public Supabase client key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged Supabase access |
| `VITE_SUPABASE_URL` | Browser Supabase URL |
| `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase key |
| `ENCRYPTION_SECRET` | Stable, dedicated key for encrypted banking data; must be backed up securely |
| `PAYSTACK_PUBLIC_KEY` | Paystack public checkout key |
| `PAYSTACK_SECRET_KEY` | Server-only Paystack API key |
| `PAYSTACK_WEBHOOK_SECRET` | Paystack webhook signature secret |
| `PAYSTACK_ENV` | `test` or `live` |
| `PAYSTACK_ENABLED` | Optional gateway enable/disable flag |
| `RESEND_API_KEY` | Server-only Resend API key |
| `RESEND_WEBHOOK_SECRET` | Resend/Svix webhook signing secret |
| `APP_URL` | Canonical public application URL |
| `CONTACT_EMAIL` | Destination for public enquiries |
| `CRON_SECRET` | Bearer secret used to protect scheduled endpoints |
| `TRUST_PROXY` | Express trusted-proxy configuration |

Hosted Paystack configuration is environment-managed; the admin portal displays it read-only. The production rate-limit store uses hashed request keys in Supabase PostgreSQL. Development and preview environments use an in-memory store unless a dedicated shared store is configured.

## Database migrations

SQL migrations are stored in `supabase/migrations/`. Apply migrations to the intended Supabase project, verify the resulting schema and RLS policies, and keep the repository migration history synchronized with the remote migration history.

Do not recreate existing resources blindly. In particular, the private `contracts-and-documents` bucket and its metadata schema are already part of the production database.

## Scheduled jobs

`vercel.json` defines authenticated cron routes for:
- Monthly management renewals.
- Transactional email outbox retries and pending order fulfillment.
- CRM follow-up automation and reminders.

Cron endpoints require `CRON_SECRET`. Verify their last execution and failure behaviour after each release.

## Production release discipline

1. Run TypeScript validation, the regression suite and the production build.
2. Review all pending migrations and check them against the live Supabase schema.
3. Verify authorization, RLS, payment idempotency and private storage policies.
4. Merge the approved code to `main`.
5. Deploy only when the release has been explicitly authorized.
6. Run post-deployment smoke tests for client onboarding, support, documents, payments, email delivery and affiliate workflows.
