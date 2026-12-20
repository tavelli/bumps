-- Synthetic development fixtures only. No persistent settings or results.
BEGIN;
INSERT INTO auth.users(id,email) VALUES ('a13d1e24-f95d-4beb-b196-bbb90deeca01','seasons@example.invalid');
INSERT INTO public.bumps_admins VALUES ('a13d1e24-f95d-4beb-b196-bbb90deeca01');
INSERT INTO public.events(name,slug) VALUES ('Season fixture','season-fixture'),('Excluded fixture','excluded-fixture');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','a13d1e24-f95d-4beb-b196-bbb90deeca02',true);
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.bumps_season_riders(2026)) OR EXISTS(SELECT FROM public.bumps_seasons)
    OR has_function_privilege('anon','public.bumps_set_division(integer,text,integer,text)','EXECUTE')
    OR has_table_privilege('authenticated','public.bumps_rider_seasons','UPDATE') THEN
    RAISE EXCEPTION 'Private settings exposed';
  END IF;
  BEGIN
    PERFORM public.bumps_save_season(2027,1,false,NULL,NULL);
    RAISE EXCEPTION 'Non-admin changed season';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
SELECT set_config('request.jwt.claim.sub','a13d1e24-f95d-4beb-b196-bbb90deeca01',true);
DO $$
DECLARE
  event integer;
  other integer;
  person integer;
  upload uuid;
  race integer;
  first_race integer;
  season integer;
  selections jsonb;
  divisions jsonb;
  scores integer[];
BEGIN
  SELECT id INTO STRICT event FROM public.bumps_admin_events() WHERE slug='season-fixture';
  SELECT id INTO STRICT other FROM public.bumps_admin_events() WHERE slug='excluded-fixture';
  person := public.bumps_create_rider('Season Fixture','W','1994-06-15',NULL);
  BEGIN
    PERFORM public.bumps_set_division(person,public.bumps_editor('riders',person)->>'revision',2025,'NB');
    RAISE EXCEPTION 'Pre-2026 nonbinary allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Division unavailable%' THEN RAISE; END IF; END;
  FOREACH season IN ARRAY ARRAY[2025,2026,2026,2027] LOOP
    INSERT INTO public.bumps_race_uploads(event_id,race_date,source_name,entries)
      VALUES(event,make_date(season,8,CASE WHEN season=2026 AND first_race IS NOT NULL THEN 2 ELSE 1 END),'fixture.csv',
        '[{"row_number":1,"name":"Season Fixture","time_ms":1100000},
          {"row_number":2,"name":"Other Fixture","time_ms":1500000},
          {"row_number":3,"name":"Solo Fixture","time_ms":1700000}]') RETURNING id INTO upload;
    selections := jsonb_build_object('1',person::text,'2','new:NB','3','new:M');
    IF season=2025 THEN
      BEGIN
        PERFORM public.bumps_preview_reviewed_upload(upload,selections);
        RAISE EXCEPTION 'Accepted legacy NB upload';
      EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Choose a BUMPS%' THEN RAISE; END IF; END;
      selections := selections || '{"2":"new:W"}'::jsonb;
    END IF;
    SELECT jsonb_object_agg(row_number,division),array_agg(points ORDER BY row_number)
      INTO divisions,scores FROM public.bumps_preview_reviewed_upload(upload,selections);
    IF divisions->>'1' IS DISTINCT FROM (CASE WHEN season=2026 THEN 'NB' ELSE 'W' END)
      OR scores IS DISTINCT FROM (CASE WHEN season=2027 THEN ARRAY[100,100,100] ELSE ARRAY[100,1,100] END)
      THEN RAISE EXCEPTION 'Season lookup or preview failed % % %',season,divisions,scores; END IF;
    race := public.bumps_publish_reviewed_upload(upload,selections,divisions);
    IF season=2026 AND first_race IS NULL THEN first_race := race; END IF;
    PERFORM public.bumps_edit_rider(person,public.bumps_editor('riders',person)->>'revision','Season Fixture',
      CASE WHEN season=2025 THEN 'NB' ELSE 'W' END,'1994-06-15',NULL);
  END LOOP;
  IF NOT EXISTS(SELECT FROM public.category_leaders WHERE rider_id=person AND year=2026 AND category_display='Overall Nonbinary')
    OR NOT EXISTS(SELECT FROM public.categorized_results WHERE rider_id=person AND year=2026 AND category_label='30-39 Nonbinary' AND season_points=200)
    OR (public.bumps_nb_categories(NULL,first_race))[1] IS DISTINCT FROM 'Overall Nonbinary'
    OR cardinality(public.bumps_nb_categories(2025,NULL))<>0 THEN RAISE EXCEPTION 'Reporting failed'; END IF;
  PERFORM public.bumps_save_season(2026,1,true,ARRAY[event],(SELECT revision FROM public.bumps_seasons WHERE year=2026));
  IF NOT EXISTS(SELECT FROM public.categorized_results WHERE rider_id=person AND year=2026 AND season_points=100 AND total_races=2)
    OR (SELECT count(*) FROM public.rider_race_history WHERE rider_id=person AND counted AND year=2026) <> 1 THEN
    RAISE EXCEPTION 'Best result selection failed'; END IF;
  PERFORM public.bumps_save_season(2026,1,true,ARRAY[other],(SELECT revision FROM public.bumps_seasons WHERE year=2026));
  IF EXISTS(SELECT FROM public.categorized_results WHERE rider_id=person AND year=2026) THEN RAISE EXCEPTION 'Excluded event counted'; END IF;
  PERFORM public.bumps_save_season(2026,4,true,NULL,(SELECT revision FROM public.bumps_seasons WHERE year=2026));
  BEGIN
    PERFORM public.bumps_save_season(2026,4,false,NULL,(SELECT revision FROM public.bumps_seasons WHERE year=2026));
    RAISE EXCEPTION 'Disabled assigned division';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Resolve existing%' THEN RAISE; END IF; END;
  PERFORM public.bumps_set_division(person,public.bumps_editor('riders',person)->>'revision',2026,'M');
  IF (SELECT count(*) FROM public.rider_race_history WHERE rider_id=person AND year=2026 AND gender='M')<>2
    OR (SELECT count(*) FROM public.rider_race_history WHERE rider_id=person AND year<>2026 AND gender='W')<>2
    OR NOT EXISTS(SELECT FROM public.rider_race_history WHERE race_id=first_race AND gender='NB' AND points=100)
    OR NOT EXISTS(SELECT FROM public.rider_race_history WHERE race_id=first_race AND gender='M' AND points=1)
    THEN RAISE EXCEPTION 'Season isolation failed'; END IF;
END;
$$;
ROLLBACK;
SELECT 'Season tests passed' AS result;
