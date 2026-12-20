import {Editorial, RaceNav} from "../components/Editorial";
import styles from "../components/Editorial.module.css";
import {request} from "@/app/lib/datocms";
import {HillclimbLink} from "@/app/components/HillclimbLink";
import {Header} from "@/app/components/Header";
import {HillclimbEvent} from "../lib/bumps/model";
import {categories, latestYear} from "../lib/bumps/const";
import Link from "next/link";
import {ACTIVE_EVENTS_QUERY} from "../lib/bumps/utils";
import {pageMetadata} from "../lib/seo";
import {seasonResults} from "../lib/bumps/seasonResults";
import {easternDate, getRaceStatus, seasonDate} from "../lib/bumps/raceStatus";

export const revalidate = 300;

export const metadata = pageMetadata(
  "/",
  `BUMPS ${latestYear} | Bike Up the Mountain Point Series`,
  `Explore the ${latestYear} BUMPS cycling hill climb calendar, race results, series rules and rider standings across the northeastern United States.`,
);

interface HomepageQuery {
  allEvents: HillclimbEvent[];
}

const numberOfRaces = "four";

async function getHomeData(): Promise<HomepageQuery> {
  const data = await request({
    query: ACTIVE_EVENTS_QUERY,
    variables: {},
  });
  return data;
}

export default async function Home() {
  const [data, results] = await Promise.all([getHomeData(), seasonResults()]);
  const today = easternDate();
  const sortDate = (event: HillclimbEvent) =>
    seasonDate(event, latestYear) ?? "9999";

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
              <em>{latestYear}</em> {data.allEvents.length} races
            </span>
          </div>
          {data.allEvents
            .sort((a, b) =>
              sortDate(a).localeCompare(sortDate(b)) || a.title.localeCompare(b.title)
            )
            .map((event) => (
              <HillclimbLink
                key={event.slug}
                event={event}
                status={getRaceStatus(
                  event,
                  latestYear,
                  today,
                  results.has(event.slug),
                )}
              />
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
            <a href="#info">Scoring and categories</a>
          </div>
        </section>
        <section id="join" className={styles.join}>
          <h2>Race updates</h2>
          <p>Get race news, results and sponsor discounts by email.</p>
          <a
            className={styles.cta}
            href="https://bumpshillclimb.substack.com/welcome"
          >
            Subscribe
          </a>
        </section>
        <div className={styles.details}>
          <section id="involved">
            <h2>Get involved</h2>
            <p>
              Volunteers run BUMPS. Here’s how you can help at a race or
              throughout the season.
            </p>
            <div className={styles.involved}>
              <div>
                <h3>Volunteers</h3>
                <p>
                  Hand out flyers, talk to riders at your local hillclimb, or
                  help with photography, social posts and race logistics.
                </p>
                <a href="mailto:info@bumpshillclimb.com">
                  Email us to volunteer
                </a>
              </div>
              <div>
                <h3>Donors and sponsors</h3>
                <p>
                  Contribute cash or prizes for rider awards and introduce your
                  brand to cyclists across the Northeast.
                </p>
                <a
                  href="https://www.figma.com/deck/ir0qbVevAwOxcVOfBdOMQX/BUMPS-for-Sponsors"
                  target="_blank"
                >
                  View sponsor deck
                </a>
                <a href="mailto:info@bumpshillclimb.com">
                  Contact us about sponsorship
                </a>
              </div>
              <div>
                <h3>Event organizers</h3>
                <p>
                  Run a hillclimb? We can promote your race, track results on
                  the leaderboard and recognize your top finishers.
                </p>
                <a
                  href="https://www.figma.com/deck/FGXwSJTEiGEQmdN2MSHOF6/BUMPS-for-Organizers"
                  target="_blank"
                >
                  View organizer info
                </a>
                <a href="mailto:info@bumpshillclimb.com">
                  Email us about your race
                </a>
              </div>
            </div>
          </section>
          <section id="info">
            <h2>Series rules</h2>
            <p>
              Your finish time determines your points for each climb. The
              fastest rider earns 100 points and the average time earns 50. If
              your time is twice the average or slower, you earn one point. Your{" "}
              <strong>best {numberOfRaces} results</strong> count toward your
              season total.
            </p>
            <div className={styles.rules}>
              <div>
                <h3>Categories</h3>

                <div className={styles.categories}>
                  {[maleCategories, femaleCategories].map((group, index) => (
                    <div key={index}>
                      <h4 className={styles.label}>
                        {index ? "Women" : "Men"}
                      </h4>
                      <ul>
                        {group.map((cat) => (
                          <li key={cat.value}>
                            <Link
                              href={`/leaderboard/${latestYear}?category=${encodeURIComponent(cat.value)}`}
                              prefetch={false}
                            >
                              {cat.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <p>
                  BUMPS uses your age at the end of the year. Individual races
                  may use different age categories.
                </p>
              </div>
              <div>
                <h3>Points system</h3>
                <p>
                  Use the fastest and average finish times from your race to
                  calculate your score.
                </p>
                <p className={styles.formula}>
                  Points = 100 − 50 × [(your time − fastest time) / (average
                  time − fastest time)]
                </p>
                <p>
                  For example, if the fastest rider finishes in 1:00 and the
                  average time is 1:30, a time of 1:15 earns 75 points, 1:30
                  earns 50 points and 1:45 earns 25 points. Times of 2:00 or
                  slower earn one point.
                </p>
                <p>
                  Each organizer uses its own timing system to determine race
                  winners and awards. Race results automatically count toward
                  the BUMPS series.
                </p>
              </div>
            </div>
          </section>
          <section>
            <h2>Past champions</h2>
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
          </section>
        </div>
      </main>
    </Editorial>
  );
}
