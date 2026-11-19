-- PM-12 isolated runtime and security assertions.
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'client-a@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'client-b@example.test'),
  ('10000000-0000-4000-8000-000000000003', 'admin@example.test');

insert into public.client_profiles (id, user_id, business_name, contact_name, email)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Client A', 'A User', 'a@example.test'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Client B', 'B User', 'b@example.test');

insert into public.admin_users (id, user_id, email, full_name, role, is_active)
values ('30000000-0000-4000-8000-000000000001',
        '10000000-0000-4000-8000-000000000003',
        'admin@example.test', 'Test Admin', 'super_admin', true);

insert into public.service_requests (
  id, client_id, requested_by, service_key, service_category,
  service_name_snapshot, title, brief, status, idempotency_key
) values (
  '40000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'website-design', 'Design', 'Website Design',
  'Client A website', 'Build a website', 'awaiting_approval', 'test-key-a'
);

insert into public.service_request_events (
  request_id, event_type, actor_user_id, actor_role, body, visibility
) values
  ('40000000-0000-4000-8000-000000000001', 'system', null, 'system', 'Visible event', 'client_visible'),
  ('40000000-0000-4000-8000-000000000001', 'internal_note', '10000000-0000-4000-8000-000000000003', 'admin', 'Internal note', 'internal');

insert into public.service_requests (
  id, client_id, requested_by, service_key, service_category,
  service_name_snapshot, title, brief, status, idempotency_key
) values (
  '40000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  'custom-development', 'Development', 'Custom Development',
  'Client B platform', 'Build an internal platform', 'awaiting_approval', 'test-key-b'
);

update public.client_profiles
   set status = 'suspended'
 where id = '20000000-0000-4000-8000-000000000002';

-- Run the privileged approval as service_role, twice, and assert one project.
set role service_role;
do $$
declare
  first_project uuid;
  retry_project uuid;
  project_count integer;
begin
  first_project := public.approve_service_request_and_create_project(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'client',
    null
  );
  retry_project := public.approve_service_request_and_create_project(
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'client',
    null
  );
  if first_project is distinct from retry_project then
    raise exception 'Approval retry returned a different project';
  end if;
  select count(*) into project_count
    from public.projects
   where service_request_id = '40000000-0000-4000-8000-000000000001';
  if project_count <> 1 then
    raise exception 'Expected exactly one project, found %', project_count;
  end if;

  insert into public.project_messages (project_id, actor_user_id, actor_role, body, visibility)
  values
    (first_project, '10000000-0000-4000-8000-000000000001', 'client', 'Client-visible message', 'client_visible'),
    (first_project, '10000000-0000-4000-8000-000000000003', 'admin', 'Internal project note', 'internal');

  insert into public.project_activity (project_id, actor_user_id, actor_role, event_type, body, visibility)
  values
    (first_project, '10000000-0000-4000-8000-000000000003', 'admin', 'internal_test', 'Internal activity', 'internal');

  begin
    perform public.approve_service_request_and_create_project(
      '40000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000002',
      'client', null
    );
    raise exception 'Cross-client approval unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.approve_service_request_and_create_project(
      '40000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      'admin', 'Claimed external approval'
    );
    raise exception 'Unauthorised admin approval unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.approve_service_request_and_create_project(
      '40000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000002',
      'client', null
    );
    raise exception 'Suspended client approval unexpectedly succeeded';
  exception when insufficient_privilege then
    null;
  end;
end
$$;

-- Append-only history must reject mutation even for the privileged server role.
do $$
begin
  begin
    update public.service_request_events
       set body = 'tampered'
     where event_type = 'system';
    raise exception 'Append-only request-event UPDATE unexpectedly succeeded';
  exception when sqlstate '55000' then
    null;
  end;
  begin
    update public.project_messages set body = 'tampered'
     where visibility = 'client_visible';
    raise exception 'Append-only project-message UPDATE unexpectedly succeeded';
  exception when sqlstate '55000' then
    null;
  end;
  begin
    update public.project_activity set body = 'tampered'
     where visibility = 'internal';
    raise exception 'Append-only project-activity UPDATE unexpectedly succeeded';
  exception when sqlstate '55000' then
    null;
  end;
end;
$$;
reset role;
update public.client_profiles
   set status = 'active'
 where id = '20000000-0000-4000-8000-000000000002';

