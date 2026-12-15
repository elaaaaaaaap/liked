"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, FASHION_SECTIONS, fashionSection, type Category, type FashionSection, type Like } from "@/lib/types";
import { LinkCard, LoadingCard } from "./LinkCard";
import { Sidebar, type Viewer } from "./Sidebar";

type View = "All" | Category;

interface Props {
  initialLikes: Like[];
  viewer: Viewer | null;
  /** Whose likes these are; null when they're the viewer's own. */
  owner: { username: string; name: string } | null;
  header?: React.ReactNode;
}

export function Board({ initialLikes, viewer, owner, header }: Props) {
  const editable = owner === null;
  const [likes, setLikes] = useState(initialLikes);
  const [view, setViewState] = useState<View>("All");
  const [section, setSection] = useState<FashionSection | null>(null);
  const setView = (v: View) => {
    setViewState(v);
    setSection(null);
  };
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

  const sectionCounts = useMemo(() => {
    const m = new Map<FashionSection, number>();
    for (const l of likes) if (l.category === "Fashion") m.set(fashionSection(l.kind), (m.get(fashionSection(l.kind)) ?? 0) + 1);
    return m;
  }, [likes]);

  const inView = view === "All" ? likes : likes.filter((l) => l.category === view);
  const shown = view === "Fashion" && section ? inView.filter((l) => fashionSection(l.kind) === section) : inView;

  async function like(raw: string) {
    const link = raw.trim();
    if (!link || pending || !editable) return;
    setPending(link);
    setError(null);
    try {
      const res = await fetch("/api/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      const data = (await res.json()) as Like | { error: string };
      if ("error" in data) throw new Error(data.error);
      setLikes((prev) => [data, ...prev.filter((l) => l.id !== data.id)]);
      setUrl("");
      if (view !== "All" && view !== data.category) setView(data.category);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setPending(null);
    }
  }

  async function save(id: string, patch: Partial<Like>) {
    const res = await fetch(`/api/likes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = (await res.json()) as Like;
      setLikes((prev) => prev.map((l) => (l.id === id ? updated : l)));
    }
  }

  async function remove(id: string) {
    setLikes((prev) => prev.filter((l) => l.id !== id));
    await fetch(`/api/likes/${id}`, { method: "DELETE" });
  }

  // Paste a link anywhere on the page to like it.
  useEffect(() => {
    if (!editable) return;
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
      <Sidebar viewer={viewer}>
        <nav className="nav">
          <NavItem label="Everything" count={likes.length} active={view === "All"} onClick={() => setView("All")} always />
          <div className="nav-rule" />
          {CATEGORIES.filter((c) => c !== "Other" || counts.has(c)).map((c) => (
            <NavItem key={c} label={c} count={counts.get(c) ?? 0} active={view === c} onClick={() => setView(c)} />
          ))}
        </nav>
      </Sidebar>

      <main className="main">
        {header}
        {editable && (
          <>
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
          </>
        )}

        <header className="view-head">
          <h1 className="view-title">{view === "All" ? (owner ? `${owner.name}’s likes` : "Everything") : section ?? view}</h1>
          <span className="view-count">{shown.length || ""}</span>
        </header>

        {view === "Fashion" && sectionCounts.size > 0 && (
          <nav className="subnav" aria-label="Fashion sections">
            <button className={`subnav-item ${section === null ? "is-active" : ""}`} aria-pressed={section === null} onClick={() => setSection(null)}>
              All fashion<span className="subnav-count">{inView.length}</span>
            </button>
            {FASHION_SECTIONS.filter((s) => sectionCounts.has(s)).map((s) => (
              <button key={s} className={`subnav-item ${section === s ? "is-active" : ""}`} aria-pressed={section === s} onClick={() => setSection(s)}>
                {s}
                <span className="subnav-count">{sectionCounts.get(s)}</span>
              </button>
            ))}
          </nav>
        )}

        {shown.length === 0 && !pending ? (
          <Empty view={view} editable={editable} onStart={() => inputRef.current?.focus()} />
        ) : (
          <section className="grid">
            {pending && <LoadingCard />}
            {shown.map((l) => (
              <LinkCard key={l.id} like={l} onEdit={editable ? () => setEditing(l) : undefined} />
            ))}
          </section>
        )}
      </main>

      {editing && (
        <EditDialog
          like={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            save(editing.id, patch);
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

function Empty({ view, editable, onStart }: { view: View; editable: boolean; onStart: () => void }) {
  if (!editable) {
    return (
      <div className="empty">
        <p className="empty-title">{view === "All" ? "Nothing liked yet." : `No ${view.toLowerCase()} yet.`}</p>
      </div>
    );
  }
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
        {draft.category === "Fashion" && (
          <label className="field">
            <span>Section</span>
            <select
              value={fashionSection(draft.kind)}
              onChange={(e) => setDraft({ ...draft, kind: fashionSection(draft.kind) === e.target.value ? draft.kind : e.target.value })}
            >
              {FASHION_SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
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
