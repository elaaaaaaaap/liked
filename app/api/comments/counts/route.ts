import { commentCounts } from "@/lib/server/data";
import { authed, body, json } from "@/lib/server/http";

/** { ids: [...] } → { likeId: count }. Counts only; the comments themselves need permission. */
export const POST = authed(async (_user, req) => {
  const { ids } = await body<{ ids: string[] }>(req);
  return json(await commentCounts(Array.isArray(ids) ? ids.map(String) : []));
});
