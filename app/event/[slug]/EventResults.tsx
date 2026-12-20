import {formatRaceTime} from "@/app/lib/bumps/utils";
import Filters from "@/app/components/Filters";
import {RiderName} from "@/app/components/RiderName";
import {withNonbinary} from "@/app/lib/bumps/const";
import {RaceData} from "@/app/lib/bumps/model";
import {useSearchParams} from "next/navigation";
import {useState, useEffect, useRef} from "react";
import s from "@/app/components/Editorial.module.css";

interface Result {
  category_rank: number;
  overall_rank: number;
  rider_id: string;
  rider_name: string;
  birth_year: number;
  race_time: string;
  points: number;
}
const pageSize = 10;

export default function EventResults({races}: {races: RaceData[]}) {
  const [filters, setFilters] = useState<{id: string; extra: string[]}>();
  const params = useSearchParams();
  const years = races.map((r) => String(r.race_year));
  const race =
    races.find((r) => String(r.race_year) === params.get("year")) || races[0];
  const category = params.get("category") || "Overall Men";
  return (
    <>
      <div className={s.line}>
        <h2>Results</h2>
        <Filters years={years} categories={withNonbinary(filters?.id === race.race_id ? filters.extra : [])} />
      </div>
      <ResultsTable
        key={race.race_id + category}
        race={race}
        onFilters={setFilters}
        category={category}
      />
    </>
  );
}

function ResultsTable({race, category, onFilters}: {
  race: RaceData;
  category: string;
  onFilters: (filters: {id: string; extra: string[]}) => void;
}) {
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
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response);
        onFilters({id: race.race_id, extra: response.nonbinary ?? []});
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [page, race.race_id, category, onFilters]);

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
              {data.results.map((r) => {
                const rank = category.startsWith("Overall") ? r.overall_rank : r.category_rank;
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
