-- The API the website calls. "security invoker" functions run under Row Level Security;
-- "security definer" ones check the caller's permission first.

-- ---------------------------------------------------------------- session and settings
create function public.public_settings() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', business_name, 'registration_mode', registration_mode) from public.application_settings $$;

create function public.me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'full_name', u.full_name, 'role', u.role, 'status', u.status,
    'permissions', case when u.status = 'active' then (select coalesce(jsonb_agg(permission), '[]') from public.role_permissions where role = u.role) else '[]' end,
    'unread', (select count(*) from public.notifications where user_id = u.id and read_at is null),
    'today', private.today(), 'settings', (select to_jsonb(s) - 'id' from public.application_settings s))
  from public.profiles u where u.id = auth.uid() $$;

create function public.log_event(p_action text, p_summary text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is null then return; end if;
  if p_action not in ('LOGIN', 'LOGOUT', 'EXPORT', 'PASSWORD CHANGE') then raise exception 'Unknown event.'; end if;
  if p_action = 'LOGIN' then update public.profiles set last_login_at = now() where id = auth.uid(); end if;
  if p_action = 'PASSWORD CHANGE' then insert into public.notifications (user_id, title, body, link) values (auth.uid(), 'Password changed', 'If this was not you, reset it now.', '/profile'); end if;
  perform private.audit(p_action, 'account', auth.uid()::text, left(p_summary, 200));
end $$;

create function public.update_my_name(p_name text) returns void language sql security definer set search_path = '' as $$
  update public.profiles set full_name = left(btrim(p_name), 80), updated_at = now() where id = auth.uid() and status = 'active' $$;

create function public.save_settings(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb;
begin
  perform private.need('settings.manage');
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p ->> 'time_zone') then raise exception 'Unknown time zone.'; end if;
  select to_jsonb(s) - '{id,updated_at}'::text[] into o from public.application_settings s;
  update public.application_settings s set business_name = coalesce(nullif(btrim(p ->> 'business_name'), ''), s.business_name),
    business_address = coalesce(p ->> 'business_address', ''), business_phone = coalesce(p ->> 'business_phone', ''),
    registration_mode = p ->> 'registration_mode', date_format = p ->> 'date_format', time_zone = p ->> 'time_zone',
    idle_minutes = (p ->> 'idle_minutes')::int, updated_at = now()
  returning to_jsonb(s) - '{id,updated_at}'::text[] into n;
  perform private.audit('SETTINGS CHANGE', 'settings', null, 'System settings', o, n);
end $$;

-- ---------------------------------------------------------------- users
create function public.list_users() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need('users.manage');
  return jsonb_build_object(
    'users', (select coalesce(jsonb_agg(to_jsonb(u) - '{approved_by,updated_at}'::text[] order by (u.status = 'pending') desc, u.full_name), '[]') from public.profiles u),
    'invitations', (select coalesce(jsonb_agg(to_jsonb(i) order by created_at desc), '[]') from public.invitations i where accepted_at is null));
end $$;

create function public.update_user(p_id uuid, p_role public.app_role, p_status public.account_status) returns void language plpgsql security definer set search_path = '' as $$
declare t public.profiles; mine public.app_role := private.my_role();
begin
  perform private.need('users.manage');
  perform pg_catalog.pg_advisory_xact_lock(724002);
  select * into t from public.profiles where id = p_id for update;
  if t.id is null then raise exception 'User not found.'; end if;
  if mine <> 'super_admin' and (t.role in ('super_admin', 'admin') or p_role in ('super_admin', 'admin')) then
    raise exception 'Only a super admin can change admin accounts.' using errcode = '42501'; end if;
  if p_status = 'pending' and t.status <> 'pending' then raise exception 'An approved account cannot go back to waiting.'; end if;
  if t.role = 'super_admin' and t.status = 'active' and (p_role <> 'super_admin' or p_status <> 'active')
     and (select count(*) from public.profiles where role = 'super_admin' and status = 'active') = 1 then
    raise exception 'This is the only super admin. Make someone else super admin first.'; end if;
  update public.profiles set role = p_role, status = p_status, updated_at = now(),
    approved_by = case when t.status = 'pending' and p_status = 'active' then auth.uid() else t.approved_by end,
    approved_at = case when t.status = 'pending' and p_status = 'active' then now() else t.approved_at end where id = p_id;
  if t.status = 'pending' and p_status = 'active' then
    insert into public.notifications (user_id, title, body, link) values (p_id, 'Your account is approved', 'You can now use the trip register.', '/dashboard'); end if;
  perform private.audit('PERMISSION CHANGE', 'account', p_id::text, t.email, jsonb_build_object('role', t.role, 'status', t.status), jsonb_build_object('role', p_role, 'status', p_status));
end $$;

create function public.invite_user(p_email text, p_role public.app_role) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('users.manage');
  if private.my_role() <> 'super_admin' and p_role in ('super_admin', 'admin') then raise exception 'Only a super admin can invite admins.' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where email = lower(btrim(p_email))) then raise exception 'That person already has an account.'; end if;
  insert into public.invitations (email, role, invited_by) values (lower(btrim(p_email)), p_role, auth.uid())
  on conflict (email) do update set role = excluded.role, invited_by = excluded.invited_by, created_at = now(), accepted_at = null;
  perform private.audit('INVITE', 'account', null, lower(btrim(p_email)), null, jsonb_build_object('role', p_role));
