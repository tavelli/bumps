BEGIN;

CREATE TABLE public.bumps_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE public.bumps_rider_birth_dates (
  rider_id integer PRIMARY KEY REFERENCES public.riders(id) ON DELETE CASCADE,
  birth_date date NOT NULL
);

CREATE TABLE public.bumps_rider_aliases (
  rider_id integer REFERENCES public.riders(id) ON DELETE CASCADE,
  name text NOT NULL,
  PRIMARY KEY (rider_id, name)
);

-- Existing Road Results IDs are positive. Keep BUMPS-issued IDs in their own range.
CREATE SEQUENCE public.bumps_rider_ids AS integer START -1 INCREMENT -1;
CREATE SEQUENCE public.bumps_race_ids AS integer START -1 INCREMENT -1;

CREATE TABLE public.bumps_race_uploads (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  event_id integer NOT NULL REFERENCES public.events(id),
  race_date date NOT NULL,
  source_name text NOT NULL CHECK (length(source_name) BETWEEN 1 AND 255),
  entries jsonb NOT NULL CHECK (
    jsonb_typeof(entries) = 'array' AND jsonb_array_length(entries) BETWEEN 1 AND 1000
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  race_id integer UNIQUE REFERENCES public.races(id)
);

ALTER TABLE public.bumps_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bumps_rider_birth_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bumps_rider_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bumps_race_uploads ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.bumps_admins, public.bumps_rider_birth_dates,
  public.bumps_rider_aliases, public.bumps_race_uploads FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.bumps_rider_ids, public.bumps_race_ids FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.bumps_admin_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.bumps_admins WHERE user_id = auth.uid());
$$;

CREATE POLICY read_own_upload ON public.bumps_race_uploads FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()) AND (SELECT public.bumps_admin_access()));

CREATE POLICY create_own_upload ON public.bumps_race_uploads FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND (SELECT public.bumps_admin_access()));

GRANT SELECT ON public.bumps_race_uploads TO authenticated;
GRANT INSERT (event_id, race_date, source_name, entries) ON public.bumps_race_uploads TO authenticated;

CREATE FUNCTION public.bumps_admin_events() RETURNS TABLE(id integer, name text, slug text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id, name, slug FROM public.events WHERE public.bumps_admin_access() ORDER BY name;
$$;

CREATE FUNCTION public.bumps_admin_riders()
RETURNS TABLE(id integer, name text, birth_year integer, gender text, birth_date date, aliases text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT r.id, r.name, r.birth_year, r.gender, d.birth_date,
    ARRAY(SELECT a.name FROM public.bumps_rider_aliases a WHERE a.rider_id = r.id)
  FROM public.riders r
  LEFT JOIN public.bumps_rider_birth_dates d ON d.rider_id = r.id
  WHERE public.bumps_admin_access()
  ORDER BY r.id;
$$;

-- Both the preview and publisher use the same scoring query.
CREATE FUNCTION public.bumps_upload_scores(upload_id uuid)
RETURNS TABLE(row_number integer, points integer, place bigint)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH field AS (
    SELECT entry.*, min(time_ms) OVER division AS fastest, avg(time_ms) OVER division AS average
    FROM public.bumps_race_uploads upload
    CROSS JOIN LATERAL jsonb_to_recordset(upload.entries)
      AS entry(row_number integer, division text, time_ms integer)
    WHERE upload.id = upload_id
    WINDOW division AS (PARTITION BY entry.division)
  )
  SELECT row_number,
    CASE WHEN fastest = average THEN 100
      ELSE greatest(1, round(100 - 50 * (time_ms - fastest) / (average - fastest)))::integer
    END,
    rank() OVER (PARTITION BY division ORDER BY time_ms)
  FROM field ORDER BY row_number;
$$;

CREATE FUNCTION public.bumps_publish_upload(upload_id uuid, selections jsonb)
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
    AND r.event_date = upload.race_date) THEN
    RAISE EXCEPTION 'Results already exist for this event and date. The published race was preserved.';
  END IF;

  season := extract(year FROM upload.race_date);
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
      OR entry.division IS NULL OR entry.division NOT IN ('M', 'W')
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
      IF NOT EXISTS (SELECT 1 FROM public.riders r WHERE r.id = selected_rider AND r.gender = entry.division) THEN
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

  -- Retain the reviewed timing and identity metadata without retaining source dates of birth.
  UPDATE public.bumps_race_uploads u SET race_id = race, entries = (
    SELECT jsonb_agg(value - 'birth_date' ORDER BY ordinality)
    FROM jsonb_array_elements(u.entries) WITH ORDINALITY
  ) WHERE u.id = upload_id;
  PERFORM public.refresh_all_reporting_views_standard();
  RETURN race;
END;
$$;

REVOKE ALL ON FUNCTION public.bumps_admin_access(), public.bumps_admin_events(), public.bumps_admin_riders(),
  public.bumps_upload_scores(uuid), public.bumps_publish_upload(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bumps_admin_access(), public.bumps_admin_events(), public.bumps_admin_riders(),
  public.bumps_upload_scores(uuid), public.bumps_publish_upload(uuid, jsonb) TO authenticated;

COMMIT;
