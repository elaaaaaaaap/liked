import { FOUNDER } from "@/lib/server/auth";
import { nicerPlacePhotos } from "@/lib/server/data";
import { query } from "@/lib/server/db";
import { authed, body, fail, json } from "@/lib/server/http";

export const maxDuration = 60;

/**
 * Founder only: the photo clean-up that normally runs when someone opens their Places or Dining, for one person
 * at a time (wrong pictures from name searches swapped for the place's own photo, or removed).
 * Call with { user, after } and keep going while `next` comes back; `user` moves on to the next person when done.
 */
export const POST = authed(async (me, req) => {
  if (me.username !== FOUNDER) return fail("Only Liked's founder can do this.", 403);
  const { user, after } = await body<{ user?: string; after?: string }>(req).catch(() => ({ user: "", after: "" }));
  const next = await query<{ id: string; username: string }>("select id, username from users where id >= $1 order by id limit 2", [user || ""]);
  const current = next[0];
  if (!current) return json({ done: true });
  const r = await nicerPlacePhotos(current.id, typeof after === "string" ? after : "");
  return json({ username: current.username, updated: r.updated, user: r.next ? current.id : next[1]?.id ?? null, after: r.next ?? "" });
});
