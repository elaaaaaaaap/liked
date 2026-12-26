import { addLike, recordAdd } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import type { BookHit } from "../books/route";

/**
 * Films and shows from IMDb's search suggestions (TVmaze as back-up): free, with posters, no key needed.
 * Hits use the same shape as book search, so the same list shows them.
 */
export interface FilmHit extends BookHit {
  kind: "Film" | "Show";
}

const IMDB_ART = /^https:\/\/m\.media-amazon\.com\/images\/M\/[\w@.,%-]+\.jpg$/;
const TVMAZE_ART = /^https:\/\/static\.tvmaze\.com\/uploads\/images\/[\w./-]+\.(jpg|png)$/;

interface TvmazeHit {
  show: { name?: string; premiered?: string | null; image?: { original?: string; medium?: string } | null; url?: string; network?: { name?: string } | null; webChannel?: { name?: string } | null };
}

interface ImdbHit {
  id?: string;
  l?: string;
  y?: number;
  qid?: string;
  s?: string;
  i?: { imageUrl?: string };
}

/** IMDb's own search-as-you-type list: films and shows, with posters. */
async function imdb(q: string): Promise<FilmHit[]> {
  const key = q.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim().slice(0, 60);
  if (!key) return [];
  const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(key)}.json?includeVideos=0`, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36" },
    signal: AbortSignal.timeout(7000),
    next: { revalidate: 86400 },
  });
  if (!res.ok) return [];
  const { d } = (await res.json()) as { d?: ImdbHit[] };
  return (d ?? [])
    .filter((h) => h.id?.startsWith("tt") && h.l && /^(movie|tvSeries|tvMiniSeries|tvMovie|short|tvSpecial)$/.test(h.qid ?? ""))
    .slice(0, 8)
    .map((h) => ({
      title: h.l!,
      author: h.s?.split(",").slice(0, 2).join(",").trim() || null,
      year: h.y ?? null,
      cover: h.i?.imageUrl ? h.i.imageUrl.replace(/\._V1_.*\.jpg$/, "._V1_UX600_.jpg") : null,
      url: `https://www.imdb.com/title/${h.id}/`,
      kind: /^tv(Series|MiniSeries)$/.test(h.qid ?? "") ? ("Show" as const) : ("Film" as const),
    }));
}

async function shows(q: string): Promise<FilmHit[]> {
  const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(7000), next: { revalidate: 86400 } });
  if (!res.ok) return [];
  const list = (await res.json()) as TvmazeHit[];
  return list
    .filter((h) => h.show.name && h.show.url)
    .slice(0, 6)
    .map(({ show }) => ({
      title: show.name!,
      author: show.network?.name ?? show.webChannel?.name ?? null,
      year: show.premiered ? Number(show.premiered.slice(0, 4)) || null : null,
      cover: show.image?.original ?? show.image?.medium ?? null,
      url: show.url!.replace(/^http:/, "https:"),
      kind: "Show" as const,
    }));
}

export const GET = authed(async (_user, req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json([]);
  // IMDb has nearly everything; TVmaze is the back-up for shows if IMDb is unreachable.
  const hits = await imdb(q).catch(() => []);
  return json(hits.length ? hits : await shows(q).catch(() => []));
});

export const POST = authed(async (user, req) => {
  await recordAdd(user.id, "search");
  const h = await body<FilmHit>(req);
  const title = typeof h.title === "string" ? h.title.trim().slice(0, 300) : "";
  if (!title || typeof h.url !== "string") return fail("Pick one from the list.");
  const okUrl = /^https:\/\/www\.imdb\.com\/title\/tt\d+\/$/.test(h.url) || /^https:\/\/www\.tvmaze\.com\/shows\/\d+\/[\w-]+$/.test(h.url);
  if (!okUrl) return fail("Pick one from the list.");
  const cover = typeof h.cover === "string" && (IMDB_ART.test(h.cover) || TVMAZE_ART.test(h.cover)) ? h.cover : null;
  const show = h.kind === "Show";
  const year = typeof h.year === "number" ? h.year : null;
  return json(
    await addLike(user.id, {
      url: h.url,
      title,
      image: cover,
      images: cover ? [cover] : [],
      description: null,
      site: h.url.includes("imdb.com") ? "IMDb" : "TVmaze",
      category: "Film & TV",
      kind: show ? "TV show" : "Film",
      brand: typeof h.author === "string" ? h.author.slice(0, 120) : null,
      location: year ? String(year) : null,
      price: null,
    }),
  );
});
