"use client";

import { useRouter } from "next/navigation";

/**
 * "← Back" to wherever you came from in Liked (the feed, Discover, a followers list), keeping your place there.
 * Opened straight from a shared link there's nothing to go back to, so it goes to the feed.
 */
export function BackLink() {
  const router = useRouter();
  function back() {
    let moved = false;
    try {
      moved = Number(sessionStorage.getItem("liked:moves") ?? 0) > 0 && window.history.length > 1;
    } catch {
      /* go to the feed */
    }
    if (moved) router.back();
    else router.push("/feed");
  }
  return (
    <p className="follows-back">
      <button type="button" onClick={back}>
        ← Back
      </button>
    </p>
  );
}
