-- Additive Client Finder refinement. Historical request preference snapshots are not rewritten.
create or replace function public.valid_answers(a jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text;v jsonb;
begin
 if a is null or jsonb_typeof(a)<>'object' then return false;end if;
 for k,v in select * from jsonb_each(a) loop
 if k not in ('hotel_style','culinary_style','preferred_environment','experience_style','travel_pace','way_of_travelling','daily_rhythm','social_atmosphere','planning_style','meaning_of_luxury') or jsonb_typeof(v)<>'object' or jsonb_typeof(v->'value') is distinct from 'number' then return false;end if;
 if (v->>'value')::numeric not between 0 and 100 or (v->>'value')::numeric<>trunc((v->>'value')::numeric) then return false;end if;
 if v ? 'isUnknown' then
 if jsonb_typeof(v->'isUnknown') is distinct from 'boolean' or v ? 'answered' then return false;end if;
 elsif jsonb_typeof(v->'answered') is distinct from 'boolean' then return false;end if;
 end loop;return true;
end $$;
create function public.normalize_answers(a jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare result jsonb:='{}';k text;v jsonb;
begin
 if not public.valid_answers(a) then raise exception 'Invalid preferences';end if;
 foreach k in array array['hotel_style','culinary_style','preferred_environment','experience_style','travel_pace','way_of_travelling','daily_rhythm','social_atmosphere','planning_style','meaning_of_luxury'] loop
 v:=a->k;
 result:=result||jsonb_build_object(k,jsonb_build_object('value',coalesce((v->>'value')::integer,50),'isUnknown',coalesce((v->>'isUnknown')::boolean,not coalesce((v->>'answered')::boolean,false))));
 end loop;return result;
end $$;
update public.client_profiles set slider_answers=public.normalize_answers(slider_answers),slider_config_version=2;
alter table public.client_profiles alter column slider_config_version set default 2;
update public.client_profiles set generated_description='No preferences added yet.' where generated_description='Your client''s Switzerland journey can take many forms. Share their preferences and our travel experts will help you explore the possibilities.';

alter table public.requests add column request_number text unique,
 add column original_submission jsonb,
 add column changes_pending_review boolean not null default false,
 add column last_agent_update_at timestamptz,
 add column agent_update_version integer not null default 0,
 add column last_reviewed_at timestamptz,
 add column last_reviewed_by uuid references public.staff_users(id);
create function public.allocate_request_number() returns text language plpgsql volatile security definer set search_path='' as $$
declare candidate text;
begin
 -- Serialize allocation, including backfill, so collision retries are safe across transactions.
 perform pg_advisory_xact_lock(20261202,1);
 loop
 candidate:='SIG-'||translate(substr(replace(gen_random_uuid()::text,'-',''),1,10),'0123456789abcdef','23456789ABCDEFGH');
 if not exists(select 1 from public.requests where request_number=candidate) then return candidate;end if;
 end loop;
end $$;
update public.requests set request_number=public.allocate_request_number(),original_submission=jsonb_build_object(
 'timing',travel_timing_type,'details',travel_timing_details,'count',traveller_count_category,'message',message,
 'contact',contact_method,'phone',contact_phone,'contactDetailsKnown',false);
alter table public.requests alter column request_number set not null,alter column original_submission set not null;
create function public.protect_request_submission() returns trigger language plpgsql security definer set search_path='' as $$
declare a public.agent_accounts;c public.client_profiles;
begin
 if TG_OP='INSERT' then
 new.request_number:=public.allocate_request_number();
 select * into c from public.client_profiles where id=new.client_profile_id;
 select * into a from public.agent_accounts where id=c.agent_id;
 new.original_submission:=jsonb_build_object('timing',new.travel_timing_type,'details',new.travel_timing_details,'count',new.traveller_count_category,'message',new.message,'contact',new.contact_method,'phone',new.contact_phone,'agentName',a.name,'agency',a.agency_name,'email',a.email,'clientName',c.display_name,'contactDetailsKnown',true);
 elsif new.request_number is distinct from old.request_number or new.original_submission is distinct from old.original_submission or new.submitted_profile_snapshot is distinct from old.submitted_profile_snapshot or new.submitted_description_snapshot is distinct from old.submitted_description_snapshot or new.submitted_profile_version is distinct from old.submitted_profile_version or new.message is distinct from old.message or new.client_profile_id is distinct from old.client_profile_id or new.created_at is distinct from old.created_at or new.contact_method is distinct from old.contact_method or new.contact_phone is distinct from old.contact_phone or new.idempotency_key is distinct from old.idempotency_key or new.request_type is distinct from old.request_type or new.input_method is distinct from old.input_method then
 raise exception 'Original submission is immutable';end if;
 return new;
end $$;
create trigger protect_submission before insert or update on public.requests for each row execute function public.protect_request_submission();
create table public.request_updates (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.requests(id),
 agent_id uuid not null references public.agent_accounts(id), actor_user_id uuid not null references auth.users(id),
 update_type text not null check(update_type in ('details_changed','note_added')),changes jsonb not null default '{}',
 note text, idempotency_key uuid not null,created_at timestamptz not null default now(),unique(request_id,idempotency_key),
 check((update_type='note_added' and length(trim(note)) between 1 and 3000 and changes='{}') or (update_type='details_changed' and note is null and changes<>'{}'))
);
create index request_updates_history on public.request_updates(request_id,created_at);
alter table public.request_updates enable row level security;
grant select on public.request_updates to authenticated;
grant all on public.request_updates to service_role;
create policy own_request_updates on public.request_updates for select to authenticated using(agent_id=public.my_agent_id() and exists(select 1 from public.requests r join public.client_profiles c on c.id=r.client_profile_id where r.id=request_id and c.agent_id=public.my_agent_id()));
create function public.immutable_request_update() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Request history is append-only';end $$;
create trigger immutable_request_history before update or delete on public.request_updates for each row execute function public.immutable_request_update();
alter table public.notification_events add column request_update_id uuid references public.request_updates(id);
grant select(request_number,original_submission,changes_pending_review,last_agent_update_at,agent_update_version,last_reviewed_at) on public.requests to authenticated;
create function public.validate_request_timing(kind text,details jsonb,travellers text) returns jsonb language plpgsql immutable set search_path='' as $$
begin
 if kind is null or kind not in ('unsure','dates','month','spring','summer','autumn','winter') or travellers is null or travellers not in ('unsure','1','2','3-4','5+') or jsonb_typeof(details) is distinct from 'object' then raise exception 'Invalid request details';end if;
 if kind='dates' then
 if coalesce(details->>'start','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(details->>'end','') !~ '^\d{4}-\d{2}-\d{2}$' or (details->>'end')::date<(details->>'start')::date then raise exception 'Invalid dates';end if;
 return jsonb_build_object('start',details->>'start','end',details->>'end');
 elsif kind='month' then
 if coalesce(details->>'month','') !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid month';end if;
 return jsonb_build_object('month',details->>'month');
 elsif kind in ('spring','summer','autumn','winter') and nullif(details->>'year','') is not null then
 if details->>'year' !~ '^20[0-9]{2}$' then raise exception 'Invalid year';end if;
 return jsonb_build_object('year',details->>'year');
 end if;return '{}';
end $$;
-- A save is an opportunity, not an urgent case. Cancel unsent legacy save emails.
update public.notification_events set delivery_status='cancelled' where event_type='profile_saved' and delivery_status='pending';
create or replace function public.agent_command(action text,p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;cp public.client_profiles;result uuid;ref integer;opp uuid;snap jsonb;descr text;oldtext text;rr public.requests;change_id uuid;delta jsonb;clean_details jsonb;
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
 values(a,coalesce(nullif(trim(p->>'name'),''),'Client '||ref),ref,coalesce(p->>'notes',''),public.normalize_answers(p->'answers'),p->>'generated',(p->>'key')::uuid) returning id into result;
 insert into public.profile_opportunities(client_profile_id,contact_disclosure_version,source_action) values(result,'2026-12-v2',p->>'source') returning id into opp;
 insert into public.activities(agent_id,client_profile_id,opportunity_id,actor_user_id,event_type,visibility) values(a,result,opp,auth.uid(),'profile_created','agent_visible');
 return result;
 end if;
 if action in ('request_update','request_note') then
 select * into rr from public.requests where id=(p->>'requestId')::uuid and exists(select 1 from public.client_profiles c where c.id=client_profile_id and c.agent_id=a) for update;
 if rr.id is null then raise exception 'Request not found';end if;
 if exists(select 1 from public.request_updates where request_id=rr.id and idempotency_key=(p->>'key')::uuid) then return rr.id;end if;
 if rr.status not in ('new','contacted','designing','proposal_shared') then raise exception 'Request is closed';end if;
 if (p->>'version')::integer is distinct from rr.agent_update_version then raise exception 'Request changed. Reload before saving.';end if;
 delta:='{}';
 if action='request_update' then
 clean_details:=public.validate_request_timing(p->>'timing',p->'details',p->>'count');
 if rr.travel_timing_type is distinct from p->>'timing' or rr.travel_timing_details is distinct from clean_details then
 delta:=delta||jsonb_build_object('timing',jsonb_build_object('before',jsonb_build_object('type',rr.travel_timing_type,'details',rr.travel_timing_details),'after',jsonb_build_object('type',p->>'timing','details',clean_details)));end if;
 if rr.traveller_count_category is distinct from p->>'count' then delta:=delta||jsonb_build_object('travellers',jsonb_build_object('before',rr.traveller_count_category,'after',p->>'count'));end if;
 if delta='{}' then return rr.id;end if;
 update public.requests set travel_timing_type=p->>'timing',travel_timing_details=clean_details,traveller_count_category=p->>'count' where id=rr.id;
 else
 if length(trim(coalesce(p->>'note',''))) not between 1 and 3000 then raise exception 'Enter a note (up to 3000 characters)';end if;
 end if;
 insert into public.request_updates(request_id,agent_id,actor_user_id,update_type,changes,note,idempotency_key)
 values(rr.id,a,auth.uid(),case when action='request_note' then 'note_added' else 'details_changed' end,delta,case when action='request_note' then trim(p->>'note') end,(p->>'key')::uuid) returning id into change_id;
 update public.requests set changes_pending_review=true,last_agent_update_at=now(),agent_update_version=agent_update_version+1,updated_at=now() where id=rr.id;
 insert into public.notification_events(event_type,recipient,related_agent_id,related_client_profile_id,related_request_id,request_update_id,deduplication_key)
 values('request_updated','sales',a,rr.client_profile_id,rr.id,change_id,'request-update-'||change_id);
 return rr.id;
 end if;
 select * into cp from public.client_profiles where id=coalesce(p->>'id',p->>'profileId')::uuid and agent_id=a for update;
 if cp.id is null then raise exception 'Profile not found';end if;
 if action='update' then
 if (p->>'version')::integer<>cp.version then raise exception 'Profile changed. Reload before saving.';end if;
 oldtext:=case when cp.description_mode='custom' then cp.edited_description else cp.generated_description end;
 if not coalesce((p->>'refresh')::boolean,false) and cp.display_name=p->>'name' and cp.notes=p->>'notes' and cp.slider_answers=public.normalize_answers(p->'answers') and cp.status=p->>'status' and oldtext=p->>'description' then return cp.id;end if;
 update public.client_profiles set display_name=p->>'name',notes=p->>'notes',slider_answers=public.normalize_answers(p->'answers'),slider_config_version=2,status=p->>'status',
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
 clean_details:=public.validate_request_timing(p->>'timing',p->'details',p->>'count');
 snap:=cp.slider_answers;
 descr:=case when cp.description_mode='custom' then cp.edited_description else cp.generated_description end;
 if trim(coalesce(p->>'message',''))='' and p->>'timing'='unsure' and p->>'count'='unsure'
 and not exists(select 1 from jsonb_each(snap) s where coalesce((s.value->>'isUnknown')::boolean,not coalesce((s.value->>'answered')::boolean,false))=false)
 and (cp.description_mode<>'custom' or trim(coalesce(descr,''))='') then raise exception 'Add a short message';end if;
 if p ? 'clientName' and (p->>'clientName' is null or length(trim(p->>'clientName')) not between 1 and 120) then raise exception 'Invalid client name';end if;
 if p ? 'clientName' and trim(p->>'clientName') is distinct from cp.display_name then
 update public.client_profiles set display_name=trim(p->>'clientName'),version=version+1,updated_at=now() where id=cp.id;
 end if;
 insert into public.requests(client_profile_id,request_type,input_method,title,message,travel_timing_type,travel_timing_details,traveller_count_category,contact_method,contact_phone,submitted_profile_snapshot,submitted_description_snapshot,submitted_profile_version,idempotency_key)
 values(cp.id,p->>'type','saved','Request',coalesce(p->>'message',''),p->>'timing',clean_details,p->>'count',p->>'contact',coalesce(nullif(p->>'phone',''),(select phone from public.agent_accounts where id=a),''),snap,descr,cp.version,(p->>'key')::uuid) returning id into result;
 insert into public.activities(agent_id,client_profile_id,request_id,actor_user_id,event_type,visibility) values(a,cp.id,result,auth.uid(),'request_submitted','agent_visible');
 update public.notification_events set delivery_status='cancelled' where related_client_profile_id=cp.id and event_type='profile_saved' and delivery_status='pending' and not_before>now();
 perform public.queue_event('request_submitted','sales',a,cp.id,result,'request-sales-'||result);
 perform public.queue_event('request_submitted','agent',a,cp.id,result,'request-agent-'||result);
 return result;
 end if;
 raise exception 'Unknown action';
end $$;
create or replace function public.sales_command(action text,p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;pr uuid;a uuid;prev text;rev uuid;opp uuid;owner uuid;
begin
 if not public.is_staff() then raise exception 'Staff MFA required';end if;
 result:=(p->>'id')::uuid;
 if action='review' then
 perform 1 from public.requests where id=result for update;
 if not found then raise exception 'Request not found';end if;
 if (select agent_update_version from public.requests where id=result) is distinct from (p->>'version')::integer then raise exception 'New updates arrived. Reload before reviewing.';end if;
 update public.requests set changes_pending_review=false,last_reviewed_at=now(),last_reviewed_by=(select id from public.staff_users where auth_user_id=auth.uid()) where id=result and changes_pending_review;
 if found then
 insert into public.activities(agent_id,client_profile_id,request_id,actor_user_id,event_type,visibility)
 select c.agent_id,c.id,result,auth.uid(),'changes_reviewed','agent_visible' from public.requests r join public.client_profiles c on c.id=r.client_profile_id where r.id=result;
 end if;
 return result;
 end if;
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
create or replace function public.sales_data() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_staff() then raise exception 'Staff MFA required';end if;
 return jsonb_build_object(
 'request_updates',(select coalesce(jsonb_agg(t),'[]') from public.request_updates t),
 'agents',(select coalesce(jsonb_agg(t),'[]') from public.agent_accounts t),
 'profiles',(select coalesce(jsonb_agg(t),'[]') from public.client_profiles t),
 'opportunities',(select coalesce(jsonb_agg(t),'[]') from public.profile_opportunities t),
 'requests',(select coalesce(jsonb_agg(t),'[]') from public.requests t),
 'activities',(select coalesce(jsonb_agg(t),'[]') from (select * from public.activities order by created_at desc limit 500) t),
 'staff',(select coalesce(jsonb_agg(t),'[]') from (select s.*,u.email from public.staff_users s join auth.users u on u.id=s.auth_user_id) t),
 'notifications',(select coalesce(jsonb_agg(t),'[]') from (select id,event_type,delivery_status,attempt_count,created_at from public.notification_events order by created_at desc limit 200) t));
end $$;

revoke all on function public.normalize_answers(jsonb),public.allocate_request_number(),public.protect_request_submission(),public.immutable_request_update(),public.validate_request_timing(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.normalize_answers(jsonb),public.allocate_request_number(),public.validate_request_timing(text,jsonb,text) to service_role;
