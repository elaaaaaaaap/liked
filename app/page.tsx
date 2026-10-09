import { redirect } from "next/navigation";
import { Board } from "@/components/Board";
import { likesFor } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  return <Board initialLikes={await likesFor(me.id)} viewer={me} owner={null} />;
}
