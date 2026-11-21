-- AVIO CLOUD PM-13: support-message attribution, scoped RPC permissions, and FK indexes.
-- This migration is committed for review; it is not applied to production by this change.

begin;

-- Direct authenticated inserts must identify the real authenticated sender.
-- Server-side service-role ticket routes continue to bypass RLS as intended.
drop policy if exists "Users insert ticket messages" on public.ticket_messages;

create policy "Users insert ticket messages"
  on public.ticket_messages
  for insert
  to authenticated
  with check (
    exists (
      select 1
        from public.support_tickets t
       where t.id = ticket_messages.ticket_id
         and (
           (
             (select public.is_admin())
             and ticket_messages.sender_role = 'admin'
             and ticket_messages.sender_id = (select auth.uid())
             and exists (
               select 1
                 from public.admin_users au
                where au.user_id = (select auth.uid())
                  and au.is_active = true
                  and au.full_name = ticket_messages.sender_name
             )
           )
           or
           (
             t.client_id = (select public.get_current_client_id())
             and ticket_messages.sender_role = 'client'
             and ticket_messages.sender_id = (select auth.uid())
             and exists (
               select 1
                 from public.client_profiles cp
                where cp.id = t.client_id
                  and cp.user_id = (select auth.uid())
                  and cp.status = 'active'
                  and cp.contact_name = ticket_messages.sender_name
             )
           )
         )
    )
  );

-- Keep direct RLS access consistent with the portal's archived-affiliate gate.
-- Archived affiliates may retain commission records, but their active portal identity
-- must no longer resolve through this SECURITY DEFINER helper.
create or replace function public.get_current_affiliate_id()
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  return (
    select id
      from public.affiliates
     where user_id = auth.uid()
       and status = 'Approved'
       and archived_at is null
     limit 1
  );
end;
$function$;

-- This helper intentionally returns only a boolean for the caller's own affiliate
-- commission (or an administrator). Preserve authenticated portal access, while
-- explicitly keeping anonymous and PUBLIC execution disabled.
revoke execute on function public.commission_payment_is_settled(uuid)
  from public, anon;
grant execute on function public.commission_payment_is_settled(uuid)
  to authenticated, service_role;

-- Cover all five foreign keys identified by the live Supabase performance advisor.
create index if not exists project_milestones_created_by_fkey_idx
  on public.project_milestones (created_by);

create index if not exists project_milestones_updated_by_fkey_idx
  on public.project_milestones (updated_by);

create index if not exists projects_service_request_client_fkey_idx
  on public.projects (service_request_id, client_id);

create index if not exists service_requests_client_requester_fkey_idx
  on public.service_requests (client_id, requested_by);

create index if not exists service_requests_requested_by_fkey_idx
  on public.service_requests (requested_by);

commit;
