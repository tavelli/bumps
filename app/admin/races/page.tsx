import Link from "next/link";
import {requireAdmin} from "../session";
import {type Race, panel, link} from "../editor";
import {FormError, SignOutButton} from "../forms";
import {AdminNav} from "../nav";

export default async function RacesPage() {
  const client = await requireAdmin();
  const {data, error} = await client.rpc("bumps_admin_races");
  const races: (Race & {finishers: number})[] = data ?? [];
  return (
    <>
      <header className="mb-6 flex justify-between"><h1 className="text-3xl font-bold">Race results</h1><SignOutButton /></header>
      <AdminNav active="races" />
      {error ? <FormError error="Could not load races." /> : (
        <section className={panel}>
          {!races.length && <p>No published races yet.</p>}
          <ul className="divide-y divide-white/10">
            {races.map(race => <li key={race.id}>
              <Link className="flex flex-wrap items-center justify-between gap-2 py-3" href={`/admin/races/${race.id}`}>
                <span className={link}>{race.name}</span>
                <span className="text-sm text-white/70">{race.race_date ?? race.year} · {race.finishers} finishers</span>
              </Link>
            </li>)}
          </ul>
        </section>
      )}
    </>
  );
}
