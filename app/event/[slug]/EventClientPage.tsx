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
  children,
}: {
  slug: string;
  initialDatoData: HillclimbEvent;
  children: React.ReactNode;
}) {
  const [history, setHistory] = useState<HistoryData>();
  const [failed, setFailed] = useState(false);
  const [today, setToday] = useState("");
  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("sv-SE", {timeZone: "America/New_York"}),
    );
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
  const records = history?.records;
  const legends = history?.legends;
  const hasLegends = stats.some(([key]) => legends?.[key]?.length);
  return (
    <>
      <HillclimbPage
        event={initialDatoData}
        today={today}
        hasLegends={hasLegends}
      >
        {children}
      </HillclimbPage>
      <main>
        <section id="results" className={s.results}>
          <div>
            {history?.races.length ? (
              <Suspense fallback={<h2>Results</h2>}>
                <EventResults races={history.races} />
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
            {initialDatoData.results && (
              <a className="underline" href={initialDatoData.results}>
                Organizer results ↗
              </a>
            )}
          </div>
          {(records?.male || records?.female) && (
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
