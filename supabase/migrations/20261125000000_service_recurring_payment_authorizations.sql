-- Secure recurring payment authorizations and idempotent billing attempts.
-- Authorization codes are encrypted by the application with ENCRYPTION_SECRET.
-- These tables are server-only: no anon/authenticated grants or RLS policies.

create table if not exists public.service_payment_authorizations (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.management_services(id) on delete cascade,
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  provider text not null default 'paystack' check (provider = 'paystack'),
  authorization_code_encrypted text not null check (authorization_code_encrypted like 'enc:%'),
  customer_code text,
  customer_email text not null,
  authorization_signature text,
  card_brand text,
  card_type text,
  card_last4 text,
  exp_month text,
  exp_year text,
  authorized_amount_cents bigint not null check (authorized_amount_cents > 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  status text not null default 'active'
    check (status in ('active', 'needs_attention', 'revoked', 'expired')),
  consented_at timestamptz not null,
  consent_version text not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_payment_authorizations_service_unique unique (service_id)
);

create index if not exists idx_service_payment_authorizations_client_status
  on public.service_payment_authorizations (client_id, status);

create table if not exists public.recurring_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.management_services(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  authorization_id uuid not null references public.service_payment_authorizations(id) on delete cascade,
  attempt_number smallint not null check (attempt_number between 1 and 3),
  idempotency_key text not null unique,
  gateway_reference text not null unique,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  status text not null default 'processing'
    check (status in ('processing', 'succeeded', 'failed')),
  attempted_at timestamptz not null default now(),
  next_retry_at timestamptz,
  completed_at timestamptz,
  failure_code text,
  failure_message text,
  provider_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_payment_attempts_invoice_attempt_unique unique (invoice_id, attempt_number)
);

create index if not exists idx_recurring_payment_attempts_service_status
  on public.recurring_payment_attempts (service_id, status, attempted_at desc);

create index if not exists idx_recurring_payment_attempts_invoice
  on public.recurring_payment_attempts (invoice_id, attempt_number desc);

create index if not exists idx_recurring_payment_attempts_retry
  on public.recurring_payment_attempts (next_retry_at)
  where status = 'failed' and next_retry_at is not null;

alter table public.service_payment_authorizations enable row level security;
alter table public.service_payment_authorizations force row level security;
alter table public.recurring_payment_attempts enable row level security;
alter table public.recurring_payment_attempts force row level security;

revoke all on table public.service_payment_authorizations from anon, authenticated;
revoke all on table public.recurring_payment_attempts from anon, authenticated;
grant all on table public.service_payment_authorizations to service_role;
grant all on table public.recurring_payment_attempts to service_role;

comment on table public.service_payment_authorizations is
  'Server-only Paystack reusable authorizations for customer-approved managed-service auto billing. Authorization codes are AES-256-GCM encrypted by the application.';
comment on table public.recurring_payment_attempts is
  'Idempotent Paystack automatic debit attempts, including retry state and provider references. No card PAN or CVV is stored.';
