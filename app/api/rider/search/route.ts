import type {RiderSearchResponse} from "@/app/lib/bumps/model";
import {years} from "@/app/lib/bumps/const";
import {createClient} from "@/app/lib/supbase/server";
import {NextRequest, NextResponse} from "next/server";

const limit = 12;

export async function GET(request: NextRequest) {
  const term =
    request.nextUrl.searchParams.get("q")?.trim().replace(/\s+/g, " ") ?? "";
  if (term.length < 2 || term.length > 80 || /[*\u0000]/.test(term)) {
    return NextResponse.json({error: "invalid_query"}, {status: 400});
  }

  try {
    const supabase = await createClient();
    const literal = term.replace(/[\\%_]/g, "\\$&");
    // One row per rider per season. Keep each rider's years together and
    // fetch enough rows to detect another match even for long-time riders.
    const {data, error} = await supabase
      .from("categorized_results")
      .select("rider_id,rider_name,year")
      .in("year", years)
      .ilike("rider_name", `%${literal}%`)
      .order("rider_name")
      .order("rider_id")
      .order("year", {ascending: false})
      .limit(limit * years.length + 1);
    if (error) throw error;

    const results: RiderSearchResponse["results"] = [];
    for (const {rider_id, rider_name, year} of data) {
      const last = results[results.length - 1];
      if (last?.id === rider_id) {
        last.years.push(String(year));
      } else if (results.length === limit) {
        return NextResponse.json({results, hasMore: true});
      } else {
        results.push({id: rider_id, name: rider_name, years: [String(year)]});
      }
    }
    return NextResponse.json({results, hasMore: false});
  } catch (error) {
    console.error("Rider search failed", error);
    return NextResponse.json({error: "search_failed"}, {status: 500});
  }
}
