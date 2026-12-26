import "server-only";
import type { Like, LinkPreview } from "@/lib/types";
import { parsePage, unfurl, UnfurlError } from "@/lib/unfurl";
import { isPinterestLink, pinterestPin } from "./pinterest";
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
  if (isInstagramLink(link)) {
    const post = await instagramLike(userId, link, html || undefined).catch(() => null);
    if (post) return post;
    if (!html) throw new UnfurlError("Instagram only shows its pages to people who are signed in. Open it in Chrome and press your Add to Liked button instead.");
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
  return fillFromLink(link, await airbnbRetry(link, preview));
}
