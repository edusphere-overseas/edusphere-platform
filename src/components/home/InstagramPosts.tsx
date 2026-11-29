"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

/**
 * Instagram's own embeds for the chosen posts. Instagram's script loads only when the section
 * comes near the screen, so it costs nothing for visitors who never scroll down to it.
 */
export function InstagramPosts({ urls }: { urls: string[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const load = () => {
      if (window.instgrm) return window.instgrm.Embeds.process();
      if (document.getElementById("instagram-embed-js")) return;
      const s = document.createElement("script");
      s.id = "instagram-embed-js";
      s.src = "https://www.instagram.com/embed.js";
      s.async = true;
      s.onload = () => window.instgrm?.Embeds.process();
      document.body.appendChild(s);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          load();
          io.disconnect();
        }
      },
      { rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [urls]);

  return (
    <div ref={box} className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {urls.map((u) => (
        <div key={u} className="min-w-0 overflow-hidden rounded-2xl bg-white">
          <blockquote
            className="instagram-media"
            data-instgrm-permalink={`${u}?utm_source=ig_embed`}
            data-instgrm-version="14"
            style={{ background: "#fff", border: 0, margin: 0, maxWidth: "100%", minWidth: 0, width: "100%", padding: 0 }}
          >
            <a href={u} target="_blank" rel="noopener noreferrer" className="block p-6 text-center text-sm font-semibold text-deep">
              View this post on Instagram
            </a>
          </blockquote>
        </div>
      ))}
    </div>
  );
}
