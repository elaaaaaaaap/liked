"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Like } from "@/lib/types";

export function ShareSaver({ link }: { link: string | null }) {
  const [state, setState] = useState<{ like?: Like; error?: string } | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!link || started.current) return;
    started.current = true;
    fetch("/api/likes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link, via: "share" }) })
      .then(async (r) => {
        const data = await r.json();
        setState(r.ok ? { like: data } : { error: data.error ?? "Couldn’t save that." });
      })
      .catch(() => setState({ error: "Couldn’t reach Liked. Check your connection." }));
  }, [link]);

  if (!link)
    return (
      <>
        <p className="welcome-tagline">Nothing arrived from what you shared.</p>
        <p className="share-title">
          If this was Google Maps: open the Shortcuts app, tap ⋯ on Liked, tap the blue types next to “Receive” at the top, choose
          Select All, then tap Done and share again.
        </p>
      </>
    );
  if (!state) return <p className="welcome-tagline">Saving…</p>;
  if (state.error)
    return (
      <>
        <p className="welcome-tagline">{state.error}</p>
        <Link className="solid-button" href="/">
          Open Liked
        </Link>
      </>
    );
  return (
    <>
      <p className="welcome-tagline">Saved to Liked ♥</p>
      <p className="share-title">{state.like!.title}</p>
      <Link className="solid-button" href="/">
        Open Liked
      </Link>
    </>
  );
}
