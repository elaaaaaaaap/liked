import { addLike, recordAdd } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

/** A book found by name, from Open Library (free, no key). */
export interface BookHit {
  title: string;
  author: string | null;
  year: number | null;
  cover: string | null;
  url: string;
}

export const GET = authed(async (_user, req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json([]);
  const fields = "&limit=8&fields=key,title,author_name,first_publish_year,cover_i";
  const search = async (param: string) => {
    const res = await fetch(`https://openlibrary.org/search.json?${param}=${encodeURIComponent(q)}${fields}`, {
      headers: { "User-Agent": "Liked (liked-two.vercel.app)" },
      signal: AbortSignal.timeout(9000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as { docs?: { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number }[] };
  };
  try {
    // Searching by title is much quicker; fall back to everything (authors too).
    let data = await search("title");
    if (!data.docs?.length) data = await search("q");
    const hits: BookHit[] = (data.docs ?? []).map((d) => ({
      title: d.title,
      author: d.author_name?.slice(0, 2).join(", ") ?? null,
      year: d.first_publish_year ?? null,
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
      url: `https://openlibrary.org${d.key}`,
    }));
    const res2 = json(hits);
    res2.headers.set("Cache-Control", "private, max-age=3600");
    return res2;
  } catch {
    return fail("Book search is busy. Try again in a moment.", 502);
  }
});

/** Save a book picked from the search results. */
export const POST = authed(async (user, req) => {
  await recordAdd(user.id, "search");
  const b = await body<BookHit>(req);
  const url =
    typeof b.url === "string" && (/^https:\/\/openlibrary\.org\/works\/[A-Za-z0-9]+$/.test(b.url) || /^https:\/\/www\.goodreads\.com\/book\/show\/[\w.-]+$/.test(b.url))
      ? b.url
      : null;
  if (!url || typeof b.title !== "string" || !b.title.trim()) return fail("Pick a book from the list.");
  const cover =
    typeof b.cover === "string" &&
    (/^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-L\.jpg$/.test(b.cover) || /^https:\/\/i\.gr-assets\.com\/images\/[\w./-]+\.jpg$/.test(b.cover))
      ? b.cover
      : null;
  const like = await addLike(user.id, {
    url,
    title: b.title.trim().slice(0, 300),
    image: cover,
    images: cover ? [cover] : [],
    description: null,
    site: url.includes("goodreads.com") ? "Goodreads" : "Open Library",
    category: "Books",
    kind: "Book",
    brand: typeof b.author === "string" ? b.author.slice(0, 200) : null,
    location: null,
    price: null,
  });
  return json(like);
});
