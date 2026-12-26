"use client";

import { useEffect, useRef, useState } from "react";
import { resizeJpeg } from "@/lib/resize";
import { PhotoNamer } from "./PhotoNamer";
import type { Like } from "@/lib/types";

export type Mode = "link" | "book" | "film" | "place" | "restaurant" | "hotel";

const MODES: { id: Mode; label: string; placeholder: string }[] = [
  { id: "link", label: "Link", placeholder: "Paste a link to something you like" },
  { id: "book", label: "Book", placeholder: "Search a book" },
  { id: "film", label: "Film & TV", placeholder: "Search a film or show" },
  { id: "place", label: "Place", placeholder: "Search a town, city or spot" },
  { id: "restaurant", label: "Dining", placeholder: "Search a restaurant, café or bar" },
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
  fixed = false,
  only,
  pending,
}: {
  onPosted: (like?: Like) => void;
  /** Heading above the box; null for none (on My likes). */
  title?: string | null;
  startMode?: Mode;
  /** Inside a list (Places, Books…): no choice of what to add, it's always that. A pasted link still works. */
  fixed?: boolean;
  /** Inside a list that holds a few kinds of thing (Places: towns, places to eat, places to stay): just those choices. */
  only?: Mode[];
  /** Something being added elsewhere (pasted anywhere on the page). */
  pending?: string | null;
}) {
  const [mode, setMode] = useState<Mode>(startMode);
  const [text, setText] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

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

  // A photo of something: upload it, then name it and pick its category on the next page.
  const photoInput = useRef<HTMLInputElement>(null);
  const [naming, setNaming] = useState<{ id: string; photo: string } | null>(null);
  async function uploadPhoto(file: File) {
    setBusy(true);
    setNote({ text: "Uploading your photo…" });
    let body: Blob = file;
    try {
      const small = await resizeJpeg(file, 1600, 0.85);
      body = await (await fetch(small)).blob();
    } catch {
      /* send it as it is; the server resizes it */
    }
    const form = new FormData();
    form.append("photo", body, "photo.jpg");
    const res = await fetch("/api/upload?format=json", { method: "POST", body: form }).catch(() => null);
    const out = (await res?.json().catch(() => ({}))) as { id?: string; photo?: string; error?: string };
    if (photoInput.current) photoInput.current.value = "";
    setBusy(false);
    if (res?.ok && out.id && out.photo) {
      setNote(null);
      return setNaming({ id: out.id, photo: out.photo });
    }
    setNote({ text: out.error ?? "Couldn’t upload that photo. Try another one.", error: true });
  }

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
    onPosted(data);
  }

  const current = MODES.find((m) => m.id === mode)!;
  // On the feed the choices sit above the box; on My likes, underneath it.
  const modes = (
        <div className="composer-modes" role="group" aria-label="What are you adding?">
        {MODES.filter((m) => !only || only.includes(m.id)).map((m) => (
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
      {title && (!fixed || only) && modes}
      <form
        className="paste composer-form"
        onSubmit={(e) => {
          e.preventDefault();
          const q = text.trim();
          if (!q || busy) return;
          if (mode === "link" || /^https?:\/\/\S+$/i.test(q)) return post("/api/likes", { url: q });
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
        <button type="button" className="photo-button" aria-label="Add a photo of something" title="Add a photo" disabled={busy} onClick={() => photoInput.current?.click()}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="5" width="18" height="15" rx="2" />
            <circle cx="12" cy="12.5" r="3.5" />
            <path d="M8.5 5l1.5-2h4l1.5 2" />
          </svg>
        </button>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} />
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
      {!title && (!fixed || only) && modes}
      {note && <p className={`paste-note ${note.error ? "is-error" : ""}`}>{note.text}</p>}
      {naming && (
        <PhotoNamer
          likeId={naming.id}
          photo={naming.photo}
          onSaved={(l) => {
            setNote({ text: `Added: ${l.title} ♥` });
            onPosted(l);
          }}
          onClose={() => setNaming(null)}
        />
      )}
    </section>
  );
}
