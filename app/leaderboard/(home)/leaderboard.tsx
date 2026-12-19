"use client";
import {useSearchParams} from "next/navigation";
import Link from "next/link";
import {PodiumRider} from "@/app/lib/bumps/model";
import {CategoryPodium} from "@/app/components/CategoryPodium";
import {latestYear, years} from "@/app/lib/bumps/const";
import {SeasonGridSelector} from "@/app/components/SeasonSelect";
import {useResults} from "../useResults";
import s from "../Leaderboard.module.css";

export function LeaderboardContent() {
  const year = useSearchParams().get("year") || latestYear;
  const season = years.includes(year) ? year : latestYear;
  const {data, error} = useResults<{results: PodiumRider[]}>(
    `/api/podium/${season}`,
  );
  const groups = new Map<string, PodiumRider[]>();
  for (const rider of data?.results || []) {
    const name = rider.category_display;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(rider);
  }
  const overall = ["Overall Men", "Overall Women"];
  const ages = Array.from(groups.keys())
    .filter((c) => !overall.includes(c))
    .sort((a, b) =>
      a
        .replace("Under 20", "00")
        .localeCompare(b.replace("Under 20", "00"), "en", {numeric: true}),
    );
  const podium = (category: string) => (
    <CategoryPodium
      key={category}
      categoryName={category}
      year={season}
      riders={groups.get(category) || []}
    />
  );
  return (
    <>
      <header className={s.hero}>
        <p>Bike Up the Mountain Point Series</p>
        <h1>
          <span>{season}</span> Leaderboard
        </h1>
        <div>
          <Link href={`/leaderboard/${season}`}>Full standings →</Link>
          <a href="#groups">Age groups ↓</a>
        </div>
      </header>
      <SeasonGridSelector currentYear={season} />
      <main className={s.content}>
        {error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          <p role="status">Loading podiums…</p>
        ) : !groups.size ? (
          <p>No standings for this season yet.</p>
        ) : (
          <>
            <div className={s.overall}>{overall.map(podium)}</div>
            <section id="groups" className={s.groups}>
              <h2>Age groups</h2>
              <div>{ages.map(podium)}</div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
