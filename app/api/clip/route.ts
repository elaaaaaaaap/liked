import { addLike, userByClipToken } from "@/lib/server/data";
import { fail, handleError, json } from "@/lib/server/http";
import { googlePlace, isGooglePlaceLink } from "@/lib/server/google";
import { instagramLike, isInstagramLink } from "@/lib/server/instagram";
import { parsePage } from "@/lib/unfurl";

const MAX_HTML = 1_500_000;

// The button posts straight from the shop's page, so any site may call this.
// It never uses cookies: the private key inside the button says whose Liked it is.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function withCors(res: Response) {
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

export const maxDuration = 30;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/**
 * Saves the page someone is looking at, sent by their "Add to Liked" button.
 * Their own browser already loaded the page, so shops that block our server still work.
 */
export async function POST(req: Request) {
  try {
    // Sent as text/plain so browsers don't need to ask permission first.
    const raw = await req.text();
    if (raw.length > MAX_HTML + 10_000) return withCors(fail("That page was too big to read."));
    let data: { token?: unknown; url?: unknown; html?: unknown };
    try {
      data = JSON.parse(raw);
    } catch {
      return withCors(fail("Couldn’t read that page."));
    }
    const user = typeof data.token === "string" ? await userByClipToken(data.token) : null;
    if (!user) return withCors(fail("This button is out of date. Get a new one from your Liked page.", 403));
    let page: URL;
    try {
      page = new URL(String(data.url));
    } catch {
      return withCors(fail("That page has no address we can save."));
    }
    if (page.protocol !== "http:" && page.protocol !== "https:") return withCors(fail("Only web pages can be saved."));
    const html = typeof data.html === "string" ? data.html : "";
    const place = isGooglePlaceLink(page.href)
      ? await googlePlace(page.href, html).catch(() => null)
      : isInstagramLink(page.href)
        ? await instagramLike(user.id, page.href, html).catch(() => null)
        : null;
    return withCors(json(await addLike(user.id, place ?? parsePage(html, page))));
  } catch (e) {
    return withCors(handleError(e));
  }
}
