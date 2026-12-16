import { redirect } from "next/navigation";
import { ShareSaver } from "@/components/ShareSaver";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Where a phone's Share menu sends things. Apps put the link in "url" or inside "text". */
export default async function Share({ searchParams }: Props) {
  const p = await searchParams;
  if (!(await viewer())) redirect("/welcome");
  const link = [p.url, p.text, p.title].map((x) => x?.match(/https?:\/\/\S+/)?.[0]).find(Boolean) ?? null;
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <ShareSaver link={link} />
    </main>
  );
}
