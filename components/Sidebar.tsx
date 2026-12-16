"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "./Avatar";

export interface Viewer {
  username: string;
  name: string;
  pendingRequests: number;
  avatarV?: number | null;
}

export function Sidebar({ viewer, children }: { viewer: Viewer | null; children?: ReactNode }) {
  const router = useRouter();
  return (
    <aside className="sidebar">
      <Link className="logo" href="/">
        Liked.
      </Link>
      {children}
      <div className="sidebar-foot">
        {viewer ? (
          <>
            <Link className="nav-item" href="/feed">
              <span>Feed</span>
            </Link>
            <Link className="nav-item" href="/">
              <span>My likes</span>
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
