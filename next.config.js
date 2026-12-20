const isStaging = process.env.BUMPS_ENV === "staging";
const productionProjectRef = "odwyxdiizeyeznymzwds";

if (isStaging) {
  const stagingProjectRef = process.env.BUMPS_STAGING_SUPABASE_PROJECT_REF;
  if (
    !stagingProjectRef ||
    !/^[a-z0-9]+$/.test(stagingProjectRef) ||
    stagingProjectRef === productionProjectRef ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !==
      `https://${stagingProjectRef}.supabase.co` ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    throw new Error("Staging requires its own Supabase project reference, URL, and public key.");
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return isStaging
      ? [{source: "/:path*", headers: [{key: "X-Robots-Tag", value: "noindex, nofollow"}]}]
      : [];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "www.datocms-assets.com",
        port: "",
        pathname: "/99564/*",
      },
    ],
  },
};

module.exports = nextConfig;
