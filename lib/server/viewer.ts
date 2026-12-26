import "server-only";
import { currentUser } from "./auth";
import { pendingRequestCount, unreadNotifications } from "./data";
import { one, query } from "./db";
import { FOUNDER } from "./auth";

/** The signed-in user plus what the sidebar needs to show. */
export async function viewer() {
  const user = await currentUser();
  if (!user) return null;
  const [pendingRequests, notifications, flags] = await Promise.all([
    pendingRequestCount(user.id),
    unreadNotifications(user.id),
    one<{ photos_public: boolean }>("select photos_public from users where id = $1", [user.id]),
    // Counts today's visit (once a day) for Insights.
    query("insert into visits (user_id) values ($1) on conflict do nothing", [user.id]).catch(() => null),
  ]);
  return { ...user, pendingRequests, notifications, photosPublic: !!flags?.photos_public, founder: user.username === FOUNDER };
}
