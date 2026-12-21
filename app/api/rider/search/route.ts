import type {RiderSearchResponse} from "@/app/lib/bumps/model";
import {years} from "@/app/lib/bumps/const";
import {createClient as createSupabaseClient} from "@supabase/supabase-js";
import {createPublicClient} from "@/app/lib/supbase/public";
import {NextRequest, NextResponse} from "next/server";

const limit = 12;

function latestByRider<T extends {id: number}>(rows: T[]) {
  // Standings arrive newest first, matching the default rider profile season.
  const latest = new Map<number, T>();
  for (const row of rows) {
    if (!latest.has(row.id)) latest.set(row.id, row);
  }
  return latest;
}

async function findRiders(pattern: string) {
  // The public client cannot read riders. Keep the importer's server key
  // separate from user sessions and expose only public profile fields.
  const key = process.env.SUPBASE_SECRETY_KEY;
  if (key) {
    const db = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
      auth: {persistSession: false, autoRefreshToken: false},
    });
    const {data, error} = await db
      .from("riders")
      .select("id,name")
      .ilike("name", pattern)
      .order("name")
      .order("id")
      .limit(limit + 1);
    if (error) throw error;
    if (!data.length) return [];

    const {data: standings, error: standingsError} = await db
      .from("categorized_results")
      .select("id:rider_id,category_label")
      .in(
        "rider_id",
        data.map(({id}) => id),
      )
      .order("year", {ascending: false});
    if (standingsError)
      console.error("Rider divisions unavailable", standingsError);
    const latest = latestByRider(standings ?? []);
    return data.map(({id, name}) => ({
      id,
      name,
      category_label: latest.get(id)?.category_label ?? null,
    }));
  }

  // Keep deployments without the importer key working via public standings.
  const db = createPublicClient();
  const {data, error} = await db
    .from("categorized_results")
    .select("id:rider_id,name:rider_name,category_label")
    .in("year", years)
    .ilike("rider_name", pattern)
    .order("rider_name")
    .order("rider_id")
    .order("year", {ascending: false})
    .limit(limit * years.length + 1);
  if (error) throw error;
  return Array.from(latestByRider(data).values());
}

export async function GET(request: NextRequest) {
  const term =
    request.nextUrl.searchParams.get("q")?.trim().replace(/\s+/g, " ") ?? "";
  if (term.length < 2 || term.length > 80 || /[*\u0000]/.test(term)) {
    return NextResponse.json({error: "invalid_query"}, {status: 400});
  }

  try {
    const literal = term.replace(/[\\%_]/g, "\\$&");
    const data = await findRiders(`%${literal}%`);
    return NextResponse.json<RiderSearchResponse>({
      results: data.slice(0, limit),
      hasMore: data.length > limit,
    });
  } catch (error) {
    console.error("Rider search failed", error);
    return NextResponse.json({error: "search_failed"}, {status: 500});
  }
}
