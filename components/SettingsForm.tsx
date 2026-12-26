"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "./Avatar";
import type { ProfileDetails } from "@/lib/server/auth";

async function post(url: string, data: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(() => null);
  const out = (await res?.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  return res?.ok ? { ok: true as const, out } : { ok: false as const, error: out?.error ?? "Something went wrong. Try again." };
}

export function SettingsForm({
  founder,
  username,
  displayName,
  avatarV,
  details,
  emailed,
}: {
  founder?: boolean;
  username: string;
  displayName: string;
  avatarV: number | null;
  details: ProfileDetails;
  emailed: boolean;
}) {
  const router = useRouter();
  const [d, setD] = useState(details);
  const [profileMsg, setProfileMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [name, setName] = useState(username);
  const [userMsg, setUserMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);

  return (
    <div className="settings">
      <section className="settings-block">
        <h2 className="prose-head">Your profile</h2>
        <ProfilePhoto username={username} name={displayName} initial={avatarV} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await post("/api/me/profile", d);
            setProfileMsg(r.ok ? { text: "Saved." } : { text: r.error, error: true });
            if (r.ok) router.refresh();
          }}
        >
          <label className="field">
            <span>Name</span>
            <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={60} />
          </label>
          <label className="field">
            <span>About you</span>
            <textarea
              value={d.bio ?? ""}
              onChange={(e) => setD({ ...d, bio: e.target.value })}
              maxLength={300}
              rows={3}
              placeholder="A little about you: what you love, where you are…"
            />
            <small className="field-hint">{(d.bio ?? "").length}/300</small>
          </label>
          <label className="field">
            <span>Instagram</span>
            <input value={d.instagram ?? ""} onChange={(e) => setD({ ...d, instagram: e.target.value })} placeholder="@yourname" autoCapitalize="none" spellCheck={false} />
          </label>
          <label className="field">
            <span>TikTok</span>
            <input value={d.tiktok ?? ""} onChange={(e) => setD({ ...d, tiktok: e.target.value })} placeholder="@yourname" autoCapitalize="none" spellCheck={false} />
          </label>
          <button className="solid-button" type="submit">
            Save profile
          </button>
          {profileMsg && <p className={profileMsg.error ? "auth-error" : "auth-note"}>{profileMsg.text}</p>}
        </form>
      </section>

      <section className="settings-block">
        <h2 className="prose-head">Username</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (name.trim().toLowerCase().replace(/^@/, "") === username) return;
            const r = await post("/api/me/username", { username: name });
            setUserMsg(
              r.ok
                ? { text: `You’re now @${r.out.username}. Your profile and invite links have changed, so send people the new ones.` }
                : { text: r.error, error: true },
            );
            if (r.ok) router.refresh();
          }}
        >
          <label className="field">
            <span>Username</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" spellCheck={false} />
          </label>
          <button className="solid-button" type="submit">
            Change username
          </button>
          {userMsg && <p className={userMsg.error ? "auth-error" : "auth-note"}>{userMsg.text}</p>}
        </form>
        {!emailed && <p className="muted">Add your email at the top of My likes, so you can reset your password if you forget it.</p>}
      </section>

      {founder && <HelpSignIn />}

      <section className="settings-block danger-zone">
        <h2 className="prose-head">Delete your account</h2>
        <p className="auth-note">
          This deletes your account and everything in it: your likes, photos, rankings, notes and follows. It can’t be undone. Download
          a backup first if you want to keep a copy.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (confirmText.trim().toLowerCase() !== username) return setDeleteMsg(`Type ${username} to confirm.`);
            const r = await post("/api/me/delete", { password });
            if (!r.ok) return setDeleteMsg(r.error);
            window.location.href = "/welcome";
          }}
        >
          <label className="field">
            <span>Type your username ({username}) to confirm</span>
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoCapitalize="none" spellCheck={false} />
          </label>
          <label className="field">
            <span>Your password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button className="solid-button danger" type="submit" disabled={!password || confirmText.trim().toLowerCase() !== username}>
            Delete my account
          </button>
          {deleteMsg && <p className="auth-error">{deleteMsg}</p>}
        </form>
      </section>
    </div>
  );
}

/** Founder only: set a new password for someone who's locked out. */
function HelpSignIn() {
  const [who, setWho] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  return (
    <section className="settings-block">
      <h2 className="prose-head">Reset someone&rsquo;s password</h2>
      <p className="muted">For family who are locked out. Only you can see this.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(null);
          const res = await fetch("/api/admin/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ who, password: pw }) }).catch(() => null);
          const out = res ? await res.json().catch(() => ({})) : {};
          if (res?.ok) {
            setMsg({ text: `Done. @${out.username} can sign in with the new password now.` });
            setPw("");
          } else setMsg({ text: out.error ?? "That didn’t work. Try again.", error: true });
        }}
      >
        <label className="field">
          <span>Their email or username</span>
          <input value={who} onChange={(e) => setWho(e.target.value)} autoCapitalize="none" spellCheck={false} />
        </label>
        <label className="field">
          <span>New password</span>
          <input value={pw} onChange={(e) => setPw(e.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false} />
        </label>
        <button className="solid-button" type="submit" disabled={!who.trim() || pw.length < 8}>
          Set password
        </button>
        {msg && <p className={msg.error ? "auth-error" : "auth-note"}>{msg.text}</p>}
      </form>
    </section>
  );
}

/** Your photo, with a way to remove it (changing it happens by tapping it on your page). */
function ProfilePhoto({ username, name, initial }: { username: string; name: string; initial: number | null }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <div className="settings-photo">
      <Avatar username={username} name={name} v={v} size={64} />
      <div>
        <p className="muted">{v ? "To change your photo, tap it on your page." : "Add a photo by tapping the circle on your page."}</p>
        {v && (
          <button
            type="button"
            className="text-button danger"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Remove your profile photo?")) return;
              setBusy(true);
              await fetch("/api/me/avatar", { method: "DELETE" }).catch(() => null);
              setV(null);
              setBusy(false);
              router.refresh();
            }}
          >
            Remove photo
          </button>
        )}
      </div>
    </div>
  );
}
