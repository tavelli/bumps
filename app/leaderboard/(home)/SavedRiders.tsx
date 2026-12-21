import Link from "next/link";
import {useEffect, useState} from "react";
import type {RiderSearchResponse} from "@/app/lib/bumps/model";
import {useResults} from "../useResults";
import s from "./SavedRiders.module.css";

type Rider = Pick<RiderSearchResponse["results"][number], "id" | "name">;
type Standing = {
  rider_id: number;
  rider_name: string;
  category_label: string;
  category_standing_rank: number;
  season_points: number;
};
const storageKey = "bumps.savedRiders.v1";

function readRiders(): Rider[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (r) =>
      Number.isInteger(r?.id) &&
      r.id > 0 &&
      r.id <= 2147483647 &&
      typeof r.name === "string",
  );
}

export function useSavedRiders() {
  const [riders, setRiders] = useState<Rider[]>([]);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    function load() {
      try {
        setRiders(readRiders());
      } catch {
        setTemporary(true);
      }
    }
    load();
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) load();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function toggle({id, name}: Rider) {
    const next = riders.some((r) => r.id === id)
      ? riders.filter((r) => r.id !== id)
      : [...riders, {id, name}];
    setRiders(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }
  return {riders, toggle, temporary};
}
export type Saved = ReturnType<typeof useSavedRiders>;

function Star({filled = false}: {filled?: boolean}) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      fill={filled ? "var(--yellow)" : "none"}
    >
      <path d="m12 2 3.1 6.5 7.1 1-5.1 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5.1-5 7.1-1Z" />
    </svg>
  );
}

export function SaveButton({
  rider,
  saved,
  showLabel,
}: {
  rider: Rider;
  saved: Saved;
  showLabel?: boolean | "always";
}) {
  const active = saved.riders.some((r) => r.id === rider.id);
  const label = active
    ? `Remove ${rider.name} from saved riders`
    : `Save ${rider.name}`;
  return (
    <button
      type="button"
      className={s.star}
      title={label}
      aria-label={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => saved.toggle(rider)}
    >
      {showLabel && active && <small>Saved</small>}
      {showLabel === "always" && !active && <small>Save rider</small>}
      <Star filled={active} />
    </button>
  );
}

type Props = {saved: Saved; season: string};
function Rows({batch, season, saved}: Props & {batch: Rider[]}) {
  const ids = batch.map((r) => r.id).join(",");
  const {data, error} = useResults<{results: Standing[]}>(
    `/api/leaderboard/saved?year=${season}&ids=${ids}`,
  );
  return (
    <>
      {batch.map((rider) => {
        const row = data?.results.find((r) => r.rider_id === rider.id);
        return (
          <tr key={rider.id}>
            <th scope="row">
              <Link prefetch={false} href={`/leaderboard/profile/${rider.id}`}>
                {row?.rider_name ?? rider.name}
              </Link>
              {row && <span>{row.category_label}</span>}
            </th>
            {row ? (
              <>
                <td className={s.group}>{row.category_label}</td>
                <td>{row.category_standing_rank}</td>
                <td>
                  <strong>{row.season_points}</strong>
                </td>
              </>
            ) : (
              <>
                <td className={s.group} />
                <td colSpan={2} className={s.message}>
                  {error
                    ? "Standings unavailable"
                    : data
                      ? `No ${season} results`
                      : "Loading…"}
                </td>
              </>
            )}
            <td>
              <SaveButton saved={saved} rider={rider} />
            </td>
          </tr>
        );
      })}
    </>
  );
}

export function SavedRiders({saved, season, add}: Props & {add: () => void}) {
  const {riders, temporary} = saved;
  return (
    <section className={s.saved} aria-label="Saved riders">
      {!riders.length ? (
        <button className={s.prompt} onClick={add}>
          <Star />
          <span>
            <strong>Save riders</strong> to follow yourself, friends and
            teammates.
          </span>
        </button>
      ) : (
        <>
          <div className={s.header}>
            <h2>Saved riders</h2>
            <button onClick={add}>+ Add rider</button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Rider</th>
                <th className={s.group}>Age group</th>
                <th>
                  <span className="sr-only">Age group </span>Rank
                </th>
                <th>Points</th>
                <th aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {Array.from({length: Math.ceil(riders.length / 50)}, (_, i) => (
                <Rows
                  key={i}
                  batch={riders.slice(i * 50, (i + 1) * 50)}
                  season={season}
                  saved={saved}
                />
              ))}
            </tbody>
          </table>
        </>
      )}
      {temporary && (
        <p role="alert">
          Browser storage unavailable. Changes only last until you reload.
        </p>
      )}
    </section>
  );
}
