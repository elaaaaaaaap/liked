"use client";

import { useEffect, useRef, useState } from "react";
import type { Like } from "@/lib/types";

type State = { status: "saving" } | { status: "saved"; like: Like } | { status: "error"; message: string };

export function ClipSaver() {
  const [state, setState] = useState<State>({ status: "saving" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let payload: { t?: string; u?: string; h?: string } = {};
    try {
      payload = JSON.parse(decodeURIComponent(location.hash.slice(1)));
    } catch {
      /* handled below */
    }
    // Keep the page's contents out of the window's history.
    history.replaceState(null, "", "/clip");
    if (!payload.u || !payload.t) {
      setState({ status: "error", message: "Nothing to save. Use the “＋ Liked” button on a page you like." });
      return;
    }
    fetch("/api/clip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: payload.t, url: payload.u, html: payload.h ?? "" }),
    })
      .then(async (res) => {
        const data = (await res.json()) as Like | { error: string };
        if ("error" in data) throw new Error(data.error);
        setState({ status: "saved", like: data });
        setTimeout(() => window.close(), 2600);
      })
      .catch((e) => setState({ status: "error", message: e instanceof Error ? e.message : "Couldn’t save that." }));
  }, []);

  if (state.status === "saving") return <p className="clip-title">Saving…</p>;
  if (state.status === "error") {
    return (
      <div className="clip-body">
        <p className="clip-title">Not saved</p>
        <p className="muted">{state.message}</p>
      </div>
    );
  }
  const { like } = state;
  return (
    <div className="clip-body">
      <div className="clip-image">
        {like.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={like.image} alt="" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
        ) : null}
      </div>
      <p className="clip-saved">Saved to Liked</p>
      <p className="clip-title">{like.title}</p>
      <p className="muted">{[like.brand ?? like.site, like.price].filter(Boolean).join(" · ")}</p>
      <a className="text-button" href="/" target="liked-main">
        Open Liked
      </a>
    </div>
  );
}
