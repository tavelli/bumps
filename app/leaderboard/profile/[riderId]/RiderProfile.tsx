"use client";
import Link from "next/link";
import {useParams, useSearchParams, useRouter} from "next/navigation";
import {RiderStatsLifetime} from "@/app/components/RiderLifetimeStats";
import BadgeList from "@/app/components/ProfileBadges";
import {ProfileCR} from "@/app/components/ProfileCourseRecord";
import {badgeList, podiumPath} from "@/app/lib/bumps/const";
import {
  formatOrdinal,
  formatRaceTime,
  getRacesCountForYear,
} from "@/app/lib/bumps/utils";
import {RiderResult} from "@/app/lib/bumps/model";
import {useResults} from "../../useResults";
import {SaveButton, useSavedRiders} from "../../(home)/SavedRiders";
import s from "../../Leaderboard.module.css";
import shared from "@/app/components/Editorial.module.css";
import {Placeholder, ProfileLoading} from "./ProfileLoading";

interface Profile {
  name: string;
  results: RiderResult[];
  standings: {
    year: number;
    overall_standing_rank: number;
    category_standing_rank: number;
    season_points: number;
    category_label: string;
  }[];
  courseRecords: {
    out_event_slug: string;
    out_event_name: string;
    out_year: string;
    out_race_time: string;
  }[];
}

export default function RiderProfile({initialName}: {initialName: string}) {
  const {riderId} = useParams<{riderId: string}>();
  const saved = useSavedRiders();
  const {data: rider, error} = useResults<Profile>(
    `/api/rider/${encodeURIComponent(riderId)}`,
  );
  const requested = useSearchParams().get("year");
  const router = useRouter();
  const results = rider?.results || [];
  const seasons = Array.from(new Set(results.map((r) => String(r.year))))
    .sort()
    .reverse();
  const year =
    requested && seasons.includes(requested) ? requested : seasons[0];
  const latestDivision = rider?.standings[0]?.category_label;
  const standing = rider?.standings.find((r) => String(r.year) === year);
  const season = results.filter((r) => String(r.year) === year);
  const counted = new Set(
    [...season]
      .sort((a, b) => b.points - a.points)
      .slice(0, getRacesCountForYear(Number(year)))
      .map((r) => r.race_id),
  );
  const best = new Map<string, string>();
  for (const r of results) {
    const previous = best.get(r.event_slug);
    if (!previous || r.race_time < previous)
      best.set(r.event_slug, r.race_time);
  }
  const fullName = rider?.name || initialName;
  const name = fullName.split(" ");
  return (
    <>
      <header className={s.profile}>
        <div className={s.profileActions}>
          <Link href={podiumPath(year)}>← Leaderboard</Link>
          <SaveButton
            rider={{id: Number(riderId), name: fullName}}
            saved={saved}
            showLabel="always"
          />
        </div>
        <h1>
          {name.slice(0, -1).join(" ")} <span>{name[name.length - 1]}</span>
        </h1>
        {!rider && !error && (
          <p aria-hidden="true"><Placeholder width="18em" /></p>
        )}
        {seasons.length > 0 && (
          <p className="flex flex-wrap gap-x-2 gap-y-1">
            {latestDivision && (
              <span>
                {latestDivision}
                <span aria-hidden="true" className="ml-2">·</span>
              </span>
            )}
            <span>Competing since {seasons[seasons.length - 1]}</span>
          </p>
        )}
        {saved.temporary && (
          <p role="alert">
            Browser storage unavailable. Changes only last until you reload.
          </p>
        )}
      </header>
      {error ? (
        <main className={s.content}>
          <p role="alert">{error}</p>
        </main>
      ) : !rider ? (
        <ProfileLoading />
      ) : (
        <>
          <RiderStatsLifetime results={results} />
          <main>
            <section className={s.content}>
              <div className={`${s.controls} ${s.profileControls}`}>
                <h2>Race results</h2>
                <div className="flex items-center gap-2">
                  <label
                    className="sr-only md:not-sr-only"
                    htmlFor="year-filter"
                  >
                    Season
                  </label>
                  <select
                    id="year-filter"
                    value={year}
                    onChange={(e) =>
                      router.push(`?year=${e.target.value}`, {scroll: false})
                    }
                  >
                    {seasons.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
              {standing && (
                <div className={s.totals}>
                  <div>
                    <small>Season points</small>
                    <strong>{standing.season_points}</strong>
                  </div>
                  <div>
                    <small>Overall</small>
                    <strong>
                      {formatOrdinal(standing.overall_standing_rank)}
                    </strong>
                  </div>
                  <div>
                    <small>{standing.category_label}</small>
                    <strong>
                      {formatOrdinal(standing.category_standing_rank)}
                    </strong>
                  </div>
                </div>
              )}
              <div className={`${shared.table} ${s.history}`}>
                <table>
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Time</th>
                      <th className="hidden md:table-cell">Overall</th>
                      <th className="hidden md:table-cell">
                        {standing?.category_label || "Age group"}
                      </th>
                      <th>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {season.map((r) => (
                      <tr key={r.race_id}>
                        <td>
                          <Link
                            prefetch={false}
                            href={`/event/${r.event_slug}?year=${year}`}
                          >
                            {r.event_name}
                          </Link>
                          <div className={`md:hidden ${s.placements}`}>
                            {formatOrdinal(r.overall_rank)} of {r.overall_total}{" "}
                            overall
                            <br />
                            {formatOrdinal(r.category_rank)} of{" "}
                            {r.category_total} in age group
                          </div>
                        </td>
                        <td>
                          {best.get(r.event_slug) === r.race_time && (
                            <PersonalRecord />
                          )}
                          {formatRaceTime(r.race_time)}
                        </td>
                        <td className="hidden md:table-cell">
                          {r.overall_rank} / {r.overall_total}
                        </td>
                        <td className="hidden md:table-cell">
                          {r.category_rank} / {r.category_total}
                        </td>
                        <td
                          className={
                            counted.has(r.race_id) ? undefined : s.dropped
                          }
                        >
                          <b>{r.points}</b>
                          {!counted.has(r.race_id) && (
                            <small className="block">Dropped</small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm">
                PR marks a personal record.{" "}
                {season.length > counted.size &&
                  "Dropped scores don’t count toward season points."}
              </p>
              {rider.courseRecords.length > 0 && (
                <section className={s.records}>
                  <h2>Course records</h2>
                  {rider.courseRecords.map((r) => (
                    <ProfileCR
                      key={r.out_event_slug}
                      record={{
                        event_name: r.out_event_name,
                        event_slug: r.out_event_slug,
                        race_time: r.out_race_time,
                        year: r.out_year,
                      }}
                    />
                  ))}
                </section>
              )}
            </section>
            <section className={s.badges}>
              <h2>Climb badges</h2>
              <p className="mt-2 text-sm text-white/75">
                Lifetime finishes by climb
              </p>
              <BadgeList badges={badgeList} results={results} />
            </section>
          </main>
        </>
      )}
    </>
  );
}

function PersonalRecord() {
  return (
    <span className={s.pr} title="Personal record">
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 20 20"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M8 1.5h4M10 2v2m5 2 1.5-1.5" />
        <circle cx="10" cy="11.5" r="7" fill="var(--yellow)" />
        <path d="m10 11.5 2.5-3" />
      </svg>
      PR
    </span>
  );
}
