import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/SettingsForm";
import { Sidebar } from "@/components/Sidebar";
import { FOUNDER, profileDetails } from "@/lib/server/auth";
import { hasEmail } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const [details, emailed] = await Promise.all([profileDetails(me.id), hasEmail(me.id)]);
  return (
    <div className="shell">
      <Sidebar viewer={me} />
      <main className="main">
        <header className="view-head">
          <h1 className="view-title">Settings</h1>
        </header>
        <SettingsForm founder={me.username === FOUNDER} username={me.username} displayName={me.name} avatarV={me.avatarV ?? null} details={details} emailed={emailed} />
      </main>
    </div>
  );
}
