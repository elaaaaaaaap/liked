import { AuthError, founderResetPassword } from "@/lib/server/auth";
import { authed, body, fail, json } from "@/lib/server/http";

export const POST = authed(async (user, req) => {
  const { who, password } = await body<{ who: string; password: string }>(req);
  try {
    return json({ username: await founderResetPassword(user.id, who, password) });
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message, 403);
    throw e;
  }
});
