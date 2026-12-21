"use client";

import {useActionState, useRef, useState} from "react";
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

function TimingFileInput() {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  function selectFiles(files: FileList) {
    const field = input.current;
    if (!field) return;
    const file = files[0];
    if (files.length !== 1 || !file.name.toLowerCase().endsWith(".csv") || !file.size || file.size > 512_000) {
      field.value = "";
      setError(files.length > 1 ? "Drop one timing CSV at a time." : "Choose a nonempty CSV file up to 500 KB.");
      return;
    }
    // Submit dropped files through the same native form field as picked files.
    if (field.files !== files) field.files = files;
    setError("");
  }

  return (
    <div className="grid gap-2">
      <label htmlFor="timing-file">Timing CSV</label>
      <label htmlFor="timing-file"
        className={`grid min-w-0 cursor-pointer justify-items-center gap-3 rounded-lg border-2 border-dashed p-5 text-center focus-within:border-[#ffd333] ${dragging
          ? "border-[#ffd333] bg-[#ffd333]/10"
          : "border-white/30 bg-white/5 hover:border-white/60"}`}
        onDragOver={event => {
          event.preventDefault();
          if (event.dataTransfer.types.includes("Files")) {
            event.dataTransfer.dropEffect = "copy";
            setDragging(true);
          }
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
        }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          selectFiles(event.dataTransfer.files);
        }}>
        <span className="text-sm">{dragging ? "Release to select this CSV" : "Drop a CSV here or choose a file"}
          <span className="block text-xs text-white/65">Up to 500 KB</span>
        </span>
        <input ref={input} id="timing-file" type="file" name="timing_file" accept=".csv,text/csv" required
          aria-label="Timing CSV" aria-invalid={!!error}
          className="max-w-full min-w-0 cursor-pointer text-sm text-white/80 file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-white/15 file:px-3 file:py-2 file:font-semibold file:text-white"
          onChange={event => {
            const files = event.currentTarget.files;
            if (files?.length) selectFiles(files);
            else setError("");
          }} />
      </label>
      <FormError error={error} />
    </div>
  );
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
      <TimingFileInput />
      <FormError error={state.error} />
      <button className={`${primaryClass} justify-self-start`} disabled={pending || !events.length}>
        {pending ? "Reading timing file…" : "Review upload"}
      </button>
    </form>
  );
}
