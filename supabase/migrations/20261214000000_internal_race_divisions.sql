BEGIN;

-- Existing unpublished uploads may have division and age values from the old importer.
UPDATE public.bumps_race_uploads u SET entries = (
  SELECT jsonb_agg(
    (value - 'division') || jsonb_build_object('birth_year', left(value->>'birth_date', 4)::integer)
    ORDER BY ordinality
  )
  FROM jsonb_array_elements(u.entries) WITH ORDINALITY
)
WHERE u.race_id IS NULL;

ALTER POLICY create_own_upload ON public.bumps_race_uploads
  WITH CHECK (
    owner_id = (SELECT auth.uid()) AND (SELECT public.bumps_admin_access())
    AND NOT jsonb_path_exists(entries, '$[*].division')
  );

CREATE FUNCTION public.bumps_score_entries(entries jsonb)
RETURNS TABLE(row_number integer, division text, points integer, place bigint)
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  WITH field AS (
    SELECT entry.*, min(time_ms) OVER field_window AS fastest, avg(time_ms) OVER field_window AS average
    FROM jsonb_to_recordset(entries) AS entry(row_number integer, division text, time_ms integer)
    WINDOW field_window AS (PARTITION BY entry.division)
  )
  SELECT row_number, division,
    CASE WHEN fastest = average THEN 100
      ELSE greatest(1, round(100 - 50 * (time_ms - fastest) / (average - fastest)))::integer
    END,
    rank() OVER (PARTITION BY division ORDER BY time_ms)
  FROM field ORDER BY row_number;
$$;

CREATE OR REPLACE FUNCTION public.bumps_upload_scores(upload_id uuid)
RETURNS TABLE(row_number integer, points integer, place bigint)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT score.row_number, score.points, score.place
  FROM public.bumps_race_uploads u
  CROSS JOIN LATERAL public.bumps_score_entries(u.entries) score
  WHERE u.id = upload_id;
$$;

CREATE FUNCTION public.bumps_resolve_upload_divisions(entries jsonb, selections jsonb)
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
    IF selection IN ('new:M', 'new:W') THEN
      division := right(selection, 1);
    ELSIF selection ~ '^-?[1-9][0-9]{0,9}$' AND selection::bigint BETWEEN -2147483648 AND 2147483647 THEN
      rider_id := selection::integer;
      SELECT r.gender INTO division FROM public.riders r WHERE r.id = rider_id;
      IF rider_id = ANY(seen_riders) THEN
        RAISE EXCEPTION 'A rider is selected more than once. Check row %.', entry->>'row_number';
      END IF;
      seen_riders := array_append(seen_riders, rider_id);
    ELSE
      division := NULL;
    END IF;
    IF division IS NULL OR division NOT IN ('M', 'W') THEN
      RAISE EXCEPTION 'Choose a BUMPS rider with a division or assign a division to a new rider on row %.', entry->>'row_number';
    END IF;
    resolved := resolved || jsonb_build_array(entry || jsonb_build_object('division', division));
  END LOOP;
  RETURN resolved;
END;
$$;

CREATE FUNCTION public.bumps_preview_reviewed_upload(upload_id uuid, selections jsonb)
RETURNS TABLE(row_number integer, division text, points integer, place bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT score.*
  FROM public.bumps_race_uploads u
  CROSS JOIN LATERAL public.bumps_score_entries(public.bumps_resolve_upload_divisions(u.entries, selections)) score
  WHERE u.id = upload_id AND u.owner_id = auth.uid() AND u.race_id IS NULL AND public.bumps_admin_access();
$$;

CREATE FUNCTION public.bumps_publish_reviewed_upload(upload_id uuid, selections jsonb, previewed_divisions jsonb)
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

  resolved := public.bumps_resolve_upload_divisions(upload.entries, selections);
  IF (SELECT jsonb_object_agg(value->>'row_number', value->>'division') FROM jsonb_array_elements(resolved))
    IS DISTINCT FROM previewed_divisions THEN
    RAISE EXCEPTION 'The divisions have changed. Preview points again before publishing.';
  END IF;

  SELECT jsonb_object_agg(key, CASE WHEN value IN ('new:M', 'new:W') THEN 'new' ELSE value END)
    INTO internal_selections FROM jsonb_each_text(selections);
  UPDATE public.bumps_race_uploads SET entries = resolved WHERE id = upload.id;
  RETURN public.bumps_publish_upload(upload_id, internal_selections);
END;
$$;

-- Only the reviewed workflow can call the original publisher.
REVOKE ALL ON FUNCTION public.bumps_upload_scores(uuid), public.bumps_publish_upload(uuid, jsonb),
  public.bumps_score_entries(jsonb), public.bumps_resolve_upload_divisions(jsonb, jsonb),
  public.bumps_preview_reviewed_upload(uuid, jsonb), public.bumps_publish_reviewed_upload(uuid, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bumps_preview_reviewed_upload(uuid, jsonb),
  public.bumps_publish_reviewed_upload(uuid, jsonb, jsonb) TO authenticated;

COMMIT;
