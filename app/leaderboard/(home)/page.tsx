import {latestYear, years} from "@/app/lib/bumps/const";
import {LeaderboardContent} from "./leaderboard";
import {Metadata} from "next";

export const metadata: Metadata = {
  title: "BUMPS Leaderboard",
  description: "Official standings for the Bike Up the Mountain Point Series.",
};

export default async function LeadersPage({
  searchParams,
}: {
  searchParams: Promise<{year?: string | string[]}>;
}) {
  const {year} = await searchParams;
  const selected = Array.isArray(year) ? year[0] : year;
  const season = selected && years.includes(selected) ? selected : latestYear;
  return <LeaderboardContent season={season} />;
}