end $$;
create function public.cancel_invitation(p_email text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('users.manage');
  if private.my_role() <> 'super_admin' and exists (select 1 from public.invitations where email = p_email and role in ('super_admin', 'admin')) then
    raise exception 'Only a super admin can cancel this.' using errcode = '42501'; end if;
  delete from public.invitations where email = p_email and accepted_at is null;
  perform private.audit('INVITE', 'account', null, 'Cancelled: ' || p_email);
end $$;

create function public.set_permission(p_role public.app_role, p_permission text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need('settings.manage');
  if private.my_role() <> 'super_admin' then raise exception 'Only a super admin can change permissions.' using errcode = '42501'; end if;
  if p_role = 'super_admin' then raise exception 'Super admins always have every permission.'; end if;
  if p_on then insert into public.role_permissions values (p_role, p_permission) on conflict do nothing;
  else delete from public.role_permissions where role = p_role and permission = p_permission; end if;
  perform private.audit('PERMISSION CHANGE', 'role', p_role::text, p_permission, jsonb_build_object('allowed', not p_on), jsonb_build_object('allowed', p_on));
end $$;
create function public.role_matrix() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'label', p.label, 'roles', (select coalesce(jsonb_agg(role), '[]') from public.role_permissions r where r.permission = p.key)) order by p.sort), '[]') from public.permissions p $$;

-- ---------------------------------------------------------------- trips: reading
-- Shape sent to the browser
create function private.trip_json(t public.trips) returns jsonb language sql stable set search_path = '' as $$
  select (to_jsonb(t) - '{search,created_by,updated_by,deleted_by,import_job_id,numbered_by_app}'::text[]) ||
    jsonb_build_object('created_by', private.user_name(t.created_by), 'updated_by', private.user_name(t.updated_by), 'mine', t.created_by = auth.uid(), 'imported', t.import_job_id is not null) $$;

-- Checks used by both the trips filter and the data quality page
create function private.issue_sql(p text) returns text language sql immutable set search_path = '' as $$
  select case p
    when 'missing' then '(t.vehicle_no is null or t.from_location is null or t.to_location is null or t.company is null or t.vehicle_type is null)'
    when 'no_llr' then 't.llr_no is null'
    when 'llr_text' then 't.llr_no !~ ''^[0-9]+$'''
    when 'no_amount' then 't.amount is null'
    when 'amount_text' then 't.amount_note is not null'
    when 'crossed_out' then 't.crossed_out'
    when 'future' then 't.trip_date > (select private.today())'
    -- far from both the 10th trip before and the 10th trip after, in S.No order
    when 'date_order' then 't.id in (select z.id from (select n.id, n.trip_date, lag(n.trip_date, 10) over o b, lead(n.trip_date, 10) over o a from public.trips n where n.deleted_at is null and not n.numbered_by_app window o as (order by n.s_no)) z where (z.b is not null or z.a is not null) and coalesce(abs(z.trip_date - z.b), 999) > 45 and coalesce(abs(z.trip_date - z.a), 999) > 45)'
    when 'duplicate' then 't.id in (select z.id from (select d.id, count(*) over (partition by d.trip_date, d.vehicle_no, d.from_location, d.to_location, d.llr_no) c from public.trips d where d.deleted_at is null and d.vehicle_no is not null and d.from_location is not null and d.to_location is not null and d.llr_no is not null) z where z.c > 1)'
  end $$;

