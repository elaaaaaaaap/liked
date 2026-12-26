import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as cheerio from "cheerio";
import { categorize, type PageSignals } from "./categorize";
import type { LinkPreview } from "./types";

const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

export class UnfurlError extends Error {}

/** Titles shops show to bots instead of the product. */
const BLOCK_PAGE =
  /^\s*(access denied|access to this page has been denied|attention required!?|just a moment\W*|403 forbidden|forbidden|404 not found|page not found|not found|error page|error|are you a (human|robot)\W*|robot check|security check|pardon our interruption|request blocked|you have been blocked|please verify you are a human|captcha)\s*(\|.*)?$/i;

export function isBlockPageTitle(title: string | null | undefined): boolean {
  return !!title && BLOCK_PAGE.test(title);
}

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** Refuse to fetch anything on the server's own network. */
export async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnfurlError("Only http and https links are supported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new UnfurlError("That link isn't reachable.");
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new UnfurlError("Couldn't find that website.");
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new UnfurlError("That link isn't reachable.");
  }
}

export async function fetchHtml(start: URL, extraHeaders: Record<string, string> = {}): Promise<{ html: string; finalUrl: URL }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      headers: { ...HEADERS, ...extraHeaders },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (type.startsWith("image/")) {
      return { html: `<meta property="og:image" content="${url.href}">`, finalUrl: url };
    }
    if (!res.body) return { html: "", finalUrl: url };

    // Read at most MAX_BYTES; the <head> is all we need.
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    reader.cancel().catch(() => {});
    return { html: Buffer.concat(chunks).toString("utf8"), finalUrl: url };
  }
  throw new UnfurlError("Too many redirects.");
}

type JsonLd = Record<string, unknown>;

function collectJsonLd($: cheerio.CheerioAPI): JsonLd[] {
  const out: JsonLd[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (node && typeof node === "object") {
      const obj = node as JsonLd;
      if (obj["@graph"]) visit(obj["@graph"]);
      if (obj["@type"]) out.push(obj);
    }
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      visit(JSON.parse($(el).text().trim()));
    } catch {
      /* sites ship broken JSON-LD all the time */
    }
  });
  return out;
}

function typesOf(node: JsonLd): string[] {
  const t = node["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

/** Pull a display string out of a JSON-LD value that may be a string, object or array. */
function text(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.trim() || null;
  if (Array.isArray(value)) return text(value[0]);
  if (typeof value === "object") {
    const v = value as JsonLd;
    return text(v.name) ?? text(v["@value"]);
  }
  return null;
}

function imageOf(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return imageOf(value[0]);
  if (typeof value === "object") {
    const v = value as JsonLd;
    return imageOf(v.url) ?? imageOf(v.contentUrl);
  }
  return null;
}

function imagesOf(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap(imagesOf);
  const one = imageOf(value);
  return one ? [one] : [];
}

function decode(s: string | null | undefined): string | null {
  if (!s) return null;
  const clean = cheerio.load(`<p>${s}</p>`)("p").text().replace(/\s+/g, " ").trim();
  return clean || null;
}

function formatPrice(amount: unknown, currency: unknown): string | null {
  const n = Number(amount);
  if (!amount || Number.isNaN(n)) return null;
  const cur = typeof currency === "string" && currency.length === 3 ? currency.toUpperCase() : null;
  if (!cur) return String(amount);
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  } catch {
    return `${amount} ${cur}`;
  }
}

function prettySite(host: string): string {
  const base = host.replace(/^www\./, "").split(".").slice(0, -1).join(".") || host;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export async function unfurl(rawUrl: string): Promise<LinkPreview> {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
  } catch {
    throw new UnfurlError("That doesn't look like a link.");
  }

  let html = "";
  let finalUrl = url;
  try {
    ({ html, finalUrl } = await fetchHtml(url));
  } catch (e) {
    if (e instanceof UnfurlError) throw e;
    // Site refused or timed out; fall through to the backup reader below.
  }

  // A "you look like a bot" page isn't the product: forget it.
  if (isBlockPageTitle(cheerio.load(html)("title").first().text())) html = "";

  // Big shops often block servers. Ask a free link-preview service before giving up.
  if (!/og:image|og:title/i.test(html)) {
    const backup = await microlink(finalUrl.href);
    if (backup) html = backup + html;
  }
  return parsePage(html, finalUrl);
}

/** Microlink's free tier (no key, ~50 links/day) reads pages from real browsers. */
async function microlink(url: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const { status, data } = (await res.json()) as {
      status: string;
      data?: { title?: string; description?: string; publisher?: string; image?: { url?: string } };
    };
    if (status !== "success" || !data) return null;
    const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const tags: [string, string | undefined][] = [
      ["og:title", data.title],
      ["og:description", data.description],
      ["og:site_name", data.publisher],
      ["og:image", data.image?.url],
    ];
    return tags.filter(([, v]) => v).map(([k, v]) => `<meta property="${k}" content="${attr(v!)}">`).join("");
  } catch {
    return null;
  }
}

