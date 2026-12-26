import { searchFollowing } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";
import { CATEGORIES } from "@/lib/types";

export const GET = authed(async (user, req) => {
  const p = new URL(req.url).searchParams;
  const cat = p.get("category");
  const category = cat && (CATEGORIES as readonly string[]).includes(cat) ? cat : null;
  return json(await searchFollowing(user.id, (p.get("q") ?? "").slice(0, 100), category));
});
