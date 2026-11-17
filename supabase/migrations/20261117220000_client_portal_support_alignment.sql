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


-- Private client document library used by the admin and client portals.
create table if not exists public.client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  title text not null,
  document_type text not null check (document_type in ('Agreement', 'Proposal', 'SLA', 'Specification', 'Asset', 'Receipt')),
  file_format text not null,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  storage_path text not null unique,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_documents_client_created_idx
  on public.client_documents(client_id, created_at desc);

alter table public.client_documents enable row level security;

drop policy if exists "Clients can view own client documents" on public.client_documents;
create policy "Clients can view own client documents"
  on public.client_documents for select to authenticated
  using (
    exists (
      select 1 from public.client_profiles cp
      where cp.id = client_documents.client_id
        and cp.user_id = auth.uid()
    )
  );

drop policy if exists "Admins can manage client documents" on public.client_documents;
create policy "Admins can manage client documents"
  on public.client_documents for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.client_documents to authenticated;
grant all on public.client_documents to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-documents',
  'client-documents',
  false,
  10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can manage client document objects" on storage.objects;
create policy "Admins can manage client document objects"
  on storage.objects for all to authenticated
  using (bucket_id = 'client-documents' and public.is_admin())
  with check (bucket_id = 'client-documents' and public.is_admin());

drop policy if exists "Clients can read own client document objects" on storage.objects;
create policy "Clients can read own client document objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'client-documents'
    and exists (
      select 1
      from public.client_documents cd
      join public.client_profiles cp on cp.id = cd.client_id
      where cd.storage_path = storage.objects.name
        and cp.user_id = auth.uid()
    )
  );

comment on table public.client_documents is
  'Private documents uploaded by AVIO CLOUD staff and made available to the owning client.';
