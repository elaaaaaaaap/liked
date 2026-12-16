import "server-only";
import type { LinkPreview } from "@/lib/types";

/** IMDb blocks servers from its pages, but its search suggestions name a title by its id, with the poster. */
export async function imdbTitle(link: string): Promise<LinkPreview | null> {
  const id = link.match(/imdb\.com\/(?:[a-z-]+\/)?title\/(tt\d+)/)?.[1];
  if (!id) return null;
  const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/t/${id}.json`, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36" },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return null;
  const { d } = (await res.json()) as { d?: { id?: string; l?: string; y?: number; s?: string; qid?: string; i?: { imageUrl?: string } }[] };
  const t = d?.find((x) => x.id === id);
  if (!t?.l) return null;
  const poster = t.i?.imageUrl?.replace(/\._V1_.*\.jpg$/, "._V1_UX600_.jpg") ?? null;
  return {
    url: `https://www.imdb.com/title/${id}/`,
    title: t.l,
    image: poster,
    images: poster ? [poster] : [],
    description: null,
    site: "IMDb",
    category: "Film & TV",
    kind: /^tv(Series|MiniSeries)$/.test(t.qid ?? "") ? "TV show" : "Film",
    brand: t.s?.split(",").slice(0, 2).join(",").trim() || null,
    location: t.y ? String(t.y) : null,
    price: null,
  };
}
