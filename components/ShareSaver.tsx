"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Like } from "@/lib/types";

export function ShareSaver({ link: shared }: { link: string | null }) {
  const [link, setLink] = useState<string | null>(shared);
  const [pasteError, setPasteError] = useState<string | null>(null);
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

  // Some apps (Google Maps, lately) hand the Share menu's shortcuts nothing at all. Their "Copy" button still copies the
  // link, so Liked can take it from there: Safari asks once, with a small "Paste" bubble.
  async function paste() {
    setPasteError(null);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      const found = text.match(/https?:\/\/\S+/)?.[0];
      if (found) setLink(found);
      else if (text.length >= 3) setLink(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text.split(/\n+/).slice(0, 3).join(", ").slice(0, 300))}`);
      else setPasteError("There’s no link copied yet. In Google Maps, tap Share, then Copy, and come back.");
    } catch {
      setPasteError("Liked wasn’t allowed to paste. Tap the button again and choose Paste.");
    }
  }

  if (!link)
    return (
      <>
        <p className="welcome-tagline">Nothing arrived from what you shared.</p>
        <p className="share-title">
          Google Maps has stopped passing places to shortcuts. In its Share menu, tap <strong>Copy</strong> instead, then come back
          here:
        </p>
        <button type="button" className="solid-button" onClick={paste}>
          Paste link
        </button>
        {pasteError && <p className="share-title">{pasteError}</p>}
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
