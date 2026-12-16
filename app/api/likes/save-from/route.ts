import { saveFromFeed } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

/** Like something you saw in the feed: it's copied into your own Liked. */
export const POST = authed(async (user, req) => {
  const { id } = await body<{ id: string }>(req);
  if (typeof id !== "string") return fail("Nothing to save.");
  const like = await saveFromFeed(user.id, id);
  return like ? json(like) : fail("That’s no longer there.", 404);
});
