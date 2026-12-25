import { pendingRequestCount, unreadNotifications } from "@/lib/server/data";
import { authed, json } from "@/lib/server/http";

/** The sidebar's counts, checked every so often so they update without reloading. */
export const GET = authed(async (user) => {
  const [notifications, pendingRequests] = await Promise.all([unreadNotifications(user.id), pendingRequestCount(user.id)]);
  const res = json({ notifications, pendingRequests });
  res.headers.set("Cache-Control", "no-store");
  return res;
});
