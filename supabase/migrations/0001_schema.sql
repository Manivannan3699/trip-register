-- Trip Register: tables, triggers and Row Level Security.
create schema if not exists private;          -- helpers; never exposed through the API

create type public.app_role as enum ('super_admin', 'admin', 'editor', 'viewer');
create type public.account_status as enum ('pending', 'active', 'disabled');

-- ---------------------------------------------------------------- people
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role public.app_role not null default 'viewer',
  status public.account_status not null default 'pending',
  approved_by uuid, approved_at timestamptz, last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.permissions (key text primary key, label text not null, sort int not null);
create table public.role_permissions (
  role public.app_role not null,
  permission text not null references public.permissions (key) on delete cascade,
  primary key (role, permission)
);
create table public.invitations (
  email text primary key check (email = lower(email)),
  role public.app_role not null, invited_by uuid, created_at timestamptz not null default now(), accepted_at timestamptz
);
create table public.application_settings (
  id boolean primary key default true check (id),
  business_name text not null default 'Trip Register',
  business_address text not null default '',
  business_phone text not null default '',
  registration_mode text not null default 'approval' check (registration_mode in ('invite', 'verified', 'approval')),
  date_format text not null default 'dd-MM-yyyy' check (date_format in ('dd-MM-yyyy', 'dd MMM yyyy', 'yyyy-MM-dd', 'MM/dd/yyyy')),
  time_zone text not null default 'Asia/Kolkata',
  idle_minutes int not null default 120 check (idle_minutes between 5 and 1440),
  updated_at timestamptz not null default now()
);
insert into public.application_settings default values;

insert into public.permissions (key, label, sort) values
 ('trips.view','View trips and dashboard',1), ('trips.create','Add trips',2), ('trips.edit','Edit any trip',3),
 ('trips.edit_own','Edit only trips they added',4), ('trips.delete','Delete trips',5), ('trips.restore','See and restore deleted trips',6),
 ('trips.import','Import from Excel',7), ('trips.export','Export to Excel, CSV and PDF',8), ('reports.view','View reports and data quality',9),
 ('lists.manage','Manage vehicles, places and companies',10), ('audit.view','View the audit log',11),
 ('users.manage','Manage users',12), ('settings.manage','Change system settings and permissions',13);
insert into public.role_permissions
 select r.role::public.app_role, p.key from public.permissions p
 join (values
  ('super_admin', null),
  ('admin', array['trips.view','trips.create','trips.edit','trips.edit_own','trips.delete','trips.restore','trips.import','trips.export','reports.view','lists.manage','audit.view','users.manage']),
  ('editor', array['trips.view','trips.create','trips.edit','trips.edit_own','trips.export','reports.view']),
  ('viewer', array['trips.view','reports.view'])) r(role, keys)
 on r.keys is null or p.key = any (r.keys);

-- ---------------------------------------------------------------- lists (worksheet LIST)
create table public.vehicles      (name text primary key check (name = btrim(name) and name <> ''), active boolean not null default true, created_at timestamptz not null default now());
create table public.locations     (like public.vehicles including all);
create table public.companies     (like public.vehicles including all);
create table public.vehicle_types (like public.vehicles including all);

-- ---------------------------------------------------------------- imports
create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  file_name text not null, mode text not null check (mode in ('skip', 'update', 'insert')),
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  total int not null, inserted int not null default 0, updated int not null default 0, skipped int not null default 0,
  renumbered int not null default 0, failed int not null default 0,
  created_by uuid not null, created_at timestamptz not null default now(), finished_at timestamptz
);

