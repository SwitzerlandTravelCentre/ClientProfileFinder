-- Sales revisions do not change when agents send updates or Sales acknowledges them.
alter table public.requests add column sales_revision integer not null default 0;
alter table public.profile_opportunities add column sales_revision integer not null default 0;
alter table public.notification_events add column requires_reconciliation boolean not null default false;

-- Hold the existing Auth identity between database erasure and Auth admin removal.
create table public.agent_erasure_holds (
  auth_user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.agent_erasure_holds enable row level security;
revoke all on public.agent_erasure_holds from public,anon,authenticated,service_role;

create or replace function public.ensure_agent()
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; mail text;
begin
  if auth.uid() is null then raise exception 'Authentication required';end if;
  -- Serialize provisioning with workspace erasure for this identity.
  perform pg_advisory_xact_lock(2026120202,hashtext(auth.uid()::text));
  if exists(select 1 from public.staff_users where auth_user_id=auth.uid()) then
    raise exception 'Staff accounts cannot create agent profiles';
  end if;
  select email into mail from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if mail is null then raise exception 'Verified email required';end if;
  if exists(select 1 from public.agent_erasure_holds where auth_user_id=auth.uid()) then
    raise exception 'Agent workspace is unavailable';
  end if;
  insert into public.agent_accounts(auth_user_id,email) values(auth.uid(),mail)
    on conflict(auth_user_id) do update set email=excluded.email returning id into result;
  return result;
end $$;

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
 if (p->>'version')::integer is distinct from cp.version then raise exception 'Profile changed. Reload before saving.';end if;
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
declare result uuid;pr uuid;a uuid;prev text;rev uuid;opp uuid;owner uuid;current_revision integer;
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
 update public.notification_events set delivery_status='pending',attempt_count=0,not_before=now(),last_error=null,lease_token=null where id=result and delivery_status='failed' and not requires_reconciliation and created_at>now()-interval '23 hours';
 if not found then raise exception 'Delivery is not eligible for retry. Check whether manual reconciliation is required.';end if;
 insert into public.activities(actor_user_id,event_type,visibility,note) values(auth.uid(),'notification_retry','internal',result::text);
 return result;
 end if;
 if action='opportunity' then
 select client_profile_id,status,sales_revision into pr,prev,current_revision from public.profile_opportunities where id=result for update;opp:=result;
 elsif action='request' then
 select client_profile_id,status,sales_revision into pr,prev,current_revision from public.requests where id=result for update;rev:=result;
 else raise exception 'Unknown action';end if;
 if pr is null then raise exception 'Record not found';end if;
 if (p->>'revision')::integer is distinct from current_revision then
  raise exception using errcode='PT409',message='Sales record changed. Reload before saving.';
 end if;
 select agent_id into a from public.client_profiles where id=pr;
 owner:=nullif(p->>'owner','')::uuid;
 if owner is not null and not exists(select 1 from public.staff_users where id=owner and active) then raise exception 'Active staff owner required';end if;
 if action='opportunity' then
 update public.profile_opportunities set sales_revision=sales_revision+1,status=p->>'status',assigned_staff_id=owner,first_contacted_at=case when p->>'status' in ('contacted','in_discussion') then coalesce(first_contacted_at,now()) else first_contacted_at end,updated_at=now() where id=result;
 else
 update public.requests set sales_revision=sales_revision+1,status=p->>'status',assigned_staff_id=owner,updated_at=now() where id=result;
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
 'notifications',(select coalesce(jsonb_agg(t),'[]') from (select id,event_type,delivery_status,attempt_count,requires_reconciliation,created_at from public.notification_events order by created_at desc limit 200) t));
end $$;

