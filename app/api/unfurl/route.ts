import { NextResponse } from "next/server";
import { unfurl, UnfurlError } from "@/lib/unfurl";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: unknown };
  if (typeof url !== "string" || !url.trim()) {
    return NextResponse.json({ error: "Paste a link first." }, { status: 400 });
  }
  try {
    return NextResponse.json(await unfurl(url.trim()));
  } catch (e) {
    const message = e instanceof UnfurlError ? e.message : "Couldn't read that page.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