-- ---------------------------------------------------------------- trips (worksheet MAIN)
create table public.trips (
  id bigint generated always as identity primary key,
  s_no int unique check (s_no > 0),                                                        -- S.NO
  trip_date date not null,                                                                 -- DATE
  vehicle_no text references public.vehicles (name) on update cascade,                     -- VEHICLE NO
  from_location text references public.locations (name) on update cascade,                 -- FROM
  to_location text references public.locations (name) on update cascade,                   -- TO
  llr_no text,                                                                             -- LLR NO
  vehicles_diesel text,                                                                    -- All VEHICLES. DIESEL
  vehicle_type text references public.vehicle_types (name) on update cascade,              -- VECHICLE TYPE
  amount numeric(12, 2) check (amount >= 0),                                               -- AMOUNT (when a number)
  amount_note text,                                                                        -- AMOUNT (when text, kept word for word)
  company text references public.companies (name) on update cascade,                       -- COMPANY
  extra_notes text,                                                                        -- unlabelled cells O:T
  crossed_out boolean not null default false,                                              -- strike-through in Excel
  numbered_by_app boolean not null default false,                                          -- imported without a usable S.NO, so its number says nothing about its date
  import_job_id uuid references public.import_jobs (id),
  version int not null default 1,
  created_at timestamptz not null default now(), created_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(), updated_by uuid references public.profiles (id) on delete set null,
  deleted_at timestamptz, deleted_by uuid references public.profiles (id) on delete set null,
  search text generated always as (lower(
    coalesce(s_no::text, '') || ' ' || coalesce(vehicle_no, '') || ' ' || replace(coalesce(vehicle_no, ''), ' ', '') || ' ' ||
    coalesce(from_location, '') || ' ' || coalesce(to_location, '') || ' ' || coalesce(llr_no, '') || ' ' ||
    coalesce(vehicles_diesel, '') || ' ' || coalesce(company, '') || ' ' || coalesce(amount_note, '') || ' ' || coalesce(extra_notes, ''))) stored
);
create index trips_date_idx on public.trips (trip_date desc, s_no desc) where deleted_at is null;
create index trips_vehicle_idx on public.trips (vehicle_no, trip_date);
create index trips_company_idx on public.trips (company, trip_date);
create index trips_route_idx on public.trips (from_location, to_location);
create index trips_to_idx on public.trips (to_location);
create index trips_type_idx on public.trips (vehicle_type);
create index trips_updated_idx on public.trips (updated_at desc);
create index trips_created_idx on public.trips (created_at);
create index trips_job_idx on public.trips (import_job_id);

-- ---------------------------------------------------------------- supporting tables
create table public.audit_logs (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  actor uuid, actor_name text not null default 'System', action text not null, entity text not null, entity_id text,
  summary text not null default '', old_values jsonb, new_values jsonb
);
create index audit_at_idx on public.audit_logs (at desc);
create index audit_entity_idx on public.audit_logs (entity, entity_id, at desc);
create index audit_actor_idx on public.audit_logs (actor, at desc);
create table public.notifications (
  id bigint generated always as identity primary key, user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null, body text not null default '', link text, read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create table public.saved_filters (
  id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (length(name) between 1 and 60), query text not null check (length(query) <= 2000),
  created_at timestamptz not null default now(), unique (user_id, name)
);

-- ---------------------------------------------------------------- helpers
create function private.has_perm(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles u join public.role_permissions r on r.role = u.role
                 where u.id = auth.uid() and u.status = 'active' and r.permission = p) $$;
create function private.my_role() returns public.app_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and status = 'active' $$;
create function private.user_name(p uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(full_name, ''), email) from public.profiles where id = p $$;
create function private.need(p text) returns void language plpgsql stable set search_path = '' as $$
begin if not private.has_perm(p) then raise exception 'You do not have permission to do this.' using errcode = '42501'; end if; end $$;
create function private.today() returns date language sql stable security definer set search_path = '' as $$
  select (now() at time zone (select time_zone from public.application_settings))::date $$;
create function private.audit(p_action text, p_entity text, p_id text, p_summary text, p_old jsonb default null, p_new jsonb default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor, actor_name, action, entity, entity_id, summary, old_values, new_values)
  values (auth.uid(), coalesce(private.user_name(auth.uid()), 'System'), p_action, p_entity, p_id, p_summary, p_old, p_new) $$;
create function private.notify_managers(p_title text, p_body text, p_link text) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, body, link)
  select u.id, p_title, p_body, p_link from public.profiles u join public.role_permissions r on r.role = u.role and r.permission = 'users.manage'
  where u.status = 'active' and u.id is distinct from auth.uid() $$;
