import { nicerPlacePhotos } from "@/lib/server/data";
import { authed, body, json } from "@/lib/server/http";

export const maxDuration = 60;

export const POST = authed(async (user, req) => {
  const { after } = await body<{ after?: string }>(req).catch(() => ({ after: "" }));
  return json(await nicerPlacePhotos(user.id, typeof after === "string" ? after : ""));
});
