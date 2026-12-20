BEGIN;
SET LOCAL search_path = public, pg_catalog;
SELECT pg_advisory_xact_lock(827199, 1);

-- Preserve the standings users currently see, before any refresh or backfill.
-- Block direct writers as well as admin operations until the comparison commits.
LOCK TABLE public.events, public.races, public.riders, public.results IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE bumps_before_standings ON COMMIT DROP AS TABLE public.categorized_results;
CREATE TEMP TABLE bumps_before_podiums ON COMMIT DROP AS TABLE public.category_leaders;
CREATE TEMP TABLE bumps_before_results ON COMMIT DROP AS TABLE public.results;

CREATE TABLE public.bumps_seasons (
  year integer PRIMARY KEY CHECK (year BETWEEN 1900 AND 9999),
  best integer NOT NULL CHECK (best > 0),
  nonbinary boolean NOT NULL CHECK (year >= 2026 OR NOT nonbinary),
  event_ids integer[] CHECK (cardinality(event_ids) > 0),
  revision integer NOT NULL DEFAULT 1
);
INSERT INTO public.bumps_seasons(year,best,nonbinary)
SELECT year, CASE WHEN year BETWEEN 2024 AND 2026 THEN 4 WHEN year=2023 THEN 3 ELSE 5 END, year >= 2026
FROM (SELECT year FROM public.races UNION SELECT generate_series(2023,2026)) seasons;

ALTER TABLE public.riders DROP CONSTRAINT riders_gender_check;
ALTER TABLE public.riders ADD CONSTRAINT riders_gender_check CHECK (gender IN ('M','W','NB'));
CREATE TABLE public.bumps_rider_seasons (
  rider_id integer REFERENCES public.riders(id) ON DELETE CASCADE,
  year integer NOT NULL,
  division text NOT NULL CHECK (division IN ('M','W') OR (division='NB' AND year>=2026)),
  PRIMARY KEY(rider_id,year)
);
ALTER TABLE public.bumps_seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bumps_rider_seasons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bumps_seasons, public.bumps_rider_seasons FROM PUBLIC, anon, authenticated;
CREATE POLICY admin_seasons ON public.bumps_seasons FOR SELECT TO authenticated
  USING ((SELECT public.bumps_admin_access()));
GRANT SELECT ON public.bumps_seasons TO authenticated;

-- Pin existing results before changing any profile behavior. Never infer a missing division.
INSERT INTO public.bumps_rider_seasons
SELECT DISTINCT r.id,s.year,r.gender FROM public.results s JOIN public.riders r ON r.id=s.rider_id;

CREATE FUNCTION public.bumps_allows_nb(season integer) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT season>=2026 AND coalesce((SELECT nonbinary FROM public.bumps_seasons WHERE year=season),true);
$$;

CREATE FUNCTION public.bumps_division(person integer, season integer) RETURNS text
LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT coalesce((SELECT division FROM public.bumps_rider_seasons WHERE rider_id=person AND year=season),
                  (SELECT gender FROM public.riders WHERE id=person));
$$;

CREATE FUNCTION public.bumps_pin_division() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE chosen text;
BEGIN
  PERFORM pg_advisory_xact_lock(827199,1);
  IF NEW.year IS DISTINCT FROM (SELECT year FROM public.races WHERE id=NEW.race_id) THEN
    RAISE EXCEPTION 'Result season must match race season.';
  END IF;
  chosen := public.bumps_division(NEW.rider_id, NEW.year);
  IF chosen IS NULL OR (chosen='NB' AND NOT public.bumps_allows_nb(NEW.year)) THEN
    RAISE EXCEPTION 'Choose an available division for % before adding this rider.',NEW.year;
  END IF;
  INSERT INTO public.bumps_rider_seasons VALUES (NEW.rider_id,NEW.year,chosen) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER pin_division BEFORE INSERT OR UPDATE OF rider_id,year,race_id ON public.results
  FOR EACH ROW EXECUTE FUNCTION public.bumps_pin_division();
