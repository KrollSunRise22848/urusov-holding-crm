-- Run once in a new Supabase project's SQL Editor.
begin;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null,
 role text not null default 'applicant' check(role in ('owner','deputy','member','applicant'))
);
alter table public.profiles enable row level security;
create function public.crm_role() returns text language sql stable security definer set search_path = public
as $$ select role from public.profiles where id=auth.uid() $$;
create function public.crm_reviewer() returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.crm_role() in ('owner','deputy'),false) $$;
create function public.crm_member() returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.crm_role() in ('owner','deputy','member'),false) $$;
revoke all on function public.crm_role(),public.crm_reviewer(),public.crm_member() from public;
grant execute on function public.crm_role(),public.crm_reviewer(),public.crm_member() to authenticated;
create function public.crm_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
 insert into public.profiles(id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','Участник'));
 return new;
end $$;
create trigger crm_on_signup after insert on auth.users for each row execute function public.crm_signup();
revoke all on function public.crm_signup() from public;
-- Handle users who signed in before installing this schema.
insert into public.profiles(id,display_name) select id,coalesce(raw_user_meta_data->>'full_name',raw_user_meta_data->>'name','Участник') from auth.users on conflict do nothing;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.crm_role()='owner');
create policy profile_roles on public.profiles for update to authenticated using(public.crm_role()='owner' and role<>'owner') with check(public.crm_role()='owner' and role in ('member','deputy','applicant'));
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update(role) on public.profiles to authenticated;
revoke all on public.profiles from anon;

create table public.records (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('contract','report','member','treasury','blacklist','rule','news','application')),
 data jsonb not null check(jsonb_typeof(data)='object'),
 status text not null default 'active' check(status in ('active','completed','pending','approved','rejected')),
 creator uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index records_kind_date on public.records(kind,created_at desc);
create index records_creator on public.records(creator);
create unique index one_open_contract_per_user on public.records(creator,(data->>'contractId'))
 where kind='report' and status<>'approved' and coalesce(data->>'contractId','')<>'';
alter table public.records enable row level security;
revoke all on public.records from anon;
grant select,insert,update,delete on public.records to authenticated;
create policy records_read on public.records for select to authenticated using(
 (public.crm_member() and kind not in ('report','application','blacklist'))
 or public.crm_reviewer()
 or (creator=auth.uid() and (kind='application' or (kind='report' and public.crm_member())))
);
create policy records_insert on public.records for insert to authenticated with check(creator=auth.uid() and (
 public.crm_reviewer() or (kind='application' and status='pending') or (public.crm_member() and kind='report' and status in ('active','pending'))
));
create policy records_update on public.records for update to authenticated using(
 public.crm_reviewer() or (creator=auth.uid() and kind='report' and public.crm_member() and status in ('active','completed','rejected'))
) with check(public.crm_reviewer() or (creator=auth.uid() and kind='report' and public.crm_member() and status in ('completed','pending')));
create policy records_delete on public.records for delete to authenticated using(public.crm_reviewer());

-- Transitions and immutable authorship are enforced on the database, not just in the UI.
create function public.crm_guard_record() returns trigger language plpgsql security definer set search_path = public as $$
declare f jsonb; valid_transition boolean; old_history jsonb;
begin
 if tg_op='UPDATE' then
  if new.id<>old.id or new.kind<>old.kind or new.creator<>old.creator or new.created_at<>old.created_at then raise exception 'Record identity cannot be changed'; end if;
 end if;
 if new.kind='report' then
  if tg_op='INSERT' and new.status not in ('active','pending') then raise exception 'Invalid initial status'; end if;
  if tg_op='UPDATE' then
   valid_transition := (old.creator=auth.uid() and ((old.status='active' and new.status='completed') or (old.status in ('completed','rejected') and new.status='pending')))
    or (public.crm_reviewer() and old.status='pending' and new.status in ('approved','rejected'));
   if not valid_transition then raise exception 'Invalid report transition'; end if;
   if new.data->>'contractId' is distinct from old.data->>'contractId' then raise exception 'Contract cannot be changed'; end if;
   if new.status in ('approved','rejected') and (new.data - 'review' - 'history') is distinct from (old.data - 'review' - 'history') then raise exception 'Review cannot change participant evidence'; end if;
   if new.status not in ('approved','rejected') and new.data->>'review' is distinct from old.data->>'review' then raise exception 'Only reviewers can change review'; end if;
   old_history:=coalesce(old.data->'history','[]'::jsonb);
  else
   old_history:='[]'::jsonb;
   if new.data ? 'review' then raise exception 'Review cannot be supplied on creation'; end if;
  end if;
  if new.status='rejected' and length(trim(coalesce(new.data->>'review','')))=0 then raise exception 'Rejection requires a reason'; end if;
  if coalesce(new.data->>'contractId','')<>'' and tg_op='INSERT' and not exists(select 1 from public.records where id::text=new.data->>'contractId' and kind='contract') then raise exception 'Contract not found'; end if;
  if jsonb_typeof(coalesce(new.data->'files','[]'::jsonb))<>'array' then raise exception 'Invalid files'; end if;
  if jsonb_array_length(coalesce(new.data->'files','[]'::jsonb))>3 then raise exception 'Too many files'; end if;
  if new.status='pending' and jsonb_array_length(coalesce(new.data->'files','[]'::jsonb))=0 then raise exception 'Screenshot required'; end if;
  if new.status in ('active','completed','pending') then
   for f in select * from jsonb_array_elements(coalesce(new.data->'files','[]'::jsonb)) loop
    if split_part(f->>'path','/',1) is distinct from new.creator::text then raise exception 'Invalid evidence owner'; end if;
    if not exists(select 1 from storage.objects where bucket_id='evidence' and name=f->>'path') then raise exception 'Evidence file missing'; end if;
   end loop;
  end if;
  new.data:=jsonb_set(new.data,'{history}',old_history||jsonb_build_array(jsonb_build_object('label',case new.status when 'active' then 'Взял в работу' when 'completed' then 'Выполнил' when 'pending' then 'Сдал на проверку' when 'approved' then 'Подтверждён' else 'Отклонён' end,'by',(select display_name from public.profiles where id=auth.uid()),'at',now(),'userId',auth.uid())));
 end if;
 return new;
end $$;
revoke all on function public.crm_guard_record() from public;
create trigger crm_guard_record before insert or update on public.records for each row execute function public.crm_guard_record();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('evidence','evidence',false,5242880,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy evidence_insert on storage.objects for insert to authenticated with check(bucket_id='evidence' and public.crm_member() and (storage.foldername(name))[1]=auth.uid()::text);
create policy evidence_read on storage.objects for select to authenticated using(bucket_id='evidence' and public.crm_member() and ((storage.foldername(name))[1]=auth.uid()::text or public.crm_reviewer()));
-- No client-side overwrite/delete policy: submitted evidence is retained for review.
commit;

-- After your first Discord login, run separately with your actual UUID from Authentication > Users:
-- update public.profiles set role='owner' where id='YOUR-USER-UUID';

-- Supabase default privileges can grant EXECUTE directly to API roles.
revoke all on function public.crm_role(),public.crm_reviewer(),public.crm_member(),public.crm_signup(),public.crm_guard_record() from anon;
revoke all on function public.crm_signup(),public.crm_guard_record() from authenticated;
