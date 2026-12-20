-- Run after the migrations and synthetic seed, with a privileged development connection.
BEGIN;
INSERT INTO auth.users(id,email) VALUES ('8ed94670-c11d-473d-b10b-01ce53585000','corrections@example.invalid');
INSERT INTO public.bumps_admins VALUES ('8ed94670-c11d-473d-b10b-01ce53585000');
INSERT INTO public.riders(id,name,gender,birth_year) VALUES
  (-200001,'Test A','M',1990),(-200002,'Test B','M',1990),(-200003,'Test C','W',1990),
  (-200004,'Test D','M',NULL),(-200005,'Test E','M',NULL);
INSERT INTO public.races(id,event_id,year,event_date)
  SELECT -200001,id,2026,'2026-09-30' FROM public.events WHERE slug='high-point';
INSERT INTO public.results(rider_id,race_id,year,race_time,points) VALUES
  (-200001,-200001,2026,'20 minutes',100),(-200002,-200001,2026,'30 minutes',1),
  (-200003,-200001,2026,'25 minutes',100);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','8ed94670-c11d-473d-b10b-01ce53585001',true);
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.bumps_find_riders('Test')) OR EXISTS (SELECT FROM public.bumps_admin_races()) THEN
    RAISE EXCEPTION 'Non-admin read access';
  END IF;
  BEGIN
    PERFORM public.bumps_edit_result(-200001,'','remove',1,NULL,NULL);
    RAISE EXCEPTION 'Non-admin write access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.bumps_edit_rider(-200001,'','Name','M',NULL,NULL);
    RAISE EXCEPTION 'Non-admin profile access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.bumps_merge_riders(-200001,'',-200002,'');
    RAISE EXCEPTION 'Non-admin merge access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$$;
SELECT set_config('request.jwt.claim.sub','8ed94670-c11d-473d-b10b-01ce53585000',true);
DO $$
DECLARE
  race jsonb := public.bumps_editor('races',-200001);
  first_id integer := (race#>>'{results,0,id}')::integer;
  added_id integer;
  prior jsonb;
BEGIN
  BEGIN
    PERFORM public.bumps_merge_riders(-200001,public.bumps_editor('riders',-200001)->>'revision',
      -200002,public.bumps_editor('riders',-200002)->>'revision');
    RAISE EXCEPTION 'Shared race accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Both riders%' THEN RAISE; END IF; END;
  PERFORM public.bumps_edit_result(-200001,race->>'revision','update',first_id,-200001,2100123);
  BEGIN
    PERFORM public.bumps_edit_result(-200001,race->>'revision','remove',first_id,NULL,NULL);
    RAISE EXCEPTION 'Stale change accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Race changed%' THEN RAISE; END IF; END;
  race := public.bumps_editor('races',-200001);
  IF race#>>'{results,1,time_ms}' IS DISTINCT FROM '2100123' OR
    NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200002 AND season_points=100) THEN
    RAISE EXCEPTION 'Incorrect time or standings';
  END IF;
  BEGIN
    PERFORM public.bumps_edit_result(-200001,race->>'revision','add',NULL,-200001,1200000);
    RAISE EXCEPTION 'Duplicate accepted';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'That rider%' THEN RAISE; END IF; END;
  PERFORM public.bumps_edit_result(-200001,race->>'revision','add',NULL,-200004,1200000);
  race := public.bumps_editor('races',-200001);
  added_id := (race#>>'{results,0,id}')::integer;
  IF race#>>'{results,0,rider_id}' IS DISTINCT FROM '-200004' THEN RAISE EXCEPTION 'Add failed'; END IF;
  PERFORM public.bumps_edit_result(-200001,race->>'revision','update',added_id,-200005,1200000);
  prior := public.bumps_editor('riders',-200005);
  PERFORM public.bumps_edit_rider(-200005,prior->>'revision','Renamed','W','1980-09-09',NULL);
  IF NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200005 AND gender='M') THEN
    RAISE EXCEPTION 'Changing profile default rewrote an existing season';
  END IF;
  PERFORM public.bumps_set_division(-200005,public.bumps_editor('riders',-200005)->>'revision',2026,'W');
  IF NOT EXISTS (SELECT FROM public.bumps_find_riders('Test E') WHERE id=-200005 AND birth_year=1980)
    OR NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200005 AND category_label='40-49 Women')
    OR NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200003 AND season_points=1)
    OR NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200002 AND season_points=100)
    THEN RAISE EXCEPTION 'Profile, alias, category or rescoring failed'; END IF;
  PERFORM public.bumps_edit_rider(-200004,public.bumps_editor('riders',-200004)->>'revision','Test D','W',NULL,NULL);
  PERFORM public.bumps_set_division(-200004,public.bumps_editor('riders',-200004)->>'revision',2026,'W');
  PERFORM public.bumps_merge_riders(-200004,public.bumps_editor('riders',-200004)->>'revision',
    -200005,public.bumps_editor('riders',-200005)->>'revision');
  IF public.bumps_editor('riders',-200005) IS NOT NULL OR
     public.bumps_editor('riders',-200004)->>'birth_date' IS DISTINCT FROM '1980-09-09' OR
     NOT EXISTS (SELECT FROM public.bumps_find_riders('Test E') WHERE id=-200004) OR
     NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200004 AND season_points=100)
    THEN RAISE EXCEPTION 'Merge lost data'; END IF;
  PERFORM public.bumps_edit_result(-200001,public.bumps_editor('races',-200001)->>'revision','remove',added_id,NULL,NULL);
  IF EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200004) OR
    NOT EXISTS (SELECT FROM public.categorized_results WHERE rider_id=-200003 AND season_points=100) THEN
    RAISE EXCEPTION 'Removal failed'; END IF;
END;
$$;
ROLLBACK;
