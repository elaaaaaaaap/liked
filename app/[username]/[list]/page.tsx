import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FollowList } from "@/components/FollowList";
import { Sidebar } from "@/components/Sidebar";
import { followList, likesVisibleTo, relation, userByUsername } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

/** Someone's followers or who they follow: /tonya/followers, /tonya/following. */
export default async function FollowsPage({ params }: { params: Promise<{ username: string; list: string }> }) {
  const { username, list } = await params;
  if (list !== "followers" && list !== "following") notFound();
  const [me, person] = await Promise.all([viewer(), userByUsername(decodeURIComponent(username).replace(/^@/, ""))]);
  if (!person) notFound();
  if (!me) redirect("/welcome");

  // The same rule as the profile: open if you follow them, or they have lists you can see.
  const rel = await relation(me.id, person.id);
  const open = rel === "self" || rel === "following" || (await likesVisibleTo(person.id, me.id)).length > 0;
  const [followers, following] = open
    ? await Promise.all([followList(person.id, me.id, "followers"), followList(person.id, me.id, "following")])
    : [[], []];

  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <p className="follows-back">
          <Link href={`/${person.username}`}>← {person.name}</Link>
        </p>
        {open ? (
          <FollowList username={person.username} initialTab={list} followers={followers} following={following} />
        ) : (
          <div className="private">
            <p className="empty-title">This account is private.</p>
            <p className="empty-text">Follow {person.name} to see who they follow and who follows them.</p>
          </div>
        )}
      </main>
    </div>
  );
}
