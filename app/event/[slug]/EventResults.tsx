import {formatRaceTime} from "@/app/lib/bumps/utils";
import Filters from "@/app/components/Filters";
import {RiderName} from "@/app/components/RiderName";
import {categories} from "@/app/lib/bumps/const";
import {RaceData} from "@/app/lib/bumps/model";
import {useSearchParams} from "next/navigation";
import {useState, useEffect, useRef} from "react";
import s from "@/app/components/Editorial.module.css";

interface Result {
  rider_id: string;
  rider_name: string;
  birth_year: number;
  race_time: string;
  points: number;
}
const pageSize = 10;

export default function EventResults({races}: {races: RaceData[]}) {
  const params = useSearchParams();
  const years = races.map((r) => String(r.race_year));
  const race =
    races.find((r) => String(r.race_year) === params.get("year")) || races[0];
  const category = params.get("category") || "Overall Men";
  return (
    <>
      <div className={s.line}>
        <h2>Results</h2>
        <Filters years={years} categories={categories} />
      </div>
      <ResultsTable
        key={race.race_id + category}
        race={race}
        category={category}
      />
    </>
  );
}

function ResultsTable({race, category}: {race: RaceData; category: string}) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{results: Result[]; count: number}>();
  const [failed, setFailed] = useState(false);
  const table = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      `/api/race/${race.race_id}?category=${encodeURIComponent(category)}&page=${page}`,
      {signal: controller.signal},
    )
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [page, race.race_id, category]);

  function changePage(next: number) {
    if (table.current && table.current.getBoundingClientRect().top < 0)
      table.current.scrollIntoView();
    setData(undefined);
    setPage(next);
  }
  return (
    <div ref={table} className={s.table}>
      {failed ? (
        <p role="alert">Unable to load results. Please refresh the page.</p>
      ) : !data ? (
        <p role="status">Loading results…</p>
      ) : !data.results.length ? (
        <p>No results in this category.</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Rider</th>
                <th className="hidden lg:table-cell">Age</th>
                <th>Time</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((r, i) => {
                const rank = (page - 1) * pageSize + i + 1;
                return (
                  <tr key={r.rider_id}>
                    <td>
                      <span className={rank === 1 ? s.winner : undefined}>
                        {String(rank).padStart(2, "0")}
                      </span>
                    </td>
                    <td>
                      <RiderName rider_id={r.rider_id} name={r.rider_name} />
                    </td>
                    <td className="hidden lg:table-cell">
                      {r.birth_year ? race.race_year - r.birth_year : "—"}
                    </td>
                    <td>{formatRaceTime(r.race_time)}</td>
                    <td>{r.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={s.pages}>
            <span>{data.count} participants</span>
            <button disabled={page === 1} onClick={() => changePage(page - 1)}>
              ← Previous
            </button>
            <button
              disabled={page * pageSize >= data.count}
              onClick={() => changePage(page + 1)}
            >
              Next →
            </button>
          </div>
        </>
      )}
    </div>
  );
}
