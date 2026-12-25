import { redirect } from "next/navigation";
import { Board } from "@/components/Board";
import { EmailPrompt } from "@/components/EmailPrompt";
import { ProfileHead } from "@/components/ProfileHead";
import { counts, hasEmail, likesFor, visibilityOf } from "@/lib/server/data";
import { profileDetails } from "@/lib/server/auth";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const [likes, stats, emailed, visibility, details] = await Promise.all([likesFor(me.id), counts(me.id), hasEmail(me.id), visibilityOf(me.id), profileDetails(me.id)]);
  const header = (
    <>
      {!emailed && <EmailPrompt />}
      <ProfileHead person={{ ...me, ...details, name: details.name || me.name }} stats={stats} editable />
    </>
  );
  return <Board initialLikes={likes} viewer={me} owner={null} header={header} visibility={visibility} />;
}
