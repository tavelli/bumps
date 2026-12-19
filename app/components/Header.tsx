"use client";
import {useEffect, useState} from "react";
import Image from "next/image";
import {RiderName} from "./RiderName";
import {latestYear} from "../lib/bumps/const";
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
    () => setChamp(champions[Math.floor(Math.random() * champions.length)]),
    [],
  );
  return (
    <header id="top" className={s.hero}>
      <div className={s.photo}>
        <Image
          src={`/headers/${champ.photo}.webp`}
          alt=""
          fill
          priority
          sizes="100vw"
          style={{
            objectPosition: champ.photo === "josh" ? "50% 28%" : "68% 42%",
          }}
        />
      </div>
      {children}
      <div className={s.copy}>
        <div className={s.label}>
          {latestYear} / Bike Up the Mountain Point Series
        </div>
        <h1>
          Race the
          <br />
          <span>mountain.</span>
        </h1>
        <p>
          A season of cycling hill climbs across the Northeast. Your best four
          finishes count.
        </p>
        <a href="#events" className={s.cta}>
          Explore the races <span>↓</span>
        </a>
      </div>
      <div className={s.credit}>
        <RiderName name={champ.name} rider_id={champ.id} /> / 2025{" "}
        {champ.category} Champion
        <br />
        <small>Photo by {champ.credit}</small>
      </div>
    </header>
  );
}
