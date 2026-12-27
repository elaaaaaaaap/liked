import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { Sidebar } from "@/components/Sidebar";
import { markNotificationsRead, notificationsFor, type Notification } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

function ago(at: number): string {
  const m = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d}d` : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function What({ n }: { n: Notification }) {
  if (n.type === "joined") return <>joined Liked from your invite and followed you.</>;
  if (n.type === "accepted") return <>accepted your follow request.</>;
  if (n.type === "mentioned")
    return (
      <>
        tagged you in a comment on{" "}
        {n.like ? <Link href={`/${n.like.owner}?item=${n.like.id}&comments=1`}>{n.like.title}</Link> : "a like"}
        .
      </>
    );
  if (n.type === "commented")
    return (
      <>
        commented on your{" "}
        {n.like ? <Link href={`/?item=${n.like.id}&comments=1`}>{n.like.title}</Link> : "like"}
        .
      </>
    );
  return (
    <>
      saved your{" "}
      {n.like ? <Link href={`/?item=${n.like.id}`}>{n.like.title}</Link> : "like"}
      .
    </>
  );
}

export default async function Notifications() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const list = await notificationsFor(me.id);
  // Seen now: the sidebar badge clears.
  if (list.some((n) => !n.read)) await markNotificationsRead(me.id);
  return (
    <div className="shell">
      <Sidebar viewer={{ ...me, notifications: 0 }} />
      <main className="main">
        <div className="notes">
          <header className="view-head">
            <h1 className="view-title">Notifications</h1>
          </header>
          {list.length === 0 && <p className="empty-text">Nothing yet. When someone joins from your invite, saves or comments on one of your likes, or tags you, you’ll see it here.</p>}
          <ul className="note-list">
            {list.map((n) => (
              <li key={n.id} className={`note ${n.read ? "" : "is-new"}`}>
                <Link href={`/${n.actor.username}`} className="note-avatar">
                  <Avatar username={n.actor.username} name={n.actor.name} v={n.actor.avatarV} size={40} />
                </Link>
                <p className="note-text">
                  <Link href={`/${n.actor.username}`}>
                    <strong>{n.actor.name}</strong>
                  </Link>{" "}
                  <What n={n} /> <span className="note-time">{ago(n.at)}</span>
                </p>
                {n.type === "joined" && n.actor.relation !== "following" ? (
                  <FollowButton username={n.actor.username} initial={n.actor.relation} />
                ) : n.like ? (
                  <Link href={`${n.type === "mentioned" ? `/${n.like.owner}` : "/"}?item=${n.like.id}${n.type === "commented" || n.type === "mentioned" ? "&comments=1" : ""}`} className="note-thumb-link" aria-label={`See ${n.like.title}`}>
                    {n.like.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="note-thumb" src={n.like.image} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="note-thumb note-thumb-empty">{n.like.title.charAt(0)}</span>
                    )}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
