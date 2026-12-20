import {cache} from "react";
import {notFound} from "next/navigation";
import {createClient} from "@/app/lib/supbase/server";
import {pageMetadata} from "@/app/lib/seo";
import RiderProfile from "./RiderProfile";

type Props = {params: Promise<{riderId: string}>};

const riderName = cache(async (id: string): Promise<string> => {
  if (!/^-?[1-9]\d*$/.test(id) || Number(id) < -2147483648 || Number(id) > 2147483647) notFound();
  const supabase = await createClient();
  const {data, error} = await supabase
    .from("rider_race_history")
    .select("rider_name")
    .eq("rider_id", id)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return data.rider_name;
});

export async function generateMetadata({params}: Props) {
  const {riderId} = await params;
  const name = await riderName(riderId);
  return pageMetadata(
    `/leaderboard/profile/${riderId}`,
    `${name} – Race Results | BUMPS Hillclimb Series`,
    `Explore ${name}’s BUMPS cycling hill climb results, race times, points and season rankings.`,
  );
}

export default async function ProfilePage({params}: Props) {
  const name = await riderName((await params).riderId);
  return <RiderProfile initialName={name} />;
}
