"use server";

import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {createClient} from "@/app/lib/supbase/server";
import {request} from "@/app/lib/datocms";
import {isoDate, parseTimingCsv, timingEntryKey, type Division, type TimingEntry} from "@/app/lib/bumps/race-import";
import {requireAdmin, requireAdminEnvironment} from "./session";

export type ActionState = {error: string};
export type RacePreview = ActionState & {
  signature?: string;
  scores?: {row_number: number; division: Division; points: number; place: number}[];
};
const uploadIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function signIn(_state: ActionState, form: FormData): Promise<ActionState> {
  requireAdminEnvironment();
  const client = await createClient();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return {error: "Enter your email and password."};
  const {error} = await client.auth.signInWithPassword({email, password});
  if (error) return {error: "Sign-in failed. Check your email and password."};
  const {data: allowed} = await client.rpc("bumps_admin_access");
  if (!allowed) {
    await client.auth.signOut({scope: "local"});
    return {error: "This account does not have BUMPS admin access."};
  }
  redirect("/admin");
}

export async function signOut() {
  requireAdminEnvironment();
  const client = await createClient();
  await client.auth.signOut({scope: "local"});
  redirect("/admin");
}

async function calendarDate(slug: string | null, year: number) {
  if (!slug) return null;
  try {
    const data = await request({
      query: `query UploadDate($slug: String) {
        event(filter: {slug: {eq: $slug}}) { date note }
      }`,
      variables: {slug}, publishedOnly: true,
    });
    const date = data?.event?.date;
    return data?.event?.note !== "Date TBD" && date?.startsWith(`${year}-`) ? isoDate(date) : null;
  } catch {
    // A missing calendar date must not prevent historical imports.
    return null;
  }
}

export async function uploadRace(_state: ActionState, form: FormData): Promise<ActionState> {
  const client = await requireAdmin();
  const file = form.get("timing_file");
  const second = form.get("second_file");
  const eventId = Number(form.get("event_id"));
  const year = Number(form.get("race_year"));
  const timeColumn = String(form.get("time_column") ?? "").trim();
  if (!Number.isInteger(year) || year < 1900 || year > 9999 || !Number.isSafeInteger(eventId) || eventId <= 0) {
    return {error: "Choose an event and race year."};
  }
  if (!isTimingFile(file)) {
    return {error: "Choose a CSV file up to 500 KB."};
  }

  let parsed: ReturnType<typeof parseTimingCsv>;
  let sourceName = file.name;
  try {
    parsed = parseTimingCsv(await file.text(), year, timeColumn);
    if (second instanceof File && second.size) {
      if (!isTimingFile(second)) return {error: "Choose a second CSV file up to 500 KB."};
      const extra = parseTimingCsv(await second.text(), year, timeColumn);
      const firstEntries = new Set(parsed.entries.map(timingEntryKey));
      if (extra.entries.some(entry => firstEntries.has(timingEntryKey(entry)))) {
        return {error: "The two timing files contain duplicate results."};
      }
      const offset = parsed.entries[parsed.entries.length - 1].row_number;
      parsed.entries.push(...extra.entries.map(entry => ({...entry, row_number: entry.row_number + offset - 1})));
      parsed.skipped += extra.skipped;
      sourceName += ` + ${second.name}`;
      if (parsed.entries.length > 1000) return {error: "Upload up to 1,000 timed finishers per race."};
    }
  } catch (error) {
    return {error: error instanceof Error ? error.message : "The timing file could not be read."};
  }

  const events = await client.rpc("bumps_admin_events");
  const event = events.data?.find((item: {id: number}) => item.id === eventId);
  if (!event) return {error: "The selected event could not be loaded."};
  const raceDate = await calendarDate(event.slug, year);
  const {data, error} = await client.from("bumps_race_uploads")
    .insert({event_id: eventId, race_year: year, race_date: raceDate, source_name: sourceName.slice(0, 255), entries: parsed.entries})
    .select("id").single();
  if (error) return {error: "The draft could not be saved. Verify the event and try again."};
  redirect(`/admin/imports/${data.id}${parsed.skipped ? `?skipped=${parsed.skipped}` : ""}`);
}

function isTimingFile(value: FormDataEntryValue | null): value is File {
  return value instanceof File && value.size > 0 && value.size <= 512_000 && value.name.toLowerCase().endsWith(".csv");
}

async function getReviewedUpload(uploadId: string, form: FormData) {
  const client = await requireAdmin();
  if (!uploadIdPattern.test(uploadId)) return {error: "Upload not found."} as const;
  const {data: draft, error} = await client.from("bumps_race_uploads")
    .select("entries").eq("id", uploadId).single();
  if (error) return {error: "Upload not found."} as const;

  const selections: Record<string, string> = {};
  for (const entry of draft.entries as TimingEntry[]) {
    const selected = String(form.get(`rider-${entry.row_number}`) ?? "");
    if (!(selected === "new:M" || selected === "new:W" || selected === "new:NB" || /^-?[1-9]\d{0,9}$/.test(selected))) {
      return {error: `Choose a BUMPS rider or assign a division to a new rider on row ${entry.row_number}.`} as const;
    }
    selections[entry.row_number] = selected;
  }
  return {client, selections};
}

export async function previewRace(uploadId: string, _state: RacePreview, form: FormData): Promise<RacePreview> {
  const review = await getReviewedUpload(uploadId, form);
  if ("error" in review) return {error: review.error ?? "Upload not found."};
  const {data, error} = await review.client.rpc("bumps_preview_reviewed_upload", {
    upload_id: uploadId,
    selections: review.selections,
  });
  if (error || !data?.length) {
    return {error: error?.code === "P0001" ? error.message : "The points preview could not be calculated."};
  }
  return {error: "", scores: data, signature: JSON.stringify(review.selections)};
}

export async function publishRace(uploadId: string, _state: ActionState, form: FormData): Promise<ActionState> {
  const review = await getReviewedUpload(uploadId, form);
  if ("error" in review) return {error: review.error ?? "Upload not found."};
  if (form.get("preview_signature") !== JSON.stringify(review.selections)) {
    return {error: "Preview the points for the current rider selections before publishing."};
  }
  let divisions;
  try {
    divisions = JSON.parse(String(form.get("preview_divisions") ?? ""));
  } catch {
    return {error: "Preview the points before publishing."};
  }
  const {error} = await review.client.rpc("bumps_publish_reviewed_upload", {
    upload_id: uploadId,
    selections: review.selections,
    previewed_divisions: divisions,
  });
  if (error) return {error: error.code === "P0001" ? error.message : "The race could not be published. Your draft is still available."};
  revalidatePath("/admin");
  revalidatePath("/leaderboard", "layout");
  revalidatePath("/event/[slug]", "page");
  redirect(`/admin/imports/${uploadId}`);
}
