import Link from "next/link";
import s from "../../Leaderboard.module.css";
import {Placeholder, ProfileLoading} from "./ProfileLoading";

export default function Loading() {
  return (
    <>
      <header className={s.profile}>
        <div className="h-6">
          <Link href="/leaderboard">← Leaderboard</Link>
        </div>
        <h1 aria-hidden="true">
          <Placeholder width="min(5em, 75%)" />
        </h1>
        <p aria-hidden="true"><Placeholder width="18em" /></p>
      </header>
      <ProfileLoading />
    </>
  );
}
