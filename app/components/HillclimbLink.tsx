import Image from "next/image";
import Link from "next/link";
import {format, parseISO} from "date-fns";
import {HillclimbEvent} from "../lib/bumps/model";
import {formatClimbCategory} from "../lib/bumps/utils";
import s from "./Editorial.module.css";

export function HillclimbLink({event}: {event: HillclimbEvent}) {
  return (
    <Link className={s.row} href={`/event/${event.slug}`} prefetch={false}>
      <span className={s.label}>
        {event.note === "Date TBD" || !event.date
          ? "Date TBD"
          : format(parseISO(event.date), "MMM dd")}
      </span>
      <div>
        <strong>{event.title}</strong>
        <p>
          {event.location}
          {event.note && event.note !== "Date TBD" && ` · ${event.note}`}
        </p>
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
      <span className={s.label}>
        {event.elevationGain != null &&
          `${event.elevationGain.toLocaleString("en-US")} ft gain`}
      </span>
    </Link>
  );
}
