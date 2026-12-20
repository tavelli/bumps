import {createClient} from "@supabase/supabase-js";
import {latestYear} from "./const";

export async function seasonResults() {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  // Each populated race has a first-place row per gender, even with ties.
  // Race records alone can exist before any rider results are posted.
  const {data, error} = await client
    .from("rider_race_history")
    .select("event_slug")
    .eq("year", latestYear)
    .eq("overall_rank", 1);
  // Keep the last successful page during a failed background revalidation.
  if (error) throw new Error("Could not check season results: " + error.message);
  return new Set(data.map(({event_slug}) => event_slug));
}
