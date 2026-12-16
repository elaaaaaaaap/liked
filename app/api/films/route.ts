import { addLike } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import type { BookHit } from "../books/route";

/**
 * Films from Apple's iTunes catalogue and TV shows from TVmaze: both free, with posters, no key needed.
 * Hits use the same shape as book search, so the same list shows them.
 */
export interface FilmHit extends BookHit {
  kind: "Film" | "Show";
}

const ITUNES_ART = /^https:\/\/is\d+-ssl\.mzstatic\.com\/[\w./%-]+\.(jpg|png)$/;
const TVMAZE_ART = /^https:\/\/static\.tvmaze\.com\/uploads\/images\/[\w./-]+\.(jpg|png)$/;

interface ITunesMovie {
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  trackId?: number;
}

interface TvmazeHit {
  show: { name?: string; premiered?: string | null; image?: { original?: string; medium?: string } | null; url?: string; network?: { name?: string } | null; webChannel?: { name?: string } | null };
}

const letterboxd = (title: string, year: number | null) => `https://letterboxd.com/search/films/${encodeURIComponent([title, year].filter(Boolean).join(" "))}/`;

async function films(q: string): Promise<FilmHit[]> {
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=movie&entity=movie&limit=8&country=GB`, {
    signal: AbortSignal.timeout(7000),
    next: { revalidate: 86400 },
  });
  if (!res.ok) return [];
  const { results } = (await res.json()) as { results?: ITunesMovie[] };
  return (results ?? [])
    .filter((m) => m.trackName)
    .map((m) => {
      const year = m.releaseDate ? Number(m.releaseDate.slice(0, 4)) || null : null;
      return {
        title: m.trackName!,
        author: m.artistName ?? null,
        year,
        cover: m.artworkUrl100?.replace(/\/\d+x\d+bb\.(jpg|png)$/, "/600x900bb.$1") ?? null,
        url: letterboxd(m.trackName!, year),
        kind: "Film" as const,
      };
    });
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
  const [f, s] = await Promise.all([films(q).catch(() => []), shows(q).catch(() => [])]);
  // Best matches first: an exact title wins, then films and shows taking turns.
  const exact = (h: FilmHit) => (h.title.toLowerCase() === q.toLowerCase() ? 0 : 1);
  const mixed: FilmHit[] = [];
  for (let i = 0; i < Math.max(f.length, s.length); i++) {
    if (f[i]) mixed.push(f[i]);
    if (s[i]) mixed.push(s[i]);
  }
  return json(mixed.sort((a, b) => exact(a) - exact(b)).slice(0, 8));
});

export const POST = authed(async (user, req) => {
  const h = await body<FilmHit>(req);
  const title = typeof h.title === "string" ? h.title.trim().slice(0, 300) : "";
  if (!title || typeof h.url !== "string") return fail("Pick one from the list.");
  const okUrl = /^https:\/\/letterboxd\.com\/search\/films\/[^/]+\/$/.test(h.url) || /^https:\/\/www\.tvmaze\.com\/shows\/\d+\/[\w-]+$/.test(h.url);
  if (!okUrl) return fail("Pick one from the list.");
  const cover = typeof h.cover === "string" && (ITUNES_ART.test(h.cover) || TVMAZE_ART.test(h.cover)) ? h.cover : null;
  const show = h.kind === "Show";
  const year = typeof h.year === "number" ? h.year : null;
  return json(
    await addLike(user.id, {
      url: h.url,
      title,
      image: cover,
      images: cover ? [cover] : [],
      description: null,
      site: show ? "TVmaze" : "Letterboxd",
      category: "Film & TV",
      kind: show ? "TV show" : "Film",
      brand: typeof h.author === "string" ? h.author.slice(0, 120) : null,
      location: year ? String(year) : null,
      price: null,
    }),
  );
});
