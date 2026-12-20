"use client";

import {useActionState} from "react";
import {signIn, signOut, uploadRace} from "./actions";

export const inputClass = "mt-1 block w-full rounded border border-white/25 bg-[#211c1c] px-3 py-2 text-white focus:border-yellow-300";
export const primaryClass = "rounded bg-[#ffd333] px-4 py-2.5 font-bold text-black hover:bg-yellow-200 disabled:opacity-50";

export function FormError({error}: {error: string}) {
  return error ? <p role="alert" className="rounded border border-red-300/50 bg-red-950 px-4 py-3 text-red-100">{error}</p> : null;
}

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, {error: ""});
  return (
    <form action={action} className="grid max-w-sm gap-4">
      <label>Email<input className={inputClass} name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input className={inputClass} name="password" type="password" autoComplete="current-password" required /></label>
      <FormError error={state.error} />
      <button className={primaryClass} disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function SignOutButton() {
  return <form action={signOut}><button className="rounded border border-white/30 px-3 py-2 text-sm hover:bg-white/10">Sign out</button></form>;
}

export function UploadForm({events, years, currentYear}: {years: number[]; currentYear: number; events: {id: number; name: string}[]}) {
  const [state, action, pending] = useActionState(uploadRace, {error: ""});
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Event<select className={inputClass} name="event_id" required defaultValue="">
          <option value="" disabled>Choose an event</option>
          {events.map(event => <option key={event.id} value={event.id}>{event.name}</option>)}
        </select></label>
        <label>Race year<select className={inputClass} name="race_year" required defaultValue={currentYear}>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select></label>
        <label>Time column <span className="text-white/65">(if multiple)</span><input className={inputClass} name="time_column" placeholder="e.g. Chip Time" /></label>
      </div>
      <label>Timing CSV<input className={inputClass} type="file" name="timing_file" accept=".csv,text/csv" required /></label>
      <details className="rounded border border-white/15 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Add a second timing file</summary>
        <label className="mt-3 block">Second CSV<input className={inputClass} type="file" name="second_file" accept=".csv,text/csv" /></label>
      </details>
      <FormError error={state.error} />
      <button className={`${primaryClass} justify-self-start`} disabled={pending || !events.length}>
        {pending ? "Reading timing file…" : "Review upload"}
      </button>
    </form>
  );
}
