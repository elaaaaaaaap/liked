import { notFound, redirect } from "next/navigation";
import { Board } from "@/components/Board";
import { FollowButton } from "@/components/FollowButton";
import { Sidebar } from "@/components/Sidebar";
import { canView, counts, likesFor, relation, userByUsername } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [me, person] = await Promise.all([viewer(), userByUsername(decodeURIComponent(username).replace(/^@/, ""))]);
  if (!person) notFound();
  if (me?.id === person.id) redirect("/");

  const [rel, stats] = await Promise.all([relation(me?.id ?? null, person.id), counts(person.id)]);
  const header = (
    <div className="profile-head">
      <div>
        <p className="profile-name">{person.name}</p>
        <p className="profile-meta">
          @{person.username} · {plural(stats.likes, "like")} · {plural(stats.followers, "follower")} · {stats.following} following
        </p>
      </div>
      {me && <FollowButton username={person.username} initial={rel} />}
    </div>
  );

  if (await canView(me?.id ?? null, person.id)) {
    return <Board initialLikes={await likesFor(person.id)} viewer={me} owner={person} header={header} />;
  }

  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        {header}
        <div className="private">
          <p className="empty-title">This account is private.</p>
          <p className="empty-text">
            {me
              ? rel === "requested"
                ? `You’ve asked to follow ${person.name}. You’ll see their likes once they accept.`
                : `Follow ${person.name} to see what they like. They’ll need to accept your request.`
              : "Sign in to ask to follow."}
          </p>
        </div>
      </main>
    </div>
  );
}
