# AVIO CLOUD transactional email rollout

## Current branch
`feature/avio-email-onboarding`

## Environment
Set `RESEND_API_KEY` only in the Vercel server-side Production environment. Never use a VITE_ prefix and never expose it to browser code.

Optional:
- `RESEND_FROM_EMAIL` — defaults to `AVIO CLOUD <hello@aviocloud.space>`.
- `RESEND_WEBHOOK_SECRET` — Resend webhook signing secret (`whsec_...`) for delivery lifecycle verification.
- `APP_URL` — defaults to `https://aviocloud.space`.

The sending domain `aviocloud.space` must be verified in Resend before sending production messages.

## Database
Review and apply `supabase/production-rollout/0014_email_outbox.sql` to the intended Supabase project. It creates a service-role-only outbox with unique idempotency keys, bounded retries, and provider message IDs. It does not alter existing records or tables.

## Server module
`server/emailService.ts` queues transactional messages and sends them through the Resend API from the server. It deliberately does not send from the browser. It is not yet wired into client invitation, affiliate approval, invoice, or payment routes; those integrations require dedicated tests against the current route contracts before rollout.

## Delivery operations
A protected scheduled worker calls `processEmailOutbox` using the Supabase service-role client. Vercel Hobby permits daily cron jobs only, so the current fallback retry schedule is daily at 07:00 UTC; transactional events also attempt immediate delivery when queued. Configure `CRON_SECRET` in Vercel Production.

## Resend delivery webhooks
Create a Resend webhook pointing to `https://aviocloud.space/api/webhooks/resend` and subscribe to `email.delivered`, `email.bounced`, `email.complained`, and `email.delivery_delayed`. Store the webhook signing secret in Vercel Production as `RESEND_WEBHOOK_SECRET`. The endpoint verifies Svix signatures against the exact raw request body and rejects stale/invalid signatures. Events are deduplicated in `email_delivery_events` and update the corresponding outbox delivery status.

The first implementation does not claim delivery merely because a message was queued; inspect `status`, `provider_message_id`, and `delivery_status` in `email_outbox`.
