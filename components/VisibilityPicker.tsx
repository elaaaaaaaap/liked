"use client";

import { useState } from "react";
import { VISIBILITY_LABEL, type Visibility } from "@/lib/types";

const ORDER: Visibility[] = ["private", "family", "public"];

/**
 * Who can see this list: only you, your family, or all your followers.
 * For a section ("Closet › Jewelry"), there's a fourth choice: the same as its list.
 */
export function VisibilityPicker({
  category,
  initial,
  inherited,
  onChange,
}: {
  /** "Closet", or "Closet › Jewelry" for a section. */
  category: string;
  /** Its own setting; null for a section that follows its list. */
  initial: Visibility | null;
  /** For a section: its list's setting, which it follows when it has none of its own. */
  inherited?: Visibility;
  onChange?: (v: Visibility | null) => void;
}) {
  const [value, setValue] = useState<Visibility | null>(initial);
  const [saving, setSaving] = useState(false);
  const [list, section] = category.split(" › ");
  const isSection = section !== undefined && inherited !== undefined;
  const effective = value ?? inherited ?? "family";

  async function choose(v: Visibility | null) {
    if (v === value) return;
    const before = value;
    setValue(v);
    setSaving(true);
    const res = await fetch("/api/me/visibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, visibility: v }) }).catch(() => null);
    setSaving(false);
    if (!res?.ok) setValue(before);
    else onChange?.(v);
  }

  return (
    <div className="visibility" role="radiogroup" aria-label={`Who can see ${section ?? list}`}>
      <span className="visibility-label">{isSection ? `Who can see ${section}` : "Who can see this list"}</span>
      <div className="seg">
        {isSection && (
          <button
            type="button"
            role="radio"
            aria-checked={value === null}
            className={`seg-item ${value === null ? "is-active" : ""}`}
            title={`Follows ${list}: ${VISIBILITY_LABEL[inherited].label}`}
            disabled={saving}
            onClick={() => choose(null)}
          >
            Same as {list}
          </button>
        )}
        {ORDER.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={`seg-item ${value === v ? "is-active" : ""}`}
            title={VISIBILITY_LABEL[v].hint}
            disabled={saving}
            onClick={() => choose(v)}
          >
            {VISIBILITY_LABEL[v].label}
          </button>
        ))}
      </div>
      <span className="visibility-hint">
        {isSection && value === null ? `${VISIBILITY_LABEL[effective].label}, like ${list}. ` : ""}
        {VISIBILITY_LABEL[effective].hint}
      </span>
    </div>
  );
}
