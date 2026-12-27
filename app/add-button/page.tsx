import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AddButton } from "@/components/AddButton";
import { CopyBox } from "@/components/CopyBox";
import { Sidebar } from "@/components/Sidebar";
import { bookmarkletHref } from "@/lib/bookmarklet";
import { clipToken } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

const SHORTCUT = "https://www.icloud.com/shortcuts/72d9946d8d2644dca7fc42f079442aa6";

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
          <h3 className="prose-sub">iPhone: add the Liked shortcut (one tap)</h3>
          <ol className="steps">
            <li>
              Sign in to Liked in <strong>Safari</strong> on your iPhone first (the shortcut uses that sign-in).
            </li>
            <li>
              On your iPhone, tap{" "}
              <a className="solid-button inline-button" href={SHORTCUT} target="_blank" rel="noopener noreferrer">
                Get the Liked shortcut
              </a>{" "}
              and then <strong>Add Shortcut</strong>.
            </li>
            <li>
              Now in any app with a Share button (Safari, Google Maps, Pinterest, your camera roll…): tap Share, scroll the row of
              apps, and tap <strong>Liked</strong>.
            </li>
          </ol>
          <p className="muted">
            Places from Google Maps not saving (“There was no link in what you shared”)? Open the Shortcuts app, tap ⋯ on Liked,
            tap the blue types next to <em>Receive</em> at the top, choose <strong>Select All</strong>, and tap Done.
          </p>
          <p className="muted">
            Links save straight away. Photos open Liked so you can say what they are. Don’t see Liked in the Share menu? Scroll to
            the end of the row of apps, tap <em>More</em>, and add it. Instagram is the one app this can’t read, because it hides
            its pages from anything that isn’t signed in. For those, use the button in Chrome on a computer.
          </p>
          <details className="prose-details">
            <summary>Or build the shortcut yourself</summary>
          <h3 className="prose-sub">Make a “Liked” share shortcut (2 minutes, once)</h3>
          <p>First, sign in to Liked in <strong>Safari</strong> on your iPhone (the shortcut uses that sign-in). Then:</p>
          <ol className="steps">
            <li>
              Open the <strong>Shortcuts</strong> app, tap <strong>+</strong> (top right). Tap the name at the top, choose{" "}
              <em>Rename</em>, and call it <em>Liked</em>.
            </li>
            <li>
              Tap the name again, choose <em>Details</em> (or tap ⓘ at the bottom), turn on <strong>Show in Share Sheet</strong>,
              then tap Done.
            </li>
            <li>
              At the top it says <em>Receive … from Share Sheet</em>: tap the blue word(s) and choose <strong>Select All</strong>{" "}
              (Google Maps sends places as a location, not a link, and they arrive empty otherwise).
            </li>
            <li>
              Tap <em>Search Actions</em>, find <strong>URL Encode</strong> and tap it. It should say <em>URL Encode Shortcut Input</em>
              (if it says something else, tap that blue word and pick <em>Shortcut Input</em>).
            </li>
            <li>
              Search for <strong>Open URLs</strong> and tap it. Tap its blue <em>URL</em> box and type{" "}
              <code>{origin}/share?url=</code> then, straight after the <code>=</code>, tap <em>URL Encoded Text</em> in the bar
              above the keyboard.
            </li>
            <li>Tap Done. Now in Safari, or any app with a Share button: tap Share, scroll the apps along, then tap <strong>Liked</strong>.</li>
          </ol>
          <p className="muted">
            Liked opens for a second and says “Saved to Liked”. If it asks you to sign in, sign in once in Safari and try again.
            Don’t see Liked in the Share menu? Scroll to the end of the row of apps, tap <em>More</em>, and add it. Instagram is
            the one app this can’t read, because Instagram hides its pages from anything that isn’t signed in. For those, use the
            button in Chrome on a computer.
          </p>
          <h3 className="prose-sub">iPhone: share photos from your camera roll too</h3>
          <p>
            Add these to the same shortcut so a photo becomes a like and Liked asks you which category it is. In the shortcut’s
            first line, tap the blue types and tick <em>Images</em> too. Then, at the top of the shortcut:
          </p>
          <ol className="steps">
            <li>
              Add <strong>Get Images from Input</strong>, then <strong>If</strong> <em>Images</em> <em>has any value</em>.
            </li>
            <li>
              Inside the If: <strong>Convert Image</strong> to JPEG, then <strong>Get Contents of URL</strong>: paste your photo
              address below, Method <strong>POST</strong>, Request Body <strong>Form</strong>, and add a <em>File</em> field called{" "}
              <code>photo</code> set to the converted image.
            </li>
            <li>
              Then <strong>Get URLs from Input</strong> (with <em>Contents of URL</em>), then <strong>Open URLs</strong> with{" "}
              <em>URLs</em>, then <strong>Stop This Shortcut</strong>.
            </li>
            <li>Move your existing URL Encode and Open URLs actions under <em>Otherwise</em>, so links still work as before.</li>
          </ol>
          <CopyBox label="Your photo address (includes your private key)" value={`${origin}/api/upload?key=${token}`} secret />
          </details>
        </div>
      </main>
    </div>
  );
}
