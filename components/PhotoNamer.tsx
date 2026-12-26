"use client";

import { useEffect, useRef, useState } from "react";
import { guessCategory, kindFor } from "@/lib/categorize";
import { CATEGORIES, type Category, type Like } from "@/lib/types";

const LISTS = [...CATEGORIES].filter((c) => c !== "Other").sort((a, b) => a.localeCompare(b));

/**
 * "What is it?" for a photo you just added: a name, and a tap on its list.
 * The name decides the section too ("silver hoops" → Closet › Jewelry).
 */
export function PhotoNamer({
  likeId,
  photo,
  asDialog = true,
  onSaved,
  onClose,
}: {
  likeId: string;
  photo: string | null;
  asDialog?: boolean;
  onSaved: (like: Like) => void;
  onClose?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guess = guessCategory(name);

  useEffect(() => {
    if (asDialog && !ref.current?.open) ref.current?.showModal();
  }, [asDialog]);

  async function save(category: Category) {
    setBusy(true);
    setError(null);
    const title = name.trim() || "Photo";
    const res = await fetch(`/api/likes/${likeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, title, kind: kindFor(category, title) }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Couldn’t save that. Try again.");
    onSaved((await res.json()) as Like);
    ref.current?.close();
  }

  const body = (
    <div className={asDialog ? "dialog-body photo-namer" : "photo-namer"}>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="photo-namer-img" src={`/api/photo/${photo}`} alt="" />
      )}
      <label className="field">
        <span>What is it?</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Silver hoops from the market in Lisbon"
          autoFocus
          maxLength={200}
          onKeyDown={(e) => e.key === "Enter" && guess && (e.preventDefault(), save(guess))}
        />
      </label>
      {guess && (
        <button type="button" className="solid-button" disabled={busy} onClick={() => save(guess)}>
          Save to {guess}
        </button>
      )}
      <p className="muted">{guess ? "Or pick another list:" : "Tap its list to save:"}</p>
      <div className="chips photo-namer-cats" role="group" aria-label="List">
        {LISTS.map((c) => (
          <button key={c} type="button" className={`chip ${guess === c ? "is-on" : ""}`} disabled={busy} onClick={() => save(c)}>
            {c}
          </button>
        ))}
      </div>
      {error && <p className="auth-error">{error}</p>}
    </div>
  );

  if (!asDialog) return body;
  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      {body}
    </dialog>
  );
}
