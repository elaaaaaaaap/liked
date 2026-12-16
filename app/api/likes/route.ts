import { likesFor } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import { saveLink } from "@/lib/server/save";
import { UnfurlError } from "@/lib/unfurl";

export const maxDuration = 30;

export const POST = authed(async (user, req) => {
  const { url } = await body<{ url: string }>(req);
  if (typeof url !== "string" || !url.trim()) return fail("Paste a link first.");
  try {
    return json(await saveLink(user.id, url.trim()));
  } catch (e) {
    if (e instanceof UnfurlError) return fail(e.message, 422);
    throw e;
  }
});

export const GET = authed(async (user) => json(await likesFor(user.id)));
