"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "./Avatar";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Shrinks a photo to a 400×400 square JPEG in the browser, cropped from the centre. */
async function squareJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 400;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 400, 400);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function ProfileHead({
  person,
  stats,
  editable,
  children,
}: {
  person: { username: string; name: string; avatarV?: number | null; bio?: string | null; instagram?: string | null; tiktok?: string | null };
  stats: { likes: number; followers: number; following: number };
  /** Your own profile: the photo can be changed. */
  editable?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [v, setV] = useState(person.avatarV ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const image = await squareJpeg(file);
      const res = await fetch("/api/me/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image }) });
      const data = (await res.json()) as { avatarV?: number | null; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Couldn’t save that photo.");
      setV(data.avatarV ?? null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn’t use that photo.");
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    await fetch("/api/me/avatar", { method: "DELETE" }).catch(() => null);
    setV(null);
    setBusy(false);
    router.refresh();
  }

  const followLink = (n: number, word: string) =>
    editable ? (
      <Link href="/people" className="profile-stat">
        {word === "following" ? `${n} following` : plural(n, word)}
      </Link>
    ) : (
      <span>{word === "following" ? `${n} following` : plural(n, word)}</span>
    );

  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    if (!zoom) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setZoom(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [zoom]);

  return (
    <div className="profile-head">
      <div className="profile-who">
        {editable ? (
          <button
            type="button"
            className={`profile-photo ${busy ? "is-busy" : ""}`}
            onClick={() => input.current?.click()}
            aria-label={v ? "Change profile photo" : "Add a profile photo"}
            title={v ? "Change photo" : "Add a photo"}
          >
            <Avatar username={person.username} name={person.name} v={v} size={84} />
            <span className="profile-photo-edit">{v ? "Change" : "Add photo"}</span>
          </button>
        ) : v ? (
          <button type="button" className="profile-photo is-zoomable" onClick={() => setZoom(true)} aria-label={`See ${person.name}'s photo`}>
            <Avatar username={person.username} name={person.name} v={v} size={84} />
          </button>
        ) : (
          <Avatar username={person.username} name={person.name} v={v} size={84} />
        )}
        {zoom && v && (
          <div className="photo-zoom" role="dialog" aria-label={`${person.name}'s photo`} onClick={() => setZoom(false)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/avatar/${encodeURIComponent(person.username)}?v=${v}`} alt={person.name} />
          </div>
        )}
        <div>
          <p className="profile-name">{person.name}</p>
          <p className="profile-handle-compact">@{person.username}</p>
          <p className="profile-meta">
            @{person.username} · {plural(stats.likes, "like")} · {followLink(stats.followers, "follower")} · {followLink(stats.following, "following")}
          </p>
          {person.bio && <p className="profile-bio">{person.bio}</p>}
          {(person.instagram || person.tiktok) && (
            <p className="profile-links">
              {person.instagram && (
                <a href={`https://www.instagram.com/${person.instagram}/`} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              )}
              {person.tiktok && (
                <a href={`https://www.tiktok.com/@${person.tiktok}`} target="_blank" rel="noopener noreferrer">
                  TikTok
                </a>
              )}
            </p>
          )}
          {editable && (
            <p className="profile-actions">
              <a className="text-button" href="/settings">
                {person.bio ? "Edit profile" : "Add a bio"}
              </a>
              {v && (
                <button
                  type="button"
                  className="text-button profile-remove-photo"
                  disabled={busy}
                  onClick={() => window.confirm("Remove your profile photo?") && removePhoto()}
                >
                  Remove photo
                </button>
              )}
            </p>
          )}
          {error && <p className="profile-error">{error}</p>}
        </div>
      </div>
      {children}
      {editable && (
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload(file);
          }}
        />
      )}
    </div>
  );
}
