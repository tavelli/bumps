import type {RiderSearchResponse} from "@/app/lib/bumps/model";
import {SaveButton, type Saved} from "./SavedRiders";
import Link from "next/link";
import {useResults} from "../useResults";
import {useEffect, useState} from "react";
import s from "./RiderSearch.module.css";

function Matches({term, saved}: {term: string; saved: Saved}) {
  const {data, error} = useResults<RiderSearchResponse>(
    `/api/rider/search?q=${encodeURIComponent(term)}`,
  );
  if (error)
    return <p role="alert">Unable to search riders. Please try again.</p>;
  if (!data) return <p role="status">Searching…</p>;
  if (!data.results.length)
    return <p role="status">No riders found. Try another name.</p>;

  return (
    <>
      <span role="status" className="sr-only">
        Showing {data.results.length} matching riders
      </span>
      {data.results.map((rider) => (
        <div key={rider.id} className={s.match}>
          <Link href={`/leaderboard/profile/${rider.id}`} prefetch={false}>
            <strong>{rider.name}</strong>
            {rider.category_label && (
              <span className={s.division}>{rider.category_label}</span>
            )}
          </Link>
          <SaveButton rider={rider} saved={saved} showLabel />
        </div>
      ))}
      {data.hasMore && <p>Type more of the name to narrow the results.</p>}
    </>
  );
}

export function RiderSearch({
  saved,
  inputRef,
}: {
  saved: Saved;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().replace(/\s+/g, " ");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term), 250);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <section className={s.search} role="search" aria-label="Riders">
      <div className={s.bar}>
        <div
          className={s.field}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery("");
              inputRef.current?.focus();
            }
          }}
        >
          <label>
            <svg
              aria-hidden
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              maxLength={80}
              placeholder="Search riders by name"
              aria-label="Search riders by name"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {term && (
            <div className={s.results}>
              {term.includes("*") ? (
                <p>Search by name without wildcards.</p>
              ) : term.length < 2 ? (
                <p>Enter at least two characters.</p>
              ) : term === debounced ? (
                <Matches term={term} saved={saved} />
              ) : (
                <p>Searching…</p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
