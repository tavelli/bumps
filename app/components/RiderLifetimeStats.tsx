import {RiderResult} from "../lib/bumps/model";
import {eventElevationMap, badgeList} from "../lib/bumps/const";
import s from "../leaderboard/Leaderboard.module.css";

export function RiderStatsLifetime({results}: {results: RiderResult[]}) {
  const seasons = new Set(results.map((r) => r.year)).size;
  const vertical = results.reduce(
    (sum, r) => sum + (eventElevationMap.get(r.event_slug) || 0),
    0,
  );
  const climbs = badgeList.filter((b) => !b.isLegacy);
  const completed = climbs.filter((b) =>
    results.some(
      (r) => r.event_slug === b.slug || b.altSlugs?.includes(r.event_slug),
    ),
  ).length;
  return (
    <section className={s.lifetime} aria-label="Lifetime stats">
      <div>
        <small>Seasons</small>
        <strong>{seasons}</strong>
      </div>
      <div>
        <small>Races</small>
        <strong>{results.length}</strong>
      </div>
      <div>
        <small>Climbs</small>
        <strong>
          {completed}/{climbs.length}
        </strong>
      </div>
      <div>
        <small>Elevation gain</small>
        <strong>{vertical.toLocaleString("en-US")} ft</strong>
      </div>
    </section>
  );
}
