import { redirect } from "next/navigation";
import { ShareSaver } from "@/components/ShareSaver";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// A web address anywhere in what was shared, with or without https:// ("maps.app.goo.gl/abc", "share.google/xyz").
const LINK = /\bhttps?:\/\/[^\s<>"']+|\b(?:maps\.app\.goo\.gl|goo\.gl|share\.google|g\.co|maps\.apple\.com|maps\.google\.[a-z.]+|(?:www\.)?google\.[a-z.]+\/maps)\/[^\s<>"']*/i;

/** Where a phone's Share menu sends things. Apps put the link in "url", inside "text", or somewhere else entirely. */
export default async function Share({ searchParams }: Props) {
  const p = await searchParams;
  if (!(await viewer())) redirect("/welcome");
  // Every value that arrived, whatever the shortcut or app called it; "url" first.
  const values = Object.entries(p)
    .sort(([a], [b]) => (a === "url" ? -1 : b === "url" ? 1 : 0))
    .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
    .map((v) => v?.trim())
    .filter((v): v is string => !!v);
  console.info("[share]", JSON.stringify({ keys: Object.keys(p), lengths: values.map((v) => v.length), start: values.map((v) => v.slice(0, 70)) }));

  let link = values.map((v) => v.match(LINK)?.[0]).find(Boolean) ?? null;
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  // Google Maps (and Apple Maps) sometimes share just the place's name and address, with no link:
  // look that up on Google Maps instead.
  if (!link) {
    const words = values.find((v) => v.length >= 3);
    if (words) {
      const lines = words.split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 3);
      link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lines.join(", ").slice(0, 300))}`;
    }
  }
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <ShareSaver link={link} />
    </main>
  );
}
