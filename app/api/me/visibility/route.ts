import { setVisibility } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import type { Visibility } from "@/lib/types";

/** Who can see one of your lists or sections: { category: "Closet" or "Closet › Jewelry", visibility: "private" | "family" | "public", or null for a section to follow its list }. */
export const POST = authed(async (user, req) => {
  const { category, visibility } = await body<{ category: string; visibility: Visibility | null }>(req);
  try {
    return json(await setVisibility(user.id, String(category), visibility ?? null));
  } catch {
    return fail("Choose private, family or public.");
  }
});
