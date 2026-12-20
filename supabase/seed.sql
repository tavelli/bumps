-- Synthetic development results. Apply only to the development project.
BEGIN;

INSERT INTO public.events (name, slug)
VALUES ('High Point Hill Climb TT', 'high-point');

INSERT INTO public.races (year, event_id, event_date)
SELECT 2026, id, DATE '2026-05-02'
FROM public.events
WHERE slug = 'high-point';

INSERT INTO public.riders (id, name, birth_year, gender)
VALUES
  (1, 'Alex Fixture', 1992, 'M'),
  (2, 'Jordan Fixture', 1984, 'M'),
  (3, 'Casey Fixture', 1995, 'W'),
  (4, 'Sam Fixture', 1988, 'W');

INSERT INTO public.results (rider_id, race_id, year, points, race_time)
SELECT fixture.rider_id, race.id, race.year, fixture.points, fixture.finish_time
FROM public.races race
JOIN public.events event ON event.id = race.event_id
CROSS JOIN (
  VALUES
    (1, 100, INTERVAL '24 minutes'),
    (2, 1, INTERVAL '36 minutes'),
    (3, 100, INTERVAL '27 minutes'),
    (4, 1, INTERVAL '39 minutes')
) fixture(rider_id, points, finish_time)
WHERE event.slug = 'high-point' AND race.event_date = DATE '2026-05-02';

SELECT public.refresh_all_reporting_views_standard();
COMMIT;
