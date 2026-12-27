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

interface Tag {
  username: string;
  name: string;
  avatarV?: number | null;
}

/** A comment's words, with each @username a link to that person. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(@[a-z0-9_.]{2,30})/i);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^@([a-z0-9_.]{2,30})$/i);
        // Not a tag inside an email address ("ela@gmail.com").
        if (!m || /[\w@]$/.test(parts[i - 1] ?? "")) return p;
        const username = m[1].replace(/\.+$/, "");
        return (
          <Link key={i} href={`/${username}`} className="comment-tag" onClick={(e) => e.stopPropagation()}>
            @{username}
          </Link>
        );
      })}
    </>
  );
}

// People you can tag: those you follow and those who follow you, fetched once per visit.
let tagPeople: Promise<Tag[]> | null = null;
function peopleToTag(): Promise<Tag[]> {
  tagPeople ??= fetch("/api/people", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { following?: Tag[]; followers?: Tag[] } | null) => {
      const all = new Map<string, Tag>();
      for (const p of [...(d?.following ?? []), ...(d?.followers ?? [])]) all.set(p.username, p);
      return [...all.values()];
    })
    .catch(() => []);
  return tagPeople;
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
  const input = useRef<HTMLInputElement>(null);
  const [people, setPeople] = useState<Tag[]>([]);
  // The @word being typed, if any: suggestions show for it.
  const [tagging, setTagging] = useState<string | null>(null);
  useEffect(() => {
    peopleToTag().then(setPeople);
  }, []);

  function typed(value: string) {
    setText(value);
    const caret = input.current?.selectionStart ?? value.length;
    const m = value.slice(0, caret).match(/(?:^|\s)@([\w.]*)$/);
    setTagging(m ? m[1].toLowerCase() : null);
  }

  function tag(username: string) {
    const el = input.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@[\w.]*$/, `@${username} `);
    const next = before + text.slice(caret);
    setText(next);
    setTagging(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  // Everyone else on Liked who matches, looked up as you type (your own people come first).
  const [found, setFound] = useState<Tag[]>([]);
  useEffect(() => {
    if (!tagging) return setFound([]);
    const t = setTimeout(() => {
      fetch(`/api/people?q=${encodeURIComponent(tagging)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { results?: Tag[] } | null) => setFound(d?.results ?? []))
        .catch(() => setFound([]));
    }, 200);
    return () => clearTimeout(t);
  }, [tagging]);

  const matches = (p: Tag) => !tagging || p.username.toLowerCase().startsWith(tagging) || p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(tagging));
  const suggestions =
    tagging === null
      ? []
      : [...people.filter(matches), ...found.filter((f) => !people.some((p) => p.username === f.username))].slice(0, 5);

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
                <Body text={c.body} /> <span className="comment-time">{ago(c.at)}</span>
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
          {suggestions.length > 0 && (
            <ul className="tag-list" role="listbox" aria-label="Tag someone">
              {suggestions.map((p) => (
                <li key={p.username}>
                  <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => tag(p.username)}>
                    <Avatar username={p.username} name={p.name} v={p.avatarV ?? null} size={24} />
                    <span className="tag-name">{p.name}</span>
                    <span className="tag-handle">@{p.username}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={input}
            value={text}
            onChange={(e) => typed(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && suggestions.length) {
                e.preventDefault();
                tag(suggestions[0].username);
              } else if (e.key === "Escape" && suggestions.length) {
                e.preventDefault();
                setTagging(null);
              }
            }}
            placeholder="Add a comment… type @ to tag someone"
            maxLength={1000}
          />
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
          <strong>{c.author.name}</strong> <Body text={c.body} />
        </li>
      ))}
    </ul>
  );
}
