BEGIN;

CREATE FUNCTION public.bumps_find_riders(term text)
RETURNS TABLE(id integer, name text, gender text, birth_year integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, r.name, r.gender, r.birth_year FROM public.riders r
  WHERE public.bumps_admin_access() AND (
    r.id::text = trim(term) OR strpos(lower(r.name), lower(trim(term))) > 0 OR EXISTS (
      SELECT FROM public.bumps_rider_aliases a WHERE a.rider_id = r.id
        AND strpos(lower(a.name), lower(trim(term))) > 0
    )
  ) ORDER BY (r.id::text = trim(term)) DESC, r.name, r.id LIMIT 50;
$$;

CREATE FUNCTION public.bumps_admin_races()
RETURNS TABLE(id integer, name text, year integer, race_date date, finishers bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, e.name, r.year, r.event_date, count(s.id)
  FROM public.races r JOIN public.events e ON e.id = r.event_id
  LEFT JOIN public.results s ON s.race_id = r.id
  WHERE public.bumps_admin_access()
  GROUP BY r.id, e.name ORDER BY r.year DESC, r.event_date DESC NULLS LAST, e.name;
$$;

-- Return a consistent snapshot for the editor. Only rider detail includes private DOB.
CREATE FUNCTION public.bumps_editor(kind text, target integer) RETURNS jsonb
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
    'id', s.id, 'rider_id', s.rider_id, 'name', p.name, 'gender', p.gender,
    'race_id', r.id, 'event', e.name, 'date', r.event_date, 'year', r.year,
    'time_ms', round(extract(epoch FROM s.race_time) * 1000), 'points', s.points
  ) ORDER BY r.year DESC, r.event_date DESC, p.gender, s.race_time, s.id), '[]'))
  INTO snapshot FROM public.results s JOIN public.riders p ON p.id = s.rider_id
  JOIN public.races r ON r.id = s.race_id JOIN public.events e ON e.id = r.event_id
  WHERE CASE WHEN kind = 'riders' THEN s.rider_id ELSE s.race_id END = target;
  RETURN snapshot || jsonb_build_object('revision', md5(snapshot::text));
END;
$$;

-- Reuse the import formula, partitioned separately for each affected race.
CREATE FUNCTION public.bumps_rescore(race_ids integer[], divisions text[]) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT FROM public.results s JOIN public.riders r ON r.id = s.rider_id
    WHERE s.race_id = ANY(race_ids) AND r.gender = ANY(divisions)
      AND (s.race_time IS NULL OR round(extract(epoch FROM s.race_time)*1000) NOT BETWEEN 1 AND 2147483647)
  ) THEN RAISE EXCEPTION 'Correct missing or invalid times before rescoring this division.'; END IF;
  WITH fields AS (
    SELECT s.race_id, jsonb_agg(jsonb_build_object('row_number', s.id, 'division', r.gender,
      'time_ms', round(extract(epoch FROM s.race_time)*1000))) AS entries
    FROM public.results s JOIN public.riders r ON r.id = s.rider_id
    WHERE s.race_id = ANY(race_ids) AND r.gender = ANY(divisions)
    GROUP BY s.race_id
  )
  UPDATE public.results s SET points = score.points FROM fields f
    CROSS JOIN LATERAL public.bumps_score_entries(f.entries) score
    WHERE s.id = score.row_number AND s.points IS DISTINCT FROM score.points;
END;
$$;

CREATE FUNCTION public.bumps_edit_rider(target integer, revision text, rider_name text,
  division text, dob date, yob integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior jsonb;
  races integer[];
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
    OR division IS NULL OR division NOT IN ('M','W') THEN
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
  IF prior->>'gender' IS DISTINCT FROM division THEN
    SELECT array_agg(race_id) INTO races FROM public.results WHERE rider_id = target;
    PERFORM public.bumps_rescore(races, ARRAY[prior->>'gender', division]);
  END IF;
  PERFORM public.refresh_all_reporting_views_standard();
END;
$$;

CREATE FUNCTION public.bumps_merge_riders(keep_id integer, keep_revision text, duplicate_id integer, duplicate_revision text)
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
  IF keeper->>'gender' IS NULL OR keeper->>'gender' IS DISTINCT FROM duplicate->>'gender'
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
  UPDATE public.results SET rider_id = keep_id WHERE rider_id = duplicate_id;
  DELETE FROM public.riders WHERE id = duplicate_id;
  PERFORM public.refresh_all_reporting_views_standard();
END;
$$;

CREATE FUNCTION public.bumps_edit_result(target integer, revision text, operation text,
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
    SELECT p.gender INTO old_division FROM public.results s JOIN public.riders p ON p.id = s.rider_id
      WHERE s.id = result_id AND s.race_id = target;
    IF NOT FOUND THEN RAISE EXCEPTION 'Result not found in this race.'; END IF;
  END IF;
  IF operation = 'remove' THEN
    DELETE FROM public.results WHERE id = result_id AND race_id = target;
  ELSE
    SELECT gender INTO new_division FROM public.riders WHERE id = rider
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

REVOKE ALL ON FUNCTION public.bumps_rescore(integer[],text[]), public.bumps_find_riders(text),
  public.bumps_admin_races(), public.bumps_editor(text,integer),
  public.bumps_edit_rider(integer,text,text,text,date,integer),
  public.bumps_merge_riders(integer,text,integer,text),
  public.bumps_edit_result(integer,text,text,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bumps_find_riders(text),
  public.bumps_admin_races(), public.bumps_editor(text,integer),
  public.bumps_edit_rider(integer,text,text,text,date,integer),
  public.bumps_merge_riders(integer,text,integer,text),
  public.bumps_edit_result(integer,text,text,integer,integer,integer) TO authenticated;

COMMIT;
