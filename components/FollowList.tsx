"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "./Avatar";

interface Person {
  id: string;
  username: string;
  name: string;
  relation: "self" | "following" | "requested" | "none";
  avatarV?: number | null;
}

type Tab = "followers" | "following";

/** Someone's followers and following, as two tabs, with a Follow button on each person. */
export function FollowList({ username, initialTab, followers, following }: { username: string; initialTab: Tab; followers: Person[]; following: Person[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  // Your relation to each person, kept here so following someone from either tab updates both.
  const [rel, setRel] = useState<Record<string, Person["relation"]>>(() =>
    Object.fromEntries([...followers, ...following].map((p) => [p.username, p.relation])),
  );
  const [busy, setBusy] = useState<string | null>(null);

  function show(next: Tab) {
    setTab(next);
    // Keeps the address in step, so back and sharing land on the same tab.
    window.history.replaceState(null, "", `/${username}/${next}`);
  }

  async function toggle(p: Person) {
    const now = rel[p.username];
    if (now === "following" && !confirm(`Unfollow ${p.name}? You’ll need to ask again to see their likes.`)) return;
    setBusy(p.username);
    const res = await fetch("/api/follows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: p.username, action: now === "none" ? "follow" : "unfollow" }),
    });
    setBusy(null);
    if (res.ok) {
      const { relation } = (await res.json()) as { relation: Person["relation"] };
      setRel((r) => ({ ...r, [p.username]: relation }));
      router.refresh();
    }
  }

  const people = tab === "followers" ? followers : following;
  const label = { none: "Follow", requested: "Requested", following: "Following", self: "" } as const;

  return (
    <section className="people-section">
      <div className="follows-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "followers"} className={tab === "followers" ? "is-active" : ""} onClick={() => show("followers")}>
          {followers.length} {followers.length === 1 ? "follower" : "followers"}
        </button>
        <button type="button" role="tab" aria-selected={tab === "following"} className={tab === "following" ? "is-active" : ""} onClick={() => show("following")}>
          {following.length} following
        </button>
      </div>
      {people.length ? (
        <ul className="people-list">
          {people.map((p) => {
            const r = rel[p.username] ?? p.relation;
            return (
              <li key={p.id} className="person">
                <Link href={r === "self" ? "/" : `/${p.username}`} className="person-link">
                  <Avatar username={p.username} name={p.name} v={p.avatarV} size={40} />
                  <span>
                    <span className="person-name">{p.name}</span>
                    <span className="person-handle">@{p.username}</span>
                  </span>
                </Link>
                <span className="person-actions">
                  {r === "self" ? (
                    <span className="row-note">You</span>
                  ) : (
                    <button type="button" className={`pill ${r === "none" ? "is-solid" : ""}`} disabled={busy === p.username} onClick={() => toggle(p)}>
                      {label[r]}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty-text">{tab === "followers" ? "No followers yet." : "Not following anyone yet."}</p>
      )}
    </section>
  );
}
