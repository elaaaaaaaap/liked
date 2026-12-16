import "server-only";
import * as cheerio from "cheerio";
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

async function copyPicture(userId: string, src: string | undefined): Promise<string | null> {
  if (!src || !/^https:\/\/[^/]*(cdninstagram\.com|fbcdn\.net)\//.test(src)) return null;
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(8000) });
    if (!res.ok || !/^image\/jpe?g/.test(res.headers.get("content-type") ?? "")) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > 1_000_000) return null;
    return `/api/photo/${await savePhoto(userId, `data:image/jpeg;base64,${bytes.toString("base64")}`)}`;
  } catch {
    return null;
  }
}

/** `pageHtml` is the page as the browser saw it (from the Add to Liked button), when we have it. */
export async function instagramLike(userId: string, raw: string, pageHtml?: string): Promise<LinkPreview | null> {
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  url.search = ""; // ?hl=en, ?igsh=… share codes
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
  // From the Add to Liked button: the first photo on the page beats the profile picture.
  const image = (await copyPicture(userId, $('meta[name="liked:image"]').attr("content"))) ?? (await copyPicture(userId, og("image")));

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
