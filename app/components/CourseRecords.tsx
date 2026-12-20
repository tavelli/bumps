import {formatRaceTime} from "@/app/lib/bumps/utils";
import {CourseRecords} from "../lib/bumps/model";
import {RiderName} from "./RiderName";
import s from "./Editorial.module.css";

export function EventCourseRecords({records}: {records: CourseRecords}) {
  return (
    <aside className={s.records} id="records">
      <h2>Course records</h2>
      {(["male", "female", "nonbinary"] as const).map((key) => {
        const record = records[key];
        return (
          record && (
            <article key={key}>
              <small>
                {{male: "Men", female: "Women", nonbinary: "Nonbinary"}[key]} / {record.year}
              </small>
              <strong>{formatRaceTime(record.race_time)}</strong>
              <RiderName name={record.rider_name} rider_id={record.rider_id} />
            </article>
          )
        );
      })}
    </aside>
  );
}
