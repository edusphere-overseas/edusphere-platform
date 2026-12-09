"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

// The app's web preview may show this page in a frame; only these addresses get the answer.
const FRAME_ORIGINS = [/^https:\/\/edusphere-overseas-tech(--[a-z0-9-]+)?\.expo\.app$/, /^http:\/\/localhost:\d+$/];

type Message = { type: "turnstile-token"; token: string } | { type: "turnstile-interactive" | "turnstile-expired" | "turnstile-error" | "turnstile-ready" };

function send(message: Message) {
  const text = JSON.stringify(message);
  window.ReactNativeWebView?.postMessage(text); // the phone app
  if (window.parent !== window) {
    const origin = new URLSearchParams(location.search).get("origin") ?? "";
    if (FRAME_ORIGINS.some((r) => r.test(origin))) window.parent.postMessage(text, origin); // the web preview
  }
}

export function AppCheck({ siteKey }: { siteKey: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!box.current) return;
    if (!siteKey) {
      // No spam check configured: the sign-in works without an answer
      send({ type: "turnstile-token", token: "" });
      return;
    }
    const el = box.current;
    let widget: string | undefined;
    const render = () => {
      if (!window.turnstile || widget) return;
      widget = window.turnstile.render(el, {
        sitekey: siteKey,
        theme: "light",
        size: "flexible",
        appearance: "interaction-only",
        callback: (token: string) => send({ type: "turnstile-token", token }),
        "before-interactive-callback": () => send({ type: "turnstile-interactive" }),
        "expired-callback": () => send({ type: "turnstile-expired" }),
        "error-callback": () => {
          send({ type: "turnstile-error" });
          return true;
        },
      });
      send({ type: "turnstile-ready" });
    };
    window.onTurnstileReady = render;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileReady";
    s.async = true;
    document.head.appendChild(s);
    return () => {
      if (widget && window.turnstile) window.turnstile.remove(widget);
    };
  }, [siteKey]);

  return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#ffffff", padding: 8 }}>
      <div ref={box} style={{ width: "100%", maxWidth: 360 }} />
    </main>
  );
}
