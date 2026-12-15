"use client";

import { useState } from "react";
import type { Like } from "@/lib/types";

const proxied = (src: string) => `/api/image?u=${encodeURIComponent(src)}`;

function subtitle(l: Like): string {
  const where = l.location && l.location !== l.brand ? l.location : null;
  return [l.kind, where].filter(Boolean).join(" · ");
}

export function LinkCard({
  like,
  onEdit,
  onDelete,
  selectable,
  selected,
  onToggle,
}: {
  like: Like;
  onEdit?: () => void;
  onDelete?: () => void;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
}) {
  // Try the photo directly; if the shop blocks that, retry through our server, then give up.
  const [source, setSource] = useState<"direct" | "proxy" | "none">(like.image ? "direct" : "none");
  const meta = subtitle(like);
  return (
    <article className={`card ${selectable ? "is-selectable" : ""} ${selected ? "is-selected" : ""}`}>
      <a
        className="card-link"
        href={like.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-pressed={selectable ? !!selected : undefined}
        onClick={(e) => {
          if (!selectable) return;
          e.preventDefault();
          onToggle?.();
        }}
      >
        {selectable && <span className="card-check" aria-hidden="true">{selected ? "✓" : ""}</span>}
        <div className="card-image">
          {like.image && source !== "none" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={source === "direct" ? like.image : proxied(like.image)}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setSource(source === "direct" ? "proxy" : "none")}
            />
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
      {(onEdit || onDelete) && (
        <div className="card-actions">
          {onEdit && (
            <button className="card-edit" onClick={onEdit} aria-label={`Edit ${like.title}`}>
              Edit
            </button>
          )}
          {onDelete && (
            <button className="card-delete" onClick={onDelete} aria-label={`Delete ${like.title}`} title="Delete">
              ×
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function LoadingCard() {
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
