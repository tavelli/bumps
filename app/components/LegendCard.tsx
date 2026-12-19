import {EventLegend} from "../lib/bumps/model";
import {getOnlyTopLegends} from "../lib/bumps/utils";
import {RiderName} from "./RiderName";

type Props = {
  title: string;
  riders: EventLegend[];
  field: Parameters<typeof getOnlyTopLegends>[1];
};
export function LegendCard({title, riders, field}: Props) {
  const leaders = getOnlyTopLegends(riders, field);
  if (!leaders.length) return null;
  return (
    <div>
      <small>{title}</small>
      <strong>{leaders[0][field]}</strong>
      {leaders.map((r, i) => (
        <span key={r.rider_id}>
          {i > 0 ? ", " : ""}
          <RiderName rider_id={r.rider_id} name={r.rider_name} />
        </span>
      ))}
    </div>
  );
}
