# AVIO CLOUD transactional email rollout

## Current branch
`feature/avio-email-onboarding`

## Environment
Set `RESEND_API_KEY` only in the Vercel server-side Production environment. Never use a VITE_ prefix and never expose it to browser code.

Optional:
- `RESEND_FROM_EMAIL` — defaults to `AVIO CLOUD <hello@aviocloud.space>`.

The sending domain `aviocloud.space` must be verified in Resend before sending production messages.

## Database
Review and apply `supabase/production-rollout/0014_email_outbox.sql` to the intended Supabase project. It creates a service-role-only outbox with unique idempotency keys, bounded retries, and provider message IDs. It does not alter existing records or tables.

## Server module
`server/emailService.ts` queues transactional messages and sends them through the Resend API from the server. It deliberately does not send from the browser. It is not yet wired into client invitation, affiliate approval, invoice, or payment routes; those integrations require dedicated tests against the current route contracts before rollout.

## Delivery operations
A protected scheduled worker must call `processEmailOutbox` using the Supabase service-role client. Do not expose this function through a public unauthenticated route. The first implementation does not claim delivery merely because a message was queued; check `status` and `provider_message_id` in `email_outbox`.
