create table public.app_session_activity (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  last_activity_at timestamptz not null
);
alter table public.app_session_activity enable row level security;
revoke all on public.app_session_activity from public, anon, authenticated, service_role;

create function public.app_session_expires_at() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select least(s.created_at + interval '8 hours',
    coalesce(a.last_activity_at, s.created_at) + interval '30 minutes')
  from auth.sessions s
  left join public.app_session_activity a on a.session_id = s.id
  where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
$$;

-- Only explicit activity extends the idle window. Refreshing a JWT or reading
-- the session status never changes it, and an expired session cannot be revived.
create function public.app_session_status(record_activity boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  hard_deadline timestamptz;
  deadline timestamptz;
begin
  if record_activity then
    select s.created_at + interval '8 hours' into hard_deadline from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
    for key share;
    if clock_timestamp() < hard_deadline then
      insert into public.app_session_activity as a (session_id, last_activity_at)
      select (auth.jwt()->>'session_id')::uuid, clock_timestamp()
      where clock_timestamp() < public.app_session_expires_at()
      on conflict (session_id) do update set last_activity_at = clock_timestamp()
      where clock_timestamp() < least(hard_deadline,
        a.last_activity_at + interval '30 minutes');
    end if;
  else
    select s.created_at + interval '8 hours' into hard_deadline from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid();
  end if;
  deadline := public.app_session_expires_at();
  return jsonb_build_object(
    'remainingMs', greatest(0, floor(extract(epoch from deadline - clock_timestamp()) * 1000)::bigint),
    'canExtend', coalesce(deadline < hard_deadline, false)
  );
end
$$;
revoke all on function public.app_session_expires_at(), public.app_session_status(boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.app_session_expires_at(), public.app_session_status(boolean)
  to authenticated;

-- These are the tables with authenticated reads. Restrictive policies also
-- cover direct PostgREST calls using a JWT that has yet to expire.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'agent_accounts', 'client_profiles', 'requests', 'activities', 'staff_users', 'request_updates'
  ] loop
    execute format('create policy active_session on public.%I as restrictive
      for select to authenticated using ((select public.app_session_expires_at()) > statement_timestamp())',
      table_name);
  end loop;
end
$$;

create or replace function public.my_agent_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.agent_accounts
  where auth_user_id = auth.uid() and public.app_session_expires_at() > statement_timestamp()
$$;

create or replace function public.can_access_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.staff_users s join auth.users u on u.id = s.auth_user_id
    where s.auth_user_id = auth.uid() and s.active
      and u.email_confirmed_at is not null and public.staff_email_allowed(u.email)
      and public.app_session_expires_at() > statement_timestamp()
  )
$$;

-- Agent provisioning and writes call ensure_agent. Sales reads and writes
-- already call is_staff, which checks can_access_staff and the MFA level.
create or replace function public.ensure_agent() returns uuid
language plpgsql security definer set search_path = '' as $$
declare result uuid; mail text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.app_session_expires_at() is null
    or public.app_session_expires_at() <= statement_timestamp() then
    raise sqlstate 'PT401' using message = 'Session expired';
  end if;
  -- Serialize provisioning with workspace erasure for this identity.
  perform pg_advisory_xact_lock(2026120202, hashtext(auth.uid()::text));
  if exists(select 1 from public.staff_users where auth_user_id = auth.uid()) then
    raise exception 'Staff accounts cannot create agent profiles';
  end if;
  select email into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'Verified email required'; end if;
  if exists(select 1 from public.agent_erasure_holds where auth_user_id = auth.uid()) then
    raise exception 'Agent workspace is unavailable';
  end if;
  insert into public.agent_accounts(auth_user_id, email) values(auth.uid(), mail)
    on conflict(auth_user_id) do update set email = excluded.email returning id into result;
  return result;
end
$$;
