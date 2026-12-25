"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";

interface Comment {
  id: string;
  body: string;
  at: number;
  author: { username: string; name: string; avatarV: number | null };
  canDelete: boolean;
}

function ago(at: number) {
  const m = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d}d` : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** The comments on one like, with a box to add yours. */
export function CommentsDialog({ likeId, title, onClose, onCount }: { likeId: string; title: string; onClose: () => void; onCount?: (n: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    fetch(`/api/likes/${likeId}/comments`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((l: Comment[]) => setList(l))
      .catch(() => setList([]));
  }, [likeId]);

  const update = (l: Comment[]) => {
    setList(l);
    onCount?.(l.length);
  };

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/likes/${likeId}/comments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "Couldn’t post that. Try again.");
    setText("");
    update(data as Comment[]);
  }

  async function remove(id: string) {
    await fetch(`/api/comments/${id}`, { method: "DELETE" }).catch(() => null);
    update((list ?? []).filter((c) => c.id !== id));
  }

  return (
    <dialog ref={ref} className="dialog comments-dialog" onClose={onClose}>
      <div className="dialog-body">
        <h2 className="dialog-title">Comments</h2>
        <p className="comments-on">{title}</p>
        <ul className="comment-list">
          {list === null && <li className="comment-empty">Loading…</li>}
          {list?.length === 0 && <li className="comment-empty">No comments yet. Say something nice.</li>}
          {list?.map((c) => (
            <li key={c.id} className="comment">
              <Link href={`/${c.author.username}`} className="comment-avatar">
                <Avatar username={c.author.username} name={c.author.name} v={c.author.avatarV} size={30} />
              </Link>
              <p className="comment-text">
                <Link href={`/${c.author.username}`}>
                  <strong>{c.author.name}</strong>
                </Link>{" "}
                {c.body} <span className="comment-time">{ago(c.at)}</span>
              </p>
              <button type="button" className="comment-reply" onClick={() => setText((t) => (t.startsWith(`@${c.author.username} `) ? t : `@${c.author.username} ${t}`))}>
                Reply
              </button>
              {c.canDelete && (
                <button type="button" className="comment-delete" aria-label="Delete comment" onClick={() => remove(c.id)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        <form
          className="comment-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment…" maxLength={1000} />
          <button className="solid-button" type="submit" disabled={busy || !text.trim()}>
            {busy ? "…" : "Post"}
          </button>
        </form>
        {error && <p className="auth-error">{error}</p>}
        <div className="dialog-actions">
          <span className="spacer" />
          <button type="button" className="text-button" onClick={() => ref.current?.close()}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** The latest two comments, shown under a post in the feed. */
export function CommentsPreview({ likeId, onOpen }: { likeId: string; onOpen: () => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  useEffect(() => {
    fetch(`/api/likes/${likeId}/comments`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((l: Comment[]) => setList(l))
      .catch(() => setList([]));
  }, [likeId]);
  if (!list?.length) return null;
  return (
    <ul className="comment-preview" onClick={onOpen}>
      {list.slice(-2).map((c) => (
        <li key={c.id}>
          <strong>{c.author.name}</strong> {c.body}
        </li>
      ))}
    </ul>
  );
}
