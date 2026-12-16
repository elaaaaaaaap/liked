import { addPhoto, setPhotos } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Add one of your own photos. */
export const POST = authed(async (user, req, { params }: Ctx) => {
  const { image } = await body<{ image: string }>(req);
  if (typeof image !== "string") return fail("Choose a photo.");
  try {
    const like = await addPhoto(user.id, (await params).id, image);
    return like ? json(like) : fail("Not found.", 404);
  } catch (e) {
    return fail(e instanceof Error && e.message === "too many photos" ? "Up to 10 photos each." : "That photo couldn’t be used.");
  }
});

/** Keep these photos, in this order (the rest are deleted). */
export const PUT = authed(async (user, req, { params }: Ctx) => {
  const { photos } = await body<{ photos: string[] }>(req);
  const like = await setPhotos(user.id, (await params).id, photos);
  return like ? json(like) : fail("Not found.", 404);
});
