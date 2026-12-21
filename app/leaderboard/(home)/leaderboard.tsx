"use client";
import {useRef} from "react";
import {SavedRiders, useSavedRiders} from "./SavedRiders";
import Link from "next/link";
import Image from "next/image";
import cover from "@/public/headers/cogburn.webp";
import {latestYear, years} from "@/app/lib/bumps/const";
import {PodiumRider} from "@/app/lib/bumps/model";
import {CategoryPodium} from "@/app/components/CategoryPodium";
import {SeasonGridSelector} from "@/app/components/SeasonSelect";
import {useResults} from "../useResults";
import {RiderSearch} from "./RiderSearch";
import s from "../Leaderboard.module.css";

export function LeaderboardContent({season}: {season: string}) {
  const saved = useSavedRiders();
  const search = useRef<HTMLInputElement>(null);
  const {data, error} = useResults<{results: PodiumRider[]}>(
    `/api/podium/${season}`,
  );
  const awaitingResults = season === latestYear && data?.results.length === 0;
  const previousSeason = years[1];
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
        <Image
          src={cover}
          alt=""
          preload
          fetchPriority="high"
          sizes="(max-width: 760px) 100vw, 60vw"
        />
        <p>Bike Up the Mountain Point Series</p>
        <h1>
          <span>{season}</span> Leaderboard
        </h1>
        <div>
          <Link href={`/leaderboard/${season}`}>Full standings</Link>
          <a href="#groups">Age groups</a>
        </div>
      </header>
      <RiderSearch saved={saved} inputRef={search} />
      <SeasonGridSelector currentYear={season} />
      <SavedRiders
        saved={saved}
        season={season}
        add={() => {
          search.current?.focus();
          search.current?.select();
        }}
      />
      <main className={s.content}>
        {error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          <p role="status">Loading podiums…</p>
        ) : awaitingResults ? (
          <div id="groups">
            <p role="status">
              The {season} standings will appear here once the first race results
              are posted.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
              <Link
                className="bg-[var(--yellow)] px-4 py-3"
                href={`/leaderboard/${previousSeason}`}
              >
                {previousSeason} standings
              </Link>
              <Link className="py-3 underline underline-offset-4" href="/#events">
                {season} race calendar
              </Link>
            </div>
          </div>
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
