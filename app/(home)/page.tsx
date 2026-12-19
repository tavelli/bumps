import {Editorial, RaceNav} from "../components/Editorial";
import styles from "../components/Editorial.module.css";
import {request} from "@/app/lib/datocms";
import {HillclimbLink} from "@/app/components/HillclimbLink";
import {Header} from "@/app/components/Header";

import {HillclimbEvent} from "../lib/bumps/model";
import {categories, latestYear} from "../lib/bumps/const";
import Link from "next/link";
import {ACTIVE_EVENTS_QUERY} from "../lib/bumps/utils";

interface HomepageQuery {
  allEvents: HillclimbEvent[];
}

const numberOfRaces = "four";

async function getHomeData(): Promise<HomepageQuery> {
  const data = await request({
    query: ACTIVE_EVENTS_QUERY,
    variables: {},
    includeDrafts: true,
    excludeInvalid: true,
  });
  return data;
}

export default async function Home() {
  const data = await getHomeData();

  const maleCategories = categories
    .filter((c) => c.includes("Men"))
    .map((c) => ({
      label: c.replace(" Men", ""),
      value: c,
    }));
  const femaleCategories = categories
    .filter((c) => c.includes("Women"))
    .map((c) => ({
      label: c.replace(" Women", ""),
      value: c,
    }));

  return (
    <Editorial>
      <Header>
        <RaceNav />
      </Header>
      <main>
        <section className={styles.calendar} id="events">
          <div className={styles.line}>
            <h2>Race calendar</h2>
            <span className={styles.label}>
              {latestYear} / {data.allEvents.length} races
            </span>
          </div>
          {data.allEvents
            .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
            .map((event) => (
              <HillclimbLink key={event.slug} event={event} />
            ))}
          <p>
            Each event is run by an independent organizer. Race formats and
            prizes vary.
          </p>
        </section>
        <section id="series" className={styles.series}>
          <h2>How it works</h2>
          <div>
            Enter any race and you’re in the series. Earn points on each climb.
            Your best {numberOfRaces} results determine your standing.
            <br />
            <a href="#info">Scoring and categories ↓</a>
          </div>
        </section>
        <section id="join" className={styles.join}>
          <h2>Stay on top</h2>
          <p>
            Get race updates, results and exclusive discounts from BUMPS
            sponsors.
          </p>
          <a
            className={styles.cta}
            href="https://bumpshillclimb.substack.com/welcome"
          >
            Subscribe ↗
          </a>
        </section>
        <div className={styles.details}>
          <section className="mt-16">
            <h2 id="involved">Get involved</h2>
            <p className="pt-2" style={{maxWidth: "800px"}}>
              BUMPS is a volunteer-run cycling hillclimb series built on
              community, passion, and climbing hard stuff—together. Want to be
              part of it? Whether you're a rider, sponsor, organizer, or just
              someone who loves a good hill, there's a way to help.
            </p>

            <div className="grid lg:grid-cols-3 mt-8 gap-8">
              <div>
                <h3>Volunteers</h3>
                <p className="pt-2">We're looking for people who can:</p>
                <ul className="list-disc list-inside mt-4">
                  <li>
                    Promote BUMPS at your local hillclimb (hand out flyers, talk
                    to riders)
                  </li>
                  <li>Help with photography and social posts</li>
                  <li>Offer creative or logistical help behind the scenes</li>
                </ul>
                <p className="pt-2">
                  <a href="mailto:info@bumpshillclimb.com">
                    Email us to get started!
                  </a>
                </p>
              </div>
              <div>
                <h3>Donors and Sponsors</h3>
                <p className="pt-2">
                  We're seeking support from people and brands who want to:
                </p>
                <ul className="list-disc list-inside mt-4">
                  <li>Contribute cash or prizes to support rider awards</li>
                  <li>Be part of our digital and on-site storytelling</li>
                  <li>
                    Reach passionate cyclists, triathletes, and outdoor
                    communities across the Northeast
                  </li>
                </ul>
                <p className="pt-2">
                  <a
                    href="https://www.figma.com/deck/ir0qbVevAwOxcVOfBdOMQX/BUMPS-for-Sponsors"
                    target="_blank"
                  >
                    View sponsor deck
                  </a>
                </p>

                <p className="pt-2">
                  <a href="mailto:info@bumpshillclimb.com">
                    Email us to connect!
                  </a>
                </p>
              </div>
              <div>
                <h3>Event Organizers</h3>
                <p className="mt-2">Run a hillclimb? We'd love to:</p>
                <ul className="list-disc list-inside mt-4">
                  <li>
                    Help bring new riders to your event through series-wide
                    promotion
                  </li>
                  <li>
                    Offer leaderboard tracking and recognition for your top
                    finishers
                  </li>
                  <li>Share resources to make your race even more impactful</li>
                </ul>
                <p className="pt-2">
                  <a
                    href="https://www.figma.com/deck/FGXwSJTEiGEQmdN2MSHOF6/BUMPS-for-Organizers"
                    target="_blank"
                  >
                    View organizer info
                  </a>
                </p>

                <p className="pt-2">
                  <a href="mailto:info@bumpshillclimb.com">Email us directly</a>
                </p>
              </div>
            </div>
          </section>
          <section className="mt-16">
            <h2 id="info">Series rules</h2>
            <div className="pt-4">
              The scoring system prioritizes fast times, similar to a time
              trial, over your finishing position.
            </div>
            <p className="pt-2">
              We use a unique formula that takes into account your finishing
              time, the fastest time, and the average time to determine the
              number of points you will receive for each event. The fastest
              rider earns 100 points, and the average finish time earns 50
              points. If a rider finishes with a time that is twice the average
              time or slower, they will receive one point.
            </p>

            <p className="pt-2 font-bold">
              Riders accumulate points in{" "}
              <strong>up to {numberOfRaces} races</strong>, and those entering
              more than {numberOfRaces} races are scored based on their best{" "}
              {numberOfRaces} results.
            </p>

            <div className="grid md:grid-cols-2 mt-8 gap-5">
              <div>
                <h3>Categories</h3>

                <div className="grid grid-cols-2 pl-4 pr-4">
                  <div>
                    <div className={`pt-2 `}>
                      <div className="font-bold uppercase">Male</div>
                    </div>
                    <ul className="list-disc">
                      {maleCategories.map((cat) => (
                        <li key={cat.value} className="p-1">
                          <Link
                            href={`/leaderboard/${latestYear}?category=${encodeURIComponent(cat.value)}`}
                            className="underline"
                            prefetch={false}
                          >
                            {cat.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className={`pt-2 `}>
                      <div className="font-bold uppercase">Female</div>
                    </div>
                    <ul className="list-disc">
                      {femaleCategories.map((cat) => (
                        <li key={cat.value} className="p-1 ">
                          <Link
                            href={`/leaderboard/${latestYear}?category=${encodeURIComponent(cat.value)}`}
                            className="underline"
                            prefetch={false}
                          >
                            {cat.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="pt-4">
                  * Age categories are determined by a rider&apos;s{" "}
                  <strong>age at the end of the year</strong>. Please note that
                  your age category for individual races may differ from that of
                  the BUMPS series.
                </p>
              </div>
              <div>
                <h3>Points System</h3>
                <p className="pt-2 pb-2">
                  To calculate your points, use this equation:
                </p>
                <p className="bold pt-2 pb-2">
                  Points = 100 - 50 * [(Your Time - Fastest Time) / (Average
                  Time - Fastest Time)]
                </p>
                <p className="italic pt-2 pb-2">
                  Example: In a race where the fastest time is 1:00 and the
                  average finish time is 1:30: Finishing in 1:15 earns 75
                  points, 1:30 earns 50 points, 1:45 earns 25 points, and finish
                  times of 2:00 or slower earn one point.
                </p>
                <p className=" pt-2 pb-2">
                  Each event will utilize its own timing system to determine
                  category winners and distribute event-specific awards. The
                  results of each race will subsequently be incorporated into
                  the BUMPS scoring system, with the best <b>{numberOfRaces}</b>{" "}
                  race scores counting towards each rider&apos;s total.
                  Participation in any of the series events automatically
                  qualifies racers for the BUMPS series.
                </p>
              </div>
            </div>
          </section>
          <section className="mt-16">
            <div className="mt-8">
              <div>
                <h3>Past champions</h3>
                <table className="mt-2">
                  <thead>
                    <tr>
                      <th>Year</th>
                      <th>Men's</th>
                      <th>Women's</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <a href="/leaderboard/2025">2025</a>
                      </td>
                      <td>Joshua McDougal</td>
                      <td>Kristen Kulchinsky</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2024">2024</a>
                      </td>
                      <td>Cameron Cogburn</td>
                      <td>Kristen Kulchinsky</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2023">2023</a>
                      </td>
                      <td>Alan Boguslawski</td>
                      <td>Kristen Kulchinsky</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2022">2022</a>
                      </td>
                      <td>Alan Boguslawski</td>
                      <td>Sonya Bodick</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2021">2021</a>
                      </td>
                      <td>Erik Levinsohn</td>
                      <td>Julie Smith</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2019">2019</a>
                      </td>
                      <td>Alan Boguslawski</td>
                      <td>Caroline Roush</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2018">2018</a>
                      </td>
                      <td>Erik Vandendries</td>
                      <td>Johanna Lawrence</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2015">2015</a>
                      </td>
                      <td>Chris Yura</td>
                      <td>Victoria Di savino</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2014">2014</a>
                      </td>
                      <td>Chris Yura</td>
                      <td>Marti Shea</td>
                    </tr>
                    <tr>
                      <td>
                        <a href="/leaderboard/2013">2013</a>
                      </td>
                      <td>Eric Follen</td>
                      <td>Silke Wunderwald</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      </main>
    </Editorial>
  );
}