ALTER TABLE public.results ADD CONSTRAINT results_season_fk FOREIGN KEY(rider_id,year)
  REFERENCES public.bumps_rider_seasons(rider_id,year);

CREATE FUNCTION public.bumps_save_season(season integer, race_limit integer, allow_nb boolean, events integer[], expected integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199,1);
  IF (SELECT revision FROM public.bumps_seasons WHERE year=season) IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Season settings changed. Reload and try again.';
  END IF;
  IF allow_nb AND season<2026 THEN RAISE EXCEPTION 'Nonbinary starts in 2026.'; END IF;
  IF NOT allow_nb AND EXISTS(SELECT FROM public.bumps_rider_seasons WHERE year=season AND division='NB') THEN
    RAISE EXCEPTION 'Resolve existing nonbinary assignments before disabling the division.';
  END IF;
  IF cardinality(events)=0 OR EXISTS(SELECT FROM unnest(events) AS t(id)
    WHERE NOT EXISTS (SELECT FROM public.events e WHERE e.id=t.id)) THEN
    RAISE EXCEPTION 'Choose at least one valid event.';
  END IF;
  INSERT INTO public.bumps_seasons(year,best,nonbinary,event_ids) VALUES(season,race_limit,allow_nb,events)
    ON CONFLICT(year) DO UPDATE SET best=excluded.best,nonbinary=excluded.nonbinary,
    event_ids=excluded.event_ids,revision=public.bumps_seasons.revision+1;
  PERFORM public.refresh_all_reporting_views_standard();
END;
$$;

-- Both reports use the same age labels, eligibility and season scoring order.
DROP VIEW public.category_leaders, public.event_participation_stats;
DROP MATERIALIZED VIEW public.categorized_results, public.rider_race_history;
CREATE MATERIALIZED VIEW rider_race_history AS
WITH BaseData AS (
    SELECT
        res.year,
        res.rider_id,
        res.race_id,
        res.points,
        res.race_time,
        r.name as rider_name,
        r.birth_year,
        rs.division AS gender,
        coalesce(cfg.best,5) AS best,
        (cfg.event_ids IS NULL OR ra.event_id=ANY(cfg.event_ids)) AS eligible,
        e.name as event_name,
        e.slug as event_slug,
        ra.event_date as race_date,
        -- Define the bucket ID once for consistency
        CASE
            WHEN (res.year - r.birth_year) < 20 THEN 1
            WHEN (res.year - r.birth_year) BETWEEN 20 AND 29 THEN 2
            WHEN (res.year - r.birth_year) BETWEEN 30 AND 39 THEN 3
            WHEN (res.year - r.birth_year) BETWEEN 40 AND 49 THEN 4
            WHEN (res.year - r.birth_year) BETWEEN 50 AND 59 THEN 5
            WHEN (res.year - r.birth_year) BETWEEN 60 AND 69 THEN 6
            WHEN (res.year - r.birth_year) BETWEEN 70 AND 74 THEN 7
            WHEN (res.year - r.birth_year) BETWEEN 75 AND 79 THEN 8
            WHEN (res.year - r.birth_year) >= 80 THEN 9
            ELSE 0
        END as age_group_id,
        -- Human Readable Label
        CASE
            WHEN (res.year - r.birth_year) < 20 THEN 'Under 20'
            WHEN (res.year - r.birth_year) BETWEEN 20 AND 29 THEN '20-29'
            WHEN (res.year - r.birth_year) BETWEEN 30 AND 39 THEN '30-39'
            WHEN (res.year - r.birth_year) BETWEEN 40 AND 49 THEN '40-49'
            WHEN (res.year - r.birth_year) BETWEEN 50 AND 59 THEN '50-59'
            WHEN (res.year - r.birth_year) BETWEEN 60 AND 69 THEN '60-69'
            WHEN (res.year - r.birth_year) BETWEEN 70 AND 74 THEN '70-74'
            WHEN (res.year - r.birth_year) BETWEEN 75 AND 79 THEN '75-79'
            WHEN (res.year - r.birth_year) >= 80 THEN '80+'
            ELSE 'Unknown'
        END as age_group_label
    FROM results res
    JOIN riders r ON res.rider_id = r.id
    JOIN races ra ON res.race_id = ra.id
    JOIN bumps_rider_seasons rs ON rs.rider_id=res.rider_id AND rs.year=res.year
    LEFT JOIN bumps_seasons cfg ON cfg.year=res.year
    JOIN events e ON ra.event_id = e.id
)
SELECT
    *,
    -- Overall Rank (Within Gender/Race context)
    RANK() OVER (PARTITION BY race_id, gender ORDER BY race_time ASC) as overall_rank,

    -- Category Rank (Within Age Group/Gender/Race context)
    RANK() OVER (PARTITION BY race_id, gender, age_group_id ORDER BY race_time ASC) as category_rank,

    -- Field Sizes
    COUNT(*) OVER (PARTITION BY race_id, gender) as overall_total,
    COUNT(*) OVER (PARTITION BY race_id, gender, age_group_id) as category_total,

    -- Final Label String
    age_group_label || ' ' || (CASE WHEN gender = 'M' THEN 'Men' WHEN gender = 'W' THEN 'Women' WHEN gender='NB' THEN 'Nonbinary' ELSE '' END) as category_label,
    eligible AND row_number() OVER (PARTITION BY rider_id, year ORDER BY eligible DESC, points DESC NULLS LAST, race_id) <= best AS counted
