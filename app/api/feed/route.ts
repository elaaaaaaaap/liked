import { feedFor } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";

export const GET = authed(async (user, req) => {
  const before = Number(new URL(req.url).searchParams.get("before"));
  return json(await feedFor(user.id, Number.isFinite(before) && before > 0 ? before : undefined));
});
