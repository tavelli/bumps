import {useState} from "react";
import Image from "next/image";
import Link from "next/link";
import {BadgeData, RiderResult} from "../lib/bumps/model";
import s from "../leaderboard/Leaderboard.module.css";

export default function BadgeList({
  badges,
  results,
}: {
  badges: BadgeData[];
  results: RiderResult[];
}) {
  const [showLegacy, setShowLegacy] = useState(false);
  return (
    <>
      <div className={s.badgeGrid}>
        {badges
          .filter((b) => !b.isLegacy || showLegacy)
          .map((b) => {
            const count = results.filter(
              (r) =>
                r.event_slug === b.slug || b.altSlugs?.includes(r.event_slug),
            ).length;
            return (
              <Link key={b.slug} href={`/event/${b.slug}`} prefetch={false}>
                <div>
                  {b.svg && (
                    <>
                      <Image
                        src={`/badges/${b.svg}`}
                        width={96}
                        height={96}
                        alt=""
                      />
                      {count > 0 ? (
                        <b>{count}×</b>
                      ) : (
                        <span className="sr-only">Not completed</span>
                      )}
                    </>
                  )}
                </div>
                {b.name}
              </Link>
            );
          })}
      </div>
      {badges.some((b) => b.isLegacy) && (
        <button
          className={s.legacy}
          aria-expanded={showLegacy}
          onClick={() => setShowLegacy(!showLegacy)}
        >
          {showLegacy ? "− Hide legacy events" : "+ Show legacy events"}
        </button>
      )}
    </>
  );
}
