-- AVIO CLOUD: shared, atomic rate-limit counters for serverless instances.
-- Sensitive request keys are hashed by the application before they are stored.

create table if not exists public.api_rate_limits (
  key_hash text primary key
    check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  total_hits integer not null check (total_hits > 0),
  expires_at timestamptz not null
);

create index if not exists api_rate_limits_expires_at_idx
  on public.api_rate_limits (expires_at);

alter table public.api_rate_limits enable row level security;

revoke all on table public.api_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.api_rate_limits to service_role;

create or replace function public.increment_api_rate_limit(
  p_key_hash text,
  p_window_ms integer
)
returns table(total_hits integer, reset_time timestamptz)
language plpgsql
security invoker
set search_path to pg_catalog, public, pg_temp
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_total_hits integer;
  v_reset_time timestamptz;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit key hash.' using errcode = '22023';
  end if;

  if p_window_ms is null or p_window_ms < 1000 or p_window_ms > 86400000 then
    raise exception 'Invalid rate-limit window.' using errcode = '22023';
  end if;

  insert into public.api_rate_limits (
    key_hash, window_started_at, total_hits, expires_at
  )
  values (
    p_key_hash,
    v_now,
    1,
    v_now + (p_window_ms * interval '1 millisecond')
  )
  on conflict (key_hash) do update
  set
    total_hits = case
      when public.api_rate_limits.expires_at <= v_now then 1
      else public.api_rate_limits.total_hits + 1
    end,
    window_started_at = case
      when public.api_rate_limits.expires_at <= v_now then v_now
      else public.api_rate_limits.window_started_at
    end,
    expires_at = case
      when public.api_rate_limits.expires_at <= v_now
        then v_now + (p_window_ms * interval '1 millisecond')
      else public.api_rate_limits.expires_at
    end
  returning public.api_rate_limits.total_hits, public.api_rate_limits.expires_at
    into v_total_hits, v_reset_time;

  -- Opportunistic cleanup prevents abandoned IP/email hashes accumulating indefinitely.
  if random() < 0.005 then
    delete from public.api_rate_limits
    where expires_at < v_now - interval '1 day';
  end if;

  return query select v_total_hits, v_reset_time;
end;
$function$;

revoke all on function public.increment_api_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.increment_api_rate_limit(text, integer) to service_role;

comment on table public.api_rate_limits is
  'Hashed request keys and atomic request counters used by AVIO CLOUD serverless rate limiting.';