create function private.trip_where(p jsonb) returns text language plpgsql stable set search_path = '' as $$
declare w text := case when (p ->> 'deleted')::boolean then 't.deleted_at is not null' else 't.deleted_at is null' end; k text; v text; words text[];
begin
  if p ? 'ids' then w := w || format(' and t.id = any (%L::bigint[])', array(select jsonb_array_elements_text(p -> 'ids'))); end if;
  if nullif(p ->> 'start', '') is not null then w := w || format(' and t.trip_date >= %L::date', p ->> 'start'); end if;
  if nullif(p ->> 'end', '') is not null then w := w || format(' and t.trip_date <= %L::date', p ->> 'end'); end if;
  foreach k in array array['vehicle_no', 'from_location', 'to_location', 'company', 'vehicle_type'] loop
    if nullif(p ->> k, '') is not null then w := w || format(' and t.%I = %L', k, p ->> k); end if;
  end loop;
  if nullif(p ->> 'llr_no', '') is not null then w := w || format(' and t.llr_no ilike %L', '%' || regexp_replace(p ->> 'llr_no', '([\\%_])', '\\\1', 'g') || '%'); end if;
  if nullif(p ->> 'user', '') is not null then w := w || format(' and t.created_by = %L::uuid', p ->> 'user'); end if;
  if private.issue_sql(p ->> 'issue') is not null then w := w || ' and ' || private.issue_sql(p ->> 'issue'); end if;
  words := regexp_split_to_array(lower(btrim(left(coalesce(p ->> 'q', ''), 100))), '\s+');
  foreach v in array words loop
    if v <> '' then w := w || format(' and t.search like %L', '%' || regexp_replace(v, '([\\%_])', '\\\1', 'g') || '%'); end if;
  end loop;
  return w;
end $$;

create function public.list_trips(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare w text := private.trip_where(p); ord text := ''; s jsonb; res jsonb; tot jsonb;
  size int := least(greatest(coalesce((p ->> 'size')::int, 50), 1), 1000); page int := greatest(coalesce((p ->> 'page')::int, 1), 1);
begin
  for s in select * from jsonb_array_elements(coalesce(p -> 'sort', '[]')) loop
    if s ->> 'id' in ('s_no', 'trip_date', 'vehicle_no', 'from_location', 'to_location', 'llr_no', 'vehicles_diesel', 'vehicle_type', 'amount', 'company', 'updated_at', 'created_at', 'deleted_at') then
      ord := ord || format('t.%I %s nulls last, ', s ->> 'id', case when (s ->> 'desc')::boolean then 'desc' else 'asc' end);
    end if;
  end loop;
  if ord = '' then ord := 't.trip_date desc, t.s_no desc, '; end if;
  execute format('select coalesce(jsonb_agg(private.trip_json(x) order by rn), ''[]'') from (select t as x, row_number() over (order by %s t.id desc) rn from public.trips t where %s order by rn limit %s offset %s) q', ord, w, size, (page - 1) * size) into res;
  execute format('select jsonb_build_object(''total'', count(*), ''amount'', coalesce(sum(t.amount), 0), ''no_amount'', count(*) filter (where t.amount is null)) from public.trips t where %s', w) into tot;
  return tot || jsonb_build_object('rows', res);
end $$;

create function public.export_trips(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
begin perform private.need('trips.export'); return public.list_trips(p); end $$;

create function public.get_trip(p_id bigint) returns jsonb language sql stable set search_path = '' as $$
  select private.trip_json(t) || jsonb_build_object('history', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'actor', a.actor_name, 'action', a.action, 'old', a.old_values, 'new', a.new_values) order by a.id desc), '[]')
    from public.audit_logs a where a.entity = 'trips' and a.entity_id = t.id::text)) from public.trips t where t.id = p_id $$;

