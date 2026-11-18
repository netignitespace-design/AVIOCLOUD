-- AVIO CLOUD: finish the existing client support and profile schema.
-- This intentionally preserves the production client_documents table and
-- contracts-and-documents Storage bucket created by migration 0020.

alter table public.client_profiles
  add column if not exists metadata jsonb not null default '{}'::jsonb;

create sequence if not exists public.support_ticket_number_seq;

alter table public.support_tickets
  add column if not exists ticket_number text,
  add column if not exists description text not null default '';

update public.support_tickets
set ticket_number = 'AC-' || lpad(nextval('public.support_ticket_number_seq')::text, 6, '0')
where ticket_number is null or btrim(ticket_number) = '';

alter table public.support_tickets
  alter column ticket_number
    set default ('AC-' || lpad(nextval('public.support_ticket_number_seq')::text, 6, '0')),
  alter column ticket_number set not null;

create unique index if not exists support_tickets_ticket_number_uidx
  on public.support_tickets (ticket_number);

grant usage, select on sequence public.support_ticket_number_seq to service_role;

comment on column public.client_profiles.metadata is
  'Non-sensitive client portal preferences and metadata. Never store authorization claims here.';

comment on column public.support_tickets.ticket_number is
  'Stable client-visible support reference.';
comment on column public.support_tickets.description is
  'Opening description supplied when the support ticket is created.';
