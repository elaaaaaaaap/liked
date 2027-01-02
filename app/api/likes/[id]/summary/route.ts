import { likeSummary } from "@/lib/server/data";
import { authed, fail, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** What a book, film or show is about (hold its card). */
export const GET = authed(async (user, _req, { params }: Ctx) => {
  const out = await likeSummary(user.id, (await params).id);
  return out ? json(out) : fail("Not found.", 404);
});