FROM BaseData;

CREATE INDEX idx_rider_history_rider_id
ON rider_race_history (rider_id);

-- Index for showing all riders in a specific race, ordered by their finish position
CREATE INDEX idx_rrh_race_lookup
ON rider_race_history (race_id, overall_rank ASC);

CREATE MATERIALIZED VIEW public.categorized_results AS
WITH totals AS (
  SELECT year,rider_id,rider_name,gender,year-birth_year AS age_at_race,
    sum(points) AS total_points,sum(CASE WHEN counted THEN points ELSE 0 END) AS season_points,
    count(race_id) AS total_races,category_label
  FROM public.rider_race_history WHERE eligible
  GROUP BY year,rider_id,rider_name,gender,birth_year,category_label
)
SELECT *,rank() OVER(PARTITION BY year,gender ORDER BY season_points DESC) AS overall_standing_rank,
  rank() OVER(PARTITION BY year,category_label ORDER BY season_points DESC) AS category_standing_rank
FROM totals;
CREATE INDEX idx_categorized_results_rider_id ON public.categorized_results(rider_id);

CREATE OR REPLACE VIEW category_leaders AS
-- 1. Get Top 3 Overall each division
SELECT
    year,
    'Overall ' || (CASE WHEN gender = 'M' THEN 'Men' WHEN gender='NB' THEN 'Nonbinary' ELSE 'Women' END) AS category_display,
    overall_standing_rank AS rank,
    rider_name,
    season_points,
    rider_id
FROM categorized_results
WHERE overall_standing_rank <= 3

UNION ALL

-- 2. Get Top 3 for each Age Category
SELECT
    year,
    category_label AS category_display,
    category_standing_rank AS rank,
    rider_name,
    season_points,
    rider_id
FROM categorized_results
WHERE category_standing_rank <= 3

ORDER BY year DESC, category_display ASC, rank ASC;

-- 1. Drop existing view if it exists

