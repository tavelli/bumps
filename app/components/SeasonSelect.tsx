import Link from "next/link";
import {podiumPath} from "../lib/bumps/const";
import s from "../leaderboard/Leaderboard.module.css";

export function SeasonGridSelector({currentYear, years}: {currentYear: string; years: string[]}) {
  return (
    <div className={s.years} role="group" aria-label="Season">
      <strong>Season</strong>
      {years.map((y) => (
        <Link
          key={y}
          scroll={false}
          aria-current={currentYear === y ? "true" : undefined}
          href={podiumPath(y)}
        >
          {y}
        </Link>
      ))}
    </div>
  );
}
