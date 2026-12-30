import "server-only";
import type { Like, LinkPreview } from "@/lib/types";
import { parsePage, unfurl, UnfurlError } from "@/lib/unfurl";
import { isPinterestLink, pinterestPin } from "./pinterest";
import { isSpotifyLink, spotifyItem } from "./spotify";
import sharp from "sharp";
import { addLike, savePhoto } from "./data";
import { googlePlace, isGooglePlaceLink } from "./google";
import { imdbTitle } from "./imdb";
import { instagramLike, isInstagramLink } from "./instagram";

/**
 * Saves a link to someone's Liked. `html` is the page as their browser saw it
 * (from the Add to Liked button); without it, we read the page ourselves.
 */
const titleCase = (slug: string) => slug.split("-").map((w) => (w.length > 2 || /^[a-z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(" ");

/**
 * Shops that block servers but whose links say enough to fill the gaps.
 * Net-a-Porter / Mr Porter: /shop/product/<brand>/<section>/<type>/<name>/<id> and a predictable photo address.
 */
function fillFromLink(link: string, p: LinkPreview): LinkPreview {
  const yoox = link.match(/^https:\/\/www\.(net-a-porter|mrporter)\.com\/[^/]+\/shop\/product\/([^/]+)\/(?:[^/]+\/)*?([^/]+)\/(\d{6,})/);
  if (!yoox) return p;
  const [, shop, brand, name, id] = yoox;
  const image = `https://www.${shop}.com/variants/images/${id}/in/w2000_q60.jpg`;
  const badBrand = !p.brand || /porter/i.test(p.brand);
  return {
    ...p,
    title: !p.title || /porter|access denied/i.test(p.title) ? titleCase(name) : p.title,
    brand: badBrand ? titleCase(brand) : p.brand,
    image: p.image ?? image,
    images: p.images?.length ? p.images : [image],
  };
}

/**
 * Airbnb sometimes answers servers with its generic home page ("Airbnb: Vacation Rentals…").
 * The same listing on another of its country sites usually comes through properly.
 */
async function airbnbRetry(link: string, p: LinkPreview): Promise<LinkPreview> {
  const id = link.match(/airbnb\.[a-z.]+\/(?:rooms|h)\/([\w-]+)/)?.[1];
  if (!id || !/^airbnb\b/i.test(p.title)) return p;
  for (const host of ["www.airbnb.co.uk", "www.airbnb.ie", "www.airbnb.ca"]) {
    const again = await unfurl(`https://${host}/${link.includes("/h/") ? "h" : "rooms"}/${id}`).catch(() => null);
    if (again && !/^airbnb\b/i.test(again.title)) return { ...again, url: p.url, category: "Places", kind: again.kind ?? "Airbnb" };
  }
  return p;
}

/**
 * Google's photo links (lh3.googleusercontent.com…) stop working after a while,
 * so Liked keeps its own copy and shows that instead.
 */
async function keepGooglePhoto(userId: string, p: LinkPreview): Promise<LinkPreview> {
  if (!p.image || !/^https:\/\/lh\d\.googleusercontent\.com\//.test(p.image)) return p;
  try {
    const res = await fetch(p.image, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return p;
    const jpeg = await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
    const id = await savePhoto(userId, `data:image/jpeg;base64,${jpeg.toString("base64")}`);
    return { ...p, image: `/api/photo/${id}`, images: [`/api/photo/${id}`] };
  } catch {
    return p;
  }
}

export async function saveLink(userId: string, link: string, html?: string): Promise<Like> {
  return addLike(userId, await previewLink(userId, link, html));
}

/** What a link would be saved as (its name, picture, list and section), without saving it. */
export async function previewLink(userId: string, link: string, html?: string): Promise<LinkPreview> {
  if (isGooglePlaceLink(link)) {
    const place = await googlePlace(link, html || undefined).catch((e) => {
      if (e instanceof UnfurlError) throw e; // e.g. a whole Google Maps list
      return null;
    });
    if (place) return keepGooglePhoto(userId, place);
  }
  if (isSpotifyLink(link)) {
    const item = await spotifyItem(link);
    if (item) return item;
  }
  // Someone's profile on Instagram, TikTok or X: a person, with their profile picture.
  const profile = socialProfile(link);
  if (profile && !html) return profile;
  if (isInstagramLink(link)) {
    const post = await instagramLike(userId, link, html || undefined).catch(() => null);
    if (post) return post;
    // Instagram wouldn't show Liked this post (some accounts block it). Save the link anyway: the saved screen asks you to
    // name it, put it in the right list and add a screenshot.
    if (!html) {
      const u = new URL(link);
      const slide = u.searchParams.get("img_index");
      u.search = slide && slide !== "1" ? `?img_index=${slide}` : "";
      return { url: u.href, title: "Instagram post", image: null, images: [], description: null, site: "Instagram", category: "Other", kind: null, brand: null, location: null, price: null };
    }
  }
  if (isPinterestLink(link)) {
    const pin = await pinterestPin(link).catch(() => null);
    if (pin) {
      // A product pin: save the product itself (with the pin's picture if the shop gives none).
      if (pin.source) {
        const product = await unfurl(pin.source).catch(() => null);
        if (product && product.title) return { ...product, image: product.image ?? pin.preview.image, images: product.images?.length ? product.images : pin.preview.images };
      }
      return pin.preview;
    }
  }
  if (/imdb\.com\/(?:[a-z-]+\/)?title\/tt\d+/.test(link)) {
    const title = await imdbTitle(link).catch(() => null);
    if (title) return title;
  }
  const preview = html ? parsePage(html, new URL(link)) : await unfurl(link).catch((e) => {
    // A blocked shop we can still fill in from its link.
    if (/net-a-porter|mrporter/.test(link)) return { url: link, title: "", image: null, images: [], description: null, site: "Net-a-Porter", category: "Closet", kind: null, brand: null, location: null, price: null } as LinkPreview;
    throw e;
  });
  return fillFromLink(link, nameFromLinkIfBlocked(link, await airbnbRetry(link, preview)));
}

/** instagram.com/name, tiktok.com/@name, x.com/name → a person (Instagram hides its pages from servers, so this is all we can read). */
function socialProfile(link: string): LinkPreview | null {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  let network: "instagram" | "tiktok" | "x" | null = null;
  let handle: string | null = null;
  if (/(^|\.)instagram\.com$/.test(host) && parts.length === 1 && !/^(p|reel|reels|tv|stories|explore|accounts)$/.test(parts[0])) [network, handle] = ["instagram", parts[0]];
  else if (/(^|\.)tiktok\.com$/.test(host) && parts.length === 1 && parts[0].startsWith("@")) [network, handle] = ["tiktok", parts[0].slice(1)];
  else if (/^(x|twitter)\.com$/.test(host) && parts.length === 1 && !/^(home|explore|search|i|settings)$/.test(parts[0])) [network, handle] = ["x", parts[0]];
  if (!network || !handle || !/^[\w.]{1,40}$/.test(handle)) return null;
  // Their profile picture can't be read without signing in: the card shows their initial.
  const image = null;
  return {
    url: `https://${host}/${network === "tiktok" ? "@" : ""}${handle}/`,
    title: `@${handle}`,
    image,
    images: [],
    description: null,
    site: network === "x" ? "X" : network === "tiktok" ? "TikTok" : "Instagram",
    category: "People",
    kind: network === "x" ? "X" : network === "tiktok" ? "TikTok" : "Instagram",
    brand: null,
    location: null,
    price: null,
  };
}

/** A shop that turned Liked away ("Home", "Access denied", "Just a moment…"): name it from its link instead. */
function nameFromLinkIfBlocked(link: string, p: LinkPreview): LinkPreview {
  // A title that names the page, not the thing: "Home", "Access denied", or a site whose every page is called "Classes".
  const generic = /^(home|homepage|access denied|just a moment|attention required|forbidden|403|404|page not found|not found|robot check|are you a robot|captcha|error|welcome|classes|our classes|shop|shop all|store|new|new in|book now|untitled)\b/i;
  if (p.title && !(generic.test(p.title.trim()) && p.title.trim().split(/\s+/).length <= 3)) return p;
  const u = new URL(link);
  const slug = u.pathname.split("/").filter(Boolean).pop() ?? "";
  // The page's picture is often its logo, named after the business: ".../Fuze+House+Logo.png" → "Fuze House".
  const logo = p.image?.match(/\/([^/]+?)[-_+ %20]*logo[^/]*$/i)?.[1];
  const fromLogo = logo ? titleCase(decodeURIComponent(logo.replace(/\+/g, " ")).replace(/[-_]+/g, " ").trim()) : "";
  const fromSlug = titleCase(decodeURIComponent(slug).replace(/\.[a-z]+$/i, "").replace(/[_+]/g, "-").replace(/-?\d{5,}$/, ""));
  const name = fromLogo || fromSlug || titleCase(u.hostname.replace(/^www\./, "").split(".")[0]);
  return name ? { ...p, title: name } : p;
}
