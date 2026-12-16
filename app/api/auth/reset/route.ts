import { finishReset } from "@/lib/server/auth";
import { body, fail, handleError, json } from "@/lib/server/http";

export async function POST(req: Request) {
  const { token, password } = await body<{ token: string; password: string }>(req);
  if (typeof token !== "string" || typeof password !== "string") return fail("Choose a new password.");
  try {
    return json({ user: await finishReset(token, password) });
  } catch (e) {
    return handleError(e);
  }
}
