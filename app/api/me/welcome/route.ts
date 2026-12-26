import { NextResponse } from "next/server";
import { currentUser, FOUNDER } from "@/lib/server/auth";
import { one, query } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** Whether to show the founder's welcome (once, to new members), and who it's from. */
export async function GET() {
  const me = await currentUser();
  if (!me) return NextResponse.json({ show: false });
  const row = await one<{ welcome_pending: boolean }>("select welcome_pending from users where id = $1", [me.id]);
  if (!row?.welcome_pending) return NextResponse.json({ show: false });
  const from = await one<{ username: string; name: string; avatar_v: number | null }>("select username, name, avatar_v from users where username = $1", [FOUNDER]);
  if (!from || from.username === me.username) return NextResponse.json({ show: false });
  return NextResponse.json({ show: true, me: me.name, from: { username: from.username, name: from.name, avatarV: from.avatar_v } });
}

/** Seen: don't show it again. */
export async function POST() {
  const me = await currentUser();
  if (me) await query("update users set welcome_pending = false where id = $1", [me.id]);
  return NextResponse.json({ ok: true });
}
