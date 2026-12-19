import {formatRaceTime} from "@/app/lib/bumps/utils";
import Link from "next/link";
import {ProfileCourseRecord} from "../lib/bumps/model";

export function ProfileCR({record}: {record: ProfileCourseRecord}) {
  return (
    <Link href={`/event/${record.event_slug}?year=${record.year}`}>
      <small>{record.year}</small>
      <strong>{record.event_name}</strong>
      <span>{formatRaceTime(record.race_time)}</span>
    </Link>
  );
}
