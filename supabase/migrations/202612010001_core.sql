create table public.agent_accounts (
 id uuid primary key default gen_random_uuid(), auth_user_id uuid unique not null references auth.users(id),
 email text not null, name text check(length(name)<=120), agency_name text check(length(agency_name)<=200), phone text check(length(phone)<=50),
 preferred_contact_method text check(preferred_contact_method in ('email','call','either')),
 status_update_emails_enabled boolean not null default false, next_reference integer not null default 0,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.staff_users (id uuid primary key default gen_random_uuid(),auth_user_id uuid unique not null references auth.users(id),role text not null check(role in ('sales','admin')),active boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table public.client_profiles (
 id uuid primary key default gen_random_uuid(),agent_id uuid not null references public.agent_accounts(id),display_name text not null check(length(display_name) between 1 and 120),
 client_reference_number integer not null,notes text not null default '' check(length(notes)<=3000),
 slider_answers jsonb not null default '{}',slider_config_version integer not null default 1,
 generated_description text not null check(length(generated_description)<=6000),edited_description text check(length(edited_description)<=6000),
 description_mode text not null default 'generated' check(description_mode in ('generated','custom')),
 description_template_version integer not null default 1,description_history jsonb not null default '[]',
 status text not null default 'active' check(status in ('active','archived')),version integer not null default 1,
 idempotency_key uuid not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(agent_id,client_reference_number),unique(agent_id,idempotency_key)
);
create table public.profile_opportunities (
 id uuid primary key default gen_random_uuid(),client_profile_id uuid unique not null references public.client_profiles(id),
 status text not null default 'new' check(status in ('new','contacted','in_discussion','closed')),
 assigned_staff_id uuid references public.staff_users(id),contact_invitation_at timestamptz not null default now(),
 contact_disclosure_version text not null,source_action text not null check(source_action in ('save_client_profile','create_client_request')),
 first_contacted_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.requests (
 id uuid primary key default gen_random_uuid(),client_profile_id uuid not null references public.client_profiles(id),
 request_type text not null check(request_type in ('consultation','journey')),input_method text not null check(input_method in ('text','saved','custom')),
 title text not null,message text check(length(message)<=3000),
 travel_timing_type text not null check(travel_timing_type in ('unsure','dates','month','spring','summer','autumn','winter')),
 travel_timing_details jsonb not null default '{}',traveller_count_category text not null check(traveller_count_category in ('unsure','1','2','3-4','5+')),
 contact_method text not null check(contact_method in ('call','email','either')),contact_phone text check(length(contact_phone)<=50),
 submitted_profile_snapshot jsonb,submitted_description_snapshot text,submitted_profile_version integer,
 status text not null default 'new' check(status in ('new','contacted','designing','proposal_shared','confirmed','closed_without_booking')),
 assigned_staff_id uuid references public.staff_users(id),idempotency_key uuid not null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(client_profile_id,idempotency_key),
 check(contact_method<>'call' or (contact_phone is not null and contact_phone ~ '^[+0-9 ()-]{6,50}$'))
);
create table public.activities (
 id uuid primary key default gen_random_uuid(),agent_id uuid references public.agent_accounts(id),client_profile_id uuid references public.client_profiles(id),
 opportunity_id uuid references public.profile_opportunities(id),request_id uuid references public.requests(id),actor_user_id uuid references auth.users(id),
 event_type text not null,visibility text not null check(visibility in ('internal','agent_visible')),
 note text check(length(note)<=3000),previous_status text,new_status text,created_at timestamptz not null default now()
);
create table public.notification_events (
 id uuid primary key default gen_random_uuid(),event_type text not null,recipient text not null check(recipient in ('agent','sales')),
 related_agent_id uuid not null references public.agent_accounts(id),related_client_profile_id uuid references public.client_profiles(id),related_request_id uuid references public.requests(id),
 deduplication_key text unique not null,delivery_status text not null default 'pending' check(delivery_status in ('pending','processing','sent','failed','cancelled')),
 attempt_count integer not null default 0,not_before timestamptz not null default now(),last_attempt_at timestamptz,last_error text,provider_message_id text,
 lease_token uuid,created_at timestamptz not null default now(),sent_at timestamptz
);
create table public.rate_limits (key text primary key,count integer not null,expires_at timestamptz not null);
create index profiles_agent on public.client_profiles(agent_id,status);
create index requests_profile on public.requests(client_profile_id,created_at desc);
create index opportunity_status on public.profile_opportunities(status,updated_at);
create index activity_profile on public.activities(client_profile_id,created_at);
create index outbox_due on public.notification_events(delivery_status,not_before);
create index accounts_auth on public.agent_accounts(auth_user_id);
create function public.is_staff() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_users where auth_user_id=auth.uid() and active) and coalesce(auth.jwt()->>'aal','')='aal2'
$$;
create function public.my_agent_id() returns uuid language sql stable security definer set search_path='' as $$select id from public.agent_accounts where auth_user_id=auth.uid()$$;
create function public.valid_answers(a jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text;v jsonb;
begin
 if a is null or jsonb_typeof(a)<>'object' then return false;end if;
 for k,v in select * from jsonb_each(a) loop
 if k not in ('hotel_style','culinary_style','preferred_environment','experience_style','travel_pace','way_of_travelling','daily_rhythm','social_atmosphere','planning_style','meaning_of_luxury') or jsonb_typeof(v)<>'object' or jsonb_typeof(v->'value') is distinct from 'number' or jsonb_typeof(v->'answered') is distinct from 'boolean' then return false;end if;
 if (v->>'value')::numeric not between 0 and 100 or (v->>'value')::numeric<>trunc((v->>'value')::numeric) then return false;end if;
 end loop;return true;
end $$;
alter table public.client_profiles add constraint valid_preferences check(public.valid_answers(slider_answers));
alter table public.requests add constraint valid_snapshot check(submitted_profile_snapshot is null or public.valid_answers(submitted_profile_snapshot));
alter table public.agent_accounts enable row level security;
alter table public.client_profiles enable row level security;
alter table public.requests enable row level security;
alter table public.profile_opportunities enable row level security;
alter table public.staff_users enable row level security;
alter table public.activities enable row level security;
alter table public.notification_events enable row level security;
alter table public.rate_limits enable row level security;
revoke all on all tables in schema public from anon,authenticated;
grant select on public.agent_accounts,public.client_profiles,public.activities to authenticated;
grant select(id,client_profile_id,request_type,input_method,title,message,travel_timing_type,travel_timing_details,traveller_count_category,contact_method,contact_phone,submitted_profile_snapshot,submitted_description_snapshot,submitted_profile_version,status,created_at,updated_at) on public.requests to authenticated;
grant select on public.staff_users to authenticated;
create policy own_account on public.agent_accounts for select to authenticated using(auth_user_id=auth.uid());
create policy own_profiles on public.client_profiles for select to authenticated using(agent_id=public.my_agent_id());
create policy own_requests on public.requests for select to authenticated using(exists(select 1 from public.client_profiles p where p.id=client_profile_id and p.agent_id=public.my_agent_id()));
create policy visible_activities on public.activities for select to authenticated using(visibility='agent_visible' and agent_id=public.my_agent_id());
create policy own_staff on public.staff_users for select to authenticated using(auth_user_id=auth.uid());
create function public.ensure_agent() returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; mail text;
begin
 if auth.uid() is null then raise exception 'Authentication required';end if;
 if exists(select 1 from public.staff_users where auth_user_id=auth.uid()) then raise exception 'Staff accounts cannot create agent profiles';end if;
 select email into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if mail is null then raise exception 'Verified email required';end if;
 insert into public.agent_accounts(auth_user_id,email) values(auth.uid(),mail) on conflict(auth_user_id) do update set email=excluded.email returning id into result;
 return result;
end $$;
create function public.queue_event(kind text,who text,a uuid,p uuid,r uuid,dedup text,delay_seconds integer default 0) returns void language sql security definer set search_path='' as $$
 insert into public.notification_events(event_type,recipient,related_agent_id,related_client_profile_id,related_request_id,deduplication_key,not_before)
 values(kind,who,a,p,r,dedup,now()+make_interval(secs=>delay_seconds)) on conflict(deduplication_key) do nothing
$$;
create function public.agent_command(action text,p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;cp public.client_profiles;result uuid;ref integer;opp uuid;snap jsonb;descr text;oldtext text;
begin
 a:=public.ensure_agent();
 if not public.consume_rate('agent-write-'||a::text,120,60) then raise exception 'Too many requests';end if;
 if action='account' then
 update public.agent_accounts set name=p->>'name',agency_name=p->>'agency_name',phone=p->>'phone',preferred_contact_method=p->>'preferred_contact_method',status_update_emails_enabled=(p->>'status_update_emails_enabled')::boolean,updated_at=now() where id=a;
 return a;
 end if;
 if action='create' then
 if p->>'source' not in ('save_client_profile','create_client_request') or p->>'disclosure' is distinct from 'true' then raise exception 'Contact invitation required';end if;
 -- Lock the account before deduplication and reference allocation.
 perform 1 from public.agent_accounts where id=a for update;
 select id into result from public.client_profiles where agent_id=a and idempotency_key=(p->>'key')::uuid;
 if result is not null then return result;end if;
 update public.agent_accounts set next_reference=next_reference+1,updated_at=now() where id=a returning next_reference into ref;
 insert into public.client_profiles(agent_id,display_name,client_reference_number,notes,slider_answers,generated_description,idempotency_key)
 values(a,coalesce(nullif(trim(p->>'name'),''),'Client '||ref),ref,coalesce(p->>'notes',''),p->'answers',p->>'generated',(p->>'key')::uuid) returning id into result;
 insert into public.profile_opportunities(client_profile_id,contact_disclosure_version,source_action) values(result,'2026-12-v1',p->>'source') returning id into opp;
 insert into public.activities(agent_id,client_profile_id,opportunity_id,actor_user_id,event_type,visibility) values(a,result,opp,auth.uid(),'profile_created','agent_visible');
 perform public.queue_event('profile_saved','sales',a,result,null,'profile-sales-'||result,case when p->>'source'='create_client_request' then 300 else 0 end);
 perform public.queue_event('profile_saved','agent',a,result,null,'profile-agent-'||result,case when p->>'source'='create_client_request' then 300 else 0 end);
 return result;
 end if;
 select * into cp from public.client_profiles where id=coalesce(p->>'id',p->>'profileId')::uuid and agent_id=a for update;
 if cp.id is null then raise exception 'Profile not found';end if;
 if action='update' then
 if (p->>'version')::integer<>cp.version then raise exception 'Profile changed. Reload before saving.';end if;
 oldtext:=case when cp.description_mode='custom' then cp.edited_description else cp.generated_description end;
 update public.client_profiles set display_name=p->>'name',notes=p->>'notes',slider_answers=p->'answers',status=p->>'status',
 generated_description=case when (p->>'refresh')::boolean or cp.description_mode='generated' then p->>'generated' else generated_description end,
 edited_description=case when (p->>'refresh')::boolean then null else p->>'description' end,
 description_mode=case when (p->>'refresh')::boolean then 'generated' when p->>'description' is distinct from oldtext then 'custom' else cp.description_mode end,
 description_history=case when (p->>'refresh')::boolean then description_history||jsonb_build_array(oldtext) else description_history end,
 version=version+1,updated_at=now() where id=cp.id;
 insert into public.activities(agent_id,client_profile_id,actor_user_id,event_type,visibility) values(a,cp.id,auth.uid(),'profile_updated','agent_visible');
 return cp.id;
 end if;
 if action='request' then
 select id into result from public.requests where client_profile_id=cp.id and idempotency_key=(p->>'key')::uuid;
 if result is not null then return result;end if;
 if cp.status='archived' then raise exception 'Unarchive this profile first';end if;
 if p->>'type'='journey' then
 if p->>'timing'='dates' and (coalesce(p->'details'->>'start','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p->'details'->>'end','') !~ '^\d{4}-\d{2}-\d{2}$' or (p->'details'->>'end')::date<(p->'details'->>'start')::date) then raise exception 'Invalid dates';end if;
 if p->>'timing'='month' and coalesce(p->'details'->>'month','') !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid month';end if;
 if p->>'method'='text' and coalesce(p->>'attach','false')<>'true' and trim(coalesce(p->>'message',''))='' and p->>'timing'='unsure' and p->>'count'='unsure' then raise exception 'Describe the journey';end if;
 end if;
 if p->>'method'='custom' then snap:=p->'answers';descr:=p->>'generated';
 elsif p->>'method'='saved' or p->>'attach'='true' then snap:=cp.slider_answers;descr:=case when cp.description_mode='custom' then cp.edited_description else cp.generated_description end;
 end if;
 insert into public.requests(client_profile_id,request_type,input_method,title,message,travel_timing_type,travel_timing_details,traveller_count_category,contact_method,contact_phone,submitted_profile_snapshot,submitted_description_snapshot,submitted_profile_version,idempotency_key)
 values(cp.id,p->>'type',p->>'method',case when p->>'type'='consultation' then 'Client profile discussion' else 'Switzerland journey enquiry' end,p->>'message',p->>'timing',p->'details',p->>'count',p->>'contact',p->>'phone',snap,descr,cp.version,(p->>'key')::uuid) returning id into result;
 if p->>'saveToProfile'='true' and p->>'method'='custom' then
 update public.client_profiles set slider_answers=snap,generated_description=case when description_mode='generated' then descr else generated_description end,version=version+1,updated_at=now() where id=cp.id;
 end if;
 update public.agent_accounts set name=coalesce(nullif(p->>'name',''),name),agency_name=coalesce(nullif(p->>'agency',''),agency_name),phone=coalesce(nullif(p->>'phone',''),phone),updated_at=now() where id=a;
 insert into public.activities(agent_id,client_profile_id,request_id,actor_user_id,event_type,visibility) values(a,cp.id,result,auth.uid(),'request_submitted','agent_visible');
 update public.notification_events set delivery_status='cancelled' where related_client_profile_id=cp.id and event_type='profile_saved' and delivery_status='pending' and not_before>now();
 perform public.queue_event('request_submitted','sales',a,cp.id,result,'request-sales-'||result);
 perform public.queue_event('request_submitted','agent',a,cp.id,result,'request-agent-'||result);
 return result;
 end if;
 raise exception 'Unknown action';
end $$;
create function public.sales_data() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_staff() then raise exception 'Staff MFA required';end if;
 return jsonb_build_object(
 'agents',(select coalesce(jsonb_agg(t),'[]') from public.agent_accounts t),
 'profiles',(select coalesce(jsonb_agg(t),'[]') from public.client_profiles t),
 'opportunities',(select coalesce(jsonb_agg(t),'[]') from public.profile_opportunities t),
 'requests',(select coalesce(jsonb_agg(t),'[]') from public.requests t),
 'activities',(select coalesce(jsonb_agg(t),'[]') from (select * from public.activities order by created_at desc limit 500) t),
 'staff',(select coalesce(jsonb_agg(t),'[]') from public.staff_users t),
 'notifications',(select coalesce(jsonb_agg(t),'[]') from (select id,event_type,delivery_status,attempt_count,created_at from public.notification_events order by created_at desc limit 200) t));
end $$;
create function public.sales_command(action text,p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;pr uuid;a uuid;prev text;rev uuid;opp uuid;owner uuid;
begin
 if not public.is_staff() then raise exception 'Staff MFA required';end if;
 result:=(p->>'id')::uuid;
 if action='staff' then
 if not exists(select 1 from public.staff_users where auth_user_id=auth.uid() and role='admin' and active) then raise exception 'Administrator required';end if;
 if result=auth.uid() then raise exception 'Cannot change own staff access';end if;
 insert into public.staff_users(auth_user_id,role,active) values(result,p->>'role',(p->>'active')::boolean) on conflict(auth_user_id) do update set role=excluded.role,active=excluded.active,updated_at=now();
 insert into public.activities(actor_user_id,event_type,visibility,note) values(auth.uid(),'staff_access_changed','internal',result::text);
 return result;
 end if;
 if action='retry' then
 update public.notification_events set delivery_status='pending',attempt_count=0,not_before=now(),last_error=null where id=result and delivery_status='failed' and created_at>now()-interval '23 hours';
 if not found then raise exception 'Manual reconciliation required for events older than provider deduplication window';end if;
 insert into public.activities(actor_user_id,event_type,visibility,note) values(auth.uid(),'notification_retry','internal',result::text);
 return result;
 end if;
 if action='opportunity' then
 select client_profile_id,status into pr,prev from public.profile_opportunities where id=result for update;opp:=result;
 elsif action='request' then
 select client_profile_id,status into pr,prev from public.requests where id=result for update;rev:=result;
 else raise exception 'Unknown action';end if;
 if pr is null then raise exception 'Record not found';end if;
 select agent_id into a from public.client_profiles where id=pr;
 owner:=nullif(p->>'owner','')::uuid;
 if owner is not null and not exists(select 1 from public.staff_users where id=owner and active) then raise exception 'Active staff owner required';end if;
 if action='opportunity' then
 update public.profile_opportunities set status=p->>'status',assigned_staff_id=owner,first_contacted_at=case when p->>'status' in ('contacted','in_discussion') then coalesce(first_contacted_at,now()) else first_contacted_at end,updated_at=now() where id=result;
 else
 update public.requests set status=p->>'status',assigned_staff_id=owner,updated_at=now() where id=result;
 end if;
 if prev is distinct from p->>'status' then
 insert into public.activities(agent_id,client_profile_id,opportunity_id,request_id,actor_user_id,event_type,visibility,previous_status,new_status)
 values(a,pr,opp,rev,auth.uid(),'status_changed',case when rev is null then 'internal' else 'agent_visible' end,prev,p->>'status');
 if rev is not null and (select status_update_emails_enabled from public.agent_accounts where id=a) then
 perform public.queue_event('status_changed','agent',a,pr,rev,'status-'||gen_random_uuid());
 end if;
 end if;
 insert into public.activities(agent_id,client_profile_id,opportunity_id,request_id,actor_user_id,event_type,visibility,note)
 values(a,pr,opp,rev,auth.uid(),'sales_update','internal',nullif(p->>'note',''));
 return result;
end $$;
create function public.consume_rate(bucket text,maximum integer,seconds integer) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 delete from public.rate_limits where expires_at<now()-interval '1 day';
 insert into public.rate_limits(key,count,expires_at) values(bucket,1,now()+make_interval(secs=>seconds))
 on conflict(key) do update set count=case when public.rate_limits.expires_at<now() then 1 else public.rate_limits.count+1 end,expires_at=case when public.rate_limits.expires_at<now() then excluded.expires_at else public.rate_limits.expires_at end returning count into n;
 return n<=maximum;
end $$;
create function public.claim_notifications() returns setof public.notification_events language plpgsql security definer set search_path='' as $$
begin
 update public.notification_events set delivery_status='failed',last_error='Retry window elapsed; reconcile delivery before retry' where delivery_status in ('pending','processing') and created_at<now()-interval '23 hours';
 return query update public.notification_events set delivery_status='processing',attempt_count=attempt_count+1,last_attempt_at=now(),lease_token=gen_random_uuid()
 where id in(select id from public.notification_events where (delivery_status='pending' and not_before<=now() or delivery_status='processing' and last_attempt_at<now()-interval '10 minutes') and attempt_count<5 order by created_at for update skip locked limit 20) returning *;
end $$;
revoke all on all functions in schema public from public,anon,authenticated;
grant execute on function public.my_agent_id(),public.is_staff(),public.valid_answers(jsonb),public.ensure_agent(),public.agent_command(text,jsonb),public.sales_data(),public.sales_command(text,jsonb) to authenticated;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