create or replace function public.claim_notifications()
returns setof public.notification_events language plpgsql security definer set search_path='' as $$
begin
  -- A worker may have sent the email before it lost its lease. Stop automatic
  -- and Sales retries when a final attempt expires without an acknowledgement.
  with terminal as (
    select id from public.notification_events
    where (delivery_status='pending' and (attempt_count>=5 or created_at<=now()-interval '23 hours'))
       or (delivery_status='processing' and last_attempt_at<=now()-interval '10 minutes'
           and (attempt_count>=5 or created_at<=now()-interval '23 hours'))
    for update skip locked
  )
  update public.notification_events e set delivery_status='failed', lease_token=null,
    requires_reconciliation=true, last_error='Delivery outcome unknown; reconcile with the provider.'
  from terminal where e.id=terminal.id;

  return query
    with due as (
      select id from public.notification_events
      where ((delivery_status='pending' and not_before<=now())
          or (delivery_status='processing' and last_attempt_at<=now()-interval '10 minutes'))
        and attempt_count<5 and created_at>now()-interval '23 hours'
        and not requires_reconciliation
      order by created_at for update skip locked limit 20
    )
    update public.notification_events e set delivery_status='processing',
      attempt_count=e.attempt_count+1, last_attempt_at=now(), lease_token=gen_random_uuid()
    from due where e.id=due.id returning e.*;
end $$;

-- Run directly as the database owner after verifying the erasure request.
-- Keeping this SECURITY INVOKER prevents application roles from borrowing its permissions.
create function public.erase_agent_workspace(target_agent uuid, expected_auth_user uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare previous_scope text;
begin
  perform pg_advisory_xact_lock(2026120202,hashtext(expected_auth_user::text));
  perform 1 from auth.users where id=expected_auth_user;
  if not found then raise exception 'Auth identity does not exist';end if;
  perform 1 from public.agent_accounts where id=target_agent and auth_user_id=expected_auth_user for update;
  if not found then raise exception 'Agent and Auth identity do not match';end if;
  if exists(select 1 from public.staff_users where auth_user_id=expected_auth_user) then
    raise exception 'Use a separate erasure plan for staff identities';
  end if;
  if exists(select 1 from public.request_updates where actor_user_id=expected_auth_user and agent_id<>target_agent) then
    raise exception 'Auth identity is referenced by another agent history';
  end if;
  insert into public.agent_erasure_holds(auth_user_id) values(expected_auth_user);

  delete from public.notification_events where related_agent_id=target_agent
    or related_client_profile_id in (select id from public.client_profiles where agent_id=target_agent)
    or related_request_id in (select r.id from public.requests r join public.client_profiles c on c.id=r.client_profile_id where c.agent_id=target_agent)
    or request_update_id in (select id from public.request_updates where agent_id=target_agent);
  delete from public.activities where agent_id=target_agent
    or client_profile_id in (select id from public.client_profiles where agent_id=target_agent)
    or request_id in (select r.id from public.requests r join public.client_profiles c on c.id=r.client_profile_id where c.agent_id=target_agent)
    or opportunity_id in (select o.id from public.profile_opportunities o join public.client_profiles c on c.id=o.client_profile_id where c.agent_id=target_agent);
  update public.activities set actor_user_id=null where actor_user_id=expected_auth_user;

  previous_scope:=current_setting('stc.erase_agent',true);
  perform set_config('stc.erase_agent',target_agent::text,true);
  delete from public.request_updates where agent_id=target_agent;
  perform set_config('stc.erase_agent',coalesce(previous_scope,''),true);

  delete from public.requests where client_profile_id in (select id from public.client_profiles where agent_id=target_agent);
  delete from public.profile_opportunities where client_profile_id in (select id from public.client_profiles where agent_id=target_agent);
  delete from public.client_profiles where agent_id=target_agent;
  delete from public.rate_limits where key='agent-write-'||target_agent::text;
  delete from public.agent_accounts where id=target_agent;
end $$;
revoke all on function public.erase_agent_workspace(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.immutable_request_update()
returns trigger language plpgsql set search_path='' as $$
begin
  -- An application role can set a custom setting, so check the caller too.
  if TG_OP='DELETE'
    and current_user=pg_get_userbyid((select proowner from pg_proc where oid='public.erase_agent_workspace(uuid,uuid)'::regprocedure))
    and current_setting('stc.erase_agent',true)=old.agent_id::text then
    return old;
  end if;
  raise exception 'Request history is append-only';
end $$;
