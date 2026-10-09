import { redirect } from "next/navigation";
import { PeopleView } from "@/components/PeopleView";
import { Sidebar } from "@/components/Sidebar";
import { people } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function PeoplePage() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <PeopleView initial={await people(me.id)} />
      </main>
    </div>
  );
}
