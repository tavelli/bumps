import type {Metadata} from "next";

export const metadata: Metadata = {title: "BUMPS Admin", robots: {index: false, follow: false}};

export default function AdminLayout({children}: {children: React.ReactNode}) {
  return <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">{children}</main>;
}
