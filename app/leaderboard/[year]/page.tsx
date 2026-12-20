import {Suspense} from "react";
import {notFound} from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import cover from "@/public/headers/cogburn.webp";
import {pageMetadata} from "@/app/lib/seo";
import {publicYears, seasonInfo} from "@/app/lib/bumps/seasons";
import {podiumPath} from "@/app/lib/bumps/const";
import Standings from "./Standings";
import s from "../Leaderboard.module.css";

type Props = {params: Promise<{year: string}>};
export async function generateMetadata({params}: Props) {
  const {year} = await params;
  const years = await publicYears();
  if (!years.includes(year)) notFound();
  return pageMetadata(
    `/leaderboard/${year}`,
    `${year} Full Standings | BUMPS Hillclimb Series`,
    `Find rider rankings, race counts and season points by age group and overall in the ${year} BUMPS cycling hill climb standings.`,
  );
}
export default async function YearPage({params}: Props) {
  const {year} = await params;
  const years = await publicYears();
  if (!years.includes(year)) notFound();
  const {nonbinary} = await seasonInfo(year);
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
        <Link href={podiumPath(year)}>← Season podiums</Link>
        <h1>
          <span>{year}</span> Standings
        </h1>
      </header>
      <main className={s.content}>
        <Suspense>
          <Standings year={year} years={years} nonbinary={nonbinary} />
        </Suspense>
      </main>
    </>
  );
}
