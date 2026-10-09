import { currentUser } from "@/lib/server/auth";
import { assertPublic } from "@/lib/unfurl";

const MAX_BYTES = 10_000_000;

/**
 * Some shops refuse to show their photos on other sites. When a card's image fails to load
 * directly, it retries through here so the request comes from our server instead.
 */
export async function GET(req: Request) {
  if (!(await currentUser())) return new Response("Sign in", { status: 401 });
  let url: URL;
  try {
    url = new URL(new URL(req.url).searchParams.get("u") ?? "");
    await assertPublic(url);
  } catch {
    return new Response("Bad image link", { status: 400 });
  }
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", Accept: "image/*" },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    const next = res && res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    try {
      url = new URL(next, url);
      await assertPublic(url);
    } catch {
      return new Response("Bad image link", { status: 400 });
    }
  }
  const type = res?.headers.get("content-type") ?? "";
  if (!res?.ok || !type.startsWith("image/") || type.includes("svg")) return new Response("Not an image", { status: 404 });
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return new Response("Too large", { status: 413 });
  return new Response(res.body, {
    headers: { "Content-Type": type, "Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff" },
  });
}
