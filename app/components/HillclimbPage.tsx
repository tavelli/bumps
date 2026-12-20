import Image from "next/image";
import Link from "next/link";
import {format, parseISO} from "date-fns";
import Markdown from "marked-react";
import {HillclimbEvent} from "../lib/bumps/model";
import {formatClimbCategory} from "../lib/bumps/utils";
import s from "./Editorial.module.css";
import {latestYear} from "../lib/bumps/const";
import {seasonDate, type RaceStatus} from "../lib/bumps/raceStatus";
import {RaceStatusLabel} from "./RaceStatusLabel";

export function HillclimbPage({
  event,
  children,
  status,
  hasHistory,
  hasLegends,
}: {
  event: HillclimbEvent;
  children: React.ReactNode;
  status: RaceStatus | null;
  hasHistory: boolean;
  hasLegends: boolean;
}) {
  const {activeEvent, note, location, registration, title} = event;
  const date = seasonDate(event, latestYear);
  const [first, ...rest] = title.split(" ");
  return (
    <>
      <header className={s.event} id="top">
        {event.aiCoverPhotoAlt?.url && (
          <Image
            src={event.aiCoverPhotoAlt.url}
            fill
            preload
            fetchPriority="high"
            sizes="100vw"
            alt=""
          />
        )}
        {children}
        <Link href="/#events" className={s.back}>
          ← All races
        </Link>
        <h1>
          {rest.length > 0 && (
            <>
              {first}
              <br />
            </>
          )}
          <span>{rest.length ? rest.join(" ") : first}</span>
        </h1>
        <div className={s.meta}>
          {activeEvent && (
            <>
              {date ? format(parseISO(date), "PP") : "Date TBD"}{" "}
              <b>/</b>{" "}
            </>
          )}
          {location || event.state}
          {status !== "Date TBD" && <RaceStatusLabel status={status} />}
        </div>
        {activeEvent && event.heroTeaser && (
          <p className={s.eventTeaser}>{event.heroTeaser}</p>
        )}
        {activeEvent && note && note !== "Date TBD" && <p className="mb-4">{note}</p>}
        <div className={s.actions}>
          {status === "Registration open" && registration && (
            <a className={s.cta} href={registration}>
              Register
            </a>
          )}
          {status === "Completed" && <span>Results pending</span>}
          {status === "Results available" ? (
            <Link className={s.cta} href={`?year=${latestYear}#results`}>
              View results
            </Link>
          ) : hasHistory ? (
            <a className={activeEvent ? undefined : s.cta} href="#results">
              {activeEvent ? "Past results" : "Race results"}
            </a>
          ) : null}
          {hasLegends && <a href="#legends">Hill legends</a>}
        </div>
      </header>
      {event.distance != null && (
        <section className={s.stats} aria-label="Course">
          <div>
            <small>Distance</small>
            <strong>
              {event.distance} <i>mi</i>
            </strong>
          </div>
          <div>
            <small>Elevation gain</small>
            <strong>
              {event.elevationGain?.toLocaleString("en-US")} <i>ft</i>
            </strong>
          </div>
          <div>
            <small>Avg. grade</small>
            <strong>
              {event.gradient}
              <i>%</i>
            </strong>
          </div>
          {event.gradientProfile?.url ? (
            <figure>
              {event.category && (
                <figcaption>
                  <small>{formatClimbCategory(event.category)}</small>
                </figcaption>
              )}
              <Image
                src={event.gradientProfile.url}
                width={272}
                height={112}
                alt={title + " gradient profile"}
              />
            </figure>
          ) : event.category ? (
            <div>
              <small>Climb category</small>
              <strong>{event.category}</strong>
            </div>
          ) : null}
        </section>
      )}
      {activeEvent && event.blurb && (
        <div className={s.blurb}>
          <Markdown openLinksInNewTab>{event.blurb}</Markdown>
        </div>
      )}
    </>
  );
}
