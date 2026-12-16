import { AuthError, setEmail } from "@/lib/server/auth";
import { authed, body, fail, json } from "@/lib/server/http";

export const POST = authed(async (user, req) => {
  const { email } = await body<{ email: string }>(req);
  try {
    return json({ email: await setEmail(user.id, email) });
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
});
