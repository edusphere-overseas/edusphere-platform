"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { BOOKING, BOOKING_COUNTRIES, bookingUrl } from "@/lib/booking";

const NS = "edusphere";

/* eslint-disable @typescript-eslint/no-explicit-any -- Cal.com's loader snippet, typed loosely on purpose */
/** Cal.com's own loader snippet: defines window.Cal (queueing calls) and loads embed.js once. */
function loadCal(): any {
  const w = window as any;
  if (!w.Cal) {
    const push = (api: any, args: any) => api.q.push(args);
    w.Cal = function (...args: any[]) {
      const cal = w.Cal;
      if (!cal.loaded) {
        cal.ns = {};
        cal.q = cal.q || [];
        const script = document.createElement("script");
        script.src = BOOKING.embedScript;
        script.async = true;
        document.head.appendChild(script);
        cal.loaded = true;
      }
      if (args[0] === "init") {
        const api: any = (...a: any[]) => push(api, a);
        api.q = [];
        const namespace = args[1];
        if (typeof namespace === "string") {
          cal.ns[namespace] = cal.ns[namespace] || api;
          push(cal.ns[namespace], args);
          push(cal, ["initNamespace", namespace]);
        } else push(cal, args);
        return;
      }
      push(cal, args);
    };
  }
  return w.Cal;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * The booking calendar (Cal.com inline embed). Picks up ?country=uk etc. and fills in the
 * "Which country do you want to study in?" question. If the calendar can't load (blocked
 * script, offline), it offers the same booking page on Cal.com instead.
 */
export function BookingCalendar() {
  const box = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const el = box.current;
    if (!el || started.current) return;
    started.current = true;
    const country = BOOKING_COUNTRIES[new URLSearchParams(window.location.search).get("country") ?? ""];
    try {
      const Cal = loadCal();
      Cal("init", NS, { origin: BOOKING.origin });
      const api = Cal.ns[NS];
      api("inline", {
        elementOrSelector: el,
        calLink: BOOKING.calLink,
        config: { layout: "month_view", theme: "dark", ...(country ? { country } : {}) },
      });
      api("ui", {
        theme: "dark",
        layout: "month_view",
        hideEventTypeDetails: false,
        cssVarsPerTheme: {
          dark: {
            "cal-brand": "#449AA8",
            "cal-bg": "#102a41",
            "cal-bg-muted": "#13304a",
            "cal-bg-emphasis": "#1d4363",
            "cal-bg-subtle": "#163652",
            "cal-border": "rgba(255,255,255,0.12)",
            "cal-border-subtle": "rgba(255,255,255,0.08)",
          },
          light: { "cal-brand": "#2C6085" },
        },
      });
      api("on", { action: "linkReady", callback: () => setState("ready") });
      api("on", { action: "linkFailed", callback: () => setState("failed") });
    } catch {
      /* the timeout below shows the fallback link */
    }
    const t = window.setTimeout(() => setState((s) => (s === "loading" ? "failed" : s)), 20000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div>
      {state !== "ready" && (
        <div className="flex min-h-40 flex-col items-center justify-center gap-4 px-4 py-10 text-center" aria-live="polite">
          {state === "loading" ? (
            <>
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-teal-light" aria-hidden="true" />
              <p className="text-sm text-white/60">Loading the calendar…</p>
            </>
          ) : (
            <>
              <p className="text-white/80">The calendar didn&apos;t load here.</p>
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-teal px-5 py-3 font-semibold text-white transition hover:bg-teal-light"
              >
                Open the booking page
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </>
          )}
        </div>
      )}
      <div ref={box} className={`w-full overflow-auto ${state === "failed" ? "hidden" : ""}`} style={{ minHeight: state === "ready" ? 560 : 0 }} />
    </div>
  );
}
