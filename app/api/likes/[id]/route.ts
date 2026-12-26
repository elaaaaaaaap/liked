import type { Like } from "@/lib/types";
import { deleteLike, DuplicateLink, updateLike } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = authed(async (user, req, { params }: Ctx) => {
  try {
    const like = await updateLike(user.id, (await params).id, await body<Like>(req));
    return like ? json(like) : fail("Not found.", 404);
  } catch (e) {
    if (e instanceof DuplicateLink) return fail("You already have something saved with that link.", 409);
    throw e;
  }
});

export const DELETE = authed(async (user, _req, { params }: Ctx) => {
  await deleteLike(user.id, (await params).id);
  return json({ ok: true });
});
