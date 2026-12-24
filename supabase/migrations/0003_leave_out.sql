-- Every trip is counted by default. The "without" filter leaves one group out, on every screen, report and export.
create or replace function private.trip_where(p jsonb) returns text language plpgsql stable set search_path = '' as $$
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
  if private.issue_sql(p ->> 'without') is not null then w := w || ' and (' || private.issue_sql(p ->> 'without') || ') is not true'; end if;
  words := regexp_split_to_array(lower(btrim(left(coalesce(p ->> 'q', ''), 100))), '\s+');
  foreach v in array words loop
    if v <> '' then w := w || format(' and t.search like %L', '%' || regexp_replace(v, '([\\%_])', '\\\1', 'g') || '%'); end if;
  end loop;
  return w;
end $$;
