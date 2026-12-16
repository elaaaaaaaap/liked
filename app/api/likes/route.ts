import { addLike, likesFor } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import { googlePlace, isGooglePlaceLink } from "@/lib/server/google";
import { instagramLike, isInstagramLink } from "@/lib/server/instagram";
import { unfurl, UnfurlError } from "@/lib/unfurl";

export const maxDuration = 30;

export const POST = authed(async (user, req) => {
  const { url } = await body<{ url: string }>(req);
  if (typeof url !== "string" || !url.trim()) return fail("Paste a link first.");
  try {
    const link = url.trim();
    // Google Maps / Google Hotels links: read the place, not Google's page.
    const place = isGooglePlaceLink(link)
      ? await googlePlace(link).catch(() => null)
      : isInstagramLink(link)
        ? await instagramLike(user.id, link).catch(() => null)
        : null;
    if (!place && isInstagramLink(link)) {
      return fail("Instagram only shows its pages to people who are signed in. Open it in Chrome and press your Add to Liked button instead.", 422);
    }
    return json(await addLike(user.id, place ?? (await unfurl(link))));
  } catch (e) {
    if (e instanceof UnfurlError) return fail(e.message, 422);
    throw e;
  }
});

export const GET = authed(async (user) => json(await likesFor(user.id)));
