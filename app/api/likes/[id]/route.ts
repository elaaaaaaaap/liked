import type { Like } from "@/lib/types";
import { deleteLike, updateLike } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = authed(async (user, req, { params }: Ctx) => {
  const like = await updateLike(user.id, (await params).id, await body<Like>(req));
  return like ? json(like) : fail("Not found.", 404);
});

export const DELETE = authed(async (user, _req, { params }: Ctx) => {
  await deleteLike(user.id, (await params).id);
  return json({ ok: true });
});
