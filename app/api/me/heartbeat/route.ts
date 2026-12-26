import { recordActive } from "@/lib/server/data";
import { authed, body, json } from "@/lib/server/http";

/** Liked is open on someone's screen this minute (for time spent and times of day in Insights). */
export const POST = authed(async (user, req) => {
  const { tz } = await body<{ tz?: string }>(req).catch(() => ({ tz: undefined }));
  await recordActive(user.id, tz);
  return json({ ok: true });
});
