import { deleteLikes, purgeLikes, restoreLikes } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

/** Act on many likes at once: { action: "delete" | "restore" | "purge", ids: string[] } */
export const POST = authed(async (user, req) => {
  const { action, ids } = await body<{ action: string; ids: string[] }>(req);
  if (action === "delete") await deleteLikes(user.id, ids);
  else if (action === "restore") await restoreLikes(user.id, ids);
  else if (action === "purge") await purgeLikes(user.id, ids);
  else return fail("Unknown action.");
  return json({ ok: true });
});
