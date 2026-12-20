"use client";

import {useState, useTransition} from "react";
import {findRiders} from "./corrections";
import {riderLabel, secondary, type RiderOption} from "./editor";
import {FormError, inputClass} from "./forms";

export function RiderPicker({select, exclude, season}: {select: (r: RiderOption) => void; exclude?: number; season?: number}) {
  const [options, setOptions] = useState<RiderOption[]>([]);
  const [notice, setNotice] = useState("");
  const [pending, start] = useTransition();
  return (
    <div>
      <form className="flex items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const term = String(new FormData(event.currentTarget).get("term"));
        start(async () => {
          const matches = (await findRiders(term, season))?.filter(r => r.id !== exclude);
          setOptions(matches ?? []);
          setNotice(!matches ? "Search failed." : matches.length ? "" : "No other riders found.");
        });
      }}>
        <label className="min-w-0 flex-1">Find rider<input className={inputClass} name="term" required
          placeholder="Name, alias or ID" maxLength={200} /></label>
        <button className={secondary} disabled={pending}>{pending ? "Searching…" : "Search"}</button>
      </form>
      <FormError error={notice} />
      <ul className="max-h-56 divide-y divide-white/10 overflow-y-auto">
        {options.map(r => <li key={r.id}><button type="button" disabled={pending} onClick={() => select(r)}
          className="w-full py-3 text-left text-[#ffd333] hover:underline">{riderLabel(r)}</button></li>)}
      </ul>
    </div>
  );
}