-- Last company, type and amount used for a route, to pre-fill the form
create function public.route_hint(p_from text, p_to text, p_vehicle text default null) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'company', (select company from public.trips where from_location = p_from and to_location = p_to and company is not null and deleted_at is null order by trip_date desc, id desc limit 1),
    'amount', (select amount from public.trips where from_location = p_from and to_location = p_to and vehicle_no = p_vehicle and amount is not null and deleted_at is null order by trip_date desc, id desc limit 1),
    'vehicle_type', (select vehicle_type from public.trips where vehicle_no = p_vehicle and vehicle_type is not null and deleted_at is null order by trip_date desc, id desc limit 1)) $$;

-- ---------------------------------------------------------------- trips: writing
create function public.save_trip(p_id bigint, p_version int, p jsonb, p_allow_duplicate boolean default false) returns jsonb language plpgsql set search_path = '' as $$
declare r public.trips; cur public.trips; dup int;
begin
  select * into cur from public.trips where id = p_id;
  if p_id is not null and cur.id is null then raise exception 'This trip no longer exists.'; end if;
  if cur.version <> p_version then
    return jsonb_build_object('conflict', private.trip_json(cur)); end if;
  r := jsonb_populate_record(cur, p - '{id,s_no,version,created_at,created_by,updated_at,updated_by,deleted_at,deleted_by,import_job_id,search}'::text[]);
  if not p_allow_duplicate and nullif(btrim(r.llr_no), '') is not null then
    select s_no into dup from public.trips where id is distinct from p_id and deleted_at is null and trip_date = r.trip_date and vehicle_no = r.vehicle_no
      and from_location = r.from_location and to_location = r.to_location and llr_no = btrim(r.llr_no) limit 1;
    if dup is not null then return jsonb_build_object('duplicate', dup); end if;
  end if;
  if p_id is null then
    insert into public.trips (trip_date, vehicle_no, from_location, to_location, llr_no, vehicles_diesel, vehicle_type, amount, amount_note, company, extra_notes, crossed_out)
    values (r.trip_date, r.vehicle_no, r.from_location, r.to_location, r.llr_no, r.vehicles_diesel, r.vehicle_type, r.amount, r.amount_note, r.company, r.extra_notes, coalesce(r.crossed_out, false)) returning * into r;
  else
    update public.trips set trip_date = r.trip_date, vehicle_no = r.vehicle_no, from_location = r.from_location, to_location = r.to_location, llr_no = r.llr_no, vehicles_diesel = r.vehicles_diesel,
      vehicle_type = r.vehicle_type, amount = r.amount, amount_note = r.amount_note, company = r.company, extra_notes = r.extra_notes, crossed_out = r.crossed_out
    where id = p_id and version = p_version returning * into r;
    if r.id is null then
      select * into cur from public.trips where id = p_id;
      if cur.version <> p_version then return jsonb_build_object('conflict', private.trip_json(cur)); end if;
      raise exception 'You do not have permission to edit this trip.' using errcode = '42501'; end if;
  end if;
  return jsonb_build_object('trip', private.trip_json(r));
end $$;

create function public.bulk_trips(p_ids bigint[], p_action text, p jsonb default '{}') returns int language plpgsql set search_path = '' as $$
declare n int; k text; sets text := '';
begin
  if cardinality(p_ids) > 1000 then raise exception 'Choose up to 1,000 trips at a time.'; end if;
  if p_action = 'delete' then perform private.need('trips.delete'); update public.trips set deleted_at = now() where id = any (p_ids) and deleted_at is null;
  elsif p_action = 'restore' then perform private.need('trips.restore'); update public.trips set deleted_at = null where id = any (p_ids) and deleted_at is not null;
  elsif p_action = 'update' then
    for k in select jsonb_object_keys(p) loop
      if k not in ('trip_date', 'vehicle_no', 'from_location', 'to_location', 'vehicle_type', 'amount', 'company') then raise exception 'Field % cannot be changed in bulk.', k; end if;
      sets := sets || case when sets = '' then '' else ', ' end || format('%I = (jsonb_populate_record(null::public.trips, $1)).%I', k, k);
    end loop;
    if sets = '' then return 0; end if;
    execute 'update public.trips set ' || sets || ' where id = any ($2) and deleted_at is null' using p, p_ids;
  else raise exception 'Unknown action.'; end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- lists