/** Turn a page's HTML into a preview. Exported separately so it can be tested without the network. */
export function parsePage(html: string, finalUrl: URL): LinkPreview {
  const $ = cheerio.load(html);
  const meta = (...keys: string[]) => {
    for (const k of keys) {
      const v = $(`meta[property="${k}"]`).attr("content") ?? $(`meta[name="${k}"]`).attr("content");
      if (v?.trim()) return v.trim();
    }
    return null;
  };

  const ld = collectJsonLd($);
  const ldTypes = ld.flatMap(typesOf);
  // A Wikipedia biography: its infobox has a "Born" row.
  if (/wikipedia\.org$/.test(finalUrl.hostname) && $(".infobox th").filter((_, el) => /^\s*born\s*$/i.test($(el).text())).length) ldTypes.push("Person");
  // The most specific node is usually the thing the page is about.
  const main =
    ld.find((n) => typesOf(n).some((t) => !["WebSite", "WebPage", "Organization", "BreadcrumbList", "SearchAction", "ImageObject", "ItemPage", "CollectionPage"].includes(t))) ??
    null;

  const breadcrumbs = ld
    .filter((n) => typesOf(n).includes("BreadcrumbList"))
    .flatMap((n) => (Array.isArray(n.itemListElement) ? n.itemListElement : []))
    .map((el) => text((el as JsonLd).name) ?? text((el as JsonLd).item))
    .filter((x): x is string => !!x);
  // What the shop itself calls the product: Shopify's product type, the product's own category, Google's product category.
  const shopType = [
    ...[...html.matchAll(/"(?:product_type|productType)"\s*:\s*"([^"]{2,60})"/g)].map((m) => m[1]),
    text((main as JsonLd | null)?.category),
    meta("product:category", "og:product:category"),
  ].filter((x): x is string => !!x && !/^(default|none|null)$/i.test(x));
  breadcrumbs.push(...[...new Set(shopType)].slice(0, 3));

  const host = finalUrl.hostname.replace(/^www\./, "");
  const amazon = /(^|\.)amazon\./.test(host) ? amazonTitle($("title").first().text()) : null;
  const rawTitle =
    decode(meta("liked:title")) ??
    amazon?.title ??
    decode(meta("og:title", "twitter:title")) ??
    decode(text(main?.name)) ??
    decode(meta("liked:h1")) ??
    decode($("title").first().text()) ??
    titleFromPath(finalUrl) ??
    host;
  const title = isBlockPageTitle(rawTitle) ? titleFromPath(finalUrl) ?? host : rawTitle;
  const description = decode(meta("og:description", "twitter:description", "description")) ?? decode(text(main?.description));
  const site = decode(meta("og:site_name", "application-name")) ?? prettySite(host);

  // Every photo the page offers, best first; several make a collage like iMessage does.
  const candidates = [
    ...["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"].flatMap((k) =>
      $(`meta[property="${k}"], meta[name="${k}"]`).map((_, el) => $(el).attr("content")).get(),
    ),
    ...imagesOf(main?.image),
    $('link[rel="image_src"]').attr("href"),
    // Sent by the "Add to Liked" button: the biggest photo on the page.
    meta("liked:image"),
  ];
  const images: string[] = [];
  for (const c of candidates) {
    if (!c?.trim()) continue;
    // Some shops ship broken tags like "https:files/photo.jpg"; skip those.
    if (/^https?:(?!\/\/)/i.test(c.trim())) continue;
    try {
      const abs = new URL(c.trim(), finalUrl);
      if (abs.protocol !== "http:" && abs.protocol !== "https:") continue;
      if (!images.includes(abs.href)) images.push(abs.href);
    } catch {
      /* skip */
    }
    if (images.length === 4) break;
  }
  const image = images[0] ?? null;

  const offers = main?.offers ? (Array.isArray(main.offers) ? main.offers[0] : main.offers) as JsonLd : null;
  const price =
    formatPrice(meta("product:price:amount", "og:price:amount"), meta("product:price:currency", "og:price:currency")) ??
    (offers ? formatPrice(offers.price ?? offers.lowPrice, offers.priceCurrency) : null);

  const address = main?.address as JsonLd | string | undefined;
  const ldLocation =
    typeof address === "string"
      ? address
      : address
        ? [text(address.addressLocality), text(address.addressCountry)].filter(Boolean).join(", ") || null
        : null;

  const person =
    meta("liked:author") ??
    amazon?.author ??
    text(main?.brand) ??
    text(main?.byArtist) ??
    text(main?.author) ??
    text(main?.director) ??
    text(main?.creator) ??
    meta("product:brand", "og:brand", "music:musician_description", "books:author", "author");

  const signals: PageSignals = {
    host,
    path: finalUrl.pathname,
    title,
    description,
    site,
    ogType: meta("og:type"),
    ldTypes,
    breadcrumbs,
    keywords: meta("keywords"),
    ldLocation,
    person: decode(person),
  };

  let { category, kind, brand, location, alsoIn } = categorize(signals);
  // Amazon says it's a book in its page title ("…: Amazon.co.uk: Books").
  if (amazon && /:\s*(Books|Kindle Store)\s*$/i.test($("title").first().text().trim())) {
    category = "Books";
    kind = "Book";
    brand = amazon.author ?? brand;
  }

  return {
    url: finalUrl.href,
    title: cleanTitle(title, site, brand),
    image,
    images,
    description,
    site,
    category,
    kind,
    brand,
    location,
    price,
    ...(alsoIn?.length ? { alsoIn } : {}),
  };
}