-- Database invariants: origin/request pairing and same-client document FK.
do $$
declare
  client_a_project uuid;
begin
  select id into client_a_project
    from public.projects
   where client_id = '20000000-0000-4000-8000-000000000001';

  begin
    insert into public.projects (client_id, title, origin, service_request_id)
    values ('20000000-0000-4000-8000-000000000001', 'Invalid project',
            'client_request', null);
    raise exception 'Origin/request consistency check unexpectedly allowed invalid row';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.client_documents (
      client_id, title, document_type, original_file_name, storage_path,
      mime_type, file_size_bytes, project_id
    ) values (
      '20000000-0000-4000-8000-000000000002', 'Wrong owner', 'Proposal',
      'proposal.pdf', 'client-b/wrong-owner.pdf', 'application/pdf', 100,
      client_a_project
    );
    raise exception 'Cross-client project/document link unexpectedly succeeded';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

-- Least privilege: authenticated can read, but cannot write or execute approval.
do $$
begin
  if has_table_privilege('authenticated', 'public.service_requests', 'INSERT') then
    raise exception 'authenticated unexpectedly has INSERT on service_requests';
  end if;
  if has_function_privilege('authenticated',
      'public.approve_service_request_and_create_project(uuid,uuid,text,text)', 'EXECUTE') then
    raise exception 'authenticated unexpectedly can execute approval function';
  end if;
  if not has_function_privilege('service_role',
      'public.approve_service_request_and_create_project(uuid,uuid,text,text)', 'EXECUTE') then
    raise exception 'service_role cannot execute approval function';
  end if;
end;
$$;

-- Client A sees only their request and client-visible events/messages.
set test.client_id = '20000000-0000-4000-8000-000000000001';
set test.is_admin = 'false';
set role authenticated;
do $$
declare
  request_count integer;
  event_count integer;
  message_count integer;
  activity_count integer;
begin
  select count(*) into request_count from public.service_requests;
  select count(*) into event_count from public.service_request_events;
  select count(*) into message_count from public.project_messages;
  select count(*) into activity_count from public.project_activity;
  if request_count <> 1 or event_count <> 2 or message_count <> 1 or activity_count <> 1 then
    raise exception 'Client A visibility mismatch: requests %, events %, messages %, activity %',
      request_count, event_count, message_count, activity_count;
  end if;
end;
$$;
reset role;

-- Client B must not see Client A's request or event history.
set test.client_id = '20000000-0000-4000-8000-000000000002';
set test.is_admin = 'false';
set role authenticated;
do $$
declare
  request_count integer;
  event_count integer;
  message_count integer;
  activity_count integer;
begin
  select count(*) into request_count from public.service_requests;
  select count(*) into event_count from public.service_request_events;
  select count(*) into message_count from public.project_messages;
  select count(*) into activity_count from public.project_activity;
  if request_count <> 1 or event_count <> 0 or message_count <> 0 or activity_count <> 0 then
    raise exception 'Client B visibility mismatch; Client A records leaked or own request missing';
  end if;
end;
$$;
reset role;

-- Admin can see both client-visible and internal request events.
set test.is_admin = 'true';
set role authenticated;
do $$
declare
  request_count integer;
  event_count integer;
  message_count integer;
  activity_count integer;
begin
  select count(*) into request_count from public.service_requests;
  select count(*) into event_count from public.service_request_events;
  select count(*) into message_count from public.project_messages;
  select count(*) into activity_count from public.project_activity;
  if request_count <> 2 or event_count <> 3 or message_count <> 2 or activity_count <> 2 then
    raise exception 'Admin visibility mismatch: requests %, events %, messages %, activity %',
      request_count, event_count, message_count, activity_count;
  end if;
end;
$$;
reset role;


-- Delay Client B's project insert so two independent sessions overlap while
-- the request row is locked; the workflow then asserts one linked project.
create or replace function public.pm12_test_pause_project_insert()
returns trigger
language plpgsql
as $$
begin
  if new.service_request_id = '40000000-0000-4000-8000-000000000002' then
    perform pg_sleep(1);
  end if;
  return new;
end;
$$;

create trigger pm12_test_pause_project_insert
before insert on public.projects
for each row execute function public.pm12_test_pause_project_insert();
