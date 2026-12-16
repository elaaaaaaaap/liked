import { userByClipToken } from "@/lib/server/data";
import { saveLink } from "@/lib/server/save";
import { UnfurlError } from "@/lib/unfurl";

export const maxDuration = 30;

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * For the iPhone shortcut: save a link in the background, no page opened.
 * GET /api/save?key=YOUR_PHONE_KEY&url=THE_LINK. Answers in plain words, for the shortcut's notification.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const user = await userByClipToken(params.get("key") ?? "");
  if (!user) return text("Liked couldn’t tell whose account this is. Copy your phone key again from the Add to Liked button page.", 403);
  const link = (params.get("url") ?? "").match(/https?:\/\/\S+/)?.[0];
  if (!link) return text("There was no link to save.", 400);
  try {
    const like = await saveLink(user.id, link);
    return text(`Saved to Liked ♥ ${like.title}`);
  } catch (e) {
    if (e instanceof UnfurlError) return text(e.message, 422);
    console.error(e);
    return text("Couldn’t save that. Try again in a moment.", 500);
  }
}
