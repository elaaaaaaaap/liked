import Link from "next/link";
import { ClipSaver } from "@/components/ClipSaver";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add to Liked" };

export default async function ClipPage() {
  const me = await viewer();
  return (
    <main className="clip">
      <p className="clip-logo">Liked.</p>
      {me ? (
        <ClipSaver />
      ) : (
        <div className="clip-body">
          <p className="clip-title">Sign in first</p>
          <p className="muted">Sign in to Liked in this window, then click the button on the page again.</p>
          <Link className="solid-button" href="/welcome">
            Sign in
          </Link>
        </div>
      )}
    </main>
  );
}
