"use client";

import { useEffect, useState, type ReactNode } from "react";

// When the public site is shown inside Starvega's prospect page
// (starvega.site/a/<token>, a phone frame), it behaves like a clean demo:
//  - no popups or floating bubbles (NotWhenFramed), no scrollbar;
//  - on {type:"sv-autoplay"} from Starvega it scrolls itself slowly like a
//    video, and stops for good the moment the visitor touches, scrolls or types.
// Only starvega.site (and localhost while testing) can start it; next.config's
// frame-ancestors already limits who can frame the site at all.

const ALLOWED = /^https:\/\/(www\.)?starvega\.site$|^http:\/\/localhost(:\d+)?$/;

const framed = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export function NotWhenFramed({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!framed()), []);
  return show ? <>{children}</> : null;
}

export default function EmbedMode() {
  useEffect(() => {
    if (!framed()) return;
    document.documentElement.dataset.embed = "1";

    let raf = 0;
    let stopped = false;
    let pauseUntil = 0;
    let dir = 1;
    let last = 0;

    const stop = () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.parent.postMessage({ type: "sv-autoplay-stopped" }, "*");
    };
    const tick = (t: number) => {
      if (stopped) return;
      const dt = last ? Math.min(64, t - last) : 16;
      last = t;
      if (t > pauseUntil) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const speed = dir > 0 ? 0.09 : 0.9; // px per ms: slow read down, quick rewind up
        const y = Math.max(0, Math.min(max, window.scrollY + dir * speed * dt));
        window.scrollTo(0, y);
        // Linger now and then, like a person reading.
        if (dir > 0 && Math.random() < dt / 2600) pauseUntil = t + 900;
        if (dir > 0 && y >= max - 1) {
          dir = -1;
          pauseUntil = t + 1600;
        } else if (dir < 0 && y <= 0) {
          dir = 1;
          pauseUntil = t + 2200;
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const onMsg = (e: MessageEvent) => {
      if (!ALLOWED.test(e.origin)) return;
      if (e.data?.type === "sv-autoplay" && !stopped && !raf) {
        pauseUntil = performance.now() + 1500;
        raf = requestAnimationFrame(tick);
      }
      if (e.data?.type === "sv-stop") stop();
    };
    const userStop = () => raf && !stopped && stop();
    window.addEventListener("message", onMsg);
    const evs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    evs.forEach((ev) => window.addEventListener(ev, userStop, { passive: true }));
    window.parent.postMessage({ type: "sv-embed-ready" }, "*");

    // Tell the prospect page what they tap and which pages they open, so the
    // owner sees it in the panel (only button/link text and paths, nothing typed).
    const onTap = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("a,button,[role=button]");
      if (!el) return;
      const label = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (label) window.parent.postMessage({ type: "sv-click", label }, "*");
    };
    document.addEventListener("click", onTap, true);
    let lastPath = location.pathname;
    const nav = setInterval(() => {
      if (location.pathname !== lastPath) {
        lastPath = location.pathname;
        window.parent.postMessage({ type: "sv-nav", path: lastPath }, "*");
      }
    }, 700);
    return () => {
      document.removeEventListener("click", onTap, true);
      clearInterval(nav);
      cancelAnimationFrame(raf);
      window.removeEventListener("message", onMsg);
      evs.forEach((ev) => window.removeEventListener(ev, userStop));
    };
  }, []);
  return null;
}
