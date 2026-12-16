import { redirect } from "next/navigation";
import { Board } from "@/components/Board";
import { ProfileHead } from "@/components/ProfileHead";
import { counts, likesFor } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const [likes, stats] = await Promise.all([likesFor(me.id), counts(me.id)]);
  return <Board initialLikes={likes} viewer={me} owner={null} header={<ProfileHead person={me} stats={stats} editable />} />;
}
