import "server-only";
import * as cheerio from "cheerio";
import { isVenue, type Category, type LinkPreview } from "@/lib/types";
import { fetchHtml, UnfurlError } from "@/lib/unfurl";
import { photoOf } from "./placePhoto";

/**
 * Google Maps and Google Travel links (restaurants, hotels, shops, towns).
 * Google's pages are built in the browser, so we read what we can from the
 * link and the page title, then look the place up on OpenStreetMap for its
 * type, town and website, and take a photo from its website or Wikipedia.
 */

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

export function isGooglePlaceLink(raw: string): boolean {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "maps.app.goo.gl" || host === "share.google" || host === "g.co") return true;
    if (host === "goo.gl" && u.pathname.startsWith("/maps")) return true;
    if (/^maps\.google\.[a-z.]+$/.test(host)) return true;
    return /^google\.[a-z.]+$/.test(host) && /^\/(maps|travel)\b/.test(u.pathname);
  } catch {
    return false;
  }
}

// Google's own words in page titles.
const GENERIC = /^(google( maps| travel| hotels| search)?|before you continue.*|sign in.*)$/i;

function cleanTitle(t: string | null | undefined): string | null {
  if (!t) return null;
  const name = t
    .replace(/\s*[-–·|]\s*Google( Maps| hotels| Travel| Search)?\s*$/i, "")
    .trim();
  return name && !GENERIC.test(name) ? name : null;
}

/** Name and coordinates from a Maps address like /maps/place/Name/@51.5,-0.1,17z/data=…!3d51.5!4d-0.1 */
function fromUrl(u: URL): { name: string | null; lat: number | null; lon: number | null } {
  let name: string | null = null;
  const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
  if (place) name = decodeURIComponent(place[1].replace(/\+/g, " "));
  name ??= u.searchParams.get("q") ?? u.searchParams.get("query");
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) name = null; // just coordinates
  const exact = u.href.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  const at = u.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const ll = exact ?? at;
  return { name: name?.trim() || null, lat: ll ? Number(ll[1]) : null, lon: ll ? Number(ll[2]) : null };
}

interface Osm {
  name?: string;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
}

async function lookup(name: string, lat: number | null, lon: number | null): Promise<Osm | null> {
  const near = lat != null && lon != null ? `&viewbox=${lon - 0.05},${lat + 0.05},${lon + 0.05},${lat - 0.05}&bounded=1` : "";
  for (const extra of near ? [near, ""] : [""]) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(name)}&format=jsonv2&addressdetails=1&extratags=1&limit=3&accept-language=en${extra}`,
        { headers: UA, signal: AbortSignal.timeout(7000) },
      );
      if (!res.ok) continue;
      const list = (await res.json()) as Osm[];
      if (list[0]) return list[0];
    } catch {
      /* try the next way */
    }
  }
  return null;
}

const HOTEL = /\b(hotel|resort|inn|lodge|residences?|suites|villas?|hostel|guest ?house|b&b|ryokan|riad|posada|pousada|masseria|agriturismo|chalet)\b/i;
const FOOD = /\b(restaurant|ristorante|trattoria|osteria|bistro|brasserie|caf[eé]|coffee|bakery|boulangerie|bar|pub|pizzeria|taqueria|kitchen|grill|diner|izakaya|sushi|ramen|tavern|taverna|cantina|wine|eatery|canteen)\b/i;

function categoryOf(osm: Osm | null, name: string, travelHotel: boolean): { category: Category; kind: string } {
  if (travelHotel) return { category: "Places", kind: "Hotel" };
  const t = osm?.type ?? "";
  const c = osm?.category ?? "";
  if (c === "tourism" && /hotel|guest_house|hostel|motel|apartment|chalet/.test(t)) return { category: "Places", kind: t === "guest_house" ? "B&B" : "Hotel" };
  if (c === "amenity" && /restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten/.test(t)) {
    const kind = t === "cafe" ? "Café" : t === "bar" || t === "pub" ? "Bar" : "Restaurant";
    return { category: "Places", kind };
  }
  if (c === "shop" && /bakery|pastry|deli|coffee/.test(t)) return { category: "Places", kind: t === "bakery" ? "Bakery" : "Café" };
  if (HOTEL.test(name)) return { category: "Places", kind: "Hotel" };
  if (FOOD.test(name)) return { category: "Places", kind: /caf[eé]|coffee/i.test(name) ? "Café" : /\bbar|pub\b/i.test(name) ? "Bar" : "Restaurant" };
  const kind =
    c === "shop" ? "Shop"
    : c === "tourism" && /museum|gallery/.test(t) ? "Museum"
    : c === "amenity" && /theatre|cinema|arts_centre|library|concert_hall/.test(t) ? "Theatre"
    : c === "historic" || (c === "tourism" && /attraction|artwork/.test(t)) ? "Sight"
    : c === "leisure" && /park|garden|nature_reserve/.test(t) ? "Park"
    : c === "natural" ? (t === "beach" ? "Beach" : "Nature")
    : c === "tourism" && t === "viewpoint" ? "Viewpoint"
    : "Place";
  return { category: "Places", kind };
}

function townOf(osm: Osm | null): string | null {
  const a = osm?.address;
  if (!a) return null;
  const town = a.city ?? a.town ?? a.village ?? a.suburb ?? a.municipality ?? a.county ?? a.state;
  return [town, a.country].filter(Boolean).join(", ") || null;
}

/** The og:image of the place's own website, if it has a real photo. */
export async function websitePhoto(site: string | undefined): Promise<string | null> {
  if (!site) return null;
  try {
    const { html, finalUrl } = await fetchHtml(new URL(/^https?:/.test(site) ? site : `https://${site}`));
    const $ = cheerio.load(html);
    const img = $('meta[property="og:image"]').attr("content") ?? $('meta[name="twitter:image"]').attr("content");
    if (!img || /logo|favicon|icon/i.test(img)) return null;
    return new URL(img, finalUrl).href;
  } catch {
    return null;
  }
}

