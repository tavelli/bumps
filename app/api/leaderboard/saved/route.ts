import {publicYears} from "@/app/lib/bumps/seasons";
import {createClient} from "@/app/lib/supbase/server";
import {NextRequest, NextResponse} from "next/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const year = params.get("year") ?? "";
  const ids = (params.get("ids") ?? "").split(",");
  if (
    !(await publicYears()).includes(year) ||
    ids.length > 50 ||
    ids.some((id) => !/^-?[1-9]\d{0,9}$/.test(id) || Number(id) < -2147483648 || Number(id) > 2147483647)
  ) {
    return NextResponse.json({error: "invalid_request"}, {status: 400});
  }

  try {
    const db = await createClient();
    const {data, error} = await db
      .from("categorized_results")
      .select(
        "rider_id,rider_name,category_label,category_standing_rank,season_points",
      )
      .eq("year", year)
      .in("rider_id", ids.map(Number));
    if (error) throw error;
    return NextResponse.json({results: data});
  } catch (error) {
    console.error("Saved rider standings failed", error);
    return NextResponse.json({error: "standings_failed"}, {status: 500});
  }
}
