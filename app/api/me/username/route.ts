import { AuthError, changeUsername } from "@/lib/server/auth";
import { authed, body, fail, json } from "@/lib/server/http";

export const POST = authed(async (user, req) => {
  const { username } = await body<{ username: string }>(req);
  try {
    return json({ username: await changeUsername(user.id, String(username ?? "")) });
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
});
