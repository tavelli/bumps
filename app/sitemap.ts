import type {MetadataRoute} from "next";
import {eventSlugs} from "./lib/bumps/events";
import {podiumPath, years} from "./lib/bumps/const";
import {siteUrl} from "./lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = await eventSlugs({publishedOnly: true});
  const paths = [
    "/",
    ...slugs.map((slug) => `/event/${slug}`),
    ...years.flatMap((year) => [podiumPath(year), `/leaderboard/${year}`]),
  ];
  return paths.map((path) => ({url: siteUrl + path}));
}
