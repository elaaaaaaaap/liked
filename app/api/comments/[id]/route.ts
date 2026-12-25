import { deleteComment } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Delete a comment: your own, or anyone's on your like. */
export const DELETE = authed(async (user, _req, { params }: Ctx) => {
  await deleteComment(user.id, (await params).id);
  return json({ ok: true });
});
