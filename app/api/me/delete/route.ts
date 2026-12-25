import { cookies } from "next/headers";
import { AuthError, deleteAccount } from "@/lib/server/auth";
import { authed, body, fail, json } from "@/lib/server/http";

/** Deletes your account and everything in it. Asks for your password. */
export const POST = authed(async (user, req) => {
  const { password } = await body<{ password: string }>(req);
  try {
    await deleteAccount(user.id, String(password ?? ""));
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
  (await cookies()).delete("liked_session");
  return json({ ok: true });
});
