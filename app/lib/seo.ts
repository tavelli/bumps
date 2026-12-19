import type {Metadata} from "next";

export const siteUrl = "https://bumpshillclimb.com";

export function pageMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  const url = new URL(path, siteUrl).href;
  const image = `${siteUrl}/bumps-social-card.jpg`;
  return {
    title,
    description,
    alternates: {canonical: url},
    openGraph: {
      type: "website",
      siteName: "BUMPS",
      url,
      title,
      description,
      images: [{url: image, width: 1200, height: 630}],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
