"use client";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useRef, useState} from "react";
import Filters from "@/app/components/Filters";
import {withNonbinary} from "@/app/lib/bumps/const";
import {useResults} from "../useResults";
import s from "../Leaderboard.module.css";
import shared from "@/app/components/Editorial.module.css";

interface Standing {
  rider_id: number;
  rider_name: string;
  overall_standing_rank: number;
  category_standing_rank: number;
  total_races: number;
  season_points: number;
  age_at_race: number;
}
export default function Standings({year, years, nonbinary}: {
  year: string;
  years: string[];
  nonbinary: string[];
}) {
  const categories = withNonbinary(nonbinary);
  const category = useSearchParams().get("category") || categories[0];
  return (
    <>
      <div className={s.controls}>
        <h2>{category}</h2>
        <Filters
          years={years}
          categories={categories}
          isLeaderboard
          currentYear={year}
        />
      </div>
      <Rankings key={year + category} year={year} category={category} />
    </>
  );
}

function Rankings({year, category}: {year: string; category: string}) {
  const [page, setPage] = useState(1);
  const table = useRef<HTMLDivElement>(null);
  const {data, error} = useResults<{results: Standing[]; count: number}>(
    `/api/leaderboard?year=${year}&category=${encodeURIComponent(category)}&page=${page}`,
  );
  const change = (next: number) => {
    if (table.current && table.current.getBoundingClientRect().top < 0)
      table.current.scrollIntoView();
    setPage(next);
  };
  return (
    <div ref={table} className={shared.table}>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <p role="status">Loading standings…</p>
      ) : !data.results.length ? (
        <p>No standings in this category.</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Rider</th>
                <th className="hidden sm:table-cell">Age</th>
                <th>Races</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((r) => {
                const rank = category.startsWith("Overall")
                  ? r.overall_standing_rank
                  : r.category_standing_rank;
                return (
                  <tr key={r.rider_id}>
                    <td>
                      <span className={rank === 1 ? shared.winner : undefined}>
                        {String(rank).padStart(2, "0")}
                      </span>
                    </td>
                    <td>
                      <Link
                        prefetch={false}
                        href={`/leaderboard/profile/${r.rider_id}?year=${year}`}
                      >
                        {r.rider_name}
                      </Link>
                    </td>
                    <td className="hidden sm:table-cell">{r.age_at_race}</td>
                    <td>{r.total_races}</td>
                    <td>
                      <strong>{r.season_points}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={shared.pages}>
            <span>{data.count} riders</span>
            <button disabled={page === 1} onClick={() => change(page - 1)}>
              ← Previous
            </button>
            <button
              disabled={page * 10 >= data.count}
              onClick={() => change(page + 1)}
            >
              Next →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
