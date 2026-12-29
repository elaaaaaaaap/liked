"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { uncropped } from "@/lib/imageUrl";
import { CATEGORIES, kindForSection, sectionsOf, subsectionOf, type Category, type Like } from "@/lib/types";
import { FitImage } from "./FitImage";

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
  return <Saved like={state.like!} />;
}

/** Saved: what it is and where it went, with a quick way to put it somewhere else if Liked guessed wrong. */
function Saved({ like: first }: { like: Like }) {
  const [like, setLike] = useState(first);
  const [changing, setChanging] = useState(false);
  const [category, setCategory] = useState<Category>(first.category);
  const [section, setSection] = useState<string | null>(subsectionOf(first));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sections = sectionsOf(category);
  const [imageOk, setImageOk] = useState(true);
  const sectionNow = subsectionOf(like);
  const where = sectionNow ? `${like.category} › ${sectionNow}` : like.category;

  function pickCategory(c: Category) {
    setCategory(c);
    // The section it would land in by its own type, or the list's first.
    const own = subsectionOf({ ...like, category: c });
    setSection(own ?? sectionsOf(c)?.[0] ?? null);
  }

  async function save() {
    const kind = section ? kindForSection(category, section, category === like.category ? like.kind : null) : category === like.category ? like.kind : null;
    if (category === like.category && kind === like.kind) return setChanging(false);
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/likes/${like.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...like, category, kind }) }).catch(() => null);
    setSaving(false);
    if (!res?.ok) return setError("Couldn’t change it. Try again, or change it later with Edit.");
    setLike(await res.json());
    setChanging(false);
  }

  return (
    <div className="share-saved">
      <p className="welcome-tagline">Saved to Liked ♥</p>
      {like.image && imageOk && (
        <div className="share-saved-image">
          <FitImage src={uncropped(like.image) ?? like.image} whole={!["Places", "Dining", "People", "Photos"].includes(like.category)} eager onError={() => setImageOk(false)} />
        </div>
      )}
      <p className="share-title">{like.title}</p>
      {!changing ? (
        <p className="share-where">
          In <strong>{where}</strong>{" "}
          <button type="button" className="text-button" onClick={() => setChanging(true)}>
            Change
          </button>
        </p>
      ) : (
        <div className="share-change">
          <label className="field">
            <span>List</span>
            <select value={category} onChange={(e) => pickCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {sections && (
            <label className="field">
              <span>Section</span>
              <select value={section ?? ""} onChange={(e) => setSection(e.target.value)}>
                {sections.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="solid-button" disabled={saving} onClick={save}>
            {saving ? "Saving…" : "Save"}
          </button>
          {error && <p className="share-title">{error}</p>}
        </div>
      )}
      <Link className={changing ? "text-button" : "solid-button"} href="/">
        Open Liked
      </Link>
    </div>
  );
}
