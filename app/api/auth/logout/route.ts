import { logOut } from "@/lib/server/auth";
import { json } from "@/lib/server/http";

export async function POST() {
  await logOut();
  return json({ ok: true });
}
