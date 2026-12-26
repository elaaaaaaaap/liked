import { FOUNDER } from "@/lib/server/auth";
import { repairGooglePlaces } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

export const maxDuration = 60;

/** Founder only: fix Google Maps places with an address in the name or no type (a few per call). */
export const POST = authed(async (user, req) => {
  if (user.username !== FOUNDER) return fail("Only Liked's founder can do this.", 403);
  const { after } = await body<{ after?: string }>(req).catch(() => ({ after: "" }));
  return json(await repairGooglePlaces(typeof after === "string" ? after : ""));
});
