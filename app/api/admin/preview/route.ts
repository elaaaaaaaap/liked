import { FOUNDER } from "@/lib/server/auth";
import { previewLink } from "@/lib/server/save";
import { authed, body, fail, json } from "@/lib/server/http";
import { subsectionOf } from "@/lib/types";

export const maxDuration = 60;

/** Founder only: what a link would save as (to check sorting and photos without saving anything). */
export const POST = authed(async (user, req) => {
  if (user.username !== FOUNDER) return fail("Only Liked's founder can do this.", 403);
  const { url } = await body<{ url: string }>(req);
  try {
    const p = await previewLink(user.id, String(url ?? ""));
    return json({ ...p, section: subsectionOf(p) });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't read that link.", 400);
  }
});
