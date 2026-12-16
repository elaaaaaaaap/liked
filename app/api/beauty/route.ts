import { addLike } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import type { BookHit } from "../books/route";

/**
 * Beauty and perfume from Open Beauty Facts: a free, open database of products with photos.
 * Good for well-known brands, patchy for niche ones (the list also offers a shop search).
 * Hits use the book-search shape so the same list shows them.
 */
interface ObfProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  image_front_url?: string;
  quantity?: string;
}

const ART = /^https:\/\/images\.openbeautyfacts\.org\/images\/products\/[\w/.-]+\.jpg$/;
const shopSearch = (q: string) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`;

export const GET = authed(async (_user, req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 3) return json([]);
  try {
    const res = await fetch(
      `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=12&fields=code,product_name,brands,image_front_url,quantity`,
      { headers: { "User-Agent": "Liked (liked-two.vercel.app)" }, signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } },
    );
    if (!res.ok) return json([]);
    const { products } = (await res.json()) as { products?: ObfProduct[] };
    const seen = new Set<string>();
    const hits: BookHit[] = (products ?? [])
      .filter((p) => p.product_name?.trim())
      .map((p) => {
        const brand = p.brands?.split(",")[0]?.trim() || null;
        // "Rhode Peptide Lip Tint" by Rhode: drop the repeated brand from the name.
        let title = p.product_name!.trim();
        if (brand && title.toLowerCase().startsWith(brand.toLowerCase() + " ")) title = title.slice(brand.length + 1);
        return {
          title,
          author: brand,
          year: null,
          cover: p.image_front_url && ART.test(p.image_front_url) ? p.image_front_url : null,
          url: shopSearch([brand, title].filter(Boolean).join(" ")),
        };
      })
      .filter((h) => {
        const key = `${h.author}|${h.title}`.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      // Ones with a photo first.
      .sort((a, b) => Number(!a.cover) - Number(!b.cover))
      .slice(0, 6);
    return json(hits);
  } catch {
    return json([]);
  }
});

export const POST = authed(async (user, req) => {
  const h = await body<BookHit & { category?: string }>(req);
  const title = typeof h.title === "string" ? h.title.trim().slice(0, 300) : "";
  if (!title || typeof h.url !== "string" || !h.url.startsWith("https://www.google.com/search?tbm=shop&q=")) return fail("Pick one from the list.");
  const image = typeof h.cover === "string" && ART.test(h.cover) ? h.cover.replace(/\.\d+\.jpg$/, ".full.jpg") : null;
  return json(
    await addLike(user.id, {
      url: h.url,
      title,
      image,
      images: image ? [image] : [],
      description: null,
      site: "Open Beauty Facts",
      category: h.category === "Perfume" ? "Perfume" : "Beauty",
      kind: null,
      brand: typeof h.author === "string" ? h.author.slice(0, 120) : null,
      location: null,
      price: null,
    }),
  );
});
