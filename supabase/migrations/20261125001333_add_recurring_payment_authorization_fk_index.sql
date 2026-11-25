-- Add the missing covering index for recurring payment attempt authorization lookups.
-- This migration is also recorded in the production Supabase migration ledger.
create index if not exists idx_recurring_payment_attempts_authorization_id
  on public.recurring_payment_attempts (authorization_id);