CREATE OR REPLACE VIEW event_participation_stats AS
SELECT
    event_slug,
    rider_id,
    rider_name,
    birth_year,
    COUNT(*) as appearance_count,
    SUM(points) as total_event_points,
    MAX(year) as most_recent_appearance,
    -- The oldest age they were while competing in this event
    (MAX(year) - birth_year) as max_age_attained,
    -- The youngest age they were when they first did this event
    (MIN(year) - birth_year) as min_age_attained,
    COUNT(*) FILTER (WHERE overall_rank = 1) as overall_wins,
    COUNT(*) FILTER (WHERE category_rank = 1) as category_wins
FROM rider_race_history
GROUP BY event_slug, rider_id, rider_name, birth_year;

REVOKE ALL ON public.categorized_results,public.rider_race_history,public.category_leaders,
  public.event_participation_stats FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.categorized_results,public.rider_race_history,public.category_leaders,
  public.event_participation_stats TO anon,authenticated,service_role;

CREATE FUNCTION public.bumps_public_seasons() RETURNS TABLE(year integer,best integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT DISTINCT h.year,h.best FROM public.rider_race_history h WHERE h.eligible ORDER BY h.year DESC;
$$;
REVOKE ALL ON FUNCTION public.bumps_public_seasons() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bumps_public_seasons() TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.bumps_season_riders(season integer)
RETURNS TABLE(id integer, name text, birth_year integer, gender text, birth_date date, aliases text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT r.id, r.name, r.birth_year, public.bumps_division(r.id,season), d.birth_date,
    ARRAY(SELECT a.name FROM public.bumps_rider_aliases a WHERE a.rider_id = r.id)
  FROM public.riders r
  LEFT JOIN public.bumps_rider_birth_dates d ON d.rider_id = r.id
  WHERE public.bumps_admin_access()
  ORDER BY r.id;
$$;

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

  -- Retain the reviewed timing and identity metadata without retaining source dates of birth.
  UPDATE public.bumps_race_uploads u SET race_id = race, entries = (
    SELECT jsonb_agg(value - 'birth_date' ORDER BY ordinality)
    FROM jsonb_array_elements(u.entries) WITH ORDINALITY
  ) WHERE u.id = upload_id;
  PERFORM public.refresh_all_reporting_views_standard();
  RETURN race;
END;
$$;

DROP FUNCTION public.bumps_resolve_upload_divisions(jsonb,jsonb);
CREATE OR REPLACE FUNCTION public.bumps_resolve_upload_divisions(entries jsonb, selections jsonb, season integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = ''
AS $$
DECLARE
  entry jsonb;
  selection text;
  division text;
  resolved jsonb := '[]';
  seen_riders integer[] := ARRAY[]::integer[];
  rider_id integer;
BEGIN
  FOR entry IN SELECT value FROM jsonb_array_elements(entries) LOOP
    selection := selections ->> (entry->>'row_number');
    IF selection IN ('new:M', 'new:W', 'new:NB') THEN
      division := split_part(selection,':',2);
    ELSIF selection ~ '^-?[1-9][0-9]{0,9}$' AND selection::bigint BETWEEN -2147483648 AND 2147483647 THEN
      rider_id := selection::integer;
      division := public.bumps_division(rider_id,season);
      IF rider_id = ANY(seen_riders) THEN
        RAISE EXCEPTION 'A rider is selected more than once. Check row %.', entry->>'row_number';
      END IF;
      seen_riders := array_append(seen_riders, rider_id);
    ELSE
      division := NULL;
    END IF;
    IF division IS NULL OR (division NOT IN ('M', 'W') AND (division <> 'NB' OR NOT public.bumps_allows_nb(season))) THEN
      RAISE EXCEPTION 'Choose a BUMPS rider with a division or assign a division to a new rider on row %.', entry->>'row_number';
    END IF;
    resolved := resolved || jsonb_build_array(entry || jsonb_build_object('division', division));
  END LOOP;
  RETURN resolved;
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_preview_reviewed_upload(upload_id uuid, selections jsonb)
RETURNS TABLE(row_number integer, division text, points integer, place bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT score.*
  FROM public.bumps_race_uploads u
  CROSS JOIN LATERAL public.bumps_score_entries(public.bumps_resolve_upload_divisions(u.entries, selections, extract(year FROM u.race_date)::integer)) score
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
  resolved := public.bumps_resolve_upload_divisions(upload.entries, selections, extract(year FROM upload.race_date)::integer);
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

CREATE OR REPLACE FUNCTION public.bumps_editor(kind text, target integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  snapshot jsonb;
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  IF kind = 'riders' THEN
    SELECT to_jsonb(r) || jsonb_build_object('birth_date', d.birth_date,
      'aliases', ARRAY(SELECT name FROM public.bumps_rider_aliases WHERE rider_id = target ORDER BY name))
    INTO snapshot FROM public.riders r LEFT JOIN public.bumps_rider_birth_dates d ON d.rider_id = r.id
    WHERE r.id = target;
  ELSIF kind = 'races' THEN
    SELECT jsonb_build_object('id', r.id, 'name', e.name, 'race_date', r.event_date, 'year', r.year)
    INTO snapshot FROM public.races r JOIN public.events e ON e.id = r.event_id WHERE r.id = target;
  END IF;
  IF snapshot IS NULL THEN RETURN NULL; END IF;

  SELECT snapshot || jsonb_build_object('results', coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'rider_id', s.rider_id, 'name', p.name, 'gender', rs.division,
    'race_id', r.id, 'event', e.name, 'date', r.event_date, 'year', r.year,
    'time_ms', round(extract(epoch FROM s.race_time) * 1000), 'points', s.points
  ) ORDER BY r.year DESC, r.event_date DESC, p.gender, s.race_time, s.id), '[]'))
  INTO snapshot FROM public.results s JOIN public.riders p ON p.id = s.rider_id
  JOIN public.bumps_rider_seasons rs ON rs.rider_id=s.rider_id AND rs.year=s.year
  JOIN public.races r ON r.id = s.race_id JOIN public.events e ON e.id = r.event_id
  WHERE CASE WHEN kind = 'riders' THEN s.rider_id ELSE s.race_id END = target;
  IF kind='riders' THEN
    SELECT snapshot || jsonb_build_object('seasons',coalesce(jsonb_agg(jsonb_build_object(
      'year',year,'division',division,'nonbinary',public.bumps_allows_nb(year)) ORDER BY year DESC),'[]'))
      INTO snapshot FROM public.bumps_rider_seasons WHERE rider_id=target;
  END IF;
  RETURN snapshot || jsonb_build_object('revision', md5(snapshot::text));
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_rescore(race_ids integer[], divisions text[]) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT FROM public.results s JOIN public.bumps_rider_seasons r ON r.rider_id=s.rider_id AND r.year=s.year
    WHERE s.race_id = ANY(race_ids) AND r.division = ANY(divisions)
      AND (s.race_time IS NULL OR round(extract(epoch FROM s.race_time)*1000) NOT BETWEEN 1 AND 2147483647)
  ) THEN RAISE EXCEPTION 'Correct missing or invalid times before rescoring this division.'; END IF;
  WITH fields AS (
    SELECT s.race_id, jsonb_agg(jsonb_build_object('row_number', s.id, 'division', r.division,
      'time_ms', round(extract(epoch FROM s.race_time)*1000))) AS entries
    FROM public.results s JOIN public.bumps_rider_seasons r ON r.rider_id=s.rider_id AND r.year=s.year
    WHERE s.race_id = ANY(race_ids) AND r.division = ANY(divisions)
    GROUP BY s.race_id
  )
  UPDATE public.results s SET points = score.points FROM fields f
    CROSS JOIN LATERAL public.bumps_score_entries(f.entries) score
    WHERE s.id = score.row_number AND s.points IS DISTINCT FROM score.points;
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_edit_rider(target integer, revision text, rider_name text,
  division text, dob date, yob integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior jsonb;
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199, 1);
  prior := public.bumps_editor('riders', target);
  IF prior IS NULL OR prior->>'revision' IS DISTINCT FROM revision THEN
    RAISE EXCEPTION 'Rider changed. Reload before saving.';
  END IF;
  rider_name := trim(rider_name);
  yob := coalesce(extract(year FROM dob)::integer, yob);
  IF rider_name IS NULL OR length(rider_name) NOT BETWEEN 1 AND 200
    OR division IS NULL OR division NOT IN ('M','W','NB') THEN
    RAISE EXCEPTION 'Enter a rider name and select a division.';
  END IF;
  IF dob > current_date OR yob NOT BETWEEN extract(year FROM current_date)-125 AND extract(year FROM current_date)
    OR EXISTS (SELECT FROM public.results WHERE rider_id = target AND year < yob) THEN
    RAISE EXCEPTION 'Check the birth year against the rider’s race history.';
  END IF;
  IF prior->>'name' <> rider_name THEN
    INSERT INTO public.bumps_rider_aliases VALUES (target, prior->>'name') ON CONFLICT DO NOTHING;
    DELETE FROM public.bumps_rider_aliases WHERE rider_id = target AND name = rider_name;
  END IF;
  UPDATE public.riders SET name = rider_name, gender = division, birth_year = yob WHERE id = target;
  IF dob IS NULL THEN
    DELETE FROM public.bumps_rider_birth_dates WHERE rider_id = target;
  ELSE
    INSERT INTO public.bumps_rider_birth_dates VALUES (target, dob)
      ON CONFLICT (rider_id) DO UPDATE SET birth_date = excluded.birth_date;
  END IF;
  PERFORM public.refresh_all_reporting_views_standard();
END;
$$;

CREATE FUNCTION public.bumps_set_division(target integer,revision text,season integer,chosen text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  previous text;
  races integer[];
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199,1);
  IF revision IS NULL OR public.bumps_editor('riders',target)->>'revision' IS DISTINCT FROM revision THEN
    RAISE EXCEPTION 'Rider changed. Reload before saving.';
  END IF;
  IF chosen IS NULL OR chosen NOT IN ('M','W','NB') OR (chosen='NB' AND NOT public.bumps_allows_nb(season))
    OR season NOT BETWEEN 1900 AND 9999 THEN RAISE EXCEPTION 'Division unavailable for this season.'; END IF;
  SELECT division INTO previous FROM public.bumps_rider_seasons WHERE rider_id=target AND year=season;
  INSERT INTO public.bumps_rider_seasons VALUES(target,season,chosen)
    ON CONFLICT(rider_id,year) DO UPDATE SET division=excluded.division;
  SELECT array_agg(race_id) INTO races FROM public.results WHERE rider_id=target AND year=season;
  IF races IS NOT NULL AND chosen IS DISTINCT FROM previous THEN
    PERFORM public.bumps_rescore(races,ARRAY[previous,chosen]);
    PERFORM public.refresh_all_reporting_views_standard();
  END IF;
END;
$$;

CREATE FUNCTION public.bumps_create_rider(rider_name text,division text,dob date,yob integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE person integer;
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199,1);
  person := nextval('public.bumps_rider_ids');
  INSERT INTO public.riders(id,name) VALUES(person,trim(rider_name));
  PERFORM public.bumps_edit_rider(person,public.bumps_editor('riders',person)->>'revision',rider_name,division,dob,yob);
  RETURN person;
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_merge_riders(keep_id integer, keep_revision text, duplicate_id integer, duplicate_revision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  keeper jsonb;
  duplicate jsonb;
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199, 1);
  keeper := public.bumps_editor('riders', keep_id);
  duplicate := public.bumps_editor('riders', duplicate_id);
  IF keeper IS NULL OR duplicate IS NULL OR keep_id = duplicate_id
    OR keeper->>'revision' IS DISTINCT FROM keep_revision OR duplicate->>'revision' IS DISTINCT FROM duplicate_revision THEN
    RAISE EXCEPTION 'Check both riders and reload before merging.';
  END IF;
  IF EXISTS (SELECT FROM public.bumps_rider_seasons a JOIN public.bumps_rider_seasons b USING(year)
    WHERE a.rider_id=keep_id AND b.rider_id=duplicate_id AND a.division<>b.division)
    OR keeper->>'birth_date' <> duplicate->>'birth_date' OR keeper->>'birth_year' <> duplicate->>'birth_year' THEN
    RAISE EXCEPTION 'Resolve conflicting divisions or birth information before merging.';
  END IF;
  IF EXISTS (SELECT FROM public.results a JOIN public.results b USING (race_id)
    WHERE a.rider_id = keep_id AND b.rider_id = duplicate_id) THEN
    RAISE EXCEPTION 'Both riders have a result in the same race. Resolve that result first.';
  END IF;
  IF EXISTS (SELECT FROM public.results WHERE rider_id IN (keep_id, duplicate_id)
    AND year < coalesce(keeper->>'birth_year',duplicate->>'birth_year')::integer) THEN
    RAISE EXCEPTION 'Check both birth years against race history before merging.';
  END IF;
  UPDATE public.riders SET birth_year = coalesce(birth_year, (duplicate->>'birth_year')::integer) WHERE id = keep_id;
  INSERT INTO public.bumps_rider_birth_dates SELECT keep_id, birth_date FROM public.bumps_rider_birth_dates
    WHERE rider_id = duplicate_id ON CONFLICT DO NOTHING;
  INSERT INTO public.bumps_rider_aliases
    SELECT keep_id, alias FROM (SELECT duplicate->>'name' AS alias UNION
      SELECT name FROM public.bumps_rider_aliases WHERE rider_id = duplicate_id) names
    WHERE alias <> keeper->>'name' ON CONFLICT DO NOTHING;
  INSERT INTO public.bumps_rider_seasons SELECT keep_id,year,division FROM public.bumps_rider_seasons
    WHERE rider_id=duplicate_id ON CONFLICT DO NOTHING;
  UPDATE public.results SET rider_id = keep_id WHERE rider_id = duplicate_id;
  DELETE FROM public.riders WHERE id = duplicate_id;
  PERFORM public.refresh_all_reporting_views_standard();
END;
$$;

CREATE OR REPLACE FUNCTION public.bumps_edit_result(target integer, revision text, operation text,
  result_id integer, rider integer, time_ms integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  race jsonb;
  old_division text;
  new_division text;
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE insufficient_privilege; END IF;
  PERFORM pg_advisory_xact_lock(827199, 1);
  race := public.bumps_editor('races', target);
  IF race IS NULL OR race->>'revision' IS DISTINCT FROM revision THEN
    RAISE EXCEPTION 'Race changed. Reload before saving.';
  END IF;
  IF operation IS NULL OR operation NOT IN ('add','update','remove') THEN RAISE EXCEPTION 'Invalid operation.'; END IF;
  IF operation <> 'add' THEN
    SELECT public.bumps_division(s.rider_id,s.year) INTO old_division FROM public.results s JOIN public.riders p ON p.id = s.rider_id
      WHERE s.id = result_id AND s.race_id = target;
    IF NOT FOUND THEN RAISE EXCEPTION 'Result not found in this race.'; END IF;
  END IF;
  IF operation = 'remove' THEN
    DELETE FROM public.results WHERE id = result_id AND race_id = target;
  ELSE
    SELECT public.bumps_division(rider,(race->>'year')::integer) INTO new_division FROM public.riders WHERE id = rider
      AND (birth_year IS NULL OR birth_year <= (race->>'year')::integer);
    IF new_division IS NULL OR time_ms IS NULL OR time_ms <= 0 THEN
      RAISE EXCEPTION 'Check the rider, division, birth year and finish time.';
    END IF;
    IF operation = 'add' THEN
      INSERT INTO public.results(race_id, year, rider_id, race_time)
        VALUES (target, (race->>'year')::integer, rider, time_ms * interval '1 millisecond');
    ELSE
      UPDATE public.results SET rider_id = rider, race_time = time_ms * interval '1 millisecond'
        WHERE id = result_id AND race_id = target;
    END IF;
  END IF;
  PERFORM public.bumps_rescore(ARRAY[target], ARRAY[old_division, new_division]);
  PERFORM public.refresh_all_reporting_views_standard();
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'That rider already has a result in this race.';
END;
$$;


CREATE FUNCTION public.bumps_find_season_riders(term text,season integer)
RETURNS TABLE(id integer,name text,gender text,birth_year integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT r.id,r.name,public.bumps_division(r.id,season),r.birth_year FROM public.bumps_find_riders(term) r;
$$;
REVOKE ALL ON FUNCTION public.bumps_allows_nb(integer),public.bumps_division(integer,integer),
  public.bumps_pin_division(),public.bumps_resolve_upload_divisions(jsonb,jsonb,integer),
  public.bumps_season_riders(integer),public.bumps_find_season_riders(text,integer),
  public.bumps_set_division(integer,text,integer,text),public.bumps_create_rider(text,text,date,integer),
  public.bumps_save_season(integer,integer,boolean,integer[],integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bumps_season_riders(integer),public.bumps_find_season_riders(text,integer),
  public.bumps_set_division(integer,text,integer,text),public.bumps_create_rider(text,text,date,integer),
  public.bumps_save_season(integer,integer,boolean,integer[],integer) TO authenticated;
-- Send only populated nonbinary filters to the public site.
CREATE FUNCTION public.bumps_nb_categories(season integer, race integer)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT CASE WHEN count(*)=0 THEN ARRAY[]::text[]
    ELSE array_prepend('Overall Nonbinary',array_agg(DISTINCT category_label ORDER BY category_label)) END
  FROM public.rider_race_history WHERE gender='NB' AND
    ((race IS NULL AND year=season AND eligible) OR race_id=race);
$$;
REVOKE ALL ON FUNCTION public.bumps_nb_categories(integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bumps_nb_categories(integer,integer) TO anon,authenticated;

-- Mandatory cutover check. EXCEPT ALL in both directions catches missing,
-- extra and duplicate rows, including NULL values, regardless of sort order.
DO $verify$
DECLARE
  mismatch record;
BEGIN
  SELECT year, rider_id INTO mismatch FROM (
    (TABLE pg_temp.bumps_before_standings EXCEPT ALL TABLE public.categorized_results)
    UNION ALL
    (TABLE public.categorized_results EXCEPT ALL TABLE pg_temp.bumps_before_standings)
  ) differences ORDER BY year,rider_id LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Historical standings changed for season %, rider %. Migration blocked.',
      mismatch.year, mismatch.rider_id;
  END IF;

  SELECT year, rider_id INTO mismatch FROM (
    (TABLE pg_temp.bumps_before_podiums EXCEPT ALL TABLE public.category_leaders)
    UNION ALL
    (TABLE public.category_leaders EXCEPT ALL TABLE pg_temp.bumps_before_podiums)
  ) differences ORDER BY year,rider_id LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Historical podiums changed for season %, rider %. Migration blocked.',
      mismatch.year, mismatch.rider_id;
  END IF;

  SELECT race_id, rider_id INTO mismatch FROM (
    (TABLE pg_temp.bumps_before_results EXCEPT ALL TABLE public.results)
    UNION ALL
    (TABLE public.results EXCEPT ALL TABLE pg_temp.bumps_before_results)
  ) differences ORDER BY race_id,rider_id LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Historical results changed for race %, rider %. Migration blocked.',
      mismatch.race_id, mismatch.rider_id;
  END IF;
END;
$verify$;
COMMIT;
