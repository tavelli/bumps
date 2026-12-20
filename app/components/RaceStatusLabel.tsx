import type {RaceStatus} from "../lib/bumps/raceStatus";
import s from "./Editorial.module.css";

export function RaceStatusLabel({status}: {status: RaceStatus | null}) {
  if (!status) return null;
  return (
    <small className={s.raceStatus} data-state={status}>
      {status}
    </small>
  );
}
