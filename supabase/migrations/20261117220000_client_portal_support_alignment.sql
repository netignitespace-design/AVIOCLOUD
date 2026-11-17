-- AVIO CLOUD: align support ticket persistence with the client/admin portal contract.
-- Existing canonical category, priority and status checks remain unchanged.
alter table public.client_profiles
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create sequence if not exists public.support_ticket_number_seq;

alter table public.support_tickets
  add column if not exists ticket_number text,
  add column if not exists description text not null default '';

update public.support_tickets
set ticket_number = 'AC-' || lpad(nextval('public.support_ticket_number_seq')::text, 6, '0')
where ticket_number is null;

alter table public.support_tickets
  alter column ticket_number set default ('AC-' || lpad(nextval('public.support_ticket_number_seq')::text, 6, '0')),
  alter column ticket_number set not null;

create unique index if not exists support_tickets_ticket_number_uidx
  on public.support_tickets(ticket_number);

grant usage, select on sequence public.support_ticket_number_seq to authenticated, service_role;

comment on column public.support_tickets.ticket_number is
  'Stable client-visible support reference generated from support_ticket_number_seq.';
comment on column public.support_tickets.description is
  'Opening description supplied by the client when the support ticket is created.';

comment on column public.client_profiles.metadata is
  'Client portal preferences and non-sensitive profile metadata.';
