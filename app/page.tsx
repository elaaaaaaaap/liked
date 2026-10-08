"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, type Category, type Like, type LinkPreview } from "@/lib/types";
import { useLikes } from "@/lib/store";

type View = "All" | Category;

export default function Home() {
  const { likes, ready, add, update, remove } = useLikes();
  const [view, setView] = useState<View>("All");
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Like | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const m = new Map<Category, number>();
    for (const l of likes) m.set(l.category, (m.get(l.category) ?? 0) + 1);
    return m;
  }, [likes]);

  const shown = view === "All" ? likes : likes.filter((l) => l.category === view);

  async function like(raw: string) {
    const link = raw.trim();
    if (!link || pending) return;
    setPending(link);
    setError(null);
    try {
      const res = await fetch("/api/unfurl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      const data = (await res.json()) as LinkPreview | { error: string };
      if ("error" in data) throw new Error(data.error);
      add({ ...data, id: crypto.randomUUID(), addedAt: Date.now() });
      setUrl("");
      if (view !== "All" && view !== data.category) setView(data.category);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setPending(null);
    }
  }

  // Paste a link anywhere on the page to like it.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, dialog")) return;
      const text = e.clipboardData?.getData("text")?.trim();
      if (text && /^(https?:\/\/|www\.)\S+$/i.test(text)) {
        e.preventDefault();
        setUrl(text);
        like(text);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <div className="shell">
      <aside className="sidebar">
        <button className="logo" onClick={() => setView("All")}>
          Liked.
        </button>
        <nav className="nav">
          <NavItem label="Everything" count={likes.length} active={view === "All"} onClick={() => setView("All")} always />
          <div className="nav-rule" />
          {CATEGORIES.filter((c) => c !== "Other" || counts.has(c)).map((c) => (
            <NavItem key={c} label={c} count={counts.get(c) ?? 0} active={view === c} onClick={() => setView(c)} />
          ))}
        </nav>
      </aside>

      <main className="main">
        <form
          className="paste"
          onSubmit={(e) => {
            e.preventDefault();
            like(url);
          }}
        >
          <input
            ref={inputRef}
            className="paste-input"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="Paste a link to something you like"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={!!pending}
          />
          <button className="paste-button" type="submit" disabled={!url.trim() || !!pending}>
            {pending ? "Liking…" : "Like"}
          </button>
        </form>
        <p className={`paste-note ${error ? "is-error" : ""}`}>
          {error ?? "Shoes, a hotel, a song, a perfume — anything. We’ll sort it for you."}
        </p>

        <header className="view-head">
          <h1 className="view-title">{view === "All" ? "Everything" : view}</h1>
          <span className="view-count">{shown.length || ""}</span>
        </header>

        {ready && shown.length === 0 && !pending ? (
          <Empty view={view} onStart={() => inputRef.current?.focus()} />
        ) : (
          <section className="grid">
            {pending && <SkeletonCard />}
            {shown.map((l) => (
              <Card key={l.id} like={l} onEdit={() => setEditing(l)} />
            ))}
          </section>
        )}
      </main>

      {editing && (
        <EditDialog
          like={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            update(editing.id, patch);
            setEditing(null);
          }}
          onDelete={() => {
            remove(editing.id);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function NavItem({
  label,
  count,
  active,
  always,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  always?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`nav-item ${active ? "is-active" : ""} ${count === 0 && !always ? "is-empty" : ""}`} onClick={onClick}>
      <span>{label}</span>
      {count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

function subtitle(l: Like): string {
  const where = l.location && l.location !== l.brand ? l.location : null;
  return [l.kind, where].filter(Boolean).join(" · ");
}

function Card({ like, onEdit }: { like: Like; onEdit: () => void }) {
  const [broken, setBroken] = useState(false);
  const meta = subtitle(like);
  return (
    <article className="card">
      <a className="card-link" href={like.url} target="_blank" rel="noopener noreferrer">
        <div className="card-image">
          {like.image && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={like.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
          ) : (
            <span className="card-initial">{like.title.charAt(0)}</span>
          )}
        </div>
        <div className="card-body">
          {meta && <p className="card-meta">{meta}</p>}
          <h2 className="card-title">{like.title}</h2>
          <p className="card-brand">
            {like.brand ?? like.site}
            {like.price && <span className="card-price">{like.price}</span>}
          </p>
        </div>
      </a>
      <button className="card-edit" onClick={onEdit} aria-label={`Edit ${like.title}`}>
        Edit
      </button>
    </article>
  );
}

function SkeletonCard() {
  return (
    <article className="card is-loading" aria-label="Loading">
      <div className="card-image shimmer" />
      <div className="card-body">
        <p className="card-meta shimmer-line" style={{ width: "40%" }} />
        <p className="card-title shimmer-line" style={{ width: "80%" }} />
        <p className="card-brand shimmer-line" style={{ width: "30%" }} />
      </div>
    </article>
  );
}

function Empty({ view, onStart }: { view: View; onStart: () => void }) {
  return (
    <div className="empty">
      <p className="empty-title">{view === "All" ? "Nothing liked yet." : `No ${view.toLowerCase()} yet.`}</p>
      <p className="empty-text">
        Paste a link above — or anywhere on this page — and it will appear here with its photo, name and details.
      </p>
      <button className="text-button" onClick={onStart}>
        Paste your first link
      </button>
    </div>
  );
}

function EditDialog({
  like,
  onClose,
  onSave,
  onDelete,
}: {
  like: Like;
  onClose: () => void;
  onSave: (patch: Partial<Like>) => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(like);
  useEffect(() => ref.current?.showModal(), []);

  const field = (key: "title" | "brand" | "kind" | "location" | "price" | "image", label: string) => (
    <label className="field">
      <span>{label}</span>
      <input value={draft[key] ?? ""} onChange={(e) => setDraft({ ...draft, [key]: e.target.value || null })} />
    </label>
  );

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <form
        className="dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({ ...draft, title: draft.title || like.title });
        }}
      >
        <h2 className="dialog-title">Edit</h2>
        {field("title", "Name")}
        <label className="field">
          <span>Category</span>
          <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as Category })}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {field("kind", "Type")}
        {field("brand", "Brand / artist / author")}
        {field("location", "Location")}
        {field("price", "Price")}
        {field("image", "Image link")}
        <div className="dialog-actions">
          <button type="button" className="text-button danger" onClick={onDelete}>
            Remove
          </button>
          <span className="spacer" />
          <button type="button" className="text-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="solid-button">
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
