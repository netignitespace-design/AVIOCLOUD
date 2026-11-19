-- AVIO CLOUD PM-12 — Unified project workspace schema proposal
-- STATUS: DRAFT FOR REVIEW ONLY. NOT APPLIED TO ANY DATABASE.
-- This is intentionally stored under production-rollout rather than migrations:
-- the Supabase CLI migration-history reconciliation is deferred by owner request.
-- Before this becomes a formal migration, create its filename with
-- `supabase migration new <name>` after the migration-ledger gate is resolved.
--
-- Scope: service requests, request history, project milestones/messages/activity,
-- project-document association, stage alignment and atomic request approval.
-- No invoice/payment/tax/Auth/Storage bucket or CRM conversion changes.
--
-- Preconditions to recheck immediately before any future execution:
--   1. Confirm the live project count and all existing project stage values.
--   2. Confirm no PM-12 objects/columns/constraints have been applied separately.
--   3. Confirm current admin_users/client_profiles identity helpers and grants.
--   4. Review exact SQL, recovery plan and backup decision with the owner.
--
-- This file is a review artifact. Do not execute it in production.

begin;

-- Fail closed if the inspected base tables or role helpers are not present.
do $preflight$
begin
  if to_regclass('public.projects') is null
     or to_regclass('public.client_profiles') is null
     or to_regclass('public.admin_users') is null
     or to_regclass('public.client_documents') is null then
    raise exception 'PM-12 preflight failed: required existing tables are missing';
  end if;

  if to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.get_current_client_id()') is null then
    raise exception 'PM-12 preflight failed: required identity helpers are missing';
  end if;

  if exists (
    select 1
    from public.projects
    where stage not in (
      'Planning', 'Design', 'Development', 'Client Review',
      'Revisions', 'Testing', 'Launch', 'Completed', 'On Hold'
    )
  ) then
    raise exception 'PM-12 preflight failed: projects contain an unrecognised stage';
  end if;
end
$preflight$;

-- ---------------------------------------------------------------------------
-- 1. Client-owned service requests (kept separate from approved projects)
-- ---------------------------------------------------------------------------

-- Required as the referenced key for the requester/client composite FK below.
alter table public.client_profiles
  add constraint client_profiles_id_user_id_key unique (id, user_id);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null
    references public.client_profiles(id) on delete restrict,
  requested_by uuid not null
    references auth.users(id) on delete restrict,
  service_key text not null
    check (service_key ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  service_category text not null
    check (char_length(btrim(service_category)) between 1 and 80),
  service_name_snapshot text not null
    check (char_length(btrim(service_name_snapshot)) between 1 and 120),
  package_key text,
  title text not null
    check (char_length(btrim(title)) between 1 and 180),
  brief text not null default ''
    check (char_length(brief) <= 10000),
  answers jsonb not null default '{}'::jsonb
    check (jsonb_typeof(answers) = 'object'),
  answers_schema_version integer not null default 1
    check (answers_schema_version > 0),
  status text not null default 'submitted'
    check (status in (
      'submitted', 'under_review', 'needs_information',
      'proposal_preparation', 'awaiting_approval',
      'approved', 'declined', 'cancelled'
    )),
  assigned_admin_id uuid
    references public.admin_users(id) on delete set null,
  idempotency_key text not null
    check (char_length(idempotency_key) between 1 and 200),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  decision_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_requests_client_idempotency_key
    unique (client_id, idempotency_key),
  constraint service_requests_id_client_id_key
    unique (id, client_id),
  constraint service_requests_client_requester_fkey
    foreign key (client_id, requested_by)
    references public.client_profiles(id, user_id) on delete restrict
);

create index service_requests_client_created_idx
  on public.service_requests (client_id, created_at desc);
create index service_requests_status_created_idx
  on public.service_requests (status, created_at desc);
create index service_requests_assigned_status_idx
  on public.service_requests (assigned_admin_id, status)
  where assigned_admin_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Append-only request event history
-- ---------------------------------------------------------------------------

