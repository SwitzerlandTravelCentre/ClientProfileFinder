-- Run ONLY in the Supabase SQL editor as a database administrator.
-- First create/invite the intended staff Auth user in the Supabase dashboard.
-- Verify their email first. Only fabian.bryner@stc.ch, markus.kohli@stc.ch
-- and clemens.bartlome@stc.ch can be activated (enforced by SQL).
-- Replace the UUID below with that user's ID. Do not use public user metadata.
-- Initial setup must be independently authorised. The staff member then enrols in MFA.
insert into public.staff_users(auth_user_id,role,active)
values ('REPLACE-WITH-AUTH-USER-UUID'::uuid,'admin',true)
on conflict(auth_user_id) do update set role='admin',active=true,updated_at=now();
