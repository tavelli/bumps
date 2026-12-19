import Link from "next/link";
import {notFound} from "next/navigation";
import {type MatchRider, type TimingEntry, matchRiders} from "@/app/lib/bumps/race-import";
import {FormError, SignOutButton} from "../../forms";
import {requireAdmin} from "../../session";
import {ReviewForm} from "./review";

function formatTime(milliseconds: number) {
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = String(Math.floor(milliseconds / 1000) % 60).padStart(2, "0");
  const fraction = String(milliseconds % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${seconds}${fraction ? `.${fraction}` : ""}`;
}

export default async function ReviewPage({params, searchParams}: {
  params: Promise<{id: string}>;
  searchParams: Promise<{skipped?: string}>;
}) {
  const client = await requireAdmin();
  const {id} = await params;
  const [upload, events] = await Promise.all([
    client.from("bumps_race_uploads").select("event_id, race_date, source_name, entries, race_id").eq("id", id).maybeSingle(),
    client.rpc("bumps_admin_events"),
  ]);
  if (!upload.data) notFound();
  const draft = upload.data;
  const event = (events.data ?? []).find((item: {id: number}) => item.id === draft.event_id) as {name: string; slug: string | null} | undefined;
  const skipped = Number((await searchParams).skipped) || 0;

  let review;
  if (draft.race_id === null) {
    const candidates = await client.rpc("bumps_admin_riders");
    if (candidates.error) {
      review = <FormError error="Rider records could not be loaded. Reload to try again." />;
    } else {
      const entries = draft.entries as TimingEntry[];
      const riders = candidates.data as MatchRider[];
      const matches = matchRiders(entries, riders);
      review = <ReviewForm uploadId={id} rows={entries.map((entry, index) => ({
        row: entry.row_number,
        name: entry.name,
        birth: entry.birth_date ?? "",
        time: formatTime(entry.time_ms),
        ...matches[index],
      }))} riders={riders.flatMap(rider => rider.gender
        ? [{id: rider.id, name: rider.name, division: rider.gender, birthYear: rider.birth_year}]
        : [])} />;
    }
  }

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="text-sm text-[#ffd333] hover:underline">← Race uploads</Link>
          <h1 className="mt-3 text-3xl font-bold tracking-normal">{event?.name ?? "Race results"}</h1>
          <p className="mt-2 break-all text-sm text-white/70">{draft.race_date} · {draft.source_name}</p>
        </div>
        <SignOutButton />
      </header>
      {draft.race_id === null ? (
        <>
          {skipped > 0 && <p className="mb-4 text-sm text-white/70">Skipped {skipped} DNS or DNF rows.</p>}
          {review}
        </>
      ) : (
        <section className="rounded-xl border border-emerald-400/40 bg-emerald-950 p-5">
          <h2 className="text-xl font-bold">Race results published</h2>
          <p className="mt-2 text-white/80">The reporting views have been refreshed.</p>
          <div className="mt-3 flex gap-4">
            {event?.slug && <Link href={`/event/${event.slug}`} className="text-[#ffd333] hover:underline">View event</Link>}
            <Link href={`/leaderboard/${draft.race_date.slice(0, 4)}`} className="text-[#ffd333] hover:underline">View leaderboard</Link>
          </div>
        </section>
      )}
    </>
  );
}
