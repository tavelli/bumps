import Link from "next/link";
import {notFound} from "next/navigation";
import {formatTime, type MatchRider, type TimingEntry, matchRiders} from "@/app/lib/bumps/race-import";
import {FormError, SignOutButton} from "../../forms";
import {requireAdmin} from "../../session";
import {ReviewForm} from "./review";

export default async function ReviewPage({params, searchParams}: {
  params: Promise<{id: string}>;
  searchParams: Promise<{skipped?: string}>;
}) {
  const client = await requireAdmin();
  const {id} = await params;
  const [upload, events] = await Promise.all([
    client.from("bumps_race_uploads").select("event_id, race_year, source_name, entries, race_id").eq("id", id).maybeSingle(),
    client.rpc("bumps_admin_events"),
  ]);
  if (!upload.data) notFound();
  const draft = upload.data;
  const event = (events.data ?? []).find((item: {id: number}) => item.id === draft.event_id) as {name: string; slug: string | null} | undefined;
  const skipped = Number((await searchParams).skipped) || 0;

  let review;
  if (draft.race_id === null) {
    const season = draft.race_year;
    const settings = await client.from("bumps_seasons").select("nonbinary").eq("year",season).maybeSingle();
    const allowNB = season >= 2026 && (settings.data?.nonbinary ?? true);
    const riders: MatchRider[] = [];
    let failed = Boolean(settings.error);
    // Page through the full directory even when PostgREST caps response sizes.
    while (!failed) {
      const offset = riders.length;
      const page = await client.rpc("bumps_season_riders", {season}).order("id").range(offset,offset+499);
      if (page.error) {failed = true; break;}
      riders.push(...page.data);
      if (page.data.length < 500) break;
    }
    if (failed) {
      review = <FormError error="Rider records could not be loaded. Reload to try again." />;
    } else {
      const entries = draft.entries as TimingEntry[];
      const matches = matchRiders(entries, riders);
      review = <ReviewForm allowNB={allowNB} uploadId={id} rows={entries.map((entry, index) => ({
        row: entry.row_number,
        hint: entry.gender_hint,
        name: entry.name,
        birth: entry.birth_date ?? (entry.birth_year ? `Born ${entry.birth_year}` : ""),
        age: entry.birth_year == null ? null : season - entry.birth_year,
        time: formatTime(entry.time_ms),
        ...matches[index],
      }))} riders={riders.flatMap(rider => rider.gender
        ? [{id: rider.id, name: rider.name, division: rider.gender, age: rider.birth_year == null ? null : season - rider.birth_year}]
        : [])} />;
    }
  }

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="text-sm text-[#ffd333] hover:underline">← Race uploads</Link>
          <h1 className="mt-3 text-3xl font-bold tracking-normal">{event?.name ?? "Race results"}</h1>
          <p className="mt-2 break-all text-sm text-white/70">{draft.race_year} · {draft.source_name}</p>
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
          <div className="mt-3 flex flex-wrap gap-4">
            <Link href={`/admin/races/${draft.race_id}`} className="text-[#ffd333] hover:underline">Edit results</Link>
            {event?.slug && <Link href={`/event/${event.slug}`} className="text-[#ffd333] hover:underline">View event</Link>}
            <Link href={`/leaderboard/${draft.race_year}`} className="text-[#ffd333] hover:underline">View leaderboard</Link>
          </div>
        </section>
      )}
    </>
  );
}
