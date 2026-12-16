import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AddButton } from "@/components/AddButton";
import { CopyBox } from "@/components/CopyBox";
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
  const origin = `${proto}://${host}`;
  const token = await clipToken(me.id);
  const href = bookmarkletHref(origin, token);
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

          <h2 className="prose-head">On your phone</h2>
          <p>
            First, put Liked on your home screen so it opens like an app. <strong>iPhone:</strong> open this site in Safari, tap
            Share, then <em>Add to Home Screen</em>. <strong>Android:</strong> open it in Chrome, tap ⋮, then <em>Add to Home screen</em>
            (or <em>Install app</em>).
          </p>
          <h3 className="prose-sub">Android: share straight to Liked</h3>
          <p>Once Liked is on your home screen, it appears in the Share menu. In any app, tap Share and choose Liked.</p>
          <h3 className="prose-sub">iPhone: make a “Liked” share shortcut (about 2 minutes, once)</h3>
          <ol className="steps">
            <li>Open the <strong>Shortcuts</strong> app, tap <strong>+</strong>, and name the shortcut <em>Liked</em>.</li>
            <li>
              Tap the <strong>ⓘ</strong> at the bottom and turn on <em>Show in Share Sheet</em>. Back in the shortcut, tap the blue
              word after <em>Receive</em> and leave only <em>URLs</em> and <em>Safari web pages</em> ticked.
            </li>
            <li>
              Add the action <strong>Get Contents of URL</strong>. Set the address to <code>{origin}/api/clip</code>, tap{" "}
              <em>Show More</em>, set Method to <strong>POST</strong> and Request Body to <strong>JSON</strong>.
            </li>
            <li>
              Add two fields to the body, both <em>Text</em>: <code>token</code> with your phone key below, and <code>url</code> set
              to <em>Shortcut Input</em> (pick it from the variables above the keyboard).
            </li>
            <li>
              Add the action <strong>Show Notification</strong> and type <em>Saved to Liked</em>. Done: now, in Safari or any app,
              tap Share, then <em>Liked</em>.
            </li>
          </ol>
          <CopyBox label="Your phone key" value={token} secret />
          <p className="muted">
            Your phone key works like the button: it’s private to your account, so don’t share it. Instagram is the one app this
            can’t read, because Instagram hides its pages from anything that isn’t signed in. For those, use the button in Chrome
            on a computer.
          </p>
        </div>
      </main>
    </div>
  );
}