-- Run once from the Supabase SQL editor. Not callable through the API.
create function private.make_super_admin(p_email text) returns text language plpgsql set search_path = '' as $$
begin
  update public.profiles set role = 'super_admin', status = 'active', approved_at = now() where email = lower(p_email);
  if not found then return 'No account with that email. Register on the site first.'; end if;
  return 'Done. ' || p_email || ' is now a super admin.';
end $$;

-- ---------------------------------------------------------------- triggers
create function private.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare inv public.invitations; mode text; st public.account_status; nm text := left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80);
begin
  select * into inv from public.invitations where email = lower(new.email) and accepted_at is null;
  select registration_mode into mode from public.application_settings;
  if inv.email is null and mode = 'invite' then raise exception 'Registration is by invitation only.'; end if;
  st := case when inv.email is not null or mode = 'verified' then 'active' else 'pending' end;
  insert into public.profiles (id, email, full_name, role, status, approved_by, approved_at)
  values (new.id, lower(new.email), nm, coalesce(inv.role, 'viewer'), st, inv.invited_by, case when st = 'active' then now() end);
  update public.invitations set accepted_at = now() where email = inv.email;
  if st = 'pending' then perform private.notify_managers('New account waiting for approval', coalesce(nullif(nm, ''), new.email), '/admin/users'); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_new_user();

create function private.trips_before() returns trigger language plpgsql set search_path = '' as $$
begin
  new.vehicle_no := nullif(btrim(new.vehicle_no), ''); new.from_location := nullif(btrim(new.from_location), '');
  new.to_location := nullif(btrim(new.to_location), ''); new.company := nullif(btrim(new.company), '');
  new.vehicle_type := nullif(btrim(new.vehicle_type), ''); new.llr_no := nullif(btrim(new.llr_no), '');
  new.vehicles_diesel := nullif(btrim(new.vehicles_diesel), ''); new.amount_note := nullif(btrim(new.amount_note), '');
  new.extra_notes := nullif(btrim(new.extra_notes), '');
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
    new.updated_by := new.created_by; new.version := 1; new.created_at := now(); new.updated_at := now();
    if new.s_no is null then
      perform pg_catalog.pg_advisory_xact_lock(724001);
      select coalesce(max(s_no), 0) + 1 into new.s_no from public.trips;
    end if;
    return new;
  end if;
  -- list_action('merge') has already checked its own permission and must reach deleted trips too
  if auth.uid() is not null and coalesce(current_setting('app.merging', true), '') <> 'on' then
    if old.deleted_at is null and new.deleted_at is not null then perform private.need('trips.delete'); new.deleted_by := auth.uid(); new.deleted_at := now();
    elsif old.deleted_at is not null and new.deleted_at is null then perform private.need('trips.restore'); new.deleted_by := null;
    elsif old.deleted_at is not null then raise exception 'Restore this trip before editing it.';
    end if;
    -- anything beyond delete/restore needs an edit permission
    if (to_jsonb(new) - '{deleted_at,deleted_by,updated_at,updated_by,version,search}'::text[]) is distinct from
       (to_jsonb(old) - '{deleted_at,deleted_by,updated_at,updated_by,version,search}'::text[])
       and not (private.has_perm('trips.edit') or (private.has_perm('trips.edit_own') and old.created_by = auth.uid())) then
      raise exception 'You do not have permission to edit this trip.' using errcode = '42501'; end if;
  end if;
  if auth.uid() is not null then new.updated_by := auth.uid(); new.created_by := old.created_by; new.import_job_id := old.import_job_id; end if;
  new.s_no := old.s_no; new.created_at := old.created_at; new.updated_at := now(); new.version := old.version + 1;
  return new;
end $$;
create trigger trips_before before insert or update on public.trips for each row execute function private.trips_before();

