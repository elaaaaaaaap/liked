"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "./Avatar";
import { useEvery } from "@/lib/useEvery";

export interface Viewer {
  username: string;
  name: string;
  pendingRequests: number;
  /** Unread notifications. */
  notifications?: number;
  avatarV?: number | null;
  /** Their photo-only posts are shared like anything else (most people's stay private until they add a link). */
  photosPublic?: boolean;
  /** Liked's founder (sees Insights). */
  founder?: boolean;
}

export function Sidebar({ viewer, children }: { viewer: Viewer | null; children?: ReactNode }) {
  // Counts moves inside Liked this visit, so a profile's Back button knows there's somewhere to go back to.
  const path = usePathname();
  useEffect(() => {
    try {
      const last = sessionStorage.getItem("liked:path");
      if (last && last !== path) sessionStorage.setItem("liked:moves", String(Number(sessionStorage.getItem("liked:moves") ?? 0) + 1));
      sessionStorage.setItem("liked:path", path);
    } catch {
      /* private browsing: Back just goes to the feed */
    }
  }, [path]);

  const router = useRouter();
  // On phones the links below live in a menu behind ☰.
  const [open, setOpen] = useState(false);
  // Counts refresh on their own every half minute, and when you come back to the app.
  const [badges, setBadges] = useState({ notifications: viewer?.notifications ?? 0, pendingRequests: viewer?.pendingRequests ?? 0 });
  // About once a minute while Liked is on screen, say so (Insights counts minutes in the app and the hours people use it).
  useEffect(() => {
    if (!viewer) return;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/me/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
        keepalive: true,
      }).catch(() => {});
    };
    ping();
    const t = setInterval(ping, 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [viewer]);
  useEvery(30_000, () => {
    if (!viewer) return;
    fetch("/api/me/badges", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => b && setBadges(b))
      .catch(() => {});
  });
  return (
    <aside className="sidebar">
      <Link className="logo" href="/feed">
        Liked.
      </Link>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Menu"}
        onClick={() => setOpen(!open)}
      >
        {open ? "×" : "☰"}
        {!open && viewer && badges.pendingRequests + badges.notifications > 0 && <span className="menu-dot" />}
      </button>
      {children}
      <div className={`sidebar-foot ${open ? "is-open" : ""}`} onClick={(e) => (e.target as HTMLElement).closest("a, button") && setOpen(false)}>
        {viewer ? (
          <>
            <Link className="nav-item is-main" href="/feed">
              <span>Feed</span>
            </Link>
            <Link className="nav-item is-main" href="/">
              <span>My likes</span>
            </Link>
            <Link className="nav-item is-main" href="/discover">
              <span>Discover</span>
            </Link>
            <div className="nav-gap" />
            {viewer.founder && (
              <Link className="nav-item is-minor" href="/insights">
                <span>Insights</span>
              </Link>
            )}
            <Link className="nav-item is-minor" href="/notifications">
              <span>Notifications</span>
              {badges.notifications > 0 && <span className="nav-badge">{badges.notifications}</span>}
            </Link>
            <Link className="nav-item is-minor" href="/people">
              <span>People</span>
              {badges.pendingRequests > 0 && <span className="nav-badge">{badges.pendingRequests}</span>}
            </Link>
            <Link className="nav-item is-minor" href="/invite">
              <span>Invite family &amp; friends</span>
            </Link>
            <Link className="nav-item is-minor" href="/add-button">
              <span>Add to Liked button</span>
            </Link>
            <Link className="nav-item is-minor" href="/settings">
              <span>Settings</span>
            </Link>
            <a className="nav-item is-minor" href="/api/backup?format=csv" download>
              <span>Download backup</span>
            </a>
            <button
              className="nav-item is-minor"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.push("/welcome");
                router.refresh();
              }}
            >
              <span>Sign out</span>
            </button>
            <Link className="sidebar-handle" href="/">
              <Avatar username={viewer.username} name={viewer.name} v={viewer.avatarV} size={26} />
              @{viewer.username}
            </Link>
          </>
        ) : (
          <Link className="nav-item" href="/welcome">
            <span>Sign in</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
