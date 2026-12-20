import {Editorial, RaceNav} from "@/app/components/Editorial";
import {request} from "@/app/lib/datocms";
import {eventSlugs} from "@/app/lib/bumps/events";
import type {HillclimbEvent} from "@/app/lib/bumps/model";
import {pageMetadata, siteUrl} from "@/app/lib/seo";
import {cache} from "react";
import {notFound} from "next/navigation";
import EventClientPage from "./EventClientPage";
import {latestYear} from "@/app/lib/bumps/const";
import {easternDate, getRaceStatus, seasonDate} from "@/app/lib/bumps/raceStatus";
import {seasonResults} from "@/app/lib/bumps/seasonResults";

export const revalidate = 300;

const heroTeasers = new Map([
  [
    "high-point",
    "Climb to New Jersey’s highest point for sweeping views into New York and Pennsylvania.",
  ],
]);

const EVENT_QUERY = `query Events($slug: String) {
    event(filter: {slug: {eq: $slug}}) {
      date, location, state, title, blurb, registration, activeEvent,
      slug, registrationOpen, raceStatusOverride,
      note, category, gradient, distance, elevationGain,
      gradientProfile { url }, aiCoverPhotoAlt { url }
    }
}`;

interface Props {
  params: Promise<{slug: string}>;
}

export async function generateStaticParams() {
  return (await eventSlugs()).map((slug) => ({slug}));
}

const getEvent = cache(async (slug: string) => {
  const [data, results] = await Promise.all([
    request({query: EVENT_QUERY, variables: {slug}}),
    seasonResults(),
  ]);
  const event: HillclimbEvent | null = data.event;
  if (!event?.title) notFound();

  const date = seasonDate(event, latestYear);
  const hasResults = results.has(slug);
  const status = getRaceStatus(event, latestYear, easternDate(), hasResults);
  const name = /hill\s*climb/i.test(event.title)
    ? event.title
    : `${event.title} Hillclimb`;
  const title = date ? `${name} ${date.slice(0, 4)}` : name;
  const place = event.location || event.state;
  const gain = event.elevationGain
    ? `the ${event.elevationGain.toLocaleString("en-US")} ft climb, `
    : "";
  const description = `Explore ${gain}race results and course records for the ${title}${place ? ` in ${place}` : ""}.`;
  const path = `/event/${slug}`;

  const [city, region] = event.location?.split(", ") || [];
  const schema =
    date && event.location && status !== "Cancelled" && status !== "Postponed"
      ? {
          "@context": "https://schema.org",
          "@type": "SportsEvent",
          name: title,
          sport: "Cycling",
          description,
          url: siteUrl + path,
          startDate: date,
          image: event.aiCoverPhotoAlt?.url,
          location: {
            "@type": "Place",
            name: event.location,
            address: {
              "@type": "PostalAddress",
              addressLocality: city,
              addressRegion: region,
              addressCountry: "US",
            },
          },
          potentialAction:
            status === "Registration open"
              ? {"@type": "RegisterAction", target: event.registration}
              : undefined,
        }
      : null;

  return {
    event,
    status,
    hasResults,
    metadata: pageMetadata(
      path,
      `${title} | BUMPS Cycling Series`,
      description,
    ),
    schema,
  };
});

export async function generateMetadata({params}: Props) {
  return (await getEvent((await params).slug)).metadata;
}

export default async function EventPage({params}: Props) {
  const {slug} = await params;
  const {event, schema, status, hasResults} = await getEvent(slug);
  return (
    <Editorial>
      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(schema).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <EventClientPage
        key={slug}
        status={status}
        hasResults={hasResults}
        slug={slug}
        initialDatoData={{...event, heroTeaser: heroTeasers.get(slug)}}
      >
        <RaceNav />
      </EventClientPage>
    </Editorial>
  );
}
