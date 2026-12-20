"use server";

import {revalidatePath} from "next/cache";
import {notFound, redirect} from "next/navigation";
import {isoDate, parseTime} from "@/app/lib/bumps/race-import";
import {requireAdmin} from "./session";
import type {RiderOption, Rider, RaceDetail} from "./editor";

export async function findRiders(term: string, season?: number): Promise<RiderOption[] | null> {
  const client = await requireAdmin();
  const {data, error} = await client.rpc(season ? "bumps_find_season_riders" : "bumps_find_riders", {season, term: term.trim().slice(0, 200)});
  return error ? null : data;
}

export async function loadEditor<K extends "riders" | "races">(kind: K, id: string):
  Promise<(K extends "riders" ? Rider : RaceDetail) | null> {
  const client = await requireAdmin();
  if (!/^-?\d+$/.test(id) || Math.abs(Number(id)) > 2147483647) notFound();
  const {data, error} = await client.rpc("bumps_editor", {kind, target: Number(id)});
  if (error) return null;
  if (!data) notFound();
  return data;
}

function finish(error: {code: string; message: string} | null) {
  if (error) return error.code === "P0001" ? error.message : "Could not save changes. Check the values and retry.";
  revalidatePath("/", "layout");
  return "";
}

export async function saveRider(target: number, revision: string, form: FormData) {
  const client = await requireAdmin();
  const dob = String(form.get("dob") || "");
  if (dob && !isoDate(dob)) return "Check the date of birth.";
  const {error} = await client.rpc("bumps_edit_rider", {
    target, revision, rider_name: String(form.get("name") || "").trim(),
    division: form.get("division"), dob: dob || null, yob: dob ? null : Number(form.get("year")) || null,
  });
  return finish(error);
}

export async function mergeRiders(keep: Pick<Rider, "id" | "revision">, duplicate: Pick<Rider, "id" | "revision">) {
  const client = await requireAdmin();
  const {error} = await client.rpc("bumps_merge_riders", {
    keep_id: keep.id, keep_revision: keep.revision, duplicate_id: duplicate.id, duplicate_revision: duplicate.revision,
  });
  return finish(error);
}

export async function saveResult(target: number, revision: string, operation: "add" | "update" | "remove",
  resultId: number | null, rider: number | null, time: string) {
  const client = await requireAdmin();
  const milliseconds = operation === "remove" ? null : parseTime(time.trim());
  if (milliseconds === 0) return "Enter a positive time as M:SS or H:MM:SS, with up to three decimal places.";
  const {error} = await client.rpc("bumps_edit_result", {
    target, revision, operation, result_id: resultId, rider, time_ms: milliseconds,
  });
  return finish(error);
}

export async function saveSeason(year: number, revision: number | null, form: FormData) {
  const client = await requireAdmin();
  const {error} = await client.rpc("bumps_save_season", {
    season: year, expected: revision, race_limit: Number(form.get("best")), allow_nb: form.has("nb"),
    events: form.has("all") ? null : form.getAll("event").map(Number),
  });
  return finish(error);
}

export async function changeDivision(target: number, revision: string, season: number, chosen: string) {
  const client = await requireAdmin();
  const {error} = await client.rpc("bumps_set_division", {target, revision, season, chosen});
  return finish(error);
}

export async function createRider(form: FormData) {
  const client = await requireAdmin();
  const {error, data} = await client.rpc("bumps_create_rider", {
    rider_name: String(form.get("name") ?? "").trim(), division: form.get("division"),
    dob: form.get("dob") || null, yob: Number(form.get("year")) || null,
  });
  const issue = finish(error);
  if (issue) return issue;
  redirect(`/admin/riders/${data}`);
}
