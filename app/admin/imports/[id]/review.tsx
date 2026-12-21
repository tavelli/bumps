"use client";

import {useActionState, useMemo, useState} from "react";
import {hasGenderConflict, initialRiderSelection, normalizeName, type Division} from "@/app/lib/bumps/race-import";
import {previewRace, publishRace} from "../../actions";
import {FormError, inputClass, primaryClass} from "../../forms";

export interface ReviewRow {
  row: number;
  name: string;
  birth: string;
  age: number | null;
  hint?: Division;
  time: string;
  suggestedIds: number[];
  automaticId: number | null;
}

export interface RiderOption {
  id: number;
  name: string;
  division: Division;
  age: number | null;
}

function divisionLabel(division: Division | undefined) {
  return division ? division === "NB" ? "Nonbinary" : division === "M" ? "Men" : "Women" : "—";
}

function riderIdSuffix(rider: RiderOption, choices: RiderOption[]) {
  const duplicate = choices.some(other => other.id !== rider.id && normalizeName(other.name) === normalizeName(rider.name));
  return duplicate ? ` #${rider.id}` : "";
}

function riderLabel(rider: RiderOption, choices: RiderOption[]) {
  return `${rider.name}${riderIdSuffix(rider, choices)} · Age ${rider.age ?? "unknown"} · ${divisionLabel(rider.division)}`;
}

function ComparedName({name, uploaded}: {name: string; uploaded: string}) {
  const parts = name.trim().split(/\s+/);
  const fileParts = uploaded.trim().split(/\s+/);
  const fullMatch = normalizeName(name) === normalizeName(uploaded);
  return parts.map((part, index) => {
    const first = index === 0;
    const last = index === parts.length - 1 && parts.length > 1 && fileParts.length > 1;
    const counterpart = first ? fileParts[0] : last ? fileParts.at(-1) : undefined;
    const matches = fullMatch || (counterpart && normalizeName(part) === normalizeName(counterpart));
    return (
      <span key={index} className={matches ? "text-emerald-300" : undefined}>
        {index > 0 && " "}{part}
      </span>
    );
  });
}

function MatchDetails({row, rider, choices}: {row: ReviewRow; rider: RiderOption; choices: RiderOption[]}) {
  const ageDiffers = row.age != null && rider.age != null && row.age !== rider.age;
  const divisionDiffers = row.hint && row.hint !== rider.division;
  const warning = "font-semibold text-red-300";
  return (
    <div className="mb-2 text-sm">
      <p className="font-semibold">
        <ComparedName name={rider.name} uploaded={row.name} />{riderIdSuffix(rider, choices)}
      </p>
      <p className="text-white/80">
        <span className={ageDiffers ? warning : undefined}>
          Age {rider.age ?? "unknown"}{ageDiffers && ` (file has ${row.age})`}
        </span>
        {" · "}
        <span className={divisionDiffers ? warning : undefined}>
          {divisionLabel(rider.division)}{divisionDiffers && ` (file has ${divisionLabel(row.hint)})`}
        </span>
      </p>
    </div>
  );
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
  const choices = options.map(id => byId.get(id)).filter(rider => rider !== undefined);

  return (
    <div className="min-w-56">
      {!value && row.suggestedIds.length > 0 && (
        <div id={`matches-${row.row}`}>
          <p className="mb-1 text-xs font-semibold text-amber-200">
            {row.suggestedIds.length === 1 ? "Possible match" : "Possible matches"}
          </p>
          {choices.map(rider => <MatchDetails key={rider.id} row={row} rider={rider} choices={choices} />)}
        </div>
      )}
      <select aria-label={`Rider match for ${row.name}, row ${row.row}`}
        aria-describedby={!value && row.suggestedIds.length ? `matches-${row.row}` : undefined}
        className={inputClass} value={value} onChange={event => choose(event.target.value)}>
        <option value="" disabled>Choose rider</option>
        {choices.map(rider => (
          <option key={rider.id} value={rider.id}>{riderLabel(rider, choices)}</option>
        ))}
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
            onClick={() => { choose(String(rider.id)); setSearchOpen(false); }}>{riderLabel(rider, found)}</button>)}
        </div>
      )}
    </div>
  );
}

