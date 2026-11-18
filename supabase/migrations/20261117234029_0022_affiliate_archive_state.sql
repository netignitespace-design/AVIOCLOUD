-- Persist affiliate archive state in the authoritative database without
-- overloading the canonical affiliate status constraint.
alter table public.affiliates
  add column if not exists archived_at timestamptz,
  add column if not exists archived_from_status text;

create index if not exists affiliates_archived_at_idx
  on public.affiliates (archived_at)
  where archived_at is not null;
