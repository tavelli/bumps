-- BUMPS reporting baseline for a fresh development database.
BEGIN;
SET LOCAL search_path = public, pg_catalog;

CREATE TABLE public.events (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  description text,
  slug text UNIQUE
);

CREATE TABLE public.riders (
  id integer PRIMARY KEY,
  name text NOT NULL,
  birth_year integer,
  gender text CHECK (gender IN ('M', 'W'))
);

CREATE TABLE public.races (
  id serial PRIMARY KEY,
  year integer NOT NULL,
  event_id integer NOT NULL REFERENCES public.events(id),
  event_date date
);

CREATE TABLE public.results (
  id serial PRIMARY KEY,
  rider_id integer REFERENCES public.riders(id),
  race_id integer REFERENCES public.races(id),
  year integer NOT NULL,
  points numeric,
  race_time interval,
  CONSTRAINT unique_rider_race UNIQUE (rider_id, race_id)
);

-- 1. Drop existing view if it exists (must specify if it was a standard view)

-- 2. Create the Materialized View
CREATE MATERIALIZED VIEW categorized_results AS
WITH RankedResults AS (
    SELECT
        res.*,
        r.name AS rider_name,
        r.gender,
        r.birth_year,
        -- Rank individual races for the "Best of X" calculation
        ROW_NUMBER() OVER (
            PARTITION BY res.rider_id, res.year
            ORDER BY res.points DESC
        ) as race_rank,
        -- Define the "Best of X" limit for each year
        CASE
            WHEN res.year = '2026' THEN 4
            WHEN res.year = '2025' THEN 4
            WHEN res.year = '2024' THEN 4
            WHEN res.year = '2023' THEN 3
            ELSE 5
        END as points_limit
    FROM results res
    JOIN riders r ON res.rider_id = r.id
),
AggregatedTotals AS (
    SELECT
        year,
        rider_id,
        rider_name,
        gender,
        year - birth_year AS age_at_race,
        SUM(points) AS total_points,
        -- Calculate season points based on the "Best of X"
        SUM(CASE WHEN race_rank <= points_limit THEN points ELSE 0 END) AS season_points,
        COUNT(race_id) AS total_races,
        -- Category Label logic
        CASE
            WHEN (year - birth_year) < 20 THEN 'Under 20'
            WHEN (year - birth_year) BETWEEN 20 AND 29 THEN '20-29'
            WHEN (year - birth_year) BETWEEN 30 AND 39 THEN '30-39'
            WHEN (year - birth_year) BETWEEN 40 AND 49 THEN '40-49'
            WHEN (year - birth_year) BETWEEN 50 AND 59 THEN '50-59'
            WHEN (year - birth_year) BETWEEN 60 AND 69 THEN '60-69'
            WHEN (year - birth_year) BETWEEN 70 AND 74 THEN '70-74'
            WHEN (year - birth_year) BETWEEN 75 AND 79 THEN '75-79'
            WHEN (year - birth_year) >= 80 THEN '80+'
            ELSE 'Unknown'
        END || ' ' ||
        CASE
            WHEN gender = 'M' THEN 'Men'
            WHEN gender = 'W' THEN 'Women'
            ELSE ''
        END AS category_label
    FROM RankedResults
    GROUP BY
        year,
        rider_id,
        rider_name,
        gender,
        birth_year
)
SELECT
    *,
    -- Calculate Overall Standing Rank per year
    RANK() OVER (
        PARTITION BY year , gender
        ORDER BY season_points DESC
    ) as overall_standing_rank,
    -- Calculate Category Standing Rank per year
    RANK() OVER (
        PARTITION BY year, category_label
        ORDER BY season_points DESC
    ) as category_standing_rank
FROM AggregatedTotals;

-- 3. Create an index on the materialized view for fast rider lookups
CREATE INDEX idx_categorized_results_rider_id ON categorized_results (rider_id);

-- 1. Drop existing view if it exists

-- 2. Create the Materialized View
CREATE MATERIALIZED VIEW event_race_details AS
SELECT
    e.id AS event_id,
    e.slug AS event_slug,
    e.name AS event_name,
    ra.id AS race_id,
    ra.event_date AS race_date,
    ra.year AS race_year
FROM events e
JOIN races ra ON e.id = ra.event_id;

-- 3. Create an index for fast lookups by event_id
CREATE INDEX idx_erd_event_id ON event_race_details (event_slug);

-- 4. Unique index for concurrent refreshes
CREATE UNIQUE INDEX idx_erd_unique_race ON event_race_details (race_id);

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
        r.gender,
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
    age_group_label || ' ' || (CASE WHEN gender = 'M' THEN 'Men' WHEN gender = 'W' THEN 'Women' ELSE '' END) as category_label
FROM BaseData;

CREATE INDEX idx_rider_history_rider_id
ON rider_race_history (rider_id);

-- Index for showing all riders in a specific race, ordered by their finish position
CREATE INDEX idx_rrh_race_lookup
ON rider_race_history (race_id, overall_rank ASC);

CREATE OR REPLACE VIEW category_leaders AS
-- 1. Get Top 3 Overall Men and Women
SELECT
    year,
    'Overall ' || (CASE WHEN gender = 'M' THEN 'Men' ELSE 'Women' END) AS category_display,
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

CREATE OR REPLACE FUNCTION get_rider_course_records(target_rider_id INTEGER)
RETURNS TABLE (
  out_event_slug TEXT,
  out_race_time INTERVAL,
  out_event_name TEXT, -- Renamed to out_event_name for clarity
  out_year INTEGER
)
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ranked_history.event_slug,
    ranked_history.race_time,
    ranked_history.event_name, -- This now exists!
    ranked_history.year
  FROM (
    SELECT
      rh.event_slug,
      rh.rider_id,
      rh.race_time,
      rh.year,
      rh.event_name, -- Added this line inside the subquery
      RANK() OVER (PARTITION BY rh.event_slug, rh.gender ORDER BY rh.race_time ASC) as rank
    FROM public.rider_race_history rh
  ) ranked_history
  WHERE ranked_history.rider_id = target_rider_id
    AND ranked_history.rank = 1;
END;
$$;

CREATE FUNCTION public.refresh_all_reporting_views_standard()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  REFRESH MATERIALIZED VIEW public.rider_race_history;
  REFRESH MATERIALIZED VIEW public.categorized_results;
  REFRESH MATERIALIZED VIEW public.event_race_details;
$$;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.races ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.events, public.races, public.riders, public.results
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.events, public.races, public.riders, public.results TO service_role;
GRANT USAGE, SELECT
  ON SEQUENCE public.events_id_seq, public.races_id_seq, public.results_id_seq TO service_role;

REVOKE ALL ON public.categorized_results, public.event_race_details, public.rider_race_history,
  public.category_leaders, public.event_participation_stats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.categorized_results, public.event_race_details, public.rider_race_history,
  public.category_leaders, public.event_participation_stats TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_rider_course_records(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_course_records(integer) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.refresh_all_reporting_views_standard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_all_reporting_views_standard() TO service_role;

COMMIT;