create table public.service_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null
    references public.service_requests(id) on delete restrict,
  event_type text not null
    check (event_type in (
      'status_changed', 'clarification_requested', 'client_response',
      'proposal_prepared', 'decision_recorded', 'internal_note', 'system'
    )),
  from_status text,
  to_status text,
  actor_user_id uuid,
  actor_role text not null
    check (actor_role in ('client', 'admin', 'system')),
  body text
    check (body is null or char_length(body) <= 10000),
  visibility text not null default 'client_visible'
    check (visibility in ('client_visible', 'internal')),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index service_request_events_request_created_idx
  on public.service_request_events (request_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 3. Additive extension of the existing projects table
-- ---------------------------------------------------------------------------

alter table public.projects
  add column origin text not null default 'admin_created',
  add column service_request_id uuid,
  add column service_key text,
  add column service_category text,
  add column priority text not null default 'normal',
  add column assigned_admin_id uuid
    references public.admin_users(id) on delete set null;

alter table public.projects
  add constraint projects_origin_check
    check (origin in ('client_request', 'admin_created')),
  add constraint projects_origin_request_consistency_check
    check (
      (origin = 'client_request' and service_request_id is not null)
      or (origin = 'admin_created' and service_request_id is null)
    ),
  add constraint projects_priority_check
    check (priority in ('low', 'normal', 'high', 'urgent')),
  add constraint projects_service_request_client_fkey
    foreign key (service_request_id, client_id)
    references public.service_requests(id, client_id) on delete restrict,
  add constraint projects_service_request_id_key unique (service_request_id),
  add constraint projects_id_client_id_key unique (id, client_id);

create index projects_assigned_stage_idx
  on public.projects (assigned_admin_id, stage)
  where assigned_admin_id is not null;
create index projects_client_updated_idx
  on public.projects (client_id, updated_at desc);

-- Align the persisted stage vocabulary with the existing frontend pipeline.
alter table public.projects drop constraint projects_stage_check;
alter table public.projects
  add constraint projects_stage_check
  check (stage = any (array[
    'Planning', 'Design', 'Development', 'Client Review',
    'Revisions', 'Testing', 'Launch', 'Completed', 'On Hold'
  ]));

-- ---------------------------------------------------------------------------
-- 4. Weighted project milestones
-- ---------------------------------------------------------------------------

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects(id) on delete restrict,
  title text not null
    check (char_length(btrim(title)) between 1 and 180),
  description text not null default ''
    check (char_length(description) <= 5000),
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'blocked', 'completed')),
  due_date date,
  sort_order integer not null default 0,
  weight numeric(8,2) not null default 1
    check (weight > 0 and weight <= 100000),
  client_visible boolean not null default true,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_milestones_project_order_idx
  on public.project_milestones (project_id, sort_order, created_at);
create index project_milestones_due_date_idx
  on public.project_milestones (due_date)
  where due_date is not null and status <> 'completed';

-- ---------------------------------------------------------------------------
-- 5. Project messages (client-visible conversation or admin-only notes)
-- ---------------------------------------------------------------------------

create table public.project_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects(id) on delete restrict,
  actor_user_id uuid,
  actor_role text not null
    check (actor_role in ('client', 'admin', 'system')),
  body text not null
    check (char_length(btrim(body)) between 1 and 10000),
  visibility text not null default 'client_visible'
    check (visibility in ('client_visible', 'internal')),
  created_at timestamptz not null default now()
);

create index project_messages_project_created_idx
  on public.project_messages (project_id, created_at asc);

-- ---------------------------------------------------------------------------
-- 6. Append-only project activity stream
-- ---------------------------------------------------------------------------

