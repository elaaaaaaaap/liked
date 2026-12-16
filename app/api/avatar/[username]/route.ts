import { avatarOf } from "@/lib/server/data";

type Ctx = { params: Promise<{ username: string }> };

/** A profile photo. Its address carries a version, so it can be cached for good. */
export async function GET(_req: Request, { params }: Ctx) {
  const data = await avatarOf((await params).username);
  const m = data?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
