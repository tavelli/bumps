import {Editorial, RaceNav} from "@/app/components/Editorial";
import s from "./Leaderboard.module.css";

export default function LeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Editorial>
      <div className={s.board} id="top">
        <div className={s.nav}>
          <RaceNav />
        </div>
        {children}
      </div>
    </Editorial>
  );
}
