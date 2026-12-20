"use client";
import {Suspense, useEffect, useState} from "react";
import {HillclimbPage} from "@/app/components/HillclimbPage";
import {EventCourseRecords} from "@/app/components/CourseRecords";
import {LegendCard} from "@/app/components/LegendCard";
import {
  HillclimbEvent,
  CourseRecords,
  RaceData,
  EventLegend,
} from "@/app/lib/bumps/model";
import EventResults from "./EventResults";
import s from "@/app/components/Editorial.module.css";
import type {RaceStatus} from "@/app/lib/bumps/raceStatus";
import {latestYear} from "@/app/lib/bumps/const";

interface HistoryData {
  races: RaceData[];
  records?: CourseRecords;
  legends?: Record<string, EventLegend[] | null>;
}
const stats = [
  ["appearances", "Most appearances", "appearance_count"],
  ["points", "Most points", "total_event_points"],
  ["wins", "Most wins", "overall_wins"],
  ["oldest", "Oldest competitor", "max_age_attained"],
] as const;

export default function EventClientPage({
  slug,
  initialDatoData,
  status,
  hasResults,
  children,
}: {
  slug: string;
  initialDatoData: HillclimbEvent;
  status: RaceStatus | null;
  hasResults: boolean;
  children: React.ReactNode;
}) {
  const [history, setHistory] = useState<HistoryData>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/event/${slug}`, {signal: controller.signal})
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then(setHistory)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [slug]);
  const races = history?.races.filter(
    (race) => hasResults || String(race.race_year) !== latestYear,
  );
  const records = history?.records;
  const legends = history?.legends;
  const hasLegends = stats.some(([key]) => legends?.[key]?.length);
  return (
    <>
      <HillclimbPage
        event={initialDatoData}
        status={status}
        hasHistory={Boolean(races?.length)}
        hasLegends={hasLegends}
      >
        {children}
      </HillclimbPage>
      <main>
        <section id="results" className={s.results}>
          <div>
            {races?.length ? (
              <Suspense fallback={<h2>Results</h2>}>
                <EventResults races={races} />
              </Suspense>
            ) : (
              <>
                <h2>Results</h2>
                <p className="mt-6" role="status">
                  {failed
                    ? "Unable to load results. Please refresh the page."
                    : history
                      ? "No results posted yet."
                      : "Loading results…"}
                </p>
              </>
            )}
          </div>
          {(records?.male || records?.female || records?.nonbinary) && (
            <EventCourseRecords records={records} />
          )}
        </section>
        {hasLegends && (
          <section id="legends" className={s.legends}>
            <h2>Hill legends</h2>
            <div>
              {stats.map(([key, title, field]) => (
                <LegendCard
                  key={key}
                  title={title}
                  field={field}
                  riders={legends?.[key] || []}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
