"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, type Category, type Like } from "@/lib/types";

export function NewPhotoForm({ like }: { like: Like }) {
  const router = useRouter();
  const [title, setTitle] = useState(like.title === "New photo" ? "" : like.title);
  const [category, setCategory] = useState<Category | null>(like.category === "Other" ? null : like.category);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(cat: Category) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/likes/${like.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: cat, title: title.trim() || "Photo" }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Couldn’t save that. Try again.");
    router.push("/");
    router.refresh();
  }

  return (
    <div className="new-photo-body">
      {like.photos?.[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="new-photo-img" src={`/api/photo/${like.photos[0]}`} alt="" />
      )}
      <p className="welcome-tagline">Saved to Liked ♥ What is it?</p>
      <label className="field">
        <span>Name (optional)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The bag from the market in Lisbon" />
      </label>
      <div className="new-photo-cats" role="group" aria-label="Category">
        {[...CATEGORIES].sort((a, b) => a.localeCompare(b)).map((c) => (
          <button
            key={c}
            type="button"
            className={`chip ${category === c ? "is-on" : ""}`}
            disabled={busy}
            onClick={() => {
              setCategory(c);
              save(c);
            }}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="muted">Tap a category to save. You can change anything later with Edit.</p>
      {error && <p className="auth-error">{error}</p>}
    </div>
  );
}
