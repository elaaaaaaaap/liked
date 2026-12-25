"use client";

import { useEffect, useState } from "react";
import type { Like } from "@/lib/types";

export type Mode = "link" | "book" | "film" | "place" | "restaurant" | "hotel";

const MODES: { id: Mode; label: string; placeholder: string }[] = [
  { id: "link", label: "Link", placeholder: "Paste a link to something you like" },
  { id: "book", label: "Book", placeholder: "Search a book" },
  { id: "film", label: "Film & TV", placeholder: "Search a film or show" },
  { id: "place", label: "Place", placeholder: "Search a town, city or spot" },
  { id: "restaurant", label: "Restaurant", placeholder: "Search a restaurant, café or bar" },
  { id: "hotel", label: "Stay", placeholder: "Search a hotel (or paste an Airbnb link under Link)" },
];

const SEARCH: Record<Exclude<Mode, "link">, string> = {
  book: "/api/books",
  film: "/api/films",
  place: "/api/places",
  restaurant: "/api/venues?type=restaurants",
  hotel: "/api/venues?type=hotels",
};

/** What the search APIs send back: books and films have covers, places have an area. */
interface Hit {
  title?: string;
  name?: string;
  author?: string | null;
  year?: number | null;
  cover?: string | null;
  kind?: string;
  area?: string | null;
  url?: string;
}

const withQ = (base: string, q: string) => `${base}${base.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}`;

/** "Post to Liked" on the feed: add a link, or find a book, film, place, restaurant or hotel by name. */
export function PostComposer({
  onPosted,
  title = "Post to Liked",
  startMode = "link",
  pending,
}: {
  onPosted: (like?: Like) => void;
  /** Heading above the box; null for none (on My likes). */
  title?: string | null;
  startMode?: Mode;
  /** Something being added elsewhere (pasted anywhere on the page). */
  pending?: string | null;
}) {
  const [mode, setMode] = useState<Mode>(startMode);
  const [text, setText] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  // Just added: write a note right away (it shows under the thing, on your page and in the feed).
  const [added, setAdded] = useState<Like | null>(null);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    const q = text.trim();
    setHits(null);
    if (mode === "link" || q.length < 2) return setSearching(false);
    const ctrl = new AbortController();
    setSearching(true);
    const t = setTimeout(() => {
      fetch(withQ(SEARCH[mode], q), { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((h: Hit[]) => {
          setHits(h);
          setSearching(false);
        })
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text, mode]);

  async function post(endpoint: string, payload: unknown) {
    setBusy(true);
    setNote(null);
    const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as Like & { error?: string };
    setBusy(false);
    if (!res?.ok) return setNote({ text: data?.error ?? "Couldn’t add that. Try again.", error: true });
    setText("");
    setHits(null);
    setNote({ text: `Added: ${data.title ?? "saved"} ♥` });
    setAdded(data);
    setCaption("");
    onPosted(data);
  }

  const current = MODES.find((m) => m.id === mode)!;
  // On the feed the choices sit above the box; on My likes, underneath it.
  const modes = (
        <div className="composer-modes" role="group" aria-label="What are you adding?">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`chip ${mode === m.id ? "is-on" : ""}`}
            aria-pressed={mode === m.id}
            onClick={() => {
              setMode(m.id);
              setNote(null);
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
  );

  return (
    <section className="composer" aria-label="Post to Liked">
      {title && <p className="composer-title">{title}</p>}
      {title && modes}
      <form
        className="paste composer-form"
        onSubmit={(e) => {
          e.preventDefault();
          const q = text.trim();
          if (!q || busy) return;
          if (mode === "link") return post("/api/likes", { url: q });
          if (hits?.[0]) return post(SEARCH[mode], hits[0]);
        }}
      >
        <input
          className="paste-input"
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={current.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
        />
        <button className="paste-button" type="submit" disabled={busy || !text.trim()}>
          {busy || pending ? "Adding…" : title ? "Post" : "Like"}
        </button>
        {mode !== "link" && (hits || searching) && (
          <div className="booklist" role="listbox" aria-label={current.label}>
            {searching && <p className="booklist-empty">Searching…</p>}
            {!searching && hits?.length === 0 && <p className="booklist-empty">Nothing found. Try another spelling, or paste a link.</p>}
            {!searching &&
              hits?.map((h, i) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  key={`${h.url ?? h.name}-${i}`}
                  className="book"
                  disabled={busy}
                  onClick={() => post(SEARCH[mode], h)}
                >
                  <span className={`book-cover ${h.cover ? "" : "place-pin"}`} aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {h.cover ? <img src={h.cover.replace("-L.jpg", "-M.jpg")} alt="" loading="lazy" /> : "⌖"}
                  </span>
                  <span className="book-text">
                    <span className="book-title">{h.title ?? h.name}</span>
                    <span className="book-meta">{[h.kind, h.author, h.year, h.area].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="book-add">Post</span>
                </button>
              ))}
          </div>
        )}
      </form>
      {!title && modes}
      {note && <p className={`paste-note ${note.error ? "is-error" : ""}`}>{note.text}</p>}
      {added && !note?.error && (
        <form
          className="composer-caption"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!caption.trim()) return setAdded(null);
            const res = await fetch(`/api/likes/${added.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ note: caption.trim() }),
            }).catch(() => null);
            if (res?.ok) {
              onPosted((await res.json()) as Like);
              setNote({ text: "Note added ♥" });
              setAdded(null);
            }
          }}
        >
          <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Add a note (optional). It shows right under it." maxLength={500} />
          <button className="text-button" type="submit">
            {caption.trim() ? "Save note" : "Skip"}
          </button>
        </form>
      )}
    </section>
  );
}
