import Image from "next/image";
import Link from "next/link";
import {Anton, Inter} from "next/font/google";
import logo from "@/public/bumps-logo-letters.svg";
import facebook from "@/public/facebook.svg";
import instagram from "@/public/instagram.svg";
import substack from "@/public/substack.svg";
import s from "./Editorial.module.css";

const display = Anton({
  weight: "400",
  preload: true,
  subsets: ["latin"],
  variable: "--display",
});
const body = Inter({preload: true, subsets: ["latin"]});

export function Editorial({children}: {children: React.ReactNode}) {
  return (
    <div className={`${body.className} ${display.variable} ${s.page}`}>
      {children}
      <footer className={s.footer}>
        <nav aria-label="Series">
          <Link href="/#events">
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <rect x="1.5" y="3.5" width="17" height="15" rx="2" />
              <path d="M6 1.5v4m8-4v4M2 8h16" />
            </svg>
            Race calendar
          </Link>
          <Link href="/#info">Series rules</Link>
          <Link href="/#involved">Get involved</Link>
        </nav>
        <nav aria-label="Follow BUMPS">
          <a href="https://www.facebook.com/BikeUpTheMountainPointSeries">
            <Image src={facebook} width={18} height={18} alt="" />
            Facebook
          </a>
          <a href="https://www.instagram.com/bumpshillclimb/">
            <Image src={instagram} width={18} height={18} alt="" />
            Instagram
          </a>
          <a
            href="https://bumpshillclimb.substack.com/"
            aria-label="Newsletter on Substack"
          >
            <Image src={substack} width={16} height={18} alt="" />
            Newsletter
          </a>
        </nav>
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
      </div>
      <Link className={s.leaderboardLink} href="/leaderboard">
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v1q0 5 5 5M18 5h4v1q0 5-5 5M12 15v3q0 3-4 3h8q-4 0-4-3" />
        </svg>
        Leaderboard
      </Link>
    </nav>
  );
}
