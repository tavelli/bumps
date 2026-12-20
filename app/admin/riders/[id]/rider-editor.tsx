"use client";

import {SeasonDivisions} from "./divisions";
import Link from "next/link";
import {useState, useTransition} from "react";
import {formatTime} from "@/app/lib/bumps/race-import";
import {loadEditor, mergeRiders, saveRider} from "../../corrections";
import {type Rider, link, panel, riderLabel, secondary} from "../../editor";
import {FormError, inputClass, primaryClass} from "../../forms";
import {RiderPicker} from "../../picker";

function ProfileForm({rider, saved}: {rider: Rider; saved: (message: string) => void}) {
  const [dob, setDob] = useState(rider.birth_date ?? "");
  const [division, setDivision] = useState(rider.gender ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form className={panel} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      saved("");
      start(async () => {
        const issue = await saveRider(rider.id, rider.revision, form);
        setError(issue);
        if (!issue) saved("Profile saved. Standings are up to date.");
      });
    }}>
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">Rider name<input name="name" className={inputClass} required maxLength={200} defaultValue={rider.name} /></label>
        <label>Date of birth<input type="date" className={inputClass} name="dob" value={dob} onChange={e => setDob(e.target.value)} /></label>
        <label>Default division<select name="division" required className={inputClass} value={division} onChange={e => setDivision(e.target.value)}>
          <option value="" disabled>Choose division</option><option value="M">Men</option><option value="W">Women</option><option value="NB">Nonbinary</option>
        </select></label>
        {!dob && <label>Birth year if known<input type="number" className={inputClass} name="year" defaultValue={rider.birth_year ?? ""} /></label>}
        <p className="text-sm text-white/70 sm:col-span-2">Changing the default leaves assigned seasons unchanged. Previous names stay searchable.</p>
        {rider.aliases.length > 0 && <p className="sm:col-span-2">Aliases · {rider.aliases.join(", ")}</p>}
        <div className="sm:col-span-2"><FormError error={error} /></div>
        <button className={`${primaryClass} justify-self-start`}>{pending ? "Saving…" : "Save rider"}</button>
      </fieldset>
    </form>
  );
}

function MergeForm({rider, saved}: {rider: Rider; saved: (message: string) => void}) {
  const [other, setOther] = useState<Rider | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <details className={panel}>
      <summary className="cursor-pointer font-bold">Merge a duplicate into this rider</summary>
      <p className="my-4 text-sm text-white/75">Keep {riderLabel(rider)}. The duplicate’s results and aliases move here and its profile is deleted. Save profile edits first.</p>
      <fieldset disabled={pending}>
        {other ? (
          <>
            <p>Duplicate · {riderLabel(other)} · {other.birth_date ?? "DOB unknown"} · {other.results.length} results</p>
            <Link className={link} href={`/admin/riders/${other.id}`} target="_blank">Review duplicate in a new tab</Link>
            <div className="mt-4 flex flex-wrap gap-3">
              <button className={secondary} onClick={() => {setOther(null); setError("");}}>Cancel</button>
              <button className="rounded bg-red-900 px-3 py-2 font-bold" onClick={() => {
                if (!confirm(`Permanently merge ${riderLabel(other)} into ${riderLabel(rider)}? This cannot be undone.`)) return;
                saved("");
                start(async () => {
                  const issue = await mergeRiders({id: rider.id, revision: rider.revision}, {id: other.id, revision: other.revision});
                  setError(issue);
                  if (!issue) {
                    setOther(null);
                    saved("Duplicate merged. Standings are up to date.");
                  }
                });
              }}>Merge duplicate</button>
            </div>
          </>
        ) : <RiderPicker exclude={rider.id} select={choice => start(async () => {
          const duplicate = await loadEditor("riders", String(choice.id));
          setOther(duplicate);
          setError(duplicate ? "" : "Could not load rider.");
        })} />}
      </fieldset>
      <FormError error={error} />
    </details>
  );
}

export function RiderEditor({rider, disabledYears}: {rider: Rider; disabledYears: number[]}) {
  const [message, saved] = useState("");
  return (
    <>
      <h1 className="mb-5 text-3xl font-bold">{rider.name} <span className="text-lg text-white/60">#{rider.id}</span></h1>
      {message && <p role="status" className="mb-4 text-emerald-300">{message}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="grid gap-5">
          <ProfileForm key={rider.revision} rider={rider} saved={saved} />
          <SeasonDivisions key={`seasons-${rider.revision}`} rider={rider} saved={saved} disabledYears={disabledYears} />
          <MergeForm key={`merge-${rider.revision}`} rider={rider} saved={saved} />
        </div>
        <section className={panel}>
          <h2 className="mb-3 text-xl font-bold">Race history · {rider.results.length}</h2>
          <ul className="divide-y divide-white/10">
            {rider.results.map(r => <li key={r.id} className="py-3">
              <Link className={link} href={`/admin/races/${r.race_id}?result=${r.id}`}>{r.event}</Link>
              <p className="text-sm text-white/75">{r.date ?? r.year} · {r.time_ms ? formatTime(r.time_ms) : "Missing time"} · {r.points ?? "—"} pts</p>
            </li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
