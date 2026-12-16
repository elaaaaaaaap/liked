import { redirect } from "next/navigation";
import { FeedView } from "@/components/FeedView";
import { Sidebar } from "@/components/Sidebar";
import { feedFor, likesFor } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const [feed, mine] = await Promise.all([feedFor(me.id), likesFor(me.id)]);
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <FeedView initial={feed} me={me.username} savedUrls={mine.map((l) => l.url)} />
      </main>
    </div>
  );
}
