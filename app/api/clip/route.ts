import { recordAdd, userByClipToken } from "@/lib/server/data";
import { fail, handleError, json } from "@/lib/server/http";
import { saveLink } from "@/lib/server/save";
import { UnfurlError } from "@/lib/unfurl";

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
    let raw = await req.text();
    // The phone shortcut may send its link with the text shared alongside it ("Look at this https://…").
    if (!raw.trim().startsWith("{")) raw = JSON.stringify({ token: new URL(req.url).searchParams.get("token"), url: raw.match(/https?:\/\/\S+/)?.[0] });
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
    // From the button: the page as the browser saw it. From the phone shortcut: just the link.
    const html = typeof data.html === "string" ? data.html : "";
    const like = await saveLink(user.id, page.href, html);
    // With the page's HTML it's the computer's bookmark button; just a link means a phone shortcut.
    await recordAdd(user.id, html ? "button" : "share");
    return withCors(json(like));
  } catch (e) {
    if (e instanceof UnfurlError) return withCors(fail(e.message, 422));
    return withCors(handleError(e));
  }
}
