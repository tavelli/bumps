BEGIN;

ALTER TABLE public.bumps_race_uploads ADD COLUMN race_year integer;
UPDATE public.bumps_race_uploads SET race_year=extract(year FROM race_date)::integer;
ALTER TABLE public.bumps_race_uploads
  ALTER COLUMN race_date DROP NOT NULL,
  ALTER COLUMN race_year SET NOT NULL,
  ADD CONSTRAINT valid_race_year CHECK (race_year BETWEEN 1900 AND 9999
    AND (race_date IS NULL OR extract(year FROM race_date)=race_year));
GRANT INSERT (race_year) ON public.bumps_race_uploads TO authenticated;

-- Existing clients and dated fixtures can continue supplying just a date.
CREATE FUNCTION public.bumps_upload_year() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  NEW.race_year := coalesce(NEW.race_year,extract(year FROM NEW.race_date)::integer);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bumps_upload_year() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER set_upload_year BEFORE INSERT ON public.bumps_race_uploads
  FOR EACH ROW EXECUTE FUNCTION public.bumps_upload_year();

CREATE OR REPLACE FUNCTION public.bumps_publish_upload(upload_id uuid, selections jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  upload public.bumps_race_uploads%ROWTYPE;
  entry record;
  selected_rider integer;
  seen_riders integer[] := ARRAY[]::integer[];
  race integer;
  season integer;
BEGIN
  IF NOT public.bumps_admin_access() THEN
    RAISE EXCEPTION 'Admin access is required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO upload FROM public.bumps_race_uploads u
    WHERE u.id = upload_id AND u.owner_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Upload not found.';
  END IF;
  IF upload.race_id IS NOT NULL THEN
    RETURN upload.race_id;
  END IF;

  -- Serialize race publication before checking for an existing edition.
  PERFORM pg_advisory_xact_lock(827199, 1);
  IF EXISTS (SELECT 1 FROM public.races r WHERE r.event_id = upload.event_id
    AND r.year = upload.race_year
    AND (upload.race_date IS NULL OR r.event_date IS NULL OR r.event_date = upload.race_date)) THEN
    IF upload.race_date IS NULL THEN
      RAISE EXCEPTION 'Results already exist for this event and year. The published race was preserved.';
    END IF;
    RAISE EXCEPTION 'Results already exist for this event and date. The published race was preserved.';
  END IF;

  season := upload.race_year;
  race := nextval('public.bumps_race_ids');
  INSERT INTO public.races (id, event_id, event_date, year)
    VALUES (race, upload.event_id, upload.race_date, season);

  FOR entry IN
    SELECT input.*, score.points,
      selections ->> input.row_number::text AS selection
    FROM jsonb_to_recordset(upload.entries) AS input(
      row_number integer, name text, division text, birth_year integer, birth_date date, time_ms integer
    )
    JOIN public.bumps_upload_scores(upload_id) score USING (row_number)
    ORDER BY input.row_number
  LOOP
    IF entry.name IS NULL OR length(trim(entry.name)) NOT BETWEEN 1 AND 200
      OR entry.division IS NULL OR entry.division NOT IN ('M', 'W', 'NB')
      OR entry.time_ms IS NULL OR entry.time_ms <= 0
      OR (entry.birth_year IS NOT NULL AND entry.birth_year NOT BETWEEN season - 125 AND season)
      OR (entry.birth_date IS NOT NULL AND extract(year FROM entry.birth_date) IS DISTINCT FROM entry.birth_year)
      OR entry.selection IS NULL THEN
      RAISE EXCEPTION 'Review the rider and timing data for row %.', entry.row_number;
    END IF;

    IF entry.selection = 'new' THEN
      selected_rider := nextval('public.bumps_rider_ids');
      INSERT INTO public.riders (id, name, gender, birth_year)
        VALUES (selected_rider, entry.name, entry.division, entry.birth_year);
      IF entry.birth_date IS NOT NULL THEN
        INSERT INTO public.bumps_rider_birth_dates VALUES (selected_rider, entry.birth_date);
      END IF;
    ELSE
      selected_rider := entry.selection::integer;
      IF NOT EXISTS (SELECT 1 FROM public.riders r WHERE r.id = selected_rider AND public.bumps_division(r.id,season) = entry.division) THEN
        RAISE EXCEPTION 'Choose a rider in the correct division for row %.', entry.row_number;
      END IF;

      INSERT INTO public.bumps_rider_aliases
        SELECT selected_rider, entry.name FROM public.riders r
        WHERE r.id = selected_rider AND r.name <> entry.name ON CONFLICT DO NOTHING;
      IF entry.birth_date IS NOT NULL THEN
        INSERT INTO public.bumps_rider_birth_dates
          SELECT selected_rider, entry.birth_date FROM public.riders r
          WHERE r.id = selected_rider AND r.birth_year = entry.birth_year ON CONFLICT DO NOTHING;
      END IF;
    END IF;

    IF selected_rider = ANY(seen_riders) THEN
      RAISE EXCEPTION 'A rider is selected more than once. Check row %.', entry.row_number;
    END IF;
    seen_riders := array_append(seen_riders, selected_rider);

    INSERT INTO public.results (rider_id, race_id, year, points, race_time)
      VALUES (selected_rider, race, season, entry.points, entry.time_ms * interval '1 millisecond');
  END LOOP;

  IF cardinality(seen_riders) <> jsonb_array_length(upload.entries) THEN
    RAISE EXCEPTION 'The upload contains invalid row identifiers.';
  END IF;

  -- Retain the reviewed timing and identity metadata without source dates of birth or gender hints.
  UPDATE public.bumps_race_uploads u SET race_id = race, entries = (
    SELECT jsonb_agg(value - 'birth_date' - 'gender_hint' ORDER BY ordinality)
    FROM jsonb_array_elements(u.entries) WITH ORDINALITY
  ) WHERE u.id = upload_id;
  PERFORM public.refresh_all_reporting_views_standard();
  RETURN race;
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_preview_reviewed_upload(upload_id uuid, selections jsonb)
RETURNS TABLE(row_number integer, division text, points integer, place bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT score.*
  FROM public.bumps_race_uploads u
  CROSS JOIN LATERAL public.bumps_score_entries(public.bumps_resolve_upload_divisions(u.entries, selections, u.race_year)) score
  WHERE u.id = upload_id AND u.owner_id = auth.uid() AND u.race_id IS NULL AND public.bumps_admin_access();
$$;

CREATE OR REPLACE FUNCTION public.bumps_publish_reviewed_upload(upload_id uuid, selections jsonb, previewed_divisions jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  upload public.bumps_race_uploads%ROWTYPE;
  resolved jsonb;
  internal_selections jsonb;
BEGIN
  IF NOT public.bumps_admin_access() THEN
    RAISE EXCEPTION 'Admin access is required.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO upload FROM public.bumps_race_uploads u
    WHERE u.id = upload_id AND u.owner_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Upload not found.'; END IF;
  IF upload.race_id IS NOT NULL THEN RETURN upload.race_id; END IF;

  PERFORM pg_advisory_xact_lock(827199,1);
  resolved := public.bumps_resolve_upload_divisions(upload.entries, selections, upload.race_year);
  IF (SELECT jsonb_object_agg(value->>'row_number', value->>'division') FROM jsonb_array_elements(resolved))
    IS DISTINCT FROM previewed_divisions THEN
    RAISE EXCEPTION 'The divisions have changed. Preview points again before publishing.';
  END IF;

  SELECT jsonb_object_agg(key, CASE WHEN value IN ('new:M', 'new:W', 'new:NB') THEN 'new' ELSE value END)
    INTO internal_selections FROM jsonb_each_text(selections);
  UPDATE public.bumps_race_uploads SET entries = resolved WHERE id = upload.id;
  RETURN public.bumps_publish_upload(upload_id, internal_selections);
END;
$$;

COMMIT;
