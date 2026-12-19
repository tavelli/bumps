import Image from "next/image";
import Link from "next/link";
import {Anton, Inter} from "next/font/google";
import logo from "@/public/bumps-logo-letters.svg";
import s from "./Editorial.module.css";

const display = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--display",
});
const body = Inter({subsets: ["latin"]});

export function Editorial({children}: {children: React.ReactNode}) {
  return (
    <div className={`${body.className} ${display.variable} ${s.page}`}>
      {children}
      <footer className={s.footer}>
        <Link href="/#events">Race calendar</Link>
        <Link href="/#info">Series rules</Link>
        <Link href="/#involved">Get involved</Link>
        <a href="https://www.facebook.com/BikeUpTheMountainPointSeries">
          Facebook ↗
        </a>
        <a href="https://www.instagram.com/bumpshillclimb/">Instagram ↗</a>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}
export function RaceNav() {
  return (
    <nav className={s.nav} aria-label="Main">
      <Link href="/">
        <Image src={logo} width={105} alt="BUMPS home" />
      </Link>
      <div>
        <Link href="/#events">Race calendar</Link>
        <Link href="/#series">How it works</Link>
        <Link href="/#join">Newsletter</Link>
      </div>
      <Link className={s.cta} href="/leaderboard">
        Leaderboard ↗
      </Link>
    </nav>
  );
}