/** A photo Google itself put in the page (place photos live on googleusercontent.com). */
function googlePhoto($: cheerio.CheerioAPI): string | null {
  const img = $('meta[property="og:image"]').attr("content") ?? $('meta[itemprop="image"]').attr("content");
  return img && /googleusercontent\.com/.test(img) && !/staticmap|maps\/api/.test(img) ? img.replace(/=w\d+-h\d+[^&]*$/, "=w1200") : null;
}

/** Microlink reads pages in a real browser; used for the place's name when Google hides it from servers. */
async function browserTitle(url: string): Promise<{ title: string | null; image: string | null }> {
  try {
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) return { title: null, image: null };
    const { data } = (await res.json()) as { data?: { title?: string; image?: { url?: string } } };
    const image = data?.image?.url && /googleusercontent\.com/.test(data.image.url) ? data.image.url : null;
    return { title: cleanTitle(data?.title), image };
  } catch {
    return { title: null, image: null };
  }
}

/**
 * Turns a Google Maps / Travel link into a like.
 * `pageHtml` is the page as the browser saw it (from the Add to Liked button), when we have it.
 */
export async function googlePlace(raw: string, pageHtml?: string): Promise<LinkPreview | null> {
  let start: URL;
  try {
    start = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  let html = pageHtml ?? "";
  let finalUrl = start;
  if (!pageHtml) {
    try {
      // The consent cookie skips Europe's "Before you continue" page.
      ({ html, finalUrl } = await fetchHtml(start, { Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+", "Accept-Language": "en-GB,en;q=0.9" }));
    } catch {
      /* go on with the link alone */
    }
  }
  const $ = cheerio.load(html);
  // A shared Google Maps list ("Shared places list · Dec 26 · Lucia"), not a place: say so rather than save it.
  const pageTitle = `${$('meta[property="og:title"]').attr("content") ?? ""} ${$("title").first().text()}`;
  if (/\/placelists?\b|\/lists?\//.test(finalUrl.pathname) || /shared places list|saved places|\blist\s*·/i.test(pageTitle))
    throw new UnfurlError("That’s a Google Maps list, not one place. Open the list and share each place from it instead.");
  const fromLink = fromUrl(finalUrl);
  const travelHotel = /\/travel\/hotels\b/.test(finalUrl.pathname) || /\/travel\/hotels\b/.test(start.pathname);

  let name =
    fromLink.name ??
    cleanTitle($('meta[property="og:title"]').attr("content")?.split(" · ")[0]) ??
    cleanTitle($("title").first().text()) ??
    cleanTitle($('meta[itemprop="name"]').attr("content")?.split(" · ")[0]);
  // Photos Google put in the page (only there when the browser sent it, via the Add to Liked button).
  const inPage = html.match(/https:\/\/lh\d\.googleusercontent\.com\/(?:p|grass-cs|gps-cs-s|gps-proxy)\/[\w-]{20,}/);
  let image = googlePhoto($) ?? (inPage ? `${inPage[0]}=w1200` : null);
  if (!name || !image) {
    const seen = await browserTitle(finalUrl.href);
    name ??= seen.title;
    image ??= seen.image;
  }
  if (!name) return null;

  // "Papolchac - Coqui Coqui Coba Residences & Spa": try the full name, then the part after the dash.
  let osm = await lookup(name, fromLink.lat, fromLink.lon);
  if (!osm && / [-–] /.test(name)) osm = await lookup(name.split(/ [-–] /).pop()!, fromLink.lat, fromLink.lon);
  // A search like "Fish Cheeks, 55 Bond St, New York": show just the place's name.
  if (!osm && name.includes(",")) osm = await lookup(name.split(",")[0].trim(), fromLink.lat, fromLink.lon);
  if (name.includes(",") && (finalUrl.searchParams.get("query") || finalUrl.searchParams.get("q"))) name = osm?.name || name.split(",")[0].trim();
  const { category, kind } = categoryOf(osm, name, travelHotel);
  const lat = fromLink.lat ?? (osm ? Number(osm.lat) : null);
  const lon = fromLink.lon ?? (osm ? Number(osm.lon) : null);

  image ??= await websitePhoto(osm?.extratags?.website ?? osm?.extratags?.["contact:website"]);
  if (!image && lat != null && lon != null) image = await photoOf(name, osm?.address?.country ?? null, lat, lon, { venue: isVenue(kind), pretty: !isVenue(kind) });

  // Keep the short share link if that's what was pasted; it's the one that opens the app.
  return {
    url: start.href,
    title: name.slice(0, 300),
    image,
    images: image ? [image] : [],
    description: null,
    site: travelHotel ? "Google Hotels" : "Google Maps",
    category,
    kind,
    brand: null,
    location: townOf(osm),
    price: null,
  };
}
