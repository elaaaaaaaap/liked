import { signUp } from "@/lib/server/auth";
import { body, fail, handleError, json } from "@/lib/server/http";

export async function POST(req: Request) {
  const { username, name, password } = await body<{ username: string; name: string; password: string }>(req);
  if (typeof username !== "string" || typeof password !== "string") return fail("Choose a username and password.");
  try {
    return json({ user: await signUp(username, typeof name === "string" ? name : "", password) });
  } catch (e) {
    return handleError(e);
  }
}
