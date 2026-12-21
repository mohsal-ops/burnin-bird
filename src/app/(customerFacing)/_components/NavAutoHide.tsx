"use client";

// The site's top bar: slides away while you scroll DOWN (more room for the
// food), slides back the moment you scroll UP, and is always shown near the
// top of the page. Moves with `top` (not transform) so the fixed things inside
// the nav (floating cart button, menu sheets) keep their own positions.
import { useEffect, useRef, useState } from "react";

export function NavAutoHide({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const on = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const d = y - last;
        if (y < 80) setHidden(false);
        else if (d > 6) setHidden(true);
        else if (d < -6) setHidden(false);
        if (Math.abs(d) > 6 || y < 80) last = y;
        ticking = false;
      });
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const h = ref.current?.offsetHeight ?? 120;
  return (
    <div
      ref={ref}
      className="sv-web-nav fixed left-0 right-0 z-50 transition-[top] duration-300 ease-out motion-reduce:transition-none"
      style={{ top: hidden ? -h - 8 : 0 }}
    >
      {children}
    </div>
  );
}