create function private.list_col(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'vehicles' then 'vehicle_no' when 'companies' then 'company' when 'vehicle_types' then 'vehicle_type' when 'locations' then 'from_location' end $$;

create function public.get_lists() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
   'vehicles', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'active', l.active, 'used', coalesce(u.n, 0)) order by coalesce(u.n, 0) desc, l.name), '[]') from public.vehicles l left join (select vehicle_no k, count(*) n from public.trips group by 1) u on u.k = l.name),
   'companies', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'active', l.active, 'used', coalesce(u.n, 0)) order by coalesce(u.n, 0) desc, l.name), '[]') from public.companies l left join (select company k, count(*) n from public.trips group by 1) u on u.k = l.name),
   'vehicle_types', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'active', l.active, 'used', coalesce(u.n, 0)) order by coalesce(u.n, 0) desc, l.name), '[]') from public.vehicle_types l left join (select vehicle_type k, count(*) n from public.trips group by 1) u on u.k = l.name),
   'locations', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'active', l.active, 'used', coalesce(u.n, 0)) order by coalesce(u.n, 0) desc, l.name), '[]') from public.locations l
      left join (select k, count(*) n from (select from_location k from public.trips union all select to_location from public.trips) z group by 1) u on u.k = l.name)) $$;

-- add | toggle | delete (unused only) | merge (move every trip to another spelling, then remove this one)
create function public.list_action(p_kind text, p_action text, p_name text, p_target text default null) returns int language plpgsql security definer set search_path = '' as $$
declare col text := private.list_col(p_kind); n int := 0; m int; tgt text := btrim(p_target);
begin
  perform private.need('lists.manage');
  if col is null then raise exception 'Unknown list.'; end if;
  if p_action = 'add' then
    if length(btrim(p_name)) not between 1 and 60 then raise exception 'Use 1 to 60 characters.'; end if;
    execute format('insert into public.%I (name) values ($1) on conflict do nothing', p_kind) using btrim(p_name); get diagnostics n = row_count;
    if n = 0 then raise exception 'That is already in the list.'; end if;
  elsif p_action = 'toggle' then execute format('update public.%I set active = not active where name = $1', p_kind) using p_name; n := 1;
  elsif p_action = 'delete' then
    begin execute format('delete from public.%I where name = $1', p_kind) using p_name; n := 1;
    exception when foreign_key_violation then raise exception 'Trips still use this. Merge it into another name instead.'; end;
  elsif p_action = 'merge' then
    if coalesce(tgt, '') = '' or tgt = p_name then raise exception 'Choose a different name to merge into.'; end if;
    execute format('insert into public.%I (name) values ($1) on conflict do nothing', p_kind) using tgt;
    -- deleted trips keep their history but must follow the new spelling too
    perform set_config('app.merging', 'on', true);
    execute format('update public.trips set %I = $1 where %I = $2', col, col) using tgt, p_name; get diagnostics n = row_count;
    if p_kind = 'locations' then update public.trips set to_location = tgt where to_location = p_name; get diagnostics m = row_count; n := n + m; end if;
    perform set_config('app.merging', '', true);
    execute format('delete from public.%I where name = $1', p_kind) using p_name;
  else raise exception 'Unknown action.'; end if;
  perform private.audit('LIST CHANGE', p_kind, p_name, p_action || ': ' || p_name || coalesce(' → ' || tgt, '') || case when p_action = 'merge' then ' (' || n || ' trips)' else '' end);
  return n;
end $$;

-- ---------------------------------------------------------------- import
create function public.start_import(p_file text, p_mode text, p_total int) returns uuid language plpgsql security definer set search_path = '' as $$
declare j uuid;
begin
  perform private.need('trips.import');
  insert into public.import_jobs (file_name, mode, total, created_by) values (left(p_file, 200), p_mode, p_total, auth.uid()) returning id into j;
  return j;
end $$;

