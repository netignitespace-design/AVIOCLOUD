-- Persistent client documents backed by the existing private contracts-and-documents bucket.
-- Apply only after review; this migration is committed to the draft branch and is not executed here.

create table if not exists public.client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.client_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  document_type text not null check (document_type in ('Agreement', 'Proposal', 'SLA', 'Specification', 'Asset', 'Receipt')),
  original_file_name text not null check (char_length(original_file_name) between 1 and 255),
  storage_bucket text not null default 'contracts-and-documents'
    check (storage_bucket = 'contracts-and-documents'),
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg')),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 15728640),
  uploaded_by uuid references auth.users(id) on delete set null,
  is_visible_to_client boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists client_documents_client_created_idx
  on public.client_documents (client_id, created_at desc);

alter table public.client_documents enable row level security;

grant select on public.client_documents to authenticated;

drop policy if exists "Clients and admins can view permitted client documents" on public.client_documents;
create policy "Clients and admins can view permitted client documents"
  on public.client_documents
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      is_visible_to_client = true
      and exists (
        select 1
        from public.client_profiles cp
        where cp.id = client_documents.client_id
          and cp.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Admins can manage client documents" on public.client_documents;
create policy "Admins can manage client documents"
  on public.client_documents
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Storage access is private. Client reads require both ownership of the client
-- folder and a visible metadata row for the exact storage object. This prevents
-- direct Storage API access from bypassing is_visible_to_client.
drop policy if exists "Clients and admins can read client document objects" on storage.objects;
create policy "Clients and admins can read client document objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'contracts-and-documents'
    and (
      public.is_admin()
      or exists (
        select 1
        from public.client_documents cd
        join public.client_profiles cp on cp.id = cd.client_id
        where cd.storage_bucket = storage.objects.bucket_id
          and cd.storage_path = storage.objects.name
          and cd.is_visible_to_client = true
          and cp.id::text = (storage.foldername(storage.objects.name))[1]
          and cp.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Admins can upload client document objects" on storage.objects;
create policy "Admins can upload client document objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'contracts-and-documents'
    and public.is_admin()
  );

drop policy if exists "Admins can update client document objects" on storage.objects;
create policy "Admins can update client document objects"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'contracts-and-documents' and public.is_admin())
  with check (bucket_id = 'contracts-and-documents' and public.is_admin());

drop policy if exists "Admins can delete client document objects" on storage.objects;
create policy "Admins can delete client document objects"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'contracts-and-documents' and public.is_admin());
