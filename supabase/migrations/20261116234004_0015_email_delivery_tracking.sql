-- Reconciled source filename for existing production migration 20261116234004 (0015_email_delivery_tracking).
-- This file records an already-applied migration; do not replay it against production.
-- AVIO CLOUD — Migration 0015: Resend delivery event tracking
-- Additive only. Retains existing outbox statuses and adds provider delivery lifecycle metadata.

alter table public.email_outbox
  add column if not exists delivery_status text not null default 'unknown'
    check (delivery_status in ('unknown', 'delivered', 'bounced', 'complained', 'delivery_delayed')),
  add column if not exists delivered_at timestamptz,
  add column if not exists bounced_at timestamptz,
  add column if not exists complained_at timestamptz,
  add column if not exists last_event_at timestamptz;

create table if not exists public.email_delivery_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique,
  provider_message_id text,
  email_outbox_id uuid references public.email_outbox(id) on delete set null,
  event_type text not null,
  event_payload jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  received_at timestamptz not null default now()
);

create index if not exists email_delivery_events_outbox_idx
  on public.email_delivery_events (email_outbox_id, occurred_at desc);

create index if not exists email_outbox_delivery_status_idx
  on public.email_outbox (delivery_status, last_event_at desc);

alter table public.email_delivery_events enable row level security;
alter table public.email_delivery_events force row level security;
revoke all on table public.email_delivery_events from anon, authenticated;
grant all on table public.email_delivery_events to service_role;

comment on table public.email_delivery_events is
  'Verified Resend delivery lifecycle events, deduplicated by provider event ID.';
