import { setVisibility } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import type { Visibility } from "@/lib/types";

/** Who can see one of your lists: { category, visibility: "private" | "family" | "public" }. */
export const POST = authed(async (user, req) => {
  const { category, visibility } = await body<{ category: string; visibility: Visibility }>(req);
  try {
    return json(await setVisibility(user.id, String(category), visibility as Visibility));
  } catch {
    return fail("Choose private, family or public.");
  }
});
