import {Suspense} from "react";
import {LeaderboardContent} from "./leaderboard";
import {Metadata} from "next";

export const metadata: Metadata = {
  title: "BUMPS Leaderboard",
  description: "Official standings for the Bike Up the Mountain Point Series.",
};

export default function LeadersPage() {
  return (
    <Suspense>
      <LeaderboardContent />
    </Suspense>
  );
}
