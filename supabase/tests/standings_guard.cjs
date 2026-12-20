// Runs only in disposable, in-memory PostgreSQL. No connection to Supabase.
const assert = require("node:assert/strict");
const {readFileSync, readdirSync} = require("node:fs");
const {join} = require("node:path");
const {test} = require("node:test");
const {PGlite} = require("@electric-sql/pglite");

test("season migration commits only with identical standings, podiums and results", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    `);
    const dir = join(__dirname, "../migrations");
    const file = "20261220000000_season_divisions.sql";
    for (const name of readdirSync(dir).sort()) {
      if (name >= file) break;
      if (name.endsWith(".sql")) await db.exec(readFileSync(join(dir, name), "utf8"));
    }
    await db.exec(readFileSync(join(__dirname, "../seed.sql"), "utf8"));
    // Exercise the 2023 best-three limit, tied ranks, and unknown age groups.
    await db.exec(`
      INSERT INTO public.races(year,event_id,event_date)
      SELECT 2023,id,date '2023-05-01'+n FROM public.events CROSS JOIN generate_series(1,4) n;
      UPDATE public.riders SET birth_year=NULL WHERE id=2;
      INSERT INTO public.results(rider_id,race_id,year,points,race_time)
      SELECT r.id,a.id,a.year,75,interval '30 minutes' FROM public.riders r
      CROSS JOIN public.races a WHERE a.year=2023;
      SELECT public.refresh_all_reporting_views_standard();
    `);
    const standings = async () => (await db.query("SELECT * FROM public.categorized_results ORDER BY year,rider_id")).rows;
    const before = await standings();
    assert.equal(before.find(row => row.year === 2023).season_points, "225");
    const sql = readFileSync(join(dir, file), "utf8");
    const cases = [
      ["coalesce(cfg.best,5) AS best", "4 AS best", /Historical standings changed/],
      ["AS overall_standing_rank", "+ 1 AS overall_standing_rank", /Historical standings changed/],
      ["AS category_standing_rank", "+ 1 AS category_standing_rank", /Historical standings changed/],
      ["count(race_id) AS total_races", "count(race_id)+1 AS total_races", /Historical standings changed/],
      ["sum(points) AS total_points", "sum(points)+1 AS total_points", /Historical standings changed/],
      ["WHERE overall_standing_rank <= 3", "WHERE false", /Historical podiums changed/],
      ["DO $verify$", "UPDATE public.results SET points=0; DO $verify$", /Historical results changed/],
    ];
    for (const [original, broken, expected] of cases) {
      assert.ok(sql.includes(original), original);
      await assert.rejects(db.exec(sql.replace(original, () => broken)), expected);
      await db.exec("ROLLBACK");
      assert.equal((await db.query("SELECT to_regclass('public.bumps_seasons') AS seasons")).rows[0].seasons, null);
      assert.deepEqual(await standings(), before);
    }
    await db.exec(sql);
    assert.deepEqual(await standings(), before);
  } finally {
    await db.close();
  }
});
