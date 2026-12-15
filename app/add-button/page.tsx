import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AddButton } from "@/components/AddButton";
import { Sidebar } from "@/components/Sidebar";
import { bookmarkletHref } from "@/lib/bookmarklet";
import { clipToken } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function AddButtonPage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "liked-two.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const href = bookmarkletHref(`${proto}://${host}`, await clipToken(me.id));
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <header className="view-head">
          <h1 className="view-title">Add to Liked</h1>
        </header>
        <div className="prose">
          <p>
            A button for your browser’s bookmarks bar. On any product page — even shops that block Liked — click it, and the
            item is saved with its photo, name, brand and price.
          </p>
          <AddButton href={href} />
          <ol className="steps">
            <li>
              Show your bookmarks bar: press <kbd>⌘</kbd> <kbd>Shift</kbd> <kbd>B</kbd> on a Mac, or <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>B</kbd> on Windows.
            </li>
            <li>Drag the black button above onto the bar.</li>
            <li>On a page you like, click it. A small note in the corner says it’s saved — you stay on the page.</li>
          </ol>
          <p className="muted">
            The button is yours alone: it carries a private key for your account, so don’t share it. A few shops don’t allow
            this; there, a small Liked window opens instead (allow pop-ups if asked). Added the button before? Drag this new one
            onto your bar and remove the old one.
          </p>
        </div>
      </main>
    </div>
  );
}
