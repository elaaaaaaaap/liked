"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Relation = "self" | "following" | "requested" | "none";

const LABEL: Record<Relation, string> = { none: "Follow", requested: "Requested", following: "Following", self: "" };

export function FollowButton({ username, initial }: { username: string; initial: Relation }) {
  const router = useRouter();
  const [rel, setRel] = useState(initial);
  const [busy, setBusy] = useState(false);
  if (rel === "self") return null;

  async function toggle() {
    if (rel === "following" && !confirm(`Unfollow @${username}? You’ll need to ask again to see their likes.`)) return;
    setBusy(true);
    const res = await fetch("/api/follows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, action: rel === "none" ? "follow" : "unfollow" }),
    });
    setBusy(false);
    if (res.ok) {
      setRel(((await res.json()) as { relation: Relation }).relation);
      router.refresh();
    }
  }

  return (
    <button className={rel === "none" ? "solid-button" : "outline-button"} onClick={toggle} disabled={busy}>
      {LABEL[rel]}
    </button>
  );
}