create function private.trips_after() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; act text; skip text[] := '{search,numbered_by_app,version,updated_at,updated_by,created_at,created_by,deleted_by,import_job_id}';
begin
  n := to_jsonb(new) - skip;
  if tg_op = 'INSERT' then
    if new.import_job_id is null then perform private.audit('CREATE', 'trips', new.id::text, 'Trip ' || new.s_no, null, jsonb_strip_nulls(n)); end if;
    return null;
  end if;
  o := to_jsonb(old) - skip;
  act := case when old.deleted_at is null and new.deleted_at is not null then 'DELETE' when old.deleted_at is not null and new.deleted_at is null then 'RESTORE' else 'UPDATE' end;
  if o = n then return null; end if;
  perform private.audit(act, 'trips', new.id::text, 'Trip ' || new.s_no,
    (select jsonb_object_agg(key, value) from jsonb_each(o) where value is distinct from n -> key),
    (select jsonb_object_agg(key, value) from jsonb_each(n) where value is distinct from o -> key));
  return null;
end $$;
create trigger trips_after after insert or update on public.trips for each row execute function private.trips_after();

create function private.audit_is_append_only() returns trigger language plpgsql as $$ begin raise exception 'The audit log cannot be changed.'; end $$;
create trigger audit_guard before update or delete or truncate on public.audit_logs for each statement execute function private.audit_is_append_only();

-- ---------------------------------------------------------------- Row Level Security
do $$ declare t text; begin
  foreach t in array array['profiles','permissions','role_permissions','invitations','application_settings','vehicles','locations','companies','vehicle_types','import_jobs','trips','audit_logs','notifications','saved_filters'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop; end $$;
grant insert, update on public.trips to authenticated;
grant insert, delete on public.saved_filters to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy own_or_manager on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.has_perm('users.manage')));
create policy read_active on public.permissions for select to authenticated using ((select private.my_role()) is not null);
create policy read_active on public.role_permissions for select to authenticated using ((select private.my_role()) is not null);
create policy managers on public.invitations for select to authenticated using ((select private.has_perm('users.manage')));
create policy read_active on public.application_settings for select to authenticated using ((select private.my_role()) is not null);
create policy read_active on public.vehicles for select to authenticated using ((select private.has_perm('trips.view')));
create policy read_active on public.locations for select to authenticated using ((select private.has_perm('trips.view')));
create policy read_active on public.companies for select to authenticated using ((select private.has_perm('trips.view')));
create policy read_active on public.vehicle_types for select to authenticated using ((select private.has_perm('trips.view')));
create policy importers on public.import_jobs for select to authenticated using ((select private.has_perm('trips.import')));

create policy view_trips on public.trips for select to authenticated using (
  (select private.has_perm('trips.view')) and (deleted_at is null or (select private.has_perm('trips.restore')) or (select private.has_perm('trips.delete'))));
create policy add_trips on public.trips for insert to authenticated with check (
  (select private.has_perm('trips.create')) and created_by = (select auth.uid()) and deleted_at is null and import_job_id is null);
create policy change_trips on public.trips for update to authenticated using (
  (select private.has_perm('trips.edit')) or (select private.has_perm('trips.delete')) or (select private.has_perm('trips.restore'))
  or ((select private.has_perm('trips.edit_own')) and created_by = (select auth.uid())));

create policy read_audit on public.audit_logs for select to authenticated using (
  (select private.has_perm('audit.view')) or (entity = 'trips' and (select private.has_perm('trips.view'))) or (actor = (select auth.uid()) and (select private.my_role()) is not null));
create policy own_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy own_mark on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on public.saved_filters for select to authenticated using (user_id = (select auth.uid()));
create policy own_add on public.saved_filters for insert to authenticated with check (user_id = (select auth.uid()) and (select private.has_perm('trips.view')));
create policy own_delete on public.saved_filters for delete to authenticated using (user_id = (select auth.uid()));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.trips, public.notifications;
  end if; end $$;
