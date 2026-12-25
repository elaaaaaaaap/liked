"use client";

import { useEffect, useState } from "react";

/**
 * Pull down at the top of the page to reload, for Liked opened from the home screen
 * (where the phone doesn't offer it). In a normal browser tab the browser's own does the job.
 */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    let startY: number | null = null;
    let dist = 0;
    const down = (e: TouchEvent) => {
      startY = window.scrollY <= 0 && !document.querySelector("dialog[open]") ? e.touches[0].clientY : null;
      dist = 0;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      dist = Math.max(0, e.touches[0].clientY - startY);
      if (window.scrollY > 0) dist = 0;
      setPull(Math.min(dist, 120));
    };
    const up = () => {
      if (startY !== null && dist > 80) {
        setLoading(true);
        window.location.reload();
      } else setPull(0);
      startY = null;
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, []);
  if (!pull && !loading) return null;
  return (
    <div className="ptr" style={{ height: loading ? 56 : pull / 2 }} aria-live="polite">
      <span className={`ptr-spin ${loading || pull > 80 ? "is-ready" : ""}`} style={{ transform: `rotate(${pull * 3}deg)` }}>
        ↻
      </span>
      {loading && <span className="sr-only">Refreshing</span>}
    </div>
  );
}
