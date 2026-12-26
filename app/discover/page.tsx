import { redirect } from "next/navigation";
import { SearchView } from "@/components/SearchView";
import { Sidebar } from "@/components/Sidebar";
import { likesFor } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const mine = await likesFor(me.id);
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <SearchView savedUrls={mine.map((l) => l.url)} />
      </main>
    </div>
  );
}