export function ReviewForm({uploadId, rows, riders, allowNB}: {allowNB: boolean; uploadId: string; rows: ReviewRow[]; riders: RiderOption[]}) {
  const [publishState, publishAction, publishing] = useActionState(publishRace.bind(null, uploadId), {error: ""});
  const [preview, previewAction, previewing] = useActionState(previewRace.bind(null, uploadId), {error: ""});
  const [selected, setSelected] = useState<Record<number, string>>(() =>
    Object.fromEntries(rows.map(row => [row.row, initialRiderSelection(row, allowNB)])));
  const [showAll, setShowAll] = useState(false);
  const byId = useMemo(() => new Map(riders.map(rider => [rider.id, rider])), [riders]);
  const toReview = rows.filter(row => !selected[row.row]);
  const existingIds = rows.map(row => selected[row.row]).filter(value => value && !value.startsWith("new:"));
  const unavailable = !allowNB && existingIds.some(id => byId.get(Number(id))?.division === "NB");
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of existingIds) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  const duplicateMatch = duplicates.size > 0;
  const scores = new Map((preview.signature === JSON.stringify(selected) ? preview.scores ?? [] : [])
    .map(score => [score.row_number, score]));
  const newCount = rows.filter(row => selected[row.row]?.startsWith("new:")).length;
  const conflicts = rows.filter(row => {
    const selection = selected[row.row];
    return hasGenderConflict(row.hint, selection, scores.get(row.row)?.division ?? byId.get(Number(selection))?.division);
  });
  const flagged = rows.filter(row => !selected[row.row] || conflicts.includes(row) || duplicates.has(selected[row.row]) ||
    (unavailable && byId.get(Number(selected[row.row]))?.division === "NB"));
  const previewed = scores.size === rows.length;
  const visible = previewed || showAll ? rows : flagged;
  const pending = previewing || publishing;
  const riderFields = rows.map(row => <input key={row.row} type="hidden"
    name={`rider-${row.row}`} value={selected[row.row] ?? ""} />);

  const blocked = unavailable || duplicateMatch || toReview.length > 0;
  const ready = !blocked && !previewed;
  const previewButton = (
    <button form="preview-points" className={primaryClass} disabled={pending}>
      {previewing ? "Calculating…" : "Preview points"}
    </button>
  );

  return (
    <div className="grid gap-4" id="review">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/20 bg-white/5 p-4">
        <div aria-live="polite">
          <p className="font-bold">
            {previewed ? "Points preview" : flagged.length
              ? `${flagged.length} ${flagged.length === 1 ? "row needs" : "rows need"} review`
              : "All riders assigned"}
          </p>
          <p className="mt-1 text-sm text-white/75">
            {rows.length} finishers · {existingIds.length} existing · {newCount} proposed new
            {toReview.length > 0 && ` · ${toReview.length} unassigned`}
          </p>
        </div>
        {ready && previewButton}
      </div>
      <p className="text-sm text-white/75">
        {previewed ? "Check all places, points and rider assignments before publishing."
          : "Existing riders keep their BUMPS division. New riders use the file’s Gender suggestion when available. You can change any assignment before publishing."}
      </p>
      <FormError error={preview.error || publishState.error} />
      {duplicateMatch && <FormError error="A rider is selected for multiple rows. Each finisher needs a different rider." />}
      {conflicts.length > 0 && <p role="status" className="text-amber-300">
        File gender differs from BUMPS on {conflicts.length} {conflicts.length === 1 ? "row" : "rows"}. Check the rider matches.{" "}
        {conflicts.map(row => <a key={row.row} className="mr-2 underline" href={`#row-${row.row}`}>Row {row.row}</a>)}
      </p>}
      {unavailable && <FormError error="Nonbinary is unavailable this season. Set a season division on the rider profile and reload this draft." />}
      {!previewed && flagged.length < rows.length && (
        <button type="button" className="justify-self-start text-sm text-[#ffd333] underline"
          onClick={() => setShowAll(!showAll)}>
          {showAll ? flagged.length ? `Show only rows needing review (${flagged.length})` : "Hide assigned riders"
            : `Show all riders (${rows.length})`}
        </button>
      )}
      {visible.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-white/15 bg-white/5">
          <table className="w-full text-sm">
            <thead className="bg-white/10"><tr>
              <th scope="col">Rider</th><th scope="col">Division</th><th scope="col">Finish time</th>
              {previewed && <><th scope="col">Place</th><th scope="col">Points</th></>}
              <th scope="col">Rider match</th>
            </tr></thead>
            <tbody className="divide-y divide-white/10">
              {visible.map(row => {
                const selection = selected[row.row] ?? "";
                const score = scores.get(row.row);
                const division = score?.division ?? (selection.startsWith("new:") ? selection.slice(4) as Division : byId.get(Number(selection))?.division);
                return (
                  <tr key={row.row} id={`row-${row.row}`} className={flagged.includes(row) ? "bg-amber-400/10" : undefined}>
                    <td className="min-w-40">
                      <span className="font-semibold">{row.name}</span>
                      <span className="block text-xs text-white/65">Row {row.row}{row.age != null && ` · Age ${row.age}`}{row.birth ? ` · ${row.birth}` : ""}</span>
                    </td>
                    <td>
                      {divisionLabel(division)}
                      {conflicts.includes(row) && <p className="text-xs font-semibold text-red-300">File suggests {divisionLabel(row.hint)}. Keeping BUMPS division.</p>}
                      {!selection && row.hint && <p className="text-xs text-white/70">
                        {row.hint === "NB" && !allowNB ? "Nonbinary unavailable this season" : `File suggests ${divisionLabel(row.hint)}`}
                      </p>}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">{row.time}</td>
                    {previewed && <><td>{score?.place}</td><td className="font-bold tabular-nums">{score?.points}</td></>}
                    <td>
                      {!selection && !row.hint && !row.suggestedIds.length && <p className="text-xs text-amber-300">Choose a division or find an existing rider.</p>}
                      {duplicates.has(selection) && <p className="text-xs text-amber-300">Rider selected more than once</p>}
                      <RiderPicker allowNB={allowNB} row={row} value={selection} riders={riders} byId={byId}
                        choose={value => {
                          if (previewed) setShowAll(true);
                          setSelected(current => ({...current, [row.row]: value}));
                        }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <form id="preview-points" action={previewAction} hidden>{riderFields}</form>
      <div className="flex flex-wrap items-center gap-3">
        {blocked && visible.length > 8 && <a className="text-[#ffd333] underline" href="#review">
          {toReview.length ? `Review ${toReview.length} remaining ${toReview.length === 1 ? "row" : "rows"} to preview points` : "Resolve rider issues to preview points"}
        </a>}
        {ready && visible.length > 8 && previewButton}
        {previewed && (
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
