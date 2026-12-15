"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export interface Viewer {
  username: string;
  name: string;
  pendingRequests: number;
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
            <Link className="nav-item" href="/">
              <span>My likes</span>
            </Link>
            <Link className="nav-item" href="/add-button">
              <span>Add to Liked button</span>
            </Link>
            <a className="nav-item" href="/api/backup?format=csv" download>
              <span>Download backup</span>
            </a>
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
            <p className="sidebar-handle">@{viewer.username}</p>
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
