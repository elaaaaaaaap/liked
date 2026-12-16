import "server-only";
import { currentUser } from "./auth";
import { pendingRequestCount, unreadNotifications } from "./data";

/** The signed-in user plus what the sidebar needs to show. */
export async function viewer() {
  const user = await currentUser();
  if (!user) return null;
  const [pendingRequests, notifications] = await Promise.all([pendingRequestCount(user.id), unreadNotifications(user.id)]);
  return { ...user, pendingRequests, notifications };
}
