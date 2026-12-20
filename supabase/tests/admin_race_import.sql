-- Run against the seeded development database. Test changes are rolled back.
BEGIN;

INSERT INTO auth.users (id, email)
VALUES ('744192ac-31b1-4f11-a883-a4ec53ff0001', 'race-import-fixture@example.invalid');
INSERT INTO public.bumps_admins VALUES ('744192ac-31b1-4f11-a883-a4ec53ff0001');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '744192ac-31b1-4f11-a883-a4ec53ff0002', true);
DO $$
BEGIN
  IF public.bumps_admin_access() OR EXISTS (SELECT 1 FROM public.bumps_admin_riders()) THEN
    RAISE EXCEPTION 'Non-admin account was able to access rider data';
  END IF;
  BEGIN
    PERFORM public.bumps_publish_reviewed_upload(gen_random_uuid(), '{}'::jsonb, '{}'::jsonb);
    RAISE EXCEPTION 'Non-admin account was able to call publish';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SELECT set_config('request.jwt.claim.sub', '744192ac-31b1-4f11-a883-a4ec53ff0001', true);
DO $$
DECLARE
  event integer;
  upload uuid;
  second_upload uuid;
  race integer;
  scores integer[];
  starting_points numeric;
  divisions jsonb;
  entries jsonb := '[
    {"row_number":2,"name":"Alex A. Fixture","birth_year":1992,"birth_date":"1992-05-01","time_ms":1200000},
    {"row_number":3,"name":"Second Fixture","time_ms":1250000},
    {"row_number":4,"name":"Third Fixture","time_ms":1500000},
    {"row_number":5,"name":"Solo Fixture","time_ms":1860000}
  ]';
  matches jsonb := '{"2":"1","3":"new:M","4":"new:M","5":"new:W"}';
BEGIN
  IF NOT public.bumps_admin_access() THEN RAISE EXCEPTION 'Admin access missing'; END IF;
  SELECT id INTO STRICT event FROM public.bumps_admin_events() WHERE slug = 'high-point';
  SELECT season_points INTO STRICT starting_points FROM public.categorized_results WHERE rider_id = 1 AND year = 2026;
  BEGIN
    INSERT INTO public.bumps_race_uploads(event_id, race_date, source_name, entries)
      VALUES (event, '2026-05-03', 'untrusted-division.csv', jsonb_set(entries, '{0,division}', '"W"'));
    RAISE EXCEPTION 'A draft could store a file-supplied division';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.bumps_race_uploads(event_id, race_date, source_name, entries)
    VALUES (event, '2026-05-03', 'timing-test.csv', entries) RETURNING id INTO upload;
  SELECT array_agg(points ORDER BY row_number), jsonb_object_agg(row_number, division)
    INTO scores, divisions FROM public.bumps_preview_reviewed_upload(upload, matches);
  IF divisions IS DISTINCT FROM '{"2":"M","3":"M","4":"M","5":"W"}'::jsonb THEN
    RAISE EXCEPTION 'Unexpected internal divisions: %', divisions;
  END IF;
  IF scores IS DISTINCT FROM ARRAY[100,79,1,100] THEN RAISE EXCEPTION 'Unexpected preview: %', scores; END IF;

  BEGIN
    PERFORM public.bumps_publish_reviewed_upload(upload, matches - '3', divisions);
    RAISE EXCEPTION 'An unresolved row was published';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE '%on row 3.' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.bumps_publish_reviewed_upload(upload, matches, divisions || '{"2":"W"}'::jsonb);
    RAISE EXCEPTION 'Stale preview was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'The divisions have changed.%' THEN RAISE; END IF;
  END;

  race := public.bumps_publish_reviewed_upload(upload, matches, divisions);
  IF public.bumps_publish_reviewed_upload(upload, matches, divisions) IS DISTINCT FROM race THEN
    RAISE EXCEPTION 'Publishing the same draft twice returned a new race';
  END IF;
  IF (SELECT array_agg(points::integer ORDER BY gender, race_time)
    FROM public.rider_race_history WHERE race_id = race) IS DISTINCT FROM scores THEN
    RAISE EXCEPTION 'Published points differ from preview';
  END IF;
  IF (SELECT season_points FROM public.categorized_results WHERE rider_id = 1 AND year = 2026) IS DISTINCT FROM (starting_points + 100) THEN
    RAISE EXCEPTION 'Season totals did not refresh';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.bumps_admin_riders()
    WHERE id = 1 AND birth_date = '1992-05-01' AND 'Alex A. Fixture' = ANY(aliases)) THEN
    RAISE EXCEPTION 'Confirmed alias or birth date was not saved';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bumps_race_uploads u WHERE u.id = upload
    AND jsonb_path_exists(u.entries, '$[*].birth_date')) THEN
    RAISE EXCEPTION 'The published draft retained full dates of birth';
  END IF;

  INSERT INTO public.bumps_race_uploads(event_id, race_date, source_name, entries)
    VALUES (event, '2026-05-03', 'retry.csv', entries) RETURNING id INTO second_upload;
  BEGIN
    PERFORM public.bumps_publish_reviewed_upload(second_upload, matches, divisions);
    RAISE EXCEPTION 'A second import for this race was published';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Results already exist for this event and date. The published race was preserved.' THEN RAISE; END IF;
  END;
END;
$$;

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF has_function_privilege('anon', 'public.bumps_publish_reviewed_upload(uuid,jsonb,jsonb)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.bumps_publish_upload(uuid,jsonb)', 'EXECUTE')
    OR has_table_privilege('anon', 'public.bumps_rider_birth_dates', 'SELECT') THEN
    RAISE EXCEPTION 'Anonymous role has admin privileges';
  END IF;
END;
$$;

SELECT 'admin race import passed' AS result;
ROLLBACK;
