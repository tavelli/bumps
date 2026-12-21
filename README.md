python3 bumps_import_db.py --race-index 1

python3 bumps_import_db.py --start-index 1

python3 bumps_import_db.py --refresh-only

## Staging

Use a separate Supabase project and a separate, access-controlled Next.js
deployment. Set these variables on the staging deployment before building it.

```dotenv
BUMPS_ENV=staging
BUMPS_STAGING_SUPABASE_PROJECT_REF=<staging-project-ref>
NEXT_PUBLIC_SUPABASE_URL=https://<staging-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<staging-publishable-key>
NEXT_PUBLIC_DATOCMS_READONLY_TOKEN=<read-only-DatoCMS-token>
```

Staging requires the Supabase URL to match the declared staging project and
rejects the production project. It displays a staging banner, sends noindex
headers, and skips the production analytics script. Use the hosting provider's
deployment protection to restrict who can access the site.

The `bumps development` project uses the reporting baseline in
`supabase/migrations/20261211000000_reporting_baseline.sql` and the synthetic race
in `supabase/seed.sql`. The baseline recreates the tables, reporting views, and
functions used by the app and importer. It was applied through the development
SQL editor. Use it to initialize an empty development database.

To run a local preview, use a separate checkout containing only the development
credentials. Copy its `.env.staging.local` to `.env.local` and use `npm run dev`.

For a staging import, create a separate ignored `.env.staging.local` file with
the staging project reference and URL from above plus
`SUPABASE_SECRET_KEY=<staging-secret-key>`. Keep that key out of the Next.js
deployment configuration. The following command refreshes staging reporting
views using only the settings in the specified file.

```sh
python3 bumps_import_db.py --staging-env .env.staging.local --refresh-only
```

The original commands above target production. Use synthetic fixture data for
staging exercises involving rider identity or date of birth.

### Race admin in development

Apply the admin race import and internal race division migrations after the
reporting baseline. The staging app exposes `/admin` for accounts explicitly allowed in
`public.bumps_admins`. Create the user in the **bumps development** project's
Authentication dashboard and confirm their email there. The user chooses their
password. Add their Auth user ID to the allowlist from that project's SQL editor.

```sql
INSERT INTO public.bumps_admins (user_id) VALUES ('<development-auth-user-id>');
```

The importer accepts a timing CSV with `Rider Name`, `Finish Time`, and optional
`DOB` (or `Date of Birth`) or `Age`. When DOB is blank, the importer subtracts age
on December 31 from the selected season to get the birth year. A matching year
supports fuzzy name suggestions and supplies the birth year for new riders.
A unique exact normalized name or alias plus matching full DOB selects a rider.
When either DOB is missing, automatic selection requires a single candidate,
an exact normalized name or alias, birth years within one year and a matching
season division. Conflicting full dates require review. The importer accepts
`Result` as a finish-time header and ignores division and place. `Gender` (or
`Sex` when Gender is blank) suggests a division, including `X` for Nonbinary. Review opens on exceptions. New riders are preselected
only when there is no likely match and the suggested division is available.
Show all riders to edit assignments. Preview points includes all finishers. Existing riders retain their BUMPS division and a
warning appears for conflicting hints. Publishing removes the draft hints.
Matched riders use their BUMPS division for that season. Select a BUMPS division when
adding a new rider. Preview the points after resolving rider matches. Age groups
use the rider's birth year and race season. Publishing is atomic and a second
draft for the same event and date cannot overwrite results.

Run `supabase/tests/admin_race_import.sql` against the seeded development project
to verify authorization, scoring, view refresh, and duplicate protection. The
test rolls back the data it creates.

### Rider and race corrections

Apply `supabase/migrations/20261219000000_admin_corrections.sql` after the import
migrations on development. Run `supabase/tests/admin_corrections.sql` as a
privileged user on seeded development data. It rolls back its test records.

- Under **Riders**, search by name, alias or ID. A full DOB supplies the birth
  year. Clearing the date lets you keep or correct a year without storing a
  complete DOB. Changing the profile default leaves assigned seasons unchanged.
- Open the profile you want to keep before choosing **Merge a duplicate**.
  Merges move history and aliases, fill missing birth details and delete the
  duplicate. Resolve conflicting birth data, divisions or overlapping results
  first. Merges cannot be undone from the admin.
- Under **Race results**, select a race to add an existing rider, correct a time,
  reassign a result or remove a finisher. Corrections update the results table
  and refresh standings in one transaction. Original upload snapshots stay
  unchanged. If another edit changes the record, reload before retrying.

### Season settings and divisions

Apply `supabase/migrations/20261220000000_season_divisions.sql` after admin corrections
in development. It rebuilds the reporting views and assigns the existing profile
division to each rider's recorded seasons. It stops if a finisher lacks a division.
Run the SQL scripts in `supabase/tests` against seeded development data.

- Under **Seasons**, choose a listed year to set the best results limit, eligible
  events and Nonbinary availability. By default all events count. Existing
  limits are preserved (three in 2023, four in 2024–2026, five otherwise).
  One eligible finish is enough to appear in standings. Eligibility applies to
  all editions of a selected event in that year. Excluded results stay in history.
- Men and Women are always available. Nonbinary starts in 2026 and defaults
  to enabled from then on. Empty Nonbinary standings and filters stay hidden.
  A season with an assigned Nonbinary rider cannot disable that division.
- A rider has one division per year. The first result uses the profile default
  unless an admin has already set a division for the year. **Riders → Season
  divisions** corrects every affected race that year and refreshes standings.
  A removed result does not clear a season assignment. Merges preserve assignments
  and reject conflicting divisions for the same year.
- To restore a missing 2026 finish, search **Riders** first. Create a profile
  if needed, check its season division, then use **Race results → Add finisher**.
  Review any file suggestions before publishing.

### Upload year

Apply `supabase/migrations/20261221000000_upload_year.sql` after season divisions.
The event and year determine the upload season. The year defaults to the current
Eastern calendar year. Only a published DatoCMS date in that year is copied.
If unavailable, the date stays null. An undated race blocks another publication
for that event and year. Existing dated uploads retain their original dates.
Run `supabase/tests/upload_year.sql` on development and `node --test tests/*.test.mjs` locally.

### Required historical standings check

Production rollout requires zero differences across every existing season.
Keep the snapshot and comparison in the same transaction as the reporting
changes in any production-specific migration. Rehearse on a restored copy
of production first. Do not run the empty-database baseline on a live schema.

The season migration locks the source tables against writes, then snapshots
the displayed standings, podiums and stored results before rebuilding views.
It checks every row in both directions before commit, including overall and
age-group ranks, category labels, total and best-of points, and race counts.
Any difference aborts this transaction. Investigate the reported season or
race and rider before retrying. Do not refresh away discrepancies, skip the
check or accept a partial match. Earlier committed migrations remain in place.
Schedule a write pause and allow temporary space for copies of all three datasets.

Run the guard regression in disposable PostgreSQL from the repository root
with an isolated test dependency:

```sh
test_dir=$(mktemp -d)
npm install --prefix "$test_dir" @electric-sql/pglite@0.6.3
NODE_PATH="$test_dir/node_modules" node --test supabase/tests/standings_guard.cjs
```
