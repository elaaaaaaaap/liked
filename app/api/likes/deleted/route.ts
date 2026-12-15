import { deletedLikesFor } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";

export const GET = authed(async (user) => json(await deletedLikesFor(user.id)));
