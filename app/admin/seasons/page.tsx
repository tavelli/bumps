import {AdminNav} from "../nav";
import {requireAdmin} from "../session";
import {FormError, SignOutButton} from "../forms";
import {SeasonSettings} from "./settings";

export default async function SeasonsPage() {
  const client = await requireAdmin();
  const [seasons, events, races] = await Promise.all([
    client.from("bumps_seasons").select("*").order("year", {ascending: false}),
    client.rpc("bumps_admin_events"),
    client.rpc("bumps_admin_races"),
  ]);
  return (
    <>
      <header className="mb-6 flex justify-between">
        <h1 className="text-3xl font-bold">Seasons</h1>
        <SignOutButton />
      </header>
      <AdminNav active="seasons" />
      {seasons.error || events.error || races.error ? (
        <FormError error="Could not load season settings." />
      ) : (
        <SeasonSettings seasons={seasons.data} events={events.data} races={races.data} />
      )}
    </>
  );
}
