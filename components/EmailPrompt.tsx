"use client";

import { useState } from "react";

/** For accounts made before emails were asked for. */
export function EmailPrompt() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (done) return null;
  return (
    <form
      className="email-prompt"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const email = new FormData(e.currentTarget).get("email");
        const res = await fetch("/api/me/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
        const data = (await res?.json().catch(() => ({}))) as { error?: string };
        if (!res?.ok) return setError(data?.error ?? "Couldn’t save that.");
        setDone(true);
      }}
    >
      <span>Add your email, so you can reset your password if you ever forget it.</span>
      <input name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
      <button className="solid-button" type="submit">
        Save
      </button>
      {error && <p className="auth-error">{error}</p>}
    </form>
  );
}
