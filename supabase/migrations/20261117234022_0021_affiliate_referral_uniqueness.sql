-- Enforce one-time affiliate attribution across lead, client and normalized email.
-- Existing production data was checked for duplicates before this migration.
create unique index if not exists affiliate_referrals_unique_lead_id
  on public.affiliate_referrals (lead_id)
  where lead_id is not null;

create unique index if not exists affiliate_referrals_unique_client_id
  on public.affiliate_referrals (client_id)
  where client_id is not null;

create unique index if not exists affiliate_referrals_unique_referred_email
  on public.affiliate_referrals (lower(referred_email))
  where referred_email is not null and btrim(referred_email) <> '';
