import "server-only";
import * as cheerio from "cheerio";
import { FOOD_KIND, isVenue, type Category, type LinkPreview } from "@/lib/types";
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

// OpenStreetMap's search allows one request a second; faster than that it stops answering.
let lastLookup = 0;
async function politely() {
  const wait = lastLookup + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastLookup = Date.now();
}

async function lookup(name: string, lat: number | null, lon: number | null): Promise<Osm | null> {
  const near = lat != null && lon != null ? `&viewbox=${lon - 0.05},${lat + 0.05},${lon + 0.05},${lat - 0.05}&bounded=1` : "";
  // Near a spot means near it: never fall back to the same name anywhere in the world (that's how a West Palm Beach
  // restaurant became "Oklahoma City").
  for (const extra of [near]) {
    try {
      await politely();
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

/** "Name · 5 Trebeck St, London W1J 7LT, UK" → name and address. Only splits off what looks like an address. */
export function splitNameAddress(raw: string): { name: string; address: string | null } {
  const dot = raw.split(/\s+·\s+/);
  if (dot.length > 1) return { name: dot[0].trim(), address: dot.slice(1).join(", ").trim() || null };
  const parts = raw.split(/,\s*/);
  if (parts.length > 1) {
    const rest = parts.slice(1).join(", ");
    // "Fish Cheeks, 55 Bond St, New York" yes; "Florence, Italy" too; "Smith, Jones & Co" no (no place words).
    if (/\d/.test(rest) || parts.length >= 3 || /\b(street|st|road|rd|avenue|ave|lane|ln|square|sq|place|pl)\b/i.test(rest) || rest.length <= 30)
      return { name: parts[0].trim(), address: rest.trim() };
  }
  return { name: raw.trim(), address: null };
}

const simple = (s: string | undefined) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").trim();

/**
 * Finds the place on OpenStreetMap (what it is, its town, its website). The name alone, near where it is;
 * then its address (often the place itself), and the name near that; then the part after a dash
 * ("Papolchac - Coqui Coqui Coba Residences"). Never the name and address glued together: that finds nothing.
 */
async function findPlace(name: string, address: string | null, lat: number | null, lon: number | null): Promise<Osm | null> {
  const want = simple(name);
  const sameName = (o: Osm | null) => {
    const got = simple(o?.name);
    return !!got && (got === want || got.includes(want) || want.includes(got));
  };
  // We know the spot (from the link): the name, near it.
  if (lat != null && lon != null) {
    const near = await lookup(name, lat, lon);
    if (near) return near;
  }
  if (address) {
    // The address usually finds the place itself ("5 Trebeck St, London" → Noble Rot Mayfair, a restaurant).
    // Long ones ("5 Trebeck St, Shepherd Market, London W1J 7LT, United Kingdom") are tried short too: street and town.
    const bits = address.split(/,\s*/);
    let at = await lookup(address, null, null);
    if (!at && bits.length > 2) at = await lookup([bits[0], ...bits.slice(-2)].join(", "), null, null);
    if (at && sameName(at)) return at;
    // Otherwise the name, close to that address.
    if (at) {
      const near = await lookup(name, Number(at.lat), Number(at.lon));
      if (near) return near;
    }
  }
  // Just a name: only trust a match with the same name ("Funny Bar" alone could be anywhere, so use the address above when there is one).
  const byName = await lookup(name, null, null);
  // A same-named place counts if there's no address to check, or it's in the same town, postcode or country as the address.
  const inSameArea = (o: Osm) => {
    if (!address) return true;
    const a = simple(address);
    return [o.address?.postcode, o.address?.city, o.address?.town, o.address?.village, o.address?.suburb].some((x) => x && a.includes(simple(x)));
  };
  if (byName && sameName(byName) && inSameArea(byName)) return byName;
  if (/ [-–] /.test(name)) {
    const after = await lookup(name.split(/ [-–] /).pop()!, lat, lon);
    if (after) return after;
  }
  return null;
}

/** Restaurants, cafés and bars go in Dining; everything else on a map in Places. */
const listFor = (kind: string): Category => (FOOD_KIND.test(kind.toLowerCase()) ? "Dining" : "Places");

/** Google's own label ("Modern British restaurant", "Wine bar", "Boutique hotel") → our type. */
export function kindFromGoogle(label: string): string | null {
  const l = label.trim().toLowerCase();
  if (!l || l.length > 60) return null;
  if (/hotel|motel|inn\b|b&b|bed & breakfast|guest ?house|hostel|resort|lodge|holiday|vacation|villa|apartment/.test(l)) return "Hotel";
  if (/caf[eé]|coffee|bakery|patisserie|tea ?room|dessert|ice cream|gelato/.test(l)) return /bakery/.test(l) ? "Bakery" : "Café";
  if (/\bbar\b|pub|cocktail|wine bar|brewery|lounge|night ?club/.test(l)) return "Bar";
  if (/restaurant|bistro|trattoria|pizzeria|steakhouse|brasserie|diner|eatery|sushi|ramen|taqueria|food/.test(l)) return "Restaurant";
  if (/museum|gallery|theat|opera|cinema|concert|church|cathedral|temple|palace|castle|monument|historical|landmark/.test(l)) return /museum|gallery/.test(l) ? "Museum" : /theat|opera|cinema|concert/.test(l) ? "Theatre" : "Sight";
  if (/beach|park|garden|lake|mountain|viewpoint|nature|waterfall|hiking/.test(l)) return /beach/.test(l) ? "Beach" : "Park";
  if (/store|shop|boutique|market|outlet/.test(l)) return "Store";
  return null;
}

const HOTEL = /\b(hotel|resort|inn|lodge|residences?|suites|villas?|hostel|guest ?house|b&b|ryokan|riad|posada|pousada|masseria|agriturismo|chalet)\b/i;
const FOOD = /\b(restaurant|ristorante|trattoria|osteria|bistro|brasserie|caf[eé]|coffee|bakery|boulangerie|bar|pub|pizzeria|pizza|apizza|taqueria|tacos?|burgers?|bagels?|deli|noodles?|dumplings?|kitchen|grill|diner|izakaya|sushi|ramen|tavern|taverna|cantina|wine|eatery|canteen|bbq|steakhouse|bakehouse|patisserie|creperie|gelateria)\b/i;

function categoryOf(osm: Osm | null, name: string, travelHotel: boolean): { category: Category; kind: string } {
  if (travelHotel) return { category: "Places", kind: "Hotel" };
  const t = osm?.type ?? "";
  const c = osm?.category ?? "";
  if (c === "tourism" && /hotel|guest_house|hostel|motel|apartment|chalet/.test(t)) return { category: "Places", kind: t === "guest_house" ? "B&B" : "Hotel" };
  if (c === "amenity" && /restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten/.test(t)) {
    const kind = t === "cafe" ? "Café" : t === "bar" || t === "pub" ? "Bar" : "Restaurant";
    return { category: "Dining", kind };
  }
  if (c === "shop" && /bakery|pastry|deli|coffee/.test(t)) return { category: "Dining", kind: t === "bakery" ? "Bakery" : "Café" };
  if (HOTEL.test(name)) return { category: "Places", kind: "Hotel" };
  if (FOOD.test(name)) return { category: "Dining", kind: /caf[eé]|coffee/i.test(name) ? "Café" : /\bbar|pub\b/i.test(name) ? "Bar" : "Restaurant" };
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
  // Short share links (maps.app.goo.gl) answer servers with Firebase's "open in the app" page, which has no address.
  // Asked plainly, they redirect to the real place (name, address and coordinates).
  const shared = start;
  if (!pageHtml && /^(maps\.app\.goo\.gl|goo\.gl|share\.google|g\.co)$/.test(start.hostname.replace(/^www\./, ""))) start = await resolveShortLink(start);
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
  // Google can drop the ?q= ("Name, address") on its way to the page, so the link we started from counts too.
  const fromPage = fromUrl(finalUrl), fromStart = fromUrl(start);
  const fromLink = {
    name: fromPage.name ?? fromStart.name,
    lat: fromPage.lat ?? fromStart.lat,
    lon: fromPage.lon ?? fromStart.lon,
  };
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

  // "Noble Rot Mayfair · 5 Trebeck St, London" or "Fish Cheeks, 55 Bond St, New York": the name, and where it is.
  const split = splitNameAddress(name);
  name = split.name;
  const osm = await findPlace(name, split.address, fromLink.lat, fromLink.lon);
  // Not on OpenStreetMap: the address still says which town it's in.
  const area = !osm && split.address ? await lookup(split.address, null, null) : null;
  // What Google itself calls it ("Modern British restaurant"), when the browser sent the page.
  const googleKind = kindFromGoogle($('button[jsaction*="category"]').first().text());
  const { category, kind } = googleKind ? { category: listFor(googleKind), kind: googleKind } : categoryOf(osm, name, travelHotel);
  const spot = osm ?? area;
  const lat = fromLink.lat ?? (spot ? Number(spot.lat) : null);
  const lon = fromLink.lon ?? (spot ? Number(spot.lon) : null);

  image ??= await websitePhoto(osm?.extratags?.website ?? osm?.extratags?.["contact:website"]);
  if (!image && lat != null && lon != null) image = await photoOf(name, osm?.address?.country ?? null, lat, lon, { venue: isVenue(kind), pretty: !isVenue(kind) });

  // Keep the short share link if that's what was pasted; it's the one that opens the app.
  return {
    url: shared.href,
    title: name.slice(0, 300),
    image,
    images: image ? [image] : [],
    description: null,
    site: travelHotel ? "Google Hotels" : "Google Maps",
    category,
    kind,
    brand: null,
    location: townOf(osm ?? area),
    price: null,
  };
}

/**
 * Re-reads a saved Google Maps place: splits an address out of its name, finds what it is on OpenStreetMap,
 * and returns the corrected name, type and town (null when nothing better was found).
 */
export async function retypePlace(title: string, kind: string | null, knownTown: string | null = null): Promise<{ title: string; kind: string | null; location: string | null; category: Category } | null> {
  const { name, address } = splitNameAddress(title.replace(/[’‘]/g, "'"));
  // Its town, if we already know it, helps find the right one ("Lenny's Apizza" in London, not Connecticut).
  const osm = await findPlace(name, address ?? knownTown, null, null);
  const generic = !kind || kind === "Place";
  // OpenStreetMap's answer, or failing that the name itself ("Lenny's Apizza" is a restaurant).
  const better = categoryOf(osm, name, false).kind;
  const newKind = generic && better && better !== "Place" ? better : kind;
  const location = townOf(osm) ?? (address ? address.split(/,\s*/).slice(-2).join(", ") : null);
  if (!osm && !address && name === title) return null;
  if (name === title && newKind === kind && !location) return null;
  return { title: name, kind: newKind, location, category: newKind ? listFor(newKind) : "Places" };
}

/** A restaurant's, café's, bar's or hotel's own photo, found through its website on OpenStreetMap. */
export async function venueWebsitePhoto(title: string, town: string | null): Promise<string | null> {
  const { name, address } = splitNameAddress(title.replace(/[’‘]/g, "'"));
  const osm = await findPlace(name, address ?? town, null, null);
  return websitePhoto(osm?.extratags?.website ?? osm?.extratags?.["contact:website"]);
}

/** Follows a short Maps link's redirects without looking like a browser (which gets an app interstitial instead). */
async function resolveShortLink(link: URL): Promise<URL> {
  let url = link;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, { redirect: "manual", headers: { "User-Agent": "curl/8.7.1", Accept: "*/*" }, signal: AbortSignal.timeout(7000) }).catch(() => null);
    const next = res && res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    url = new URL(next, url);
    if (/google\.[a-z.]+$/.test(url.hostname) && /\/maps/.test(url.pathname)) break;
  }
  // A link Google doesn't know (share.google/error): keep the one that was shared.
  return /\/error\b/.test(url.pathname) ? link : url;
}
