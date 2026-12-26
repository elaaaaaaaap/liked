import "server-only";
import { categorize } from "@/lib/categorize";
import type { LinkPreview } from "@/lib/types";
import { fetchHtml, parsePage } from "@/lib/unfurl";

const UA = { "User-Agent": "Mozilla/5.0 (compatible; Liked/1.0; +https://liked-two.vercel.app)" };

/** pin.it/…, pinterest.com/pin/…, pinterest.co.uk/pin/… */
export function isPinterestLink(raw: string): boolean {
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "");
    return host === "pin.it" || /^([a-z]{2}\.)?pinterest\.[a-z.]+$/.test(host);
  } catch {
    return false;
  }
}

interface PinInfo {
  description?: string;
  title?: string;
  grid_title?: string;
  link?: string | null;
  domain?: string;
  images?: Record<string, { url: string; width: number; height: number }>;
  rich_metadata?: { title?: string; site_name?: string };
}

/**
 * A Pinterest pin: where it points (the shop's product, when it's a product pin), and the pin itself
 * (its picture and words) to fall back on. The Pinterest app shares short pin.it links.
 */
export async function pinterestPin(raw: string): Promise<{ source: string | null; preview: LinkPreview } | null> {
  const start = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  let html = "";
  let finalUrl = start;
  try {
    ({ html, finalUrl } = await fetchHtml(start));
  } catch {
    /* the pin id may still be in the link */
  }
  const id = (finalUrl.pathname.match(/\/pin\/(?:[\w-]*--)?(\d{6,})/) ?? start.pathname.match(/\/pin\/(?:[\w-]*--)?(\d{6,})/))?.[1];
  let pin: PinInfo | null = null;
  if (id) {
    try {
      const res = await fetch(`https://widgets.pinterest.com/v3/pidgets/pins/info/?pin_ids=${id}`, { headers: UA, signal: AbortSignal.timeout(7000) });
      const data = (await res.json()) as { data?: PinInfo[] };
      pin = data?.data?.[0] ?? null;
    } catch {
      pin = null;
    }
  }
  const pinUrl = id ? `https://www.pinterest.com/pin/${id}/` : finalUrl.href;
  const fromPage = html ? parsePage(html, finalUrl) : null;
  const words = (pin?.rich_metadata?.title || pin?.title || pin?.grid_title || pin?.description || "").trim();
  const imgs = pin?.images ? Object.values(pin.images).sort((a, b) => b.width - a.width) : [];
  // Pinterest's widget hands out 564px pictures; the same picture comes at 736px.
  const image = (imgs[0]?.url ?? fromPage?.image ?? null)?.replace(/\/(236x|474x|564x)\//, "/736x/") ?? null;
  if (!pin && !fromPage) return null;
  const title = decodeEntities(words || fromPage?.title || "Pin").replace(/\s+/g, " ").slice(0, 140);
  const guess = categorize({
    host: "pinterest.com",
    path: "/pin/x",
    title,
    description: pin?.description ?? fromPage?.description ?? null,
    site: "Pinterest",
    ogType: null,
    ldTypes: [],
    breadcrumbs: [],
    keywords: null,
    ldLocation: null,
    person: null,
  });
  const link = pin?.link && /^https?:\/\//.test(pin.link) && !isPinterestLink(pin.link) ? pin.link : null;
  return {
    source: link,
    preview: {
      url: pinUrl,
      title,
      image,
      images: image ? [image] : [],
      description: pin?.description?.slice(0, 500) ?? fromPage?.description ?? null,
      site: "Pinterest",
      category: guess.category,
      kind: guess.kind,
      brand: pin?.rich_metadata?.site_name ?? null,
      location: null,
      price: null,
    },
  };
}

/** "Cotton &amp; Linen" → "Cotton & Linen" */
function decodeEntities(t: string): string {
  return t
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
