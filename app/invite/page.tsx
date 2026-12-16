import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CopyBox } from "@/components/CopyBox";
import { Sidebar } from "@/components/Sidebar";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function InvitePage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "liked-two.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const link = `${proto}://${host}/join/${me.username}`;
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <header className="view-head">
          <h1 className="view-title">Invite</h1>
        </header>
        <div className="prose">
          <p>
            Send this link to family and friends. When they make an account from it, they follow you straight away (no request
            needed), so your likes show in their Feed. You’ll get a notification, and can follow them back from there.
          </p>
          <CopyBox label="Your invite link" value={link} />
          <p className="muted">
            After they join, they can get their own Add to Liked button from the sidebar, and put Liked on their phone’s home
            screen.
          </p>
        </div>
      </main>
    </div>
  );
}
