import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Board } from "@/components/Board";
import { FollowButton } from "@/components/FollowButton";
import { ProfileHead } from "@/components/ProfileHead";
import { Sidebar } from "@/components/Sidebar";
import {
  counts,
  likesVisibleTo,
  relation,
  savedUrls,
  userByUsername,
} from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function Profile({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const [me, person] = await Promise.all([
    viewer(),
    userByUsername(decodeURIComponent(username).replace(/^@/, "")),
  ]);
  if (!person) notFound();
  if (me?.id === person.id) redirect("/");

  const [rel, stats] = await Promise.all([
    relation(me?.id ?? null, person.id),
    counts(person.id),
  ]);
  // Followers and following open like everything else: if you can see their likes (or they have public lists).
  const likes = await likesVisibleTo(person.id, me?.id ?? null);
  const header = (
    <>
      {me && <BackLink />}
      <ProfileHead
        person={person}
        stats={stats}
        listsHidden={!me || (rel !== "following" && !likes.length)}
      >
        {me && <FollowButton username={person.username} initial={rel} />}
      </ProfileHead>
    </>
  );

  // Followers see their family and public lists; everyone else only their public lists; nobody their private ones.
  if (likes.length) {
    const saved = me ? await savedUrls(me.id) : [];
    const note =
      rel !== "following" ? (
        <p className="public-note">
          {rel === "requested"
            ? `These are ${person.name}’s public lists. You’ll see more once they accept your request.`
            : `These are ${person.name}’s public lists. Follow to see more.`}
        </p>
      ) : null;
    return (
      <Board
        initialLikes={likes}
        viewer={me}
        owner={person}
        header={
          <>
            {header}
            {note}
          </>
        }
        viewerSaved={saved}
      />
    );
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
