"use client";

import {useState, useTransition} from "react";
import {changeDivision} from "../../corrections";
import {type Rider, panel, secondary} from "../../editor";
import {FormError, inputClass} from "../../forms";

export function SeasonDivisions({
  rider,
  saved,
  disabledYears,
}: {
  rider: Rider;
  saved: (message: string) => void;
  disabledYears: number[];
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [chosen, choose] = useState("");
  const existing = rider.seasons.find((s) => s.year === Number(year));
  const count = rider.results.filter((r) => r.year === Number(year)).length;
  const allowNB = Number(year) >= 2026 && !disabledYears.includes(Number(year));
  return (
    <section className={panel}>
      <h2 className="text-xl font-bold">Season divisions</h2>
      <p className="my-3 text-sm text-white/70">
        Set a division before the first race or let the first result use the profile default. A correction applies to every race that year.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {rider.seasons.map((s) => (
          <button
            className={secondary}
            key={s.year}
            disabled={pending}
            onClick={() => {
              setYear(String(s.year));
              choose("");
              setError("");
            }}
          >
            {s.year} · {s.division === "NB" ? "Nonbinary" : s.division === "M" ? "Men" : "Women"}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            count &&
            !confirm(`Recalculate the affected divisions in all ${count} races for this rider in ${year}?`)
          )
            return;
          saved("");
          start(async () => {
            const issue = await changeDivision(rider.id, rider.revision, Number(year), chosen);
            setError(issue);
            if (!issue) saved(`${year} division saved. Other seasons are unchanged.`);
          });
        }}
      >
        <fieldset className="grid grid-cols-2 gap-3" disabled={pending}>
          <label>
            Season
            <input
              type="number"
              min={1900}
              max={9999}
              required
              className={inputClass}
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                choose("");
                setError("");
              }}
            />
          </label>
          <label>
            Division
            <select
              required
              className={inputClass}
              value={chosen || existing?.division || ""}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="" disabled>
                Choose division
              </option>
              <option value="M">Men</option>
              <option value="W">Women</option>
              {allowNB && <option value="NB">Nonbinary</option>}
            </select>
          </label>
          <div className="col-span-2">
            <FormError error={error} />
          </div>
          <button
            disabled={!chosen || chosen === existing?.division}
            className={`${secondary} col-span-2 justify-self-start`}
          >
            {pending ? "Saving…" : "Save season division"}
          </button>
        </fieldset>
      </form>
    </section>
  );
}