-- One batch = one transaction. A bad row is reported and the rest of the batch still goes in.
create function public.import_batch(p_job uuid, p_rows jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.import_jobs; e jsonb; r public.trips; ex public.trips; ins int := 0; upd int := 0; skp int := 0; ren jsonb := '[]'; bad jsonb := '[]'; want int; same boolean; msg text;
begin
  perform private.need('trips.import');
  select * into j from public.import_jobs where id = p_job and created_by = auth.uid() and status = 'running' for update;
  if j.id is null then raise exception 'This import is not running.'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'Too many rows in one batch.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(724001);
  insert into public.vehicles (name) select distinct btrim(x ->> 'vehicle_no') from jsonb_array_elements(p_rows) x where btrim(x ->> 'vehicle_no') <> '' on conflict do nothing;
  insert into public.companies (name) select distinct btrim(x ->> 'company') from jsonb_array_elements(p_rows) x where btrim(x ->> 'company') <> '' on conflict do nothing;
  insert into public.vehicle_types (name) select distinct btrim(x ->> 'vehicle_type') from jsonb_array_elements(p_rows) x where btrim(x ->> 'vehicle_type') <> '' on conflict do nothing;
  insert into public.locations (name) select distinct btrim(v) from jsonb_array_elements(p_rows) x, lateral (values (x ->> 'from_location'), (x ->> 'to_location')) l(v) where btrim(v) <> '' on conflict do nothing;
  for e in select * from jsonb_array_elements(p_rows) loop
    begin
      r := jsonb_populate_record(null::public.trips, e - '{id,row,version,search,created_by,updated_by,deleted_at,deleted_by,created_at,updated_at,import_job_id}'::text[]);
      want := r.s_no; ex := null;
      if want is not null then select * into ex from public.trips where s_no = want; end if;
      -- same number and at least two of date, vehicle and LLR agree = the same trip; otherwise the number was just reused
      same := ex.id is not null and 2 <= (ex.trip_date = r.trip_date)::int + (ex.vehicle_no is not distinct from nullif(btrim(r.vehicle_no), ''))::int
              + (ex.llr_no is not distinct from nullif(btrim(r.llr_no), ''))::int;
      if want is null then
        select * into ex from public.trips where trip_date = r.trip_date and vehicle_no is not distinct from nullif(btrim(r.vehicle_no), '') and from_location is not distinct from nullif(btrim(r.from_location), '')
          and to_location is not distinct from nullif(btrim(r.to_location), '') and llr_no is not distinct from nullif(btrim(r.llr_no), '') and import_job_id is distinct from p_job limit 1;
        same := ex.id is not null;
      end if;
      if same and ex.import_job_id is not distinct from p_job then same := false; end if;   -- both rows come from this file: keep both
      if same and j.mode = 'skip' then skp := skp + 1;
      elsif same and j.mode = 'update' then
        if ex.deleted_at is not null then skp := skp + 1; continue; end if;
        if (ex.trip_date, ex.vehicle_no, ex.from_location, ex.to_location, ex.llr_no, ex.vehicles_diesel, ex.vehicle_type, ex.amount, ex.amount_note, ex.company, ex.extra_notes, ex.crossed_out) is not distinct from
           (r.trip_date, nullif(btrim(r.vehicle_no), ''), nullif(btrim(r.from_location), ''), nullif(btrim(r.to_location), ''), nullif(btrim(r.llr_no), ''), nullif(btrim(r.vehicles_diesel), ''), nullif(btrim(r.vehicle_type), ''), r.amount, nullif(btrim(r.amount_note), ''), nullif(btrim(r.company), ''), nullif(btrim(r.extra_notes), ''), coalesce(r.crossed_out, false))
        then skp := skp + 1; continue; end if;
        update public.trips set trip_date = r.trip_date, vehicle_no = r.vehicle_no, from_location = r.from_location, to_location = r.to_location, llr_no = r.llr_no, vehicles_diesel = r.vehicles_diesel, vehicle_type = r.vehicle_type,
          amount = r.amount, amount_note = r.amount_note, company = r.company, extra_notes = r.extra_notes, crossed_out = coalesce(r.crossed_out, false) where id = ex.id;
        upd := upd + 1;
      else
        insert into public.trips (s_no, trip_date, vehicle_no, from_location, to_location, llr_no, vehicles_diesel, vehicle_type, amount, amount_note, company, extra_notes, crossed_out, numbered_by_app, import_job_id)
        values (case when want is null or exists (select 1 from public.trips where s_no = want) then null else want end, r.trip_date, r.vehicle_no, r.from_location, r.to_location, r.llr_no, r.vehicles_diesel, r.vehicle_type, r.amount, r.amount_note, r.company, r.extra_notes, coalesce(r.crossed_out, false), want is null or exists (select 1 from public.trips where s_no = want), p_job)
        returning * into r;
        ins := ins + 1;
        if r.s_no is distinct from want then ren := ren || jsonb_build_object('row', e -> 'row', 'was', want, 'now', r.s_no); end if;
      end if;
    exception when data_exception or integrity_constraint_violation then
      get stacked diagnostics msg = message_text;
      bad := bad || jsonb_build_object('row', e -> 'row', 'error', msg);
    end;
  end loop;
  update public.import_jobs set inserted = inserted + ins, updated = updated + upd, skipped = skipped + skp, renumbered = renumbered + jsonb_array_length(ren), failed = failed + jsonb_array_length(bad) where id = p_job;
  return jsonb_build_object('inserted', ins, 'updated', upd, 'skipped', skp, 'renumbered', ren, 'failed', bad);
end $$;

create function public.finish_import(p_job uuid, p_ok boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.import_jobs; s text;
begin
  perform private.need('trips.import');
  update public.import_jobs set status = case when p_ok then 'completed' else 'failed' end, finished_at = now() where id = p_job and created_by = auth.uid() and status = 'running' returning * into j;
  if j.id is null then raise exception 'This import is not running.'; end if;
  s := format('%s: %s added, %s updated, %s skipped, %s failed', j.file_name, j.inserted, j.updated, j.skipped, j.failed);
  insert into public.notifications (user_id, title, body, link) values (auth.uid(), case when p_ok then 'Import finished' else 'Import stopped' end, s, '/import');
  perform private.notify_managers(case when p_ok then 'Excel import finished' else 'Excel import stopped' end, s, '/records');
  perform private.audit('IMPORT', 'import', p_job::text, s);
  return to_jsonb(j);
end $$;

-- Undo a whole import: its trips go to Deleted, where they can still be restored
create function public.undo_import(p_job uuid) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.need('trips.import'); perform private.need('trips.delete');
  update public.trips set deleted_at = now() where import_job_id = p_job and deleted_at is null and version = 1; get diagnostics n = row_count;
  perform private.audit('IMPORT', 'import', p_job::text, 'Import undone: ' || n || ' trips moved to Deleted');
  return n;
end $$;

-- ---------------------------------------------------------------- dashboard, reports, data quality
create function public.trip_report(p jsonb, p_group text) returns jsonb language plpgsql stable set search_path = '' as $$
declare g text; res jsonb;
begin
  g := case p_group when 'day' then 'to_char(t.trip_date, ''YYYY-MM-DD'')' when 'week' then 'to_char(date_trunc(''week'', t.trip_date), ''YYYY-MM-DD'')' when 'month' then 'to_char(t.trip_date, ''YYYY-MM'')'
    when 'company' then 'coalesce(t.company, ''(blank)'')' when 'vehicle' then 'coalesce(t.vehicle_no, ''(blank)'')' when 'vehicle_type' then 'coalesce(t.vehicle_type, ''(blank)'')'
    when 'route' then 'coalesce(t.from_location, ''(blank)'') || '' → '' || coalesce(t.to_location, ''(blank)'')' when 'user' then 'coalesce(private.user_name(t.created_by), ''(removed user)'')' end;
  if g is null then raise exception 'Unknown report.'; end if;
  execute format('select coalesce(jsonb_agg(q order by %s), ''[]'') from (select %s as label, count(*) trips, coalesce(sum(t.amount), 0) amount, count(*) filter (where t.amount is null) no_amount from public.trips t where %s group by 1) q',
    case when p_group in ('day', 'week', 'month') then 'q.label' else 'q.trips desc, q.label' end, g, private.trip_where(p)) into res;
  return res;
end $$;

create function public.dashboard(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare d date := private.today(); span int := coalesce(nullif(p ->> 'end', '')::date, d) - coalesce(nullif(p ->> 'start', '')::date, '2000-01-01'::date); f jsonb := p; res jsonb;
begin
  select jsonb_build_object('all', count(*), 'today', count(*) filter (where trip_date = d), 'week', count(*) filter (where trip_date >= date_trunc('week', d)::date and trip_date <= d),
    'month', count(*) filter (where trip_date >= date_trunc('month', d)::date and trip_date <= d),
    'missing', count(*) filter (where vehicle_no is null or from_location is null or to_location is null or company is null or vehicle_type is null)) into res from public.trips where deleted_at is null;
  return res || jsonb_build_object('period', (public.list_trips(f || '{"size":1}') - 'rows'),
    'trend_by', case when span <= 62 then 'day' else 'month' end, 'trend', public.trip_report(f, case when span <= 62 then 'day' else 'month' end),
    'companies', public.trip_report(f, 'company'), 'vehicles', public.trip_report(f, 'vehicle'), 'routes', public.trip_report(f, 'route'), 'types', public.trip_report(f, 'vehicle_type'),
    'recent', (public.list_trips('{"size":6,"sort":[{"id":"updated_at","desc":true},{"id":"s_no","desc":true}]}') -> 'rows'));
end $$;

create function public.data_quality() returns jsonb language plpgsql stable set search_path = '' as $$
declare k text; n int; res jsonb := '{}'; total int; review int;
begin
  perform private.need('reports.view');
  select count(*) into total from public.trips where deleted_at is null;
  foreach k in array array['missing', 'duplicate', 'date_order', 'future', 'llr_text', 'no_llr', 'amount_text', 'no_amount', 'crossed_out'] loop
    execute format('select count(*) from public.trips t where t.deleted_at is null and %s', private.issue_sql(k)) into n;
    res := res || jsonb_build_object(k, n);
  end loop;
  execute format('select count(*) from public.trips t where t.deleted_at is null and (%s or %s or %s or %s)', private.issue_sql('missing'), private.issue_sql('duplicate'), private.issue_sql('date_order'), private.issue_sql('future')) into review;
  return jsonb_build_object('total', total, 'review', review, 'issues', res);
end $$;

create function public.list_audit(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with f as (select a.* from public.audit_logs a where (nullif(p ->> 'action', '') is null or a.action = p ->> 'action')
    and (nullif(p ->> 'user', '') is null or a.actor = (p ->> 'user')::uuid)
    and (nullif(p ->> 'q', '') is null or strpos(lower(a.summary), lower(p ->> 'q')) > 0)
    and (nullif(p ->> 'start', '') is null or a.at >= (p ->> 'start')::date::timestamp at time zone (select time_zone from public.application_settings))
    and (nullif(p ->> 'end', '') is null or a.at < ((p ->> 'end')::date + 1)::timestamp at time zone (select time_zone from public.application_settings)))
  select jsonb_build_object('total', (select count(*) from f), 'rows', (select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select * from f order by id desc limit 50 offset (greatest(coalesce((p ->> 'page')::int, 1), 1) - 1) * 50) x)) $$;

create function public.my_notifications() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(n order by n.id desc), '[]') from (select id, title, body, link, read_at, created_at from public.notifications order by id desc limit 100) n $$;
create function public.mark_read(p_id bigint default null) returns void language sql set search_path = '' as $$
  update public.notifications set read_at = now() where read_at is null and (p_id is null or id = p_id) $$;
create function public.saved_filters_list() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'query', query) order by name), '[]') from public.saved_filters $$;
create function public.save_filter(p_name text, p_query text) returns void language sql set search_path = '' as $$
  insert into public.saved_filters (name, query) values (btrim(p_name), p_query) $$;
create function public.delete_filter(p_id bigint) returns void language sql set search_path = '' as $$ delete from public.saved_filters where id = p_id $$;
create function public.recent_imports() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(j) - 'created_by' || jsonb_build_object('by', private.user_name(j.created_by)) order by j.created_at desc), '[]') from (select * from public.import_jobs order by created_at desc limit 10) j $$;

-- ---------------------------------------------------------------- who may call what
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.has_perm(text), private.my_role(), private.user_name(uuid), private.need(text), private.today(), private.trip_json(public.trips), private.issue_sql(text), private.trip_where(jsonb) to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
   ('public_settings','me','log_event','update_my_name','save_settings','list_users','update_user','invite_user','cancel_invitation','set_permission','role_matrix','list_trips','export_trips','get_trip','route_hint','save_trip','bulk_trips','get_lists','list_action','start_import','import_batch','finish_import','undo_import','trip_report','dashboard','data_quality','list_audit','my_notifications','mark_read','saved_filters_list','save_filter','delete_filter','recent_imports') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop; end $$;
grant execute on function public.public_settings() to anon;
