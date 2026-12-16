"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** The reset token is in the link's #fragment, so it never reaches server logs. */
export function ResetForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="auth"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const password = new FormData(e.currentTarget).get("password");
        const res = await fetch("/api/auth/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: location.hash.slice(1), password }),
        }).catch(() => null);
        const data = (await res?.json().catch(() => ({}))) as { error?: string };
        setBusy(false);
        if (!res?.ok) return setError(data?.error ?? "Something went wrong.");
        history.replaceState(null, "", "/reset");
        router.push("/");
        router.refresh();
      }}
    >
      <label className="field">
        <span>New password</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      {error && <p className="auth-error">{error}</p>}
      <button className="solid-button" type="submit" disabled={busy}>
        {busy ? "One moment…" : "Save password"}
      </button>
    </form>
  );
}
