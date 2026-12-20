import {loadEditor} from "../../corrections";
import {FormError} from "../../forms";
import {AdminNav} from "../../nav";
import {RaceEditor} from "./race-editor";

export default async function RacePage({params, searchParams}: {
  params: Promise<{id: string}>; searchParams: Promise<{result?: string}>;
}) {
  const race = await loadEditor("races", (await params).id);
  const result = Number((await searchParams).result);
  return (
    <>
      <AdminNav active="races" />
      {race ? <RaceEditor key={race.id} race={race} initial={result} /> : <FormError error="Could not load race." />}
    </>
  );
}
