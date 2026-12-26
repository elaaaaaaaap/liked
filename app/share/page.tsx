import { redirect } from "next/navigation";
import { ShareSaver } from "@/components/ShareSaver";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Where a phone's Share menu sends things. Apps put the link in "url" or inside "text". */
export default async function Share({ searchParams }: Props) {
  const p = await searchParams;
  if (!(await viewer())) redirect("/welcome");
  let link = [p.url, p.text, p.title].map((x) => x?.match(/https?:\/\/\S+/)?.[0]).find(Boolean) ?? null;
  // Google Maps (and Apple Maps) sometimes share just the place's name and address, with no link:
  // look that up on Google Maps instead.
  if (!link) {
    const words = [p.url, p.text, p.title].map((x) => x?.trim()).find((x) => x && x.length >= 3 && x.length <= 300);
    if (words) link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(words.split(/\n+/).map((l) => l.trim()).filter(Boolean).join(", "))}`;
  }
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <ShareSaver link={link} />
    </main>
  );
}
