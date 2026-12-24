-- The browser talks to the database directly, so size limits belong here as well as in the form.
alter table public.trips add constraint trips_text_size check (
  length(llr_no) <= 2000 and length(vehicles_diesel) <= 2000 and length(amount_note) <= 5000 and length(extra_notes) <= 5000);
alter table public.trips add constraint trips_date_range check (trip_date between date '1990-01-01' and date '2100-12-31');
