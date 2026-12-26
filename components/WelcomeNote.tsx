"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";

interface Note {
  me: string;
  from: { username: string; name: string; avatarV: number | null };
}

/** A one-time welcome from Liked's founder, shown to new members. */
export function WelcomeNote() {
  const [note, setNote] = useState<Note | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    fetch("/api/me/welcome", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.show && setNote(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (note && !ref.current?.open) ref.current?.showModal();
  }, [note]);

  if (!note) return null;
  const first = note.me.split(" ")[0].toLowerCase();
  const seen = () => {
    fetch("/api/me/welcome", { method: "POST" }).catch(() => {});
  };

  return (
    <dialog ref={ref} className="dialog welcome-note" onClose={seen}>
      <div className="dialog-body">
        <div className="welcome-from">
          <Avatar username={note.from.username} name={note.from.name} v={note.from.avatarV} size={56} />
          <span>A note from {note.from.name}</span>
        </div>
        <h2 className="dialog-title">hi {first}, welcome to liked ♥</h2>
        <p>
          i made this so we can all keep the things we love in one place, and see (and steal 👀) each other&rsquo;s finds.
        </p>
        <p>
          start by adding a few favourites, and choose who sees each list. you&rsquo;re following me, so my likes will show up in your feed.
        </p>
        <p className="welcome-sign">xx {note.from.name.split(" ")[0].toLowerCase()}</p>
        <div className="dialog-actions">
          <button type="button" className="solid-button" onClick={() => ref.current?.close()}>
            Let&rsquo;s go
          </button>
          <Link className="text-button" href={`/${note.from.username}`} onClick={() => ref.current?.close()}>
            See {note.from.name.split(" ")[0]}&rsquo;s likes
          </Link>
        </div>
      </div>
    </dialog>
  );
}
