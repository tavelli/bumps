import s from "../../Leaderboard.module.css";
import shared from "@/app/components/Editorial.module.css";

export function Placeholder({width}: {width: string}) {
  return (
    <span
      aria-hidden="true"
      className="inline-block max-w-full align-middle rounded-sm motion-safe:animate-pulse"
      style={{
        width,
        height: "0.75em",
        background: "color-mix(in srgb, currentColor 15%, transparent)",
      }}
    />
  );
}

function Stat({label, width}: {label: string; width: string}) {
  return (
    <div>
      <small>{label}</small>
      <strong><Placeholder width={width} /></strong>
    </div>
  );
}

export function ProfileLoading() {
  return (
    <main>
      <p className="sr-only" role="status">Loading rider profile…</p>
      <div aria-hidden="true">
        <div className={s.lifetime}>
          <Stat label="Seasons" width="0.8em" />
          <Stat label="Races" width="1em" />
          <Stat label="Climbs" width="1.4em" />
          <Stat label="Elevation gain" width="3.6em" />
        </div>
        <section className={s.content}>
          <div className={`${s.controls} ${s.profileControls}`}>
            <h2>Race results</h2>
            <div className="flex items-center gap-2">
              <span className="hidden md:inline"><small>Season</small></span>
              <div className="h-11 w-20 rounded-sm bg-black/10 motion-safe:animate-pulse" />
            </div>
          </div>
          <div className={s.totals}>
            <Stat label="Season points" width="1.8em" />
            <Stat label="Overall" width="1.2em" />
            <Stat label="Age group" width="1em" />
          </div>
          <div className={`${shared.table} ${s.history}`}>
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Time</th>
                  <th className="hidden md:table-cell">Overall</th>
                  <th className="hidden md:table-cell">Age group</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {["8em", "6em", "9em", "7em"].map((width) => (
                  <tr key={width}>
                    <td>
                      <Placeholder width={width} />
                      <div className={`md:hidden ${s.placements}`}>
                        <Placeholder width="7em" />
                        <br />
                        <Placeholder width="9em" />
                      </div>
                    </td>
                    <td><Placeholder width="4em" /></td>
                    <td className="hidden md:table-cell"><Placeholder width="4em" /></td>
                    <td className="hidden md:table-cell"><Placeholder width="3em" /></td>
                    <td><Placeholder width="2em" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
