import { nicerPlacePhotos } from "@/lib/server/data";
import { authed, body, json } from "@/lib/server/http";

export const maxDuration = 60;

export const POST = authed(async (user, req) => {
  const { after, category } = await body<{ after?: string; category?: string }>(req).catch(() => ({ after: "", category: "Places" }));
  const list = category === "Dining" || category === "Stays" ? category : "Places";
  return json(await nicerPlacePhotos(user.id, typeof after === "string" ? after : "", list));
});
