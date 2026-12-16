"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar } from "./Avatar";

export interface Viewer {
  username: string;
  name: string;
  pendingRequests: number;
  /** Unread notifications. */
  notifications?: number;
  avatarV?: number | null;
}

export function Sidebar({ viewer, children }: { viewer: Viewer | null; children?: ReactNode }) {
  const router = useRouter();
  // On phones the links below live in a menu behind ☰.
  const [open, setOpen] = useState(false);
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
        {!open && viewer && viewer.pendingRequests + (viewer.notifications ?? 0) > 0 && <span className="menu-dot" />}
      </button>
      {children}
      <div className={`sidebar-foot ${open ? "is-open" : ""}`} onClick={(e) => (e.target as HTMLElement).closest("a, button") && setOpen(false)}>
        {viewer ? (
          <>
            <Link className="nav-item" href="/feed">
              <span>Feed</span>
            </Link>
            <Link className="nav-item" href="/">
              <span>My likes</span>
            </Link>
            <Link className="nav-item" href="/notifications">
              <span>Notifications</span>
              {(viewer.notifications ?? 0) > 0 && <span className="nav-badge">{viewer.notifications}</span>}
            </Link>
            <Link className="nav-item" href="/add-button">
              <span>Add to Liked button</span>
            </Link>
            <a className="nav-item" href="/api/backup?format=csv" download>
              <span>Download backup</span>
            </a>
            <Link className="nav-item" href="/invite">
              <span>Invite family &amp; friends</span>
            </Link>
            <Link className="nav-item" href="/people">
              <span>People</span>
              {viewer.pendingRequests > 0 && <span className="nav-badge">{viewer.pendingRequests}</span>}
            </Link>
            <button
              className="nav-item"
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
