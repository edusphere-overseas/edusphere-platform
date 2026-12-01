import { Star } from "lucide-react";
import { SanityImage } from "@/components/ui/SanityImage";
import type { Review } from "@/lib/content";

const WHO: Record<string, string> = { student: "Student", parent: "Parent", other: "" };
const SOURCE: Record<string, string> = { google: "on Google", facebook: "on Facebook", whatsapp: "on WhatsApp" };

export function Stars({ rating, className = "h-4 w-4" }: { rating: number; className?: string }) {
  return (
    <span className="flex items-center gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${className} ${i <= rating ? "fill-[#f5b041] text-[#f5b041]" : "text-white/25"}`} aria-hidden="true" />
      ))}
    </span>
  );
}

/** A review added in the content panel (with the reviewer's agreement to show it) */
export function ReviewCard({ r, clamp = false }: { r: Review; clamp?: boolean }) {
  const meta = [WHO[r.reviewer], r.detail].filter(Boolean).join(" · ");
  return (
    <figure className="flex h-full flex-col rounded-3xl border border-white/10 bg-panel/60 p-6">
      <Stars rating={r.rating} />
      <blockquote className={`mt-4 flex-1 leading-relaxed text-white/85 ${clamp ? "line-clamp-6" : ""}`}>{r.text}</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        {r.photo ? (
          <span className="relative block h-11 w-11 shrink-0 overflow-hidden rounded-full ring-2 ring-white/15">
            <SanityImage photo={r.photo} fill sizes="44px" className="object-cover" />
          </span>
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal/50 to-navy/60 font-bold text-white">{r.name.charAt(0)}</span>
        )}
        <span className="min-w-0">
          <span className="flex items-center gap-2 font-bold text-white">
            {r.name}
            {r.flag && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/flags/${r.flag}.svg`} alt="" className="h-3.5 w-5 rounded-[2px] object-cover" />
            )}
          </span>
          {(meta || SOURCE[r.source]) && <span className="block text-sm text-white/55">{[meta, SOURCE[r.source] ? `Reviewed ${SOURCE[r.source]}` : ""].filter(Boolean).join(" · ")}</span>}
        </span>
      </figcaption>
    </figure>
  );
}
