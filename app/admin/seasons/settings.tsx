"use client";

import {useState, useTransition} from "react";
import {panel, secondary} from "../editor";
import {FormError, inputClass, primaryClass} from "../forms";
import {saveSeason} from "../corrections";

type Season = {year: number; best: number; nonbinary: boolean; event_ids: number[] | null; revision: number};
type Event = {id: number; name: string};

export function SeasonSettings({
  seasons,
  events,
  races,
}: {
  seasons: Season[];
  events: Event[];
  races: {year: number}[];
}) {
  const current = new Date().getFullYear();
  const [year, setYear] = useState(current);
  const [message, notify] = useState("");
  const years = Array.from(
    new Set([current, current + 1, ...seasons.map((s) => s.year), ...races.map((r) => r.year)]),
  ).sort((a, b) => b - a);
  const season = seasons.find((s) => s.year === year);
  return (
    <div className="grid items-start gap-6 md:grid-cols-[14rem_1fr]">
      <section className={panel}>
        <h2 className="mb-3 text-lg font-bold">Season year</h2>
        <form
          className="mb-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setYear(Number(new FormData(e.currentTarget).get("year")));
            notify("");
          }}
        >
          <input
            type="number"
            aria-label="Open year"
            name="year"
            min="1900"
            max="9999"
            required
            placeholder="Year"
            className={inputClass}
          />
          <button className={secondary}>Open</button>
        </form>
        <div className="grid grid-cols-3 gap-2 md:grid-cols-2">
          {years.map((y) => (
            <button
              key={y}
              aria-pressed={y === year}
              onClick={() => {
                setYear(y);
                notify("");
              }}
              className={y === year ? primaryClass : secondary}
            >
              {y}
            </button>
          ))}
        </div>
      </section>
      <section className={panel}>
        <h2 className="text-2xl font-bold">{year} standings</h2>
        <p className="my-3 text-sm text-white/70">
          {races.filter((r) => r.year === year).length} published races ·{" "}
          {season ? "Saved settings" : "Using defaults"}
        </p>
        {message && (
          <p role="status" className="mb-4 text-emerald-300">
            {message}
          </p>
        )}
        <SettingsForm
          key={year + "-" + season?.revision}
          year={year}
          season={season}
          events={events}
          notify={notify}
        />
      </section>
    </div>
  );
}

function SettingsForm({
  year,
  season,
  events,
  notify,
}: {
  year: number;
  season?: Season;
  events: Event[];
  notify: (message: string) => void;
}) {
  const [all, setAll] = useState(!season?.event_ids);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      onChange={() => notify("")}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (!all && !form.has("event")) return setError("Choose at least one event.");
        if (!confirm(`Save settings and refresh the ${year} standings?`)) return;
        start(async () => {
          const issue = await saveSeason(year, season?.revision ?? null, form);
          setError(issue);
          if (!issue) notify(`${year} settings saved and standings refreshed.`);
        });
      }}
    >
      <fieldset className="grid gap-5" disabled={pending}>
        <label>
          Best results to count
          <input
            type="number"
            className={`${inputClass} max-w-28`}
            required
            min={1}
            name="best"
            defaultValue={season?.best ?? 5}
          />
        </label>
        <p className="text-sm text-white/70">
          Every finisher in an eligible race appears in the standings. Only their highest scores count.
        </p>
        <fieldset className="grid gap-2 border-t border-white/15 pt-3">
          <legend className="pr-3 font-bold">Divisions</legend>
          <p>Men · Women</p>
          {year >= 2026 ? (
            <label>
              <input type="checkbox" name="nb" defaultChecked={season?.nonbinary ?? true} /> Nonbinary
            </label>
          ) : (
            <p className="text-sm text-white/70">Nonbinary is available from 2026.</p>
          )}
          <p className="text-sm text-white/70">
            Each division scores separately. The public leaderboard shows Nonbinary once it has results.
          </p>
        </fieldset>
        <fieldset className="grid gap-2 border-t border-white/15 pt-3">
          <legend className="pr-3 font-bold">Eligible events</legend>
          <label>
            <input type="checkbox" name="all" checked={all} onChange={(e) => setAll(e.target.checked)} />{" "}
            Count all events
          </label>
          {!all &&
            events.map((event) => (
              <label key={event.id}>
                <input
                  type="checkbox"
                  name="event"
                  value={event.id}
                  defaultChecked={season?.event_ids?.includes(event.id)}
                />{" "}
                {event.name}
              </label>
            ))}
          <p className="text-sm text-white/70">
            Excluded events stay in race history and do not contribute to season standings.
          </p>
        </fieldset>
        <FormError error={error} />
        <button className={`${primaryClass} justify-self-start`}>
          {pending ? "Saving…" : "Save season"}
        </button>
      </fieldset>
    </form>
  );
}
