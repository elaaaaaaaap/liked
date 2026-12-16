"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Mode = "signin" | "signup" | "forgot";

export function AuthForm({ invite, start = "signin" }: { invite?: string; start?: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(start);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    const endpoint = mode === "signin" ? "/api/auth/login" : mode === "signup" ? "/api/auth/signup" : "/api/auth/forgot";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...Object.fromEntries(form), invite }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "Something went wrong. Please try again.");
    if (mode === "forgot") return setSent(true);
    router.push(mode === "signup" && invite ? "/feed" : "/");
    router.refresh();
  }

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
    setSent(false);
  };

  if (mode === "forgot" && sent) {
    return (
      <div className="auth">
        <p className="auth-note">If there’s an account with that email, a link to choose a new password is on its way. It works for an hour.</p>
        <button type="button" className="auth-switch" onClick={() => switchTo("signin")}>
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form
      className="auth"
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {mode === "signup" && (
        <label className="field">
          <span>Your name</span>
          <input name="name" autoComplete="name" />
        </label>
      )}
      {mode !== "signin" && (
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>
      )}
      {mode !== "forgot" && (
        <label className="field">
          <span>{mode === "signin" ? "Username or email" : "Username"}</span>
          <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </label>
      )}
      {mode !== "forgot" && (
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={mode === "signup" ? 8 : undefined} />
        </label>
      )}
      {mode === "forgot" && <p className="auth-note">We’ll email you a link to choose a new password.</p>}
      {error && <p className="auth-error">{error}</p>}
      <button className="solid-button" type="submit" disabled={busy}>
        {busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
      </button>
      {mode === "signin" && (
        <button type="button" className="auth-switch" onClick={() => switchTo("forgot")}>
          Forgot your password?
        </button>
      )}
      <button type="button" className="auth-switch" onClick={() => switchTo(mode === "signup" ? "signin" : "signup")}>
        {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
      </button>
    </form>
  );
}
