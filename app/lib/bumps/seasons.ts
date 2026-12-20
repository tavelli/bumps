import {cache} from "react";
import {createClient} from "@supabase/supabase-js";
import {years} from "./const";

function publicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

const populatedSeasons = cache(async (): Promise<{year: number; best: number}[]> => {
  const {data} = await publicClient().rpc("bumps_public_seasons");
  return data ?? [];
});

// Keep the announced calendar available before the first results arrive.
export const publicYears = cache(async () => {
  const populated = await populatedSeasons();
  return Array.from(new Set([...years, ...populated.map(s => String(s.year))])).sort().reverse();
});

export async function seasonInfo(year: string) {
  const [seasons, extra] = await Promise.all([
    populatedSeasons(),
    publicClient().rpc("bumps_nb_categories", {season: Number(year), race: null}),
  ]);
  return {
    best: seasons.find(s => s.year === Number(year))?.best,
    nonbinary: (extra.data ?? []) as string[],
  };
}
