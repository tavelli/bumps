import Image from "next/image";
import Link from "next/link";
import {format, parseISO} from "date-fns";
import Markdown from "marked-react";
import {HillclimbEvent} from "../lib/bumps/model";
import {formatClimbCategory} from "../lib/bumps/utils";
import s from "./Editorial.module.css";

export function HillclimbPage({
  event,
  children,
  today,
  hasLegends,
}: {
  event: HillclimbEvent;
  children: React.ReactNode;
  today: string;
  hasLegends: boolean;
}) {
  const {activeEvent, date, note, location, registration, title} = event;
  const pending = !date || note === "Date TBD";
  const register =
    activeEvent && registration && !note && !pending && today && date >= today;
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
              {pending ? "Date TBD" : format(parseISO(date), "PP")}{" "}
              <b>/</b>{" "}
            </>
          )}
          {location || event.state}
        </div>
        {activeEvent && event.heroTeaser && (
          <p className={s.eventTeaser}>{event.heroTeaser}</p>
        )}
        {activeEvent && note && !pending && <p className="mb-4">{note}</p>}
        <div className={s.actions}>
          {register && (
            <a className={s.cta} href={registration}>
              Register
            </a>
          )}
          <a className={register ? undefined : s.cta} href="#results">
            Race results
          </a>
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
