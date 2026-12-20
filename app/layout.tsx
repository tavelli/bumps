import "@/styles/globals.css";
import type {Metadata} from "next";
import {unbounded, uniteaSans} from "@/app/fonts";
import {isPreviewBuild} from "@/app/lib/datocms";
import Script from "next/script";

export const metadata: Metadata = {
  robots: isPreviewBuild ? {index: false, follow: false} : undefined,
  icons: {
    apple: "/apple-touch-icon.png",
    icon: [
      {url: "/favicon-32x32.png", sizes: "32x32", type: "image/png"},
      {url: "/favicon-16x16.png", sizes: "16x16", type: "image/png"},
    ],
    other: [
      {
        rel: "mask-icon",
        url: "/safari-pinned-tab.svg",
        color: "#5bbad5",
      },
    ],
  },
  manifest: "/site.webmanifest",
  other: {
    "msapplication-TileColor": "#da532c",
    "theme-color": "#0f0101",
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  const isStaging = process.env.BUMPS_ENV === "staging";

  return (
    <html lang="en" className="full-height" data-scroll-behavior="smooth">
      <head>
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/apple-touch-icon.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href="/favicon-32x32.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="16x16"
          href="/favicon-16x16.png"
        />
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="mask-icon" href="/safari-pinned-tab.svg" color="#5bbad5" />
        <meta name="msapplication-TileColor" content="#da532c" />
        <meta name="theme-color" content="#0f0101" />
      </head>
      <body
        className={`full-height ${uniteaSans.variable} ${unbounded.variable}`}
      >
        {isStaging && (
          <div className="bg-yellow-300 px-4 py-2 text-center font-bold text-black">
            BUMPS Staging
          </div>
        )}
        {children}
        {!isStaging && (
          <>
            <Script
              src="https://www.googletagmanager.com/gtag/js?id=G-68R4PHKHGQ"
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', 'G-68R4PHKHGQ');
              `}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