/** "Surname, First" -> "First Surname" */
function personName(raw: string): string {
  const m = raw.trim().match(/^([^,]+),\s*([^,]+)$/);
  return m ? `${m[2]} ${m[1]}` : raw.trim();
}

/**
 * Amazon's page titles hold the real name and author:
 * "Barbarian Days: A Surfing Life : Finnegan, William: Amazon.co.uk: Books"
 * "Amazon.com: Barbarian Days: A Surfing Life: 9780143109488: Finnegan, William: Books"
 */
export function amazonTitle(raw: string): { title: string; author: string | null } | null {
  let t = raw.replace(/\s+/g, " ").trim();
  if (!t) return null;
  t = t.replace(/^Amazon\.[a-z.]+\s*:\s*/i, "");
  const uk = t.match(/^(.+?)\s+:\s+(.+?)\s*:\s*Amazon\.[a-z.]+(\s*:.*)?$/i);
  if (uk) return { title: uk[1].trim(), author: personName(uk[2]) };
  const parts = t.split(/\s*:\s*/).filter(Boolean);
  while (parts.length && /^(books?|kindle store|amazon\.[a-z.]+|[\dX-]{10,17})$/i.test(parts[parts.length - 1])) parts.pop();
  const isbn = parts.findIndex((p) => /^[\dX-]{10,17}$/i.test(p));
  if (isbn > 0) {
    const author = parts.slice(isbn + 1).join(", ") || null;
    return { title: parts.slice(0, isbn).join(": "), author: author ? personName(author) : null };
  }
  return parts.length ? { title: parts.join(": "), author: null } : null;
}

/** When a site won't talk to us: ".../leather-ballet-flats/1647597307624668" -> "Leather Ballet Flats" */
function titleFromPath(url: URL): string | null {
  const segments = url.pathname.split("/").filter(Boolean).reverse();
  for (const seg of segments) {
    let words: string;
    try {
      words = decodeURIComponent(seg);
    } catch {
      words = seg;
    }
    words = words.replace(/\.[a-z]{2,5}$/i, "").replace(/[-_+]+/g, " ").replace(/\b\d{4,}\b/g, "").replace(/\b(?=[a-z]*\d)[a-z0-9]{6,}\b/gi, "").replace(/\s+/g, " ").trim();
    // Skip ids, locale codes and "products"-style folders.
    if (!/[a-z]/.test(words) || words.length < 3 || !/[a-z]{3}/i.test(words) || /^[a-z]{2}([ _-][a-z]{2})?$/i.test(words)) continue;
    if (/^(products?|shop|p|item|title|track|album|book|show|hotels?|en|us|uk)$/i.test(words)) continue;
    return words.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  }
  return null;
}

/** "Bow Pumps | Miu Miu | NET-A-PORTER" -> "Bow Pumps" */
function cleanTitle(title: string, site: string | null, brand: string | null): string {
  const stripped = title
    .replace(/\s+on\s+(Spotify|Apple Music|SoundCloud|Netflix|Letterboxd|Goodreads)\b.*$/i, "")
    .replace(/\s*⭐.*$/, "")
    .trim();
  const parts = stripped.split(/\s+[|–—·•]\s+|\s+-\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return stripped || title;
  const noise = [site, brand].filter(Boolean).map((s) => s!.toLowerCase());
  const isNoise = (p: string) => {
    const lp = p.toLowerCase();
    return noise.some((n) => lp === n || (lp.includes(n) && lp.length - n.length < 6));
  };
  return parts.find((p) => !isNoise(p)) ?? parts[0];
}
