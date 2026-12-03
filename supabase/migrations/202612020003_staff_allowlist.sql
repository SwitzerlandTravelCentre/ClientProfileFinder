-- This list limits staff eligibility only; agent self-registration stays open.
create function public.staff_email_allowed(email text) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(lower(email) = any(array[
  'fabian.bryner@stc.ch',
  'markus.kohli@stc.ch',
  'clemens.bartlome@stc.ch'
 ]), false)
$$;
revoke all on function public.staff_email_allowed(text) from public,anon,authenticated;

-- Check the current verified Auth email, never client metadata or a stale JWT email.
-- This pre-MFA check exposes only the caller's eligibility, not Sales data.
create function public.can_access_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.staff_users s join auth.users u on u.id=s.auth_user_id
  where s.auth_user_id=auth.uid() and s.active
   and u.email_confirmed_at is not null and public.staff_email_allowed(u.email)
 )
$$;
revoke all on function public.can_access_staff() from public,anon,authenticated;
grant execute on function public.can_access_staff() to authenticated;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select public.can_access_staff() and coalesce(auth.jwt()->>'aal','')='aal2'
$$;

-- Also reject activation through sales_command or administrator bootstrap SQL.
-- Existing out-of-list rows retain their audit references but cannot access Sales.
create function public.enforce_staff_allowlist() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.active and not exists(
  select 1 from auth.users u where u.id=new.auth_user_id
   and u.email_confirmed_at is not null and public.staff_email_allowed(u.email)
 ) then raise exception 'Staff email is not allowed or not verified';end if;
 return new;
end
$$;
revoke all on function public.enforce_staff_allowlist() from public,anon,authenticated;
create trigger staff_allowlist before insert or update on public.staff_users
for each row execute function public.enforce_staff_allowlist();
