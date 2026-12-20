import Image from "next/image";
import Link from "next/link";
import {format, parseISO} from "date-fns";
import {HillclimbEvent} from "../lib/bumps/model";
import {formatClimbCategory} from "../lib/bumps/utils";
import s from "./Editorial.module.css";
import {latestYear} from "../lib/bumps/const";
import {seasonDate, type RaceStatus} from "../lib/bumps/raceStatus";
import {RaceStatusLabel} from "./RaceStatusLabel";

export function HillclimbLink({event, status}: {
  event: HillclimbEvent;
  status: RaceStatus | null;
}) {
  const date = seasonDate(event, latestYear);
  return (
    <Link className={s.row} href={`/event/${event.slug}`} prefetch={false}>
      <span className={s.label}>
        {date ? format(parseISO(date), "MMM dd") : "TBD"}
      </span>
      <div>
        <strong>{event.title}</strong>
        <p>
          {event.location}
          {event.note && event.note !== "Date TBD" && ` · ${event.note}`}
        </p>
        <RaceStatusLabel status={status} />
      </div>
      <div className={s.climbProfile}>
        {event.category && <small>{formatClimbCategory(event.category)}</small>}
        {event.gradientProfile?.url && (
          <Image
            src={event.gradientProfile.url}
            alt=""
            width={136}
            height={56}
          />
        )}
      </div>
      <div className={`${s.label} ${s.courseStats}`}>
        {event.distance != null && <span>{event.distance} mi</span>}
        {event.gradient != null && <span>{event.gradient}% avg</span>}
      </div>
    </Link>
  );
}
