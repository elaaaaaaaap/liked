import { addComment, commentsFor } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = authed(async (user, _req, { params }: Ctx) => {
  const list = await commentsFor(user.id, (await params).id);
  return list ? json(list) : fail("Not found.", 404);
});

export const POST = authed(async (user, req, { params }: Ctx) => {
  const { id } = await params;
  const { text } = await body<{ text: string }>(req);
  if (typeof text !== "string" || !text.trim()) return fail("Write something first.");
  if (!(await addComment(user.id, id, text))) return fail("You can’t comment on that.", 404);
  return json(await commentsFor(user.id, id));
});
