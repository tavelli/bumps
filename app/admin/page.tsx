import {easternDate} from "@/app/lib/bumps/raceStatus";
import {years} from "@/app/lib/bumps/const";
import {AdminNav} from "./nav";
import Link from "next/link";
import {getAdminSession} from "./session";
import {FormError, SignInForm, SignOutButton, UploadForm} from "./forms";

export default async function AdminPage() {
  const {client, isAdmin} = await getAdminSession();
  if (!isAdmin) {
    return (
      <section className="mx-auto mt-8 max-w-md rounded-xl border border-white/15 bg-white/5 p-7">
        <h1 className="mb-2 text-3xl font-bold tracking-normal">BUMPS Admin</h1>
        <p className="mb-6 text-white/70">Sign in with your BUMPS admin account.</p>
        <SignInForm />
      </section>
    );
  }

  const current = Number(easternDate().slice(0, 4));
  const [events, uploads, seasons] = await Promise.all([
    client.rpc("bumps_admin_events"),
    client.from("bumps_race_uploads").select("id, event_id, race_year, source_name, race_id")
      .order("created_at", {ascending: false}).limit(25),
    client.from("bumps_seasons").select("year"),
  ]);
  const options = Array.from(new Set([current, ...years.map(Number), ...(seasons.data ?? []).map(s => Number(s.year))])).sort((a,b) => b-a);
  const eventNames = new Map<number, string>((events.data ?? []).map((event: {id: number; name: string}) => [event.id, event.name]));

  return (
    <>
      <header className="mb-8 flex items-start justify-between gap-4">
        <h1 className="text-4xl font-bold tracking-normal">BUMPS Admin</h1>
        <SignOutButton />
      </header>
      <AdminNav active="uploads" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className="rounded-xl border border-white/15 bg-white/5 p-6">
          <h2 className="mb-2 text-2xl font-bold">Upload race results</h2>
          <p className="mb-5 text-sm leading-relaxed text-white/75">
            Include rider name and finish time. If available, include DOB or Age as of December 31 of the race year. DOB takes priority. Gender can suggest a new rider’s division. File divisions are ignored.
            Use M:SS or H:MM:SS, with optional fractional seconds. DNS and DNF rows are skipped.
          </p>
          {events.error ? <FormError error="Events could not be loaded." /> : <UploadForm years={options} currentYear={current} events={events.data ?? []} />}
        </section>
        <section className="rounded-xl border border-white/15 bg-white/5 p-6">
          <h2 className="mb-3 text-2xl font-bold">Recent uploads</h2>
          {uploads.error && <FormError error="Your uploads could not be loaded." />}
          {uploads.data?.length === 0 && <p className="text-white/70">Your draft and published imports will appear here.</p>}
          <ul className="divide-y divide-white/15">
            {uploads.data?.map(upload => (
              <li key={upload.id} className="py-3">
                <Link href={`/admin/imports/${upload.id}`} className="font-bold text-[#ffd333] hover:underline">
                  {eventNames.get(upload.event_id) ?? upload.source_name}
                </Link>
                <p className="text-sm text-white/70">{upload.race_year} · {upload.race_id === null ? "Draft" : "Published"}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
