"use client";

import Link from "next/link";
import {useState, useTransition} from "react";
import {formatTime, normalizeName} from "@/app/lib/bumps/race-import";
import {saveResult} from "../../corrections";
import {type RaceDetail, type Result, type RiderOption, link, panel, secondary, riderLabel} from "../../editor";
import {FormError, inputClass, primaryClass} from "../../forms";
import {RiderPicker} from "../../picker";

function ResultForm({race, result, close}: {
  race: RaceDetail; result: Result | null; close: (message: string) => void;
}) {
  const [selected, setSelected] = useState<RiderOption | null>(null);
  const [picking, setPicking] = useState(!result);
  const [time, setTime] = useState(result?.time_ms ? formatTime(result.time_ms) : "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const rider = selected?.id ?? result?.rider_id ?? null;
  const label = selected ? riderLabel(selected) : result && `${result.name} · ${result.gender ?? "?"} · #${result.rider_id}`;
  function submit(remove: boolean) {
    if (remove && !confirm(`Remove ${result?.name} from ${race.name} and recalculate points?`)) return;
    start(async () => {
      const issue = await saveResult(race.id, race.revision, remove ? "remove" : result ? "update" : "add",
        result?.id ?? null, rider, time);
      if (issue) setError(issue);
      else close(`${remove ? "Finisher removed" : "Result saved"}. Points and standings updated.`);
    });
  }
  return (
    <fieldset disabled={pending} className={`${panel} mb-5 grid min-w-0 gap-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{result ? "Edit result" : "Add finisher"}</h2>
        <button className={secondary} onClick={() => close("")}>Cancel</button>
      </div>
      {label && <div className="flex flex-wrap items-center gap-3">
        <span>{label}</span><button className={link} onClick={() => setPicking(!picking)}>{picking ? "Keep selection" : "Change rider"}</button>
      </div>}
      {picking && <Link href="/admin/riders" target="_blank" className={link}>Add a missing rider in a new tab</Link>}
      {picking && <RiderPicker season={race.year} exclude={rider ?? undefined} select={r => {setSelected(r); setPicking(false); setError("");}} />}
      <form onSubmit={event => {event.preventDefault(); submit(false);}}>
        <label className="block max-w-xs">Finish time<input className={inputClass} required placeholder="M:SS or H:MM:SS"
          value={time} onChange={event => setTime(event.target.value)} /></label>
        <p className="my-3 text-sm text-white/70">Saving recalculates points for everyone in the affected divisions.</p>
        <FormError error={error} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <button className={primaryClass} disabled={rider === null || picking}>{pending ? "Saving…" : "Save result"}</button>
          {result && !selected && !picking && <button type="button" className="text-red-300 hover:underline"
            onClick={() => submit(true)}>Remove finisher</button>}
        </div>
      </form>
    </fieldset>
  );
}

export function RaceEditor({race, initial}: {race: RaceDetail; initial: number}) {
  const [editing, setEditing] = useState<Result | null | undefined>(() => race.results.find(r => r.id === initial));
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const term = query.trim();
  const searchName = normalizeName(term);
  const visible = race.results.filter(r => !term || String(r.rider_id) === term ||
    (searchName && normalizeName(r.name).includes(searchName)));
  function edit(row: Result | null) {
    setMessage("");
    setEditing(row);
    window.scrollTo(0, 0);
  }
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{race.name}</h1>
          <p className="mt-1 text-white/70">{race.race_date ?? race.year} · {race.results.length} finishers</p>
        </div>
        <button className={primaryClass} disabled={editing !== undefined} onClick={() => edit(null)}>Add finisher</button>
      </header>
      {message && <p role="status" className="mb-4 text-emerald-300">{message}</p>}
      {editing !== undefined && <ResultForm race={race} result={editing} close={notice => {
        setEditing(undefined); setMessage(notice); if (notice) setQuery("");
      }} />}
      <section className={panel}>
        <input className={`${inputClass} mb-4 max-w-md`} type="search" aria-label="Filter finishers" placeholder="Filter by rider name or ID"
          value={query} onChange={e => setQuery(e.target.value)} />
        {!visible.length && <p>No matching finishers.</p>}
        <ul className="divide-y divide-white/10">
          {visible.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <Link className={link} href={`/admin/riders/${r.rider_id}`}>{r.name}</Link>
              <p className="text-sm text-white/65">#{r.rider_id} · {r.gender ?? "Unassigned"}</p>
            </div>
            <div className="flex items-center gap-4 tabular-nums">
              <span>{r.time_ms ? formatTime(r.time_ms) : "Missing time"}</span>
              <span className="w-16 text-right">{r.points ?? "—"} pts</span>
              <button className={secondary} disabled={editing !== undefined} aria-label={`Edit ${r.name}`} onClick={() => edit(r)}>Edit</button>
            </div>
          </li>)}
        </ul>
      </section>
    </>
  );
}
