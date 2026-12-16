import { setAvatar } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

export const POST = authed(async (user, req) => {
  const { image } = await body<{ image: string }>(req);
  if (typeof image !== "string") return fail("Choose a photo.");
  try {
    return json({ avatarV: await setAvatar(user.id, image) });
  } catch {
    return fail("That photo couldn’t be used. Try a JPEG or PNG.");
  }
});

export const DELETE = authed(async (user) => json({ avatarV: await setAvatar(user.id, null) }));
