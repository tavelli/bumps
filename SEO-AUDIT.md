# BUMPS technical SEO audit

December 19, 2026 · `origin/main` at `ae10707` · [bumpshillclimb.com](https://bumpshillclimb.com/)

## Implementation update on `codex/seo-audit`

The local production build passed. All 37 sitemap URLs returned 200 with unique titles, self-referencing canonicals and matching social metadata. The sitemap covers the homepage, 14 published races and 11 seasons each of podiums and full standings. Rider profiles have individual metadata but remain outside the sitemap. Nine dated races include SportsEvent JSON-LD. Missing event, season and rider samples returned 404 with noindex.

Only builds with `VERCEL_ENV=preview` request valid drafts. Preview pages use `noindex, nofollow`. The sitemap always uses published records. Local preview and production builds produced identical sitemaps, and the production calendar, events and metadata matched the published-only baseline.

The findings below describe the original main branch. Results and standings still load in the browser. The historical “Early Brid” typo remains in DatoCMS. Check deployed URLs and Search Console after release.

## Original priorities

**Start with missing pages and the sitemap.** Decide which published races belong in search before expanding discovery. Then make results and rider links available in the first HTML response. The homepage already links to nine races, and all 14 built event pages have a race-specific title and H1.

## What was checked

- The production build passed. I parsed the homepage and all 14 generated event HTML files, then requested representative dynamic routes from the local production server with a Googlebot user agent.
- Live checks covered the homepage, [Mt. Ascutney](https://bumpshillclimb.com/event/ascutney), [leaderboard](https://bumpshillclimb.com/leaderboard), [sitemap](https://bumpshillclimb.com/sitemap.xml) and [robots.txt](https://bumpshillclimb.com/robots.txt). HTTP redirected to the HTTPS apex in one hop. The www hostname failed to resolve from the test environment. Check DNS independently if that hostname has inbound links.
- These checks measure initial HTML and HTTP behavior. They do not establish what Google rendered or indexed. Search Console, traffic, rankings and field Core Web Vitals were outside this audit.

## High priority

### 1. Return accurate status codes

Local production tests produced these responses.

| URL | Page | Supporting evidence |
| --- | --- | --- |
| /event/seo-test-missing | 500 | Server logged an undefined value at `title.split` |
| /leaderboard/profile/999999999 | 200 | Rider API returned 404 |
| /leaderboard/profile/230896 | 200 | Rider API returned 200 |
| /leaderboard/9999 | 404 | HTML contained noindex |

In `app/event/[slug]/page.tsx`, share a validated event lookup between metadata and rendering. Call `notFound()` for absent records before passing data to `HillclimbPage`. Resolve rider existence on the server before streaming the profile. Distinguish database failures from empty results in `app/api/rider/[riderId]/route.ts`, which currently maps both history errors and missing history to 404.

**Pass when** missing records return 404 with noindex, valid records return 200, and transient backend failures remain distinguishable from missing content.

### 2. Publish a valid sitemap with an explicit inclusion policy

Live and local `public/sitemap.xml` contain one URL, a fixed 2025-01-20 modification date and an outer `<xml>` element. The [sitemap protocol](https://www.sitemaps.org/protocol.html) requires `<urlset>` as the document root for this format. Both robots.txt requests returned 404. This leaves no sitemap declaration there and does not itself block crawling.

- Restrict DatoCMS draft access to preview mode. The homepage and all three event queries request drafts, and static parameter generation allows invalid entries that the page query excludes. This is a publication risk. The audit did not establish that any specific record is a draft.
- Replace the static file with `app/sitemap.ts` using published, valid records. Include the homepage, canonical races and meaningful season pages. Add historical events with useful results to a linked archive. Review whether rider pages should appear in search before listing them.
- Omit modification times unless backed by real content updates. Add `app/robots.ts` pointing to the absolute sitemap URL.

**Pass when** the XML validates, each listed URL returns 200 and is indexable and canonical, and the published race inventory matches the intended list. Submit the sitemap in Search Console and check processing.

### 3. Expose results and profile links in HTML

The live leaderboard and Ascutney page showed loading messages in the response. Locally all 14 event pages showed “Loading results…”. The 2025 podium and full standings pages contained zero rider links. The valid profile had the same generic title and “Rider profile” H1 as the missing profile. JavaScript can populate these pages, but discovery then depends on successful rendering and API calls.

Server-render the selected podium, first standings page, event result summary and rider identity using shared data loaders. Keep filters interactive. In `app/leaderboard/[year]/Standings.tsx`, replace button-only pagination with ordinary links to stable page URLs. Preserve season and category. See [Google’s JavaScript SEO guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).

**Pass when** a no-JavaScript request exposes rider names and links on populated standings, a next-page link where applicable, and the correct name and summary on a valid profile.

## Medium priority

### 4. Differentiate seasons and consolidate duplicate URLs

No inspected content page declared a canonical. The live homepage, event and leaderboard all used the homepage as their Open Graph URL. Open Graph affects sharing and serves a different purpose from search canonicalization. The local 2025 and 2026 podiums shared the title “BUMPS Leaderboard”. Full standings inherited the site description. Profiles change the title only after a client fetch.

Set the production origin in `app/layout.tsx` and generate page-specific canonical, title, description, Open Graph and Twitter metadata in each route. Keep the shared card image as a fallback. Suggested [canonical policy](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) follows.

| Content | Preferred URL and links |
| --- | --- |
| Current podium | Use /leaderboard and normalize the current-year query and invalid fallback variants to it |
| Historical podium | Keep /leaderboard?year=2025 distinct with a year-specific title |
| Full standings | Keep /leaderboard/2025 separate from podiums. Give distinct paginated results their own URLs |
| Rider | Prefer the base profile if year only selects a tab within the same career history |
| Race | Use the published event slug for the overview |

Update `SeasonSelect.tsx` and return links to use the same preferred URLs. Verify exactly one absolute canonical per indexable response and distinct share previews for different races.

### 5. Repair five incomplete event descriptions

Five of 14 generated descriptions contain both “null ft” and “in .” These same five slugs had no incoming event links in the homepage and event HTML sample.

- `equinox`, `mt-washington-earlybird`, `newtons-revenge`, `okemo`, `wachusett`

Check the CMS spelling “Mt. Washington Early Brid”. Build descriptions from available fields only. For historical events, lead with verified results or course records. For example, “Explore Mt. Equinox Hillclimb results from the BUMPS cycling series.” Use that wording only where results exist. Avoid registration language for past races.

**Pass when** a build-time scan finds no missing-value strings, broken punctuation or empty titles across published events.

## Follow-up

No sampled page supplied JSON-LD. Once publication and dates are reliable, consider SportsEvent markup on individual confirmed race pages with accurate dates, venues and matching visible details. Validate with the Rich Results Test. Skip placeholders and undated archives.

After deployment, inspect a race, a historical season and an eligible rider URL in Search Console. Compare rendered content, selected canonicals and sitemap coverage. Track impressions and clicks by route over comparable race-season periods.
