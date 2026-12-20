import type {HillclimbEvent} from "./model";

export type RaceStatus =
  | "Date TBD"
  | "Scheduled"
  | "Registration open"
  | "Completed"
  | "Results available"
  | "Cancelled"
  | "Postponed"
  | "Sold out"
  | "Registration closed";

export function easternDate(now = new Date()) {
  return now.toLocaleDateString("sv-SE", {timeZone: "America/New_York"});
}

export function seasonDate(event: HillclimbEvent, season: string) {
  if (!event.activeEvent || event.note === "Date TBD") return null;
  return event.date?.startsWith(season + "-") ? event.date : null;
}

export function getRaceStatus(
  event: HillclimbEvent,
  season: string,
  today: string,
  hasResults: boolean,
): RaceStatus | null {
  if (!event.activeEvent) return null;
  const override = event.raceStatusOverride
    ?.trim()
    .toLowerCase()
    .replace(/[_-]/g, " ");
  if (override === "cancelled") return "Cancelled";
  if (override === "postponed") return "Postponed";
  if (hasResults) return "Results available";
  const date = seasonDate(event, season);
  if (!date) return "Date TBD";
  if (date < today) return "Completed";
  if (override === "sold out") return "Sold out";
  if (override === "registration closed") return "Registration closed";
  if (
    !override &&
    event.registrationOpen &&
    event.registration &&
    /^https?:\/\//i.test(event.registration) &&
    URL.canParse(event.registration)
  ) {
    return "Registration open";
  }
  return "Scheduled";
}
