import {NewRider} from "./create";
import Link from "next/link";
import {findRiders} from "../corrections";
import {link, panel, secondary, riderLabel} from "../editor";
import {FormError, SignOutButton} from "../forms";
import {AdminNav} from "../nav";

export default async function RidersPage({searchParams}: {searchParams: Promise<{q?: string}>}) {
  const {q} = await searchParams;
  const query = typeof q === "string" ? q : "";
  const riders = await findRiders(query);
  return (
    <>
      <header className="mb-6 flex justify-between"><h1 className="text-3xl font-bold">Riders</h1><SignOutButton /></header>
      <AdminNav active="riders" />
      <NewRider />
      <section className={panel}>
        <form className="mb-5 flex gap-3" action="/admin/riders">
          <input type="search" className="min-w-0 flex-1 rounded border border-white/25 bg-[#211c1c] px-3 py-2"
            aria-label="Search riders" placeholder="Name, alias or rider ID" name="q" maxLength={200} defaultValue={query} />
          <button className={secondary}>Search</button>
        </form>
        {!riders ? <FormError error="Could not load riders." /> : (
          <>
            <p className="text-sm text-white/65">{riders.length === 50 ? "Showing the first 50 riders. Refine your search to see more." :
              riders.length ? "Select a rider to edit their profile or review results." : "No riders found."}</p>
            <ul className="mt-3 divide-y divide-white/10">
              {riders.map(rider => <li key={rider.id}><Link className={`block py-3 ${link}`}
                href={`/admin/riders/${rider.id}`}>{riderLabel(rider)}</Link></li>)}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
