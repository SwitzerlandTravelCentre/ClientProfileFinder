-- These two grants are consumed once, after Supabase verifies the email.
create table public.pending_staff_activation (
  email text primary key check (public.staff_email_allowed(email))
);
alter table public.pending_staff_activation enable row level security;
revoke all on public.pending_staff_activation from public, anon, authenticated, service_role;

insert into public.pending_staff_activation (email) values
  ('fabian.bryner@stc.ch'), ('markus.kohli@stc.ch');

create function public.activate_pending_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is null or not public.staff_email_allowed(new.email) then
    return new;
  end if;

  delete from public.pending_staff_activation where email = lower(new.email);
  if found then
    insert into public.staff_users (auth_user_id, role, active)
    values (new.id, 'sales', true)
    on conflict (auth_user_id) do update set active = true, updated_at = now();
  end if;
  return new;
end
$$;
revoke all on function public.activate_pending_staff() from public, anon, authenticated, service_role;

create trigger activate_pending_staff after insert or update of email_confirmed_at, email
on auth.users for each row execute function public.activate_pending_staff();

-- Cover users who verified before this migration acquired the Auth table lock.
with claimed as (
  delete from public.pending_staff_activation p using auth.users u
  where p.email = lower(u.email) and u.email_confirmed_at is not null
  returning u.id
)
insert into public.staff_users (auth_user_id, role, active)
select id, 'sales', true from claimed
on conflict (auth_user_id) do update set active = true, updated_at = now();
