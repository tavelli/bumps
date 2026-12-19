import {Suspense} from "react";
import {notFound} from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import cover from "@/public/headers/cogburn.webp";
import {years} from "@/app/lib/bumps/const";
import Standings from "./Standings";
import s from "../Leaderboard.module.css";

type Props = {params: Promise<{year: string}>};
export async function generateMetadata({params}: Props) {
  return {title: `${(await params).year} - BUMPS Leaderboard`};
}
export default async function YearPage({params}: Props) {
  const {year} = await params;
  if (!years.includes(year)) notFound();
  return (
    <>
      <header className={s.hero}>
        <Image
          src={cover}
          alt=""
          preload
          fetchPriority="high"
          sizes="(max-width: 760px) 100vw, 60vw"
        />
        <Link href={`/leaderboard?year=${year}`}>← Season podiums</Link>
        <h1>
          <span>{year}</span> Standings
        </h1>
      </header>
      <main className={s.content}>
        <Suspense>
          <Standings year={year} />
        </Suspense>
      </main>
    </>
  );
}
