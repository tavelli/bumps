"use client";
import {useEffect, useState} from "react";
import Image from "next/image";
import {RiderName} from "./RiderName";
import s from "./Editorial.module.css";

const champions = [
  {
    name: "Joshua McDougal",
    id: "363520",
    category: "Men’s",
    photo: "josh",
    credit: "Jeff Fowler Photography",
  },
  {
    name: "Kristen Kulchinsky",
    id: "280019",
    category: "Women’s",
    photo: "kulchinsky",
    credit: "Joe Viger Photography",
  },
];

export function Header({children}: {children: React.ReactNode}) {
  const [champ, setChamp] = useState(champions[0]);
  useEffect(
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Keep the initial photo identical during SSR and hydration, then randomize.
    () => setChamp(champions[Math.floor(Math.random() * champions.length)]),
    [],
  );
  return (
    <header id="top" className={s.hero}>
      <div className={s.photo}>
        <Image
          src={`/headers/${champ.photo}.webp`}
          alt={`${champ.name}, 2025 ${champ.category} Champion, racing uphill`}
          fill
          preload
          fetchPriority="high"
          sizes="(max-width: 760px) 100vw, 77vw"
          style={{
            objectPosition: champ.photo === "josh" ? "50% 28%" : "68% 42%",
          }}
        />
      </div>
      {children}
      <div className={s.copy}>
        <div className={s.label}>Hillclimb series</div>
        <h1>
          Bike up the
          <br />
          <span>mountain.</span>
        </h1>
        <p>
          Chase the podium or challenge yourself to reach the summit on some of
          the Northeast’s toughest climbs.
        </p>
        <a href="#events" className={s.cta}>
          Explore the races
        </a>
      </div>
      <div className={s.credit}>
        <RiderName name={champ.name} rider_id={champ.id} />
        <span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M2 8a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span className="sr-only">Photo by </span>
          {champ.credit}
        </span>
      </div>
    </header>
  );
}
