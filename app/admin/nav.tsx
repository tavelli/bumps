import Link from "next/link";

export function AdminNav({active}: {active: "uploads" | "riders" | "races"}) {
  return (
    <nav aria-label="Administration" className="mb-7 flex gap-6 border-b border-white/20 text-sm font-bold">
      {(["uploads", "riders", "races"] as const).map(tab => (
        <Link key={tab} href={tab === "uploads" ? "/admin" : `/admin/${tab}`}
          aria-current={active === tab ? "page" : undefined}
          className={`pb-3 hover:text-yellow-200 ${active === tab ? "border-b-2 border-[#ffd333] text-[#ffd333]" : ""}`}>
          {{uploads: "Race uploads", riders: "Riders", races: "Race results"}[tab]}
        </Link>
      ))}
    </nav>
  );
}
