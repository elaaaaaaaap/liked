import { likesFor, recordAdd } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import { saveLink } from "@/lib/server/save";
import { UnfurlError } from "@/lib/unfurl";

export const maxDuration = 30;

export const POST = authed(async (user, req) => {
  const { url, via } = await body<{ url: string; via?: string }>(req);
  if (typeof url !== "string" || !url.trim()) return fail("Paste a link first.");
  try {
    const like = await saveLink(user.id, url.trim());
    // The phone's Share button lands on /share, which says so; anything else here is a pasted link.
    await recordAdd(user.id, via === "share" ? "share" : "paste");
    return json(like);
  } catch (e) {
    if (e instanceof UnfurlError) return fail(e.message, 422);
    throw e;
  }
});

export const GET = authed(async (user) => json(await likesFor(user.id)));