create table public.project_activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null
    references public.projects(id) on delete restrict,
  actor_user_id uuid,
  actor_role text not null
    check (actor_role in ('client', 'admin', 'system')),
  event_type text not null
    check (char_length(btrim(event_type)) between 1 and 80),
  body text
    check (body is null or char_length(body) <= 5000),
  visibility text not null default 'client_visible'
    check (visibility in ('client_visible', 'internal')),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index project_activity_project_created_idx
  on public.project_activity (project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 7. Project/document association with database-enforced same-client link
-- ---------------------------------------------------------------------------

alter table public.client_documents
  add column project_id uuid;

alter table public.client_documents
  add constraint client_documents_project_client_fkey
    foreign key (project_id, client_id)
    references public.projects(id, client_id)
    on delete restrict;

create index client_documents_project_client_idx
  on public.client_documents (project_id, client_id)
  where project_id is not null;

-- ---------------------------------------------------------------------------
-- 8. Database-enforced append-only history
-- ---------------------------------------------------------------------------

create or replace function public.reject_project_history_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
begin
  raise exception 'This history record is append-only'
    using errcode = '55000';
end;
$function$;

revoke all on function public.reject_project_history_mutation()
  from public, anon, authenticated;

create trigger service_request_events_append_only
before update or delete on public.service_request_events
for each row execute function public.reject_project_history_mutation();

create trigger project_messages_append_only
before update or delete on public.project_messages
for each row execute function public.reject_project_history_mutation();

create trigger project_activity_append_only
before update or delete on public.project_activity
for each row execute function public.reject_project_history_mutation();

-- ---------------------------------------------------------------------------
-- 9. Atomic, retry-safe request approval -> one project
-- ---------------------------------------------------------------------------

create or replace function public.approve_service_request_and_create_project(
  p_request_id uuid,
  p_actor_user_id uuid,
  p_actor_role text,
  p_external_decision_reason text default null
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_request public.service_requests%rowtype;
  v_project_id uuid;
begin
  if p_actor_user_id is null
     or p_actor_role is null
     or p_actor_role not in ('client', 'admin') then
    raise exception 'Invalid approval actor'
      using errcode = '22023';
  end if;

  select *
    into v_request
    from public.service_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'Service request not found'
      using errcode = 'P0002';
  end if;

  if p_actor_role = 'client' then
    if not exists (
      select 1
        from public.client_profiles cp
       where cp.id = v_request.client_id
         and cp.user_id = p_actor_user_id
         and cp.status = 'active'
    ) then
      raise exception 'Client is not authorised to approve this request'
        using errcode = '42501';
    end if;
  else
    if not exists (
      select 1
        from public.admin_users au
       where au.user_id = p_actor_user_id
         and au.is_active = true
         and au.role in ('super_admin', 'admin', 'operator')
    ) then
      raise exception 'Administrator is not authorised to approve this request'
        using errcode = '42501';
    end if;

    if p_external_decision_reason is null
       or char_length(btrim(p_external_decision_reason)) < 3
       or char_length(p_external_decision_reason) > 2000 then
      raise exception 'An auditable reason is required for an externally received approval'
        using errcode = '22023';
    end if;
  end if;

  -- Idempotent retry: return the existing linked project, never create a second.
  select id into v_project_id
    from public.projects
   where service_request_id = v_request.id;

  if v_project_id is not null then
    if v_request.status <> 'approved' then
      raise exception 'Request/project link is inconsistent; manual reconciliation required'
        using errcode = '55000';
    end if;
    return v_project_id;
  end if;

  if v_request.status <> 'awaiting_approval' then
    raise exception 'Request is not awaiting approval'
      using errcode = '55000';
  end if;

  insert into public.projects (
    client_id, title, description, stage, origin, service_request_id,
    service_key, service_category, priority, assigned_admin_id
  ) values (
    v_request.client_id,
    v_request.title,
    coalesce(nullif(v_request.brief, ''), v_request.service_name_snapshot),
    'Planning',
    'client_request',
    v_request.id,
    v_request.service_key,
    v_request.service_category,
    'normal',
    v_request.assigned_admin_id
  )
  returning id into v_project_id;

  update public.service_requests
     set status = 'approved',
         decision_at = now(),
         updated_at = now()
   where id = v_request.id;

  insert into public.service_request_events (
    request_id, event_type, from_status, to_status,
    actor_user_id, actor_role, body, visibility, metadata
  ) values (
    v_request.id,
    'status_changed',
    'awaiting_approval',
    'approved',
    p_actor_user_id,
    p_actor_role,
    'Your request has been approved and a project has been created.',
    'client_visible',
    jsonb_build_object('project_id', v_project_id)
  );

  if p_actor_role = 'admin' then
    insert into public.service_request_events (
      request_id, event_type, from_status, to_status,
      actor_user_id, actor_role, body, visibility
    ) values (
      v_request.id,
      'decision_recorded',
      'awaiting_approval',
      'approved',
      p_actor_user_id,
      'admin',
      btrim(p_external_decision_reason),
      'internal'
    );
  end if;

  insert into public.project_activity (
    project_id, actor_user_id, actor_role, event_type, body, visibility, metadata
  ) values (
    v_project_id,
    p_actor_user_id,
    p_actor_role,
    'project_created',
    'Project created from an approved service request.',
    'client_visible',
    jsonb_build_object('service_request_id', v_request.id)
  );

  return v_project_id;
end;
$function$;

revoke all on function public.approve_service_request_and_create_project(
  uuid, uuid, text, text
) from public, anon, authenticated;
grant execute on function public.approve_service_request_and_create_project(
  uuid, uuid, text, text
) to service_role;

-- ---------------------------------------------------------------------------
-- 10. RLS and least-privilege Data API grants
-- ---------------------------------------------------------------------------

alter table public.service_requests enable row level security;
alter table public.service_request_events enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_messages enable row level security;
alter table public.project_activity enable row level security;

create policy service_requests_read_own_or_admin
  on public.service_requests
  for select to authenticated
  using (
    (select public.is_admin())
    or client_id = (select public.get_current_client_id())
  );

create policy service_request_events_read_visible_or_admin
  on public.service_request_events
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      visibility = 'client_visible'
      and exists (
        select 1
          from public.service_requests sr
         where sr.id = service_request_events.request_id
           and sr.client_id = (select public.get_current_client_id())
      )
    )
  );

