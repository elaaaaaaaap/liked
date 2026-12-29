import "server-only";
import * as cheerio from "cheerio";
import sharp from "sharp";
import type { LinkPreview } from "@/lib/types";
import { parsePage } from "@/lib/unfurl";
import { savePhoto } from "./data";

/**
 * Instagram hides pages behind a login, but still gives link previews
 * (name, bio, picture) to apps that show them. Its picture links expire
 * after a few days, so we keep our own copy of the picture.
 */

export function isInstagramLink(raw: string): boolean {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return /(^|\.)instagram\.com$/.test(u.hostname) || u.hostname === "instagr.am";
  } catch {
    return false;
  }
}

// Instagram answers link-preview bots with the page's preview tags.
const PREVIEW_BOT = { "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "Accept-Language": "en-GB,en;q=0.9" };

// The embed page (what other sites use to show a post) has the full pictures: every slide of a carousel, uncropped.
const PHONE = {
  "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  "Accept-Language": "en-GB,en;q=0.9",
};

async function copyPicture(userId: string, src: string | undefined): Promise<string | null> {
  if (!src || !/^https:\/\/[^/]*(cdninstagram\.com|fbcdn\.net)\//.test(src)) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(8000) });
    if (!res.ok || !/^image\//.test(res.headers.get("content-type") ?? "")) return null;
    // Full-size pictures are big (and often WebP): keep a 1080px-wide JPEG, which is plenty for a card or the feed.
    const jpeg = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize({ width: 1080, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    if (jpeg.length > 1_000_000) return null;
    return `/api/photo/${await savePhoto(userId, `data:image/jpeg;base64,${jpeg.toString("base64")}`)}`;
  } catch {
    return null;
  }
}

/** The post's code from its link: instagram.com/p/CODE, /reel/CODE, /name/p/CODE. */
export function postCode(url: URL): string | null {
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.findIndex((p) => /^(p|reel|reels|tv)$/.test(p));
  return i >= 0 && parts[i + 1] ? parts[i + 1] : null;
}

/**
 * The full picture of a post, from its embed page: the slide you shared from a carousel (1 = first), or the whole
 * photo (the preview picture Instagram gives out is a square cut from the middle).
 */
export async function embedPicture(code: string, slide = 1): Promise<string | null> {
  try {
    const res = await fetch(`https://www.instagram.com/p/${encodeURIComponent(code)}/embed/captioned/`, { headers: PHONE, signal: AbortSignal.timeout(9000) });
    if (!res.ok) return null;
    const html = await res.text();
    const ctx = html.match(/"contextJSON":("(?:[^"\\]|\\.)*")/);
    if (ctx) {
      const media = JSON.parse(JSON.parse(ctx[1]))?.gql_data?.shortcode_media;
      const slides: { node?: { display_url?: string } }[] = media?.edge_sidecar_to_children?.edges ?? [];
      const pick = slides[Math.max(0, slide - 1)]?.node?.display_url ?? slides[0]?.node?.display_url ?? media?.display_url;
      if (pick) return pick;
    }
    return cheerio.load(html)("img.EmbeddedMediaImage").attr("src") ?? null;
  } catch {
    return null;
  }
}

/** `pageHtml` is the page as the browser saw it (from the Add to Liked button), when we have it. */
/**
 * Instagram posts saved before Liked used the full pictures: swap in the full one (a few at a time, each post once).
 * Your own photos on a post are left alone.
 */
export async function fullInstagramPictures(userId: string): Promise<{ updated: number; more: boolean }> {
  const { query } = await import("./db");
  const rows = await query<{ id: string; url: string }>(
    `select id, url from likes
      where user_id = $1 and deleted_at is null and not coalesce(ig_full, false)
        and url ~* '^https?://(www\\.)?instagram\\.com/(.+/)?(p|reel|reels|tv)/'
        and (own_photos is null or own_photos = '' or own_photos = '[]')
      order by created_at desc limit 6`,
    [userId],
  );
  let updated = 0;
  for (const r of rows) {
    const url = new URL(r.url);
    const code = postCode(url);
    const slide = Math.max(1, parseInt(url.searchParams.get("img_index") ?? "1", 10) || 1);
    const image = code ? await copyPicture(userId, (await embedPicture(code, slide)) ?? undefined) : null;
    await query("update likes set ig_full = true" + (image ? ", image = $2" : "") + " where id = $1", image ? [r.id, image] : [r.id]);
    if (image) updated++;
  }
  return { updated, more: rows.length === 6 };
}

export async function instagramLike(userId: string, raw: string, pageHtml?: string): Promise<LinkPreview | null> {
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  // Shared from a carousel's third slide: "?img_index=3". Kept in the link (so it opens on that slide, and two slides of
  // one post can both be saved); everything else (?hl=en, ?igsh=… share codes) goes.
  const slide = Math.max(1, parseInt(url.searchParams.get("img_index") ?? "1", 10) || 1);
  url.search = slide > 1 ? `?img_index=${slide}` : "";
  let html = pageHtml ?? "";
  if (!html) {
    try {
      const res = await fetch(url.href, { headers: PREVIEW_BOT, signal: AbortSignal.timeout(9000) });
      html = res.ok ? await res.text() : "";
    } catch {
      /* fall through */
    }
  }
  const $ = cheerio.load(html);
  const og = (p: string) => $(`meta[property="og:${p}"]`).attr("content")?.trim();
  const ogTitle = og("title") ?? "";
  const handle = url.pathname.split("/").filter(Boolean)[0] ?? "";
  const isPost = /^(p|reel|reels|tv)$/.test(handle);

  // "Morholan Sauna & Wild Spa (@morholansauna_wildspa) • Instagram photos and videos"
  const profile = ogTitle.match(/^(.*?)\s*\(@([\w.]+)\)/);
  // "Name on Instagram: "caption…""
  const post = ogTitle.match(/^(.*?) on Instagram:\s*["“]?(.*?)["”]?$/s);
  const name = isPost ? (post?.[1] ?? null) : (profile?.[1] || (handle ? `@${handle}` : null));
  // Without the browser's copy, Instagram usually shows a sign-in page instead.
  if (!profile && !post) return null;

  // Bio: "1,234 Followers, 56 Following, 78 Posts - See Instagram photos and videos from … : "bio"" — keep the bio.
  const desc = og("description") ?? "";
  const bio = desc.replace(/^.*?(Posts|posts)\s*-\s*/, "").replace(/^See Instagram photos and videos from [^)]*\)\s*/i, "").trim() || null;

  // Let the usual rules guess the category from the name and bio (a sauna is Wellness, a trattoria a Restaurant…).
  const guess = parsePage(html || `<title>${name ?? ""}</title>`, url);
  const caption = post?.[2]?.split("\n")[0]?.slice(0, 120);
  // A post: the full picture of the slide you shared. Otherwise, from the Add to Liked button: the first photo on the
  // page beats the profile picture; then Instagram's preview picture.
  const code = isPost ? postCode(url) : null;
  const image =
    (code ? await copyPicture(userId, (await embedPicture(code, slide)) ?? undefined) : null) ??
    (await copyPicture(userId, $('meta[name="liked:image"]').attr("content"))) ??
    (await copyPicture(userId, og("image")));

  return {
    ...guess,
    url: url.href,
    title: (isPost ? caption || `Post by ${name}` : (name ?? `@${handle}`)).slice(0, 300),
    description: bio ?? guess.description,
    image,
    images: image ? [image] : [],
    site: "Instagram",
    brand: isPost ? name : profile?.[2] ? `@${profile[2]}` : guess.brand,
  };
}
