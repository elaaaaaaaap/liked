import { acceptRequest, relation, removeFollower, requestFollow, setFamily, unfollow, userByUsername } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";

type Action = "follow" | "unfollow" | "accept" | "decline" | "remove" | "family" | "unfamily";

/** One endpoint for every follow action: { username, action }. */
export const POST = authed(async (user, req) => {
  const { username, action } = await body<{ username: string; action: Action }>(req);
  const other = typeof username === "string" ? await userByUsername(username) : null;
  if (!other) return fail("No one by that name.", 404);
  if (other.id === user.id) return fail("That's you.");

  switch (action) {
    case "follow":
      await requestFollow(user.id, other.id);
      break;
    case "unfollow":
      await unfollow(user.id, other.id);
      break;
    case "accept":
      await acceptRequest(user.id, other.id);
      break;
    case "family":
      await setFamily(user.id, other.id, true);
      break;
    case "unfamily":
      await setFamily(user.id, other.id, false);
      break;
    case "decline":
    case "remove":
      await removeFollower(user.id, other.id);
      break;
    default:
      return fail("Unknown action.");
  }
  return json({ relation: await relation(user.id, other.id) });
});
