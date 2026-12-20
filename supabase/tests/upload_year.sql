BEGIN;
INSERT INTO auth.users(id,email) VALUES ('e596a2d6-4029-4222-a7e7-2d622dec9afe','upload-year@example.invalid');
INSERT INTO public.bumps_admins VALUES ('e596a2d6-4029-4222-a7e7-2d622dec9afe');
INSERT INTO public.events(name,slug) VALUES ('Year fixture','year-fixture');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','e596a2d6-4029-4222-a7e7-2d622dec9afe',true);
DO $$
DECLARE
  event integer;
  draft uuid;
  race integer;
  entries jsonb := '[{"row_number":2,"name":"Test Rider","time_ms":1120000,"gender_hint":"M"}]';
  selections jsonb := '{"2":"new:NB"}';
  divisions jsonb := '{"2":"NB"}';
BEGIN
  SELECT id INTO STRICT event FROM public.bumps_admin_events() WHERE slug='year-fixture';
  INSERT INTO public.bumps_race_uploads(event_id,race_year,source_name,entries)
    VALUES(event,2026,'year.csv',entries) RETURNING id INTO draft;
  IF NOT EXISTS (SELECT FROM public.bumps_preview_reviewed_upload(draft,selections) WHERE division='NB' AND points=100)
    THEN RAISE EXCEPTION 'File suggestion overrode selection'; END IF;
  race := public.bumps_publish_reviewed_upload(draft,selections,divisions);
  IF NOT EXISTS(SELECT FROM public.rider_race_history WHERE race_id=race AND year=2026 AND race_date IS NULL AND gender='NB')
    OR EXISTS(SELECT FROM public.bumps_race_uploads u WHERE u.id=draft AND u.entries->0 ? 'gender_hint') THEN
    RAISE EXCEPTION 'Incorrect year-only result or retained gender hint'; END IF;
  INSERT INTO public.bumps_race_uploads(event_id,race_year,source_name,entries)
    VALUES(event,2026,'retry.csv',entries) RETURNING id INTO draft;
  BEGIN
    PERFORM public.bumps_publish_reviewed_upload(draft,selections,divisions);
    RAISE EXCEPTION 'Duplicate year-only race';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Results already exist%' THEN RAISE; END IF; END;
  BEGIN
    INSERT INTO public.bumps_race_uploads(event_id,race_year,race_date,source_name,entries)
      VALUES(event,2026,'2027-09-12','wrong.csv',entries);
    RAISE EXCEPTION 'Incorrect year allowed';
  EXCEPTION WHEN check_violation THEN NULL; END;
END;
$$;
ROLLBACK;
SELECT 'Upload year tests passed' AS result;
