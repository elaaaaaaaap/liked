"use client";

import { useEffect, useRef } from "react";

/**
 * Runs `check` every `ms` while the page is on screen, and straight away when you come back to it
 * (switching back to the app or the tab), so feeds and counts stay fresh without reloading.
 */
export function useEvery(ms: number, check: () => void) {
  const latest = useRef(check);
  latest.current = check;
  useEffect(() => {
    const run = () => document.visibilityState === "visible" && latest.current();
    const timer = setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
    };
  }, [ms]);
}
