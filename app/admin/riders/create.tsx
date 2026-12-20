"use client";

import {useState, useTransition} from "react";
import {createRider} from "../corrections";
import {panel} from "../editor";
import {FormError, inputClass, primaryClass} from "../forms";

export function NewRider() {
  const [error, setError] = useState("");
  const [dob, setDob] = useState("");
  const [pending, start] = useTransition();
  return (
    <details className={`${panel} mb-5`}>
      <summary className="cursor-pointer font-bold text-[#ffd333]">Add rider</summary>
      <p className="my-4 text-sm text-white/70">
        Search first to avoid duplicates. After creating a rider, add their finish time under Race results.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          start(async () => setError(await createRider(form)));
        }}
      >
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
          <label>
            Rider name
            <input name="name" className={inputClass} required maxLength={200} />
          </label>
          <label>
            Default division
            <select className={inputClass} name="division" required defaultValue="">
              <option value="" disabled>
                Choose division
              </option>
              <option value="M">Men</option>
              <option value="W">Women</option>
              <option value="NB">Nonbinary</option>
            </select>
          </label>
          <label>
            Date of birth
            <input
              type="date"
              name="dob"
              className={inputClass}
              value={dob}
              onChange={(e) => setDob(e.target.value)}
            />
          </label>
          {!dob && (
            <label>
              Birth year if known
              <input type="number" name="year" className={inputClass} />
            </label>
          )}
          <FormError error={error} />
          <button className={`${primaryClass} justify-self-start sm:col-span-2`}>
            {pending ? "Creating…" : "Create rider"}
          </button>
        </fieldset>
      </form>
    </details>
  );
}
