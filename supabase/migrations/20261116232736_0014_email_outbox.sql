-- Reconciled source filename for existing production migration 20261116232736 (0014_email_outbox).
-- This file records an already-applied migration; do not replay it against production.
-- AVIO CLOUD — Migration 0014: transactional email outbox
-- Additive only. Does not modify existing client, affiliate, invoice, or payment tables.

create table if not exists public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  recipient_email text not null,
  recipient_name text,
  subject text not null,
  html_body text not null,
  text_body text,
  email_type text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists email_outbox_pending_idx
  on public.email_outbox (next_attempt_at, created_at)
  where status in ('pending', 'failed');

create index if not exists email_outbox_recipient_created_idx
  on public.email_outbox (recipient_email, created_at desc);

alter table public.email_outbox enable row level security;
alter table public.email_outbox force row level security;

revoke all on table public.email_outbox from anon, authenticated;
grant all on table public.email_outbox to service_role;

comment on table public.email_outbox is
  'Server-only transactional email queue. Resend credentials must never be stored in this table.';
comment on column public.email_outbox.idempotency_key is
  'Stable event key preventing duplicate transactional emails on request/webhook retries.';
