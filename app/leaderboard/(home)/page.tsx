import {latestYear, podiumPath, years} from "@/app/lib/bumps/const";
import {pageMetadata} from "@/app/lib/seo";
import {LeaderboardContent} from "./leaderboard";

type Props = {searchParams: Promise<{year?: string | string[]}>};

async function seasonFor({searchParams}: Props) {
  const {year} = await searchParams;
  const selected = Array.isArray(year) ? year[0] : year;
  return selected && years.includes(selected) ? selected : latestYear;
}

export async function generateMetadata(props: Props) {
  const season = await seasonFor(props);
  return pageMetadata(
    podiumPath(season),
    `${season} Leaderboard & Podiums | BUMPS Hillclimb Series`,
    `See the top riders overall and by age group in the ${season} Bike Up the Mountain Point Series, with links to full standings and rider results.`,
  );
}

export default async function LeadersPage(props: Props) {
  return <LeaderboardContent season={await seasonFor(props)} />;
}
