import { AuthError, updateProfile, type ProfileDetails } from "@/lib/server/auth";
import { authed, body, fail, json } from "@/lib/server/http";

export const POST = authed(async (user, req) => {
  try {
    await updateProfile(user.id, await body<Partial<ProfileDetails>>(req));
    return json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return fail(e.message);
    throw e;
  }
});
