import { authed, json } from "@/lib/server/http";
import { fullInstagramPictures } from "@/lib/server/instagram";

export const maxDuration = 60;

/** Swap the square preview crops on your older Instagram saves for the full pictures, a few at a time. */
export const POST = authed(async (user) => json(await fullInstagramPictures(user.id)));
