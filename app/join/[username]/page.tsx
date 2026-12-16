import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { Avatar } from "@/components/Avatar";
import { currentUser } from "@/lib/server/auth";
import { userByUsername } from "@/lib/server/data";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props) {
  const person = await userByUsername((await params).username);
  return { title: person ? `${person.name} invited you to Liked` : "Join Liked" };
}

/** An invite link: liked…/join/ela. Joining from it means you follow them straight away; they get a notification. */
export default async function Join({ params }: Props) {
  const { username } = await params;
  const person = await userByUsername(username);
  if (await currentUser()) redirect(person ? `/${person.username}` : "/");
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      {person ? (
        <div className="invite">
          <Avatar username={person.username} name={person.name} v={person.avatarV} size={64} />
          <p className="invite-line">
            <strong>{person.name}</strong> invited you to Liked
          </p>
        </div>
      ) : null}
      <p className="welcome-tagline">
        One place for everything you like: clothes, books, restaurants, hotels, places. Rank them, and see what your people are into.
      </p>
      <AuthForm invite={person?.username} start="signup" />
    </main>
  );
}
