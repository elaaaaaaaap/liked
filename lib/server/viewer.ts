import "server-only";
import { currentUser } from "./auth";
import { pendingRequestCount } from "./data";

/** The signed-in user plus what the sidebar needs to show. */
export async function viewer() {
  const user = await currentUser();
  if (!user) return null;
  return { ...user, pendingRequests: await pendingRequestCount(user.id) };
}
