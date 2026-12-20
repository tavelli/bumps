import type {MatchRider} from "@/app/lib/bumps/race-import";

export type RiderOption = Pick<MatchRider, "id" | "name" | "gender" | "birth_year">;
export type Result = {
  id: number;
  rider_id: number;
  name: string;
  gender: string | null;
  race_id: number;
  event: string;
  date: string | null;
  year: number;
  time_ms: number | null;
  points: number | null;
};
type Snapshot = {revision: string; results: Result[]};
export type Rider = MatchRider & Snapshot & {seasons: {year:number; division:string}[]};
export type Race = {id: number; name: string; year: number; race_date: string | null};
export type RaceDetail = Race & Snapshot;
export const panel = "rounded-xl border border-white/15 bg-white/5 p-5";
export const link = "font-semibold text-[#ffd333] hover:underline";
export const secondary = "rounded border border-white/30 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-50";

export function riderLabel(rider: RiderOption) {
  return [rider.name, rider.gender, rider.birth_year, `#${rider.id}`].filter(Boolean).join(" · ");
}
