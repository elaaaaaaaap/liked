import { photoData } from "@/lib/server/data";

type Ctx = { params: Promise<{ id: string }> };

/** One of someone's own photos. They never change, so they can be cached for good. */
export async function GET(_req: Request, { params }: Ctx) {
  const data = await photoData((await params).id);
  const m = data?.match(/^data:(image\/jpeg);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
