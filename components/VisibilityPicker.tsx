"use client";

import { useState } from "react";
import { VISIBILITY_LABEL, type Visibility } from "@/lib/types";

const ORDER: Visibility[] = ["private", "family", "public"];

/** Who can see this list: only you, your followers, or anyone. */
export function VisibilityPicker({ category, initial, onChange }: { category: string; initial: Visibility; onChange?: (v: Visibility) => void }) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  async function choose(v: Visibility) {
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
    <div className="visibility" role="radiogroup" aria-label={`Who can see ${category}`}>
      <span className="visibility-label">Who can see this list</span>
      <div className="seg">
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
      <span className="visibility-hint">{VISIBILITY_LABEL[value].hint}</span>
    </div>
  );
}
