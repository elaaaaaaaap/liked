import "server-only";
import type { Like } from "@/lib/types";
import { parsePage, unfurl, UnfurlError } from "@/lib/unfurl";
import { addLike } from "./data";
import { googlePlace, isGooglePlaceLink } from "./google";
import { imdbTitle } from "./imdb";
import { instagramLike, isInstagramLink } from "./instagram";

/**
 * Saves a link to someone's Liked. `html` is the page as their browser saw it
 * (from the Add to Liked button); without it, we read the page ourselves.
 */
export async function saveLink(userId: string, link: string, html?: string): Promise<Like> {
  if (isGooglePlaceLink(link)) {
    const place = await googlePlace(link, html || undefined).catch(() => null);
    if (place) return addLike(userId, place);
  }
  if (isInstagramLink(link)) {
    const post = await instagramLike(userId, link, html || undefined).catch(() => null);
    if (post) return addLike(userId, post);
    if (!html) throw new UnfurlError("Instagram only shows its pages to people who are signed in. Open it in Chrome and press your Add to Liked button instead.");
  }
  if (/imdb\.com\/(?:[a-z-]+\/)?title\/tt\d+/.test(link)) {
    const title = await imdbTitle(link).catch(() => null);
    if (title) return addLike(userId, title);
  }
  return addLike(userId, html ? parsePage(html, new URL(link)) : await unfurl(link));
}
