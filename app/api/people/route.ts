import { people, searchPeople } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";

export const GET = authed(async (user, req) => {
  const q = new URL(req.url).searchParams.get("q");
  return json(q ? { results: await searchPeople(user.id, q) } : await people(user.id));
});
