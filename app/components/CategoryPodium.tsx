import Link from "next/link";
import {PodiumRider} from "../lib/bumps/model";
import s from "../leaderboard/Leaderboard.module.css";

type Props = {categoryName: string; year: string; riders: PodiumRider[]};
export function CategoryPodium({categoryName, year, riders}: Props) {
  const url = `/leaderboard/${year}?category=${encodeURIComponent(categoryName)}`;
  return (
    <section className={s.podium}>
      <h3>
        <Link href={url}>
          {categoryName} <span>→</span>
        </Link>
      </h3>
      {!riders.length && <p>No standings yet.</p>}
      {[...riders]
        .sort((a, b) => a.rank - b.rank)
        .map((r) => (
          <Link
            key={r.rider_id}
            prefetch={false}
            href={`/leaderboard/profile/${r.rider_id}?year=${year}`}
          >
            <b data-rank={r.rank}>{String(r.rank).padStart(2, "0")}</b>
            <strong>{r.rider_name}</strong>
            <span>
              {r.season_points} <small>pts</small>
            </span>
          </Link>
        ))}
      {categoryName.startsWith("Overall") && (
        <Link className={s.full} href={url}>
          View full standings →
        </Link>
      )}
    </section>
  );
}