create policy project_milestones_read_visible_or_admin
  on public.project_milestones
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      client_visible = true
      and exists (
        select 1
          from public.projects p
         where p.id = project_milestones.project_id
           and p.client_id = (select public.get_current_client_id())
      )
    )
  );

create policy project_messages_read_visible_or_admin
  on public.project_messages
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      visibility = 'client_visible'
      and exists (
        select 1
          from public.projects p
         where p.id = project_messages.project_id
           and p.client_id = (select public.get_current_client_id())
      )
    )
  );

create policy project_activity_read_visible_or_admin
  on public.project_activity
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      visibility = 'client_visible'
      and exists (
        select 1
          from public.projects p
         where p.id = project_activity.project_id
           and p.client_id = (select public.get_current_client_id())
      )
    )
  );

-- No anon access and no direct browser writes. All mutations go through
-- authenticated server routes which validate actor, role, ownership and parent.
revoke all on public.service_requests,
              public.service_request_events,
              public.project_milestones,
              public.project_messages,
              public.project_activity
  from public, anon, authenticated;

grant select on public.service_requests,
                public.service_request_events,
                public.project_milestones,
                public.project_messages,
                public.project_activity
  to authenticated;

grant select, insert, update, delete on public.service_requests,
                                         public.service_request_events,
                                         public.project_milestones,
                                         public.project_messages,
                                         public.project_activity
  to service_role;

comment on table public.service_requests is
  'Authenticated client-owned service requests; not approved projects or CRM leads.';
comment on table public.service_request_events is
  'Append-only request lifecycle and communication history; internal events are admin-only.';
comment on table public.project_milestones is
  'Weighted project milestones; progress is derived from completed milestone weights.';
comment on table public.project_messages is
  'Append-only project discussion; internal messages are admin-only.';
comment on table public.project_activity is
  'Append-only project activity history with explicit client/internal visibility.';

commit;
