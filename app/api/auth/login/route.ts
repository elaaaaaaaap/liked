import { logIn } from "@/lib/server/auth";
import { body, fail, handleError, json } from "@/lib/server/http";

export async function POST(req: Request) {
  const { username, password } = await body<{ username: string; password: string }>(req);
  if (typeof username !== "string" || typeof password !== "string") return fail("Enter your username and password.");
  try {
    return json({ user: await logIn(username, password) });
  } catch (e) {
    return handleError(e);
  }
}
