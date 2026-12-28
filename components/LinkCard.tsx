"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { DONE_LABEL, hasTick, type Like } from "@/lib/types";
import { uncropped } from "@/lib/imageUrl";
import { InstagramMark, isInstagram } from "./InstagramMark";
import { CommentIcon } from "./CommentIcon";
import { isOwnPhotoLink, PhotoViewer } from "./PhotoViewer";

const proxied = (src: string) => `/api/image?u=${encodeURIComponent(src)}`;

function subtitle(l: Like): string {
  const where = l.location && l.location !== l.brand ? l.location : null;
  return [l.kind, where].filter(Boolean).join(" · ");
}

/**
 * Things you buy are shown whole, never cropped: shop photos are often square or wide, and cropping
 * them to the card cut off the product (the "zoomed in" look). Places, stays and people still fill the card.
 */
const WHOLE = new Set(["Closet", "Beauty", "Home", "Kids", "Gifts", "Brands", "Pantry", "Wine", "Wellness", "Books", "Film & TV", "Audio", "Art", "Other"]);

/** "3 Dec", or "3 Dec 2025" when it isn't this year. */
function addedOn(at: number) {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function LinkCard({
  like,
  onEdit,
  onDelete,
  onToggleDone,
  onSaveNote,
  priceLabel,
  selectable,
  selected,
  onToggle,
  rank,
  onRerank,
  onHeart,
  hearted,
  onComments,
  commentCount = 0,
  photosPublic = false,
}: {
  like: Like;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggleDone?: () => void;
  onSaveNote?: (note: string | null) => void;
  /** The price as shown, e.g. converted to dollars. */
  priceLabel?: string | null;
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  /** Score out of 10 and place in its category's ranking. */
  rank?: { score: number; place: number; of: number; group: string };
  onRerank?: () => void;
  /** On someone else's likes: save it to your own Liked. */
  onHeart?: () => void;
  hearted?: boolean;
  onComments?: () => void;
  /** The owner's photo-only posts are shared anyway. */
  photosPublic?: boolean;
  commentCount?: number;
}) {
  // Try the photo directly; if the shop blocks that, retry through our server, then give up.
  const [source, setSource] = useState<"direct" | "proxy" | "none">(
    like.image ? "direct" : "none",
  );
  const [wide, setWide] = useState(false);
  const meta = subtitle(like);
  const tick = DONE_LABEL[like.category] ?? DONE_LABEL.Other;
  const done = !!like.doneAt;
  const [noting, setNoting] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [draft, setDraft] = useState(like.note ?? "");
  const saveNote = () => {
    setNoting(false);
    const next = draft.trim() || null;
    if (next !== (like.note ?? null)) onSaveNote?.(next);
  };
  return (
    <>
    {viewing && <PhotoViewer src={like.photos?.length ? `/api/photo/${like.photos[0]}` : like.url} title={like.title} onClose={() => setViewing(false)} />}
    <article
      id={`like-${like.id}`}
      className={`card ${selectable ? "is-selectable" : ""} ${selected ? "is-selected" : ""}`}
    >
      <a
        className="card-link"
        href={like.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-pressed={selectable ? !!selected : undefined}
        onClick={(e) => {
          if (!selectable) {
            // Your own uploaded photo has no web page: open it here, with a way back.
            if (isOwnPhotoLink(like.url)) {
              e.preventDefault();
              setViewing(true);
            }
            return;
          }
          e.preventDefault();
          onToggle?.();
        }}
      >
        {selectable && (
          <span className="card-check" aria-hidden="true">
            {selected ? "✓" : ""}
          </span>
        )}
        <div className="card-image">
          {done && !selectable && hasTick(like.category) && (
            <span className="card-badge" style={{ background: tick.color }}>
              ✓ {tick.label}
            </span>
          )}

          {onEdit && !selectable && (like.hidden || like.visibility === "private") && (
            <span className="card-hidden" title="Only you can see this">Only you</span>
          )}
          {onEdit && !selectable && !like.hidden && like.visibility !== "private" && !photosPublic && isOwnPhotoLink(like.url) && (
            <span className="card-hidden" title="Photos without a link stay private. Add a link with Edit to share it.">Only you</span>
          )}
          {isInstagram(like.url) && !selectable && <InstagramMark />}
          {like.photos?.length ? (
            <Slides ids={like.photos} />
          ) : like.image && source !== "none" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={source === "direct" ? uncropped(like.image)! : proxied(uncropped(like.image)!)}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className={WHOLE.has(like.category) && !/^(styling|workout)$/i.test(like.kind ?? "") ? "is-whole" : undefined}
              onLoad={(e) => {
                // A wide picture (a banner, a room shot) shows whole rather than cut down to a sliver.
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                setWide(w / Math.max(1, h) > 1.25);
              }}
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
            {(priceLabel ?? like.price) && (
              <span className="card-price" title={priceLabel && priceLabel !== like.price ? `${like.price} on the shop’s site` : undefined}>
                {priceLabel ?? like.price}
              </span>
            )}
          </p>
          {like.addedAt > 0 && <p className="card-date">Added {addedOn(like.addedAt)}</p>}
        </div>
      </a>
      {/* Saved from someone: tag whoever found it first (outside the card's link, so it opens their profile). */}
      {like.savedFrom && !selectable && (
        <Link href={`/${like.savedFrom}`} className="card-from">
          from @{like.savedFrom}
        </Link>
      )}
      {/* Your own things only show comments when there are some; other people's can always be commented on. */}
      {onComments && !selectable && (commentCount > 0 || !onEdit) && (
        <button type="button" className={`card-comments ${commentCount ? "has-comments" : ""}`} onClick={onComments}>
          <CommentIcon />
          {onEdit ? `See comments (${commentCount})` : commentCount ? `${commentCount} comment${commentCount === 1 ? "" : "s"}` : "Comment"}
        </button>
      )}
      {rank && !selectable && (
        <button
          type="button"
          className="card-score"
          onClick={onRerank}
          disabled={!onRerank}
          title={`#${rank.place} of ${rank.of} in ${rank.group}${onRerank ? " · click to re-rank" : ""}`}
          aria-label={`Score ${rank.score.toFixed(1)}, number ${rank.place} of ${rank.of}${onRerank ? ". Re-rank" : ""}`}
        >
          {rank.score.toFixed(1)}
        </button>
      )}
      {onSaveNote && !selectable && !noting && (
        <button
          className={`card-note-btn ${like.note ? "has-note" : ""}`}
          onClick={() => {
            setDraft(like.note ?? "");
            setNoting(true);
          }}
          aria-label={like.note ? "Edit note" : "Add a note"}
          title={like.note ? "Edit note" : "Add a note"}
        >
          ✎
        </button>
      )}
      {noting ? (
        <div className="card-note-edit">
          <textarea
            autoFocus
            rows={3}
            maxLength={500}
            placeholder="Add a note — everyone who can see your likes will see it"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                saveNote();
              }
              if (e.key === "Escape") setNoting(false);
            }}
          />
          <div className="card-note-actions">
            <button className="text-button" onClick={() => setNoting(false)}>
              Cancel
            </button>
            <button className="solid-button small" onClick={saveNote}>
              Save
            </button>
          </div>
        </div>
      ) : (
        like.note && <p className="card-note">{like.note}</p>
      )}
      {onToggleDone && hasTick(like.category) && (
        <button
          className={`card-tick ${done ? "is-done" : ""}`}
          onClick={onToggleDone}
          aria-pressed={done}
          aria-label={
            done
              ? `Untick ${tick.label.toLowerCase()}`
              : `Mark as ${tick.label.toLowerCase()}`
          }
          title={
            done
              ? `Untick “${tick.label}”`
              : `Mark as ${tick.label.toLowerCase()}`
          }
          style={
            done
              ? { background: tick.color, borderColor: tick.color }
              : undefined
          }
        >
          ✓
        </button>
      )}
      {onHeart && !selectable && (
        <div className="card-actions">
          <button
            className={`card-heart ${hearted ? "is-on" : ""}`}
            onClick={() => onHeart()}
            aria-pressed={!!hearted}
            aria-label={hearted ? `Un-like ${like.title}` : `Save ${like.title} to your Liked`}
            title={hearted ? "In your Liked · tap to un-like" : "Save to your Liked"}
          >
            {hearted ? "♥" : "♡"}
          </button>
        </div>
      )}
      {(onEdit || onDelete) && (
        <div className="card-actions">
          {onEdit && (
            <button
              className="card-edit"
              onClick={onEdit}
              aria-label={`Edit ${like.title}`}
            >
              Edit
            </button>
          )}
          {onDelete && (
            <button
              className="card-delete"
              onClick={onDelete}
              aria-label={`Delete ${like.title}`}
              title="Delete"
            >
              ×
            </button>
          )}
        </div>
      )}
    </article>
    </>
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

/** Your own photos: swipe (or use the arrows) to go through them. */
function Slides({ ids }: { ids: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (e: React.MouseEvent, step: number) => {
    e.preventDefault();
    e.stopPropagation();
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(ids.length - 1, at + step));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };
  return (
    <>
      <div
        ref={track}
        className="slides"
        onScroll={(e) => {
          const el = e.currentTarget;
          setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {ids.map((id, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={id} src={`/api/photo/${id}`} alt="" loading={i === 0 ? "eager" : "lazy"} draggable={false} />
        ))}
      </div>
      {ids.length > 1 && (
        <>
          {at > 0 && (
            <button type="button" className="slide-arrow is-prev" aria-label="Previous photo" onClick={(e) => go(e, -1)}>
              ‹
            </button>
          )}
          {at < ids.length - 1 && (
            <button type="button" className="slide-arrow is-next" aria-label="Next photo" onClick={(e) => go(e, 1)}>
              ›
            </button>
          )}
          <span className="slide-dots" aria-hidden="true">
            {ids.map((id, i) => (
              <span key={id} className={i === at ? "is-on" : ""} />
            ))}
          </span>
        </>
      )}
    </>
  );
}
