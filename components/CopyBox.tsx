"use client";

import { useState } from "react";

/** A value with a Copy button (your invite link, your phone key). */
export function CopyBox({ value, label, secret }: { value: string; label: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);
  return (
    <div className="copybox">
      <span className="copybox-label">{label}</span>
      <code className="copybox-value">{shown ? value : "•".repeat(24)}</code>
      {secret && !shown && (
        <button type="button" className="text-button" onClick={() => setShown(true)}>
          Show
        </button>
      )}
      <button
        type="button"
        className="solid-button"
        onClick={async () => {
          await navigator.clipboard.writeText(value).catch(() => null);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
