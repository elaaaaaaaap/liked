import Link from "next/link";

/** Where the photo shortcut lands when an upload didn't work, with what to fix. */
export default async function Problem({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <p className="welcome-tagline">That photo didn’t save.</p>
      <p className="auth-note">{(m ?? "Something went wrong. Try again.").slice(0, 300)}</p>
      <Link className="solid-button" href="/add-button">
        See the shortcut steps
      </Link>
    </main>
  );
}
