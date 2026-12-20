"use client";

import {useActionState, useMemo, useState} from "react";
import {hasGenderConflict, suggestedNewRider, normalizeName, type Division} from "@/app/lib/bumps/race-import";
import {previewRace, publishRace} from "../../actions";
import {FormError, inputClass, primaryClass} from "../../forms";

export interface ReviewRow {
  row: number;
  name: string;
  birth: string;
  hint?: Division;
  time: string;
  suggestedIds: number[];
  automaticId: number | null;
}

export interface RiderOption {
  id: number;
  name: string;
  division: Division;
  birthYear: number | null;
}

function divisionLabel(division: Division | undefined) {
  return division ? division === "NB" ? "Nonbinary" : division === "M" ? "Men" : "Women" : "—";
}

function riderLabel(rider: RiderOption) {
  return `${rider.name}${rider.birthYear ? ` (${rider.birthYear})` : ""} · ${divisionLabel(rider.division)} · #${rider.id}`;
}

function RiderPicker({row, value, choose, riders, byId, allowNB}: {
  allowNB: boolean;
  row: ReviewRow;
  value: string;
  choose: (value: string) => void;
  riders: RiderOption[];
  byId: Map<number, RiderOption>;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = normalizeName(search);
  const found = term ? riders.filter(rider => normalizeName(rider.name).includes(term) || String(rider.id) === search.trim()).slice(0, 8) : [];
  const options = [...row.suggestedIds];
  if (value && !value.startsWith("new:") && !options.includes(Number(value))) options.unshift(Number(value));

  return (
    <div className="min-w-56">
      <select aria-label={`Rider match for ${row.name}, row ${row.row}`}
        className={inputClass} value={value} onChange={event => choose(event.target.value)}>
        <option value="" disabled>Choose rider</option>
        {options.map(id => {
          const rider = byId.get(id);
          return rider ? <option key={id} value={id}>{riderLabel(rider)}</option> : null;
        })}
        {(["M","W","NB"] as const).map(d => (d !== "NB" || allowNB) && (
          <option key={d} value={`new:${d}`}>New rider · {divisionLabel(d)}{row.hint === d ? " (suggested)" : ""}</option>
        ))}
      </select>
      <button type="button" onClick={() => setSearchOpen(!searchOpen)} aria-expanded={searchOpen}
        className="mt-1 text-sm text-[#ffd333] hover:underline">{searchOpen ? "Close search" : "Find another rider"}</button>
      {searchOpen && (
        <div className="mt-2 space-y-2">
          <input className={inputClass} value={search} onChange={event => setSearch(event.target.value)}
            aria-label={`Search riders for row ${row.row}`} placeholder="Name or rider ID"
            onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
          {term && found.length === 0 && <p className="text-sm text-white/65">No matching riders</p>}
          {found.map(rider => <button key={rider.id} type="button" className="block text-left text-sm hover:underline"
            onClick={() => { choose(String(rider.id)); setSearchOpen(false); }}>{riderLabel(rider)}</button>)}
        </div>
      )}
    </div>
  );
}

export function ReviewForm({uploadId, rows, riders, allowNB}: {allowNB: boolean; uploadId: string; rows: ReviewRow[]; riders: RiderOption[]}) {
  const [publishState, publishAction, publishing] = useActionState(publishRace.bind(null, uploadId), {error: ""});
  const [preview, previewAction, previewing] = useActionState(previewRace.bind(null, uploadId), {error: ""});
  const [selected, setSelected] = useState<Record<number, string>>(() =>
    Object.fromEntries(rows.map(row => [row.row, row.automaticId === null ? "" : String(row.automaticId)])));
  const byId = useMemo(() => new Map(riders.map(rider => [rider.id, rider])), [riders]);
  const toReview = rows.filter(row => !selected[row.row]);
  const existingIds = rows.map(row => selected[row.row]).filter(value => value && !value.startsWith("new:"));
  const unavailable = !allowNB && existingIds.some(id => byId.get(Number(id))?.division === "NB");
  const duplicateMatch = new Set(existingIds).size !== existingIds.length;
  const scores = new Map((preview.signature === JSON.stringify(selected) ? preview.scores ?? [] : [])
    .map(score => [score.row_number, score]));
  const suggestions = toReview.filter(row => suggestedNewRider(row, allowNB));
  const conflicts = rows.filter(row => {
    const selection = selected[row.row];
    return hasGenderConflict(row.hint, selection, scores.get(row.row)?.division ?? byId.get(Number(selection))?.division);
  });
  const pending = previewing || publishing;
  const riderFields = rows.map(row => <input key={row.row} type="hidden"
    name={`rider-${row.row}`} value={selected[row.row] ?? ""} />);

  return (
    <div className="grid gap-4">
      <p aria-live="polite" className="text-sm text-white/75">
        {rows.length} finishers · {toReview.length} rider {toReview.length === 1 ? "match needs" : "matches need"} review
      </p>
      <p className="text-sm text-white/75">Existing riders keep their BUMPS division. Check suggestions from the Gender column before previewing points.</p>
      {suggestions.length > 0 && (
        <div className="rounded border border-white/20 p-4">
          <p className="mb-2 text-sm">These rows have a gender suggestion and no likely BUMPS match. You can change each selection before publishing.</p>
          <button type="button" className={primaryClass} disabled={pending} onClick={() => {
            setSelected(current => ({...current, ...Object.fromEntries(suggestions.map(row => [row.row, suggestedNewRider(row, allowNB)]))}));
          }}>Use {suggestions.length} new rider {suggestions.length === 1 ? "suggestion" : "suggestions"}</button>
        </div>
      )}
      {conflicts.length > 0 && <p role="status" className="text-amber-300">
        File gender differs from BUMPS on {conflicts.length} {conflicts.length === 1 ? "row" : "rows"}. Check the rider matches.{" "}
        {conflicts.map(row => <a key={row.row} className="mr-2 underline" href={`#row-${row.row}`}>Row {row.row}</a>)}
      </p>}
      {unavailable && <FormError error="Nonbinary is unavailable this season. Set a season division on the rider profile and reload this draft." />}
      <div className="overflow-x-auto rounded-xl border border-white/15 bg-white/5">
        <table className="w-full text-sm">
          <thead className="bg-white/10"><tr>
            <th scope="col">Rider</th><th scope="col">Division</th><th scope="col">Finish time</th>
            <th scope="col">Place</th><th scope="col">Points</th><th scope="col">Rider match</th>
          </tr></thead>
          <tbody className="divide-y divide-white/10">
            {rows.map(row => {
              const selection = selected[row.row] ?? "";
              const score = scores.get(row.row);
              const division = score?.division ?? (selection.startsWith("new:") ? selection.slice(4) as Division : byId.get(Number(selection))?.division);
              return (
                <tr key={row.row} id={`row-${row.row}`} className={conflicts.includes(row) ? "bg-amber-400/10" : undefined}>
                  <td className="min-w-40">
                    <span className="font-semibold">{row.name}</span>
                    <span className="block text-xs text-white/65">Row {row.row}{row.birth ? ` · ${row.birth}` : ""}</span>
                  </td>
                  <td>
                    {divisionLabel(division)}
                    {conflicts.includes(row) && <p className="text-xs text-amber-300">File suggests {divisionLabel(row.hint)}. Keeping BUMPS division.</p>}
                    {!selection && row.hint && <p className="text-xs text-white/70">
                      {row.hint === "NB" && !allowNB ? "Nonbinary unavailable this season" : `File suggests ${divisionLabel(row.hint)}`}
                    </p>}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">{row.time}</td>
                  <td>{score?.place ?? "—"}</td><td className="font-bold tabular-nums">{score?.points ?? "—"}</td>
                  <td><RiderPicker allowNB={allowNB} row={row} value={selection} riders={riders} byId={byId}
                    choose={value => setSelected(current => ({...current, [row.row]: value}))} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <FormError error={preview.error || publishState.error} />
      <FormError error={duplicateMatch ? "A rider is selected for multiple rows. Each finisher needs a different rider." : ""} />
      <div className="flex flex-wrap items-center gap-3">
        <form action={previewAction}>
          {riderFields}
          <button className={primaryClass} disabled={unavailable || pending || !!toReview.length || duplicateMatch}>
            {previewing ? "Calculating…" : "Preview points"}
          </button>
        </form>
        {scores.size === rows.length && (
          <form action={publishAction}>
            {riderFields}
            <input type="hidden" name="preview_signature" value={preview.signature ?? ""} />
            <input type="hidden" name="preview_divisions"
              value={JSON.stringify(Object.fromEntries(Array.from(scores, ([row, score]) => [row, score.division])))} />
            <button className={primaryClass} disabled={pending}>
              {publishing ? "Publishing…" : "Publish race results"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
