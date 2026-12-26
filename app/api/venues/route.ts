import { addLike, recordAdd } from "@/lib/server/data";
import { websitePhoto } from "@/lib/server/google";
import { authed, body, fail, json } from "@/lib/server/http";
import { photoOf } from "@/lib/server/placePhoto";
import type { PlaceHit } from "../places/route";

/** A restaurant or hotel found by name on OpenStreetMap (via Photon; free, no key). */
export interface VenueHit extends PlaceHit {
  /** OpenStreetMap id like "N123", used to find its website when saved. */
  osm: string | null;
}

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

const TAGS = {
  restaurants: ["amenity:restaurant", "amenity:cafe", "amenity:bar", "amenity:pub", "amenity:fast_food", "amenity:ice_cream", "amenity:biergarten", "shop:bakery", "shop:pastry", "shop:coffee"],
  hotels: ["tourism:hotel", "tourism:guest_house", "tourism:apartment", "tourism:chalet", "tourism:hostel", "tourism:motel", "tourism:camp_site", "tourism:alpine_hut"],
} as const;
type Kind = keyof typeof TAGS;

const KIND: Record<string, string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  coffee: "Café",
  bar: "Bar",
  pub: "Bar",
  fast_food: "Restaurant",
  ice_cream: "Ice cream",
  biergarten: "Bar",
  bakery: "Bakery",
  pastry: "Bakery",
  hotel: "Hotel",
  guest_house: "B&B",
  apartment: "Apartment",
  chalet: "Cabin",
  hostel: "Hostel",
  motel: "Hotel",
  camp_site: "Campsite",
  alpine_hut: "Cabin",
};

interface Feature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; osm_type?: string; osm_id?: number; osm_value?: string; city?: string; town?: string; village?: string; district?: string; locality?: string; state?: string; country?: string };
}

const typeOf = (req: Request): Kind => (new URL(req.url).searchParams.get("type") === "hotels" ? "hotels" : "restaurants");

export const GET = authed(async (_user, req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json([]);
  const type = typeOf(req);
  try {
    const find = async (filter: string) => {
      const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=12&lang=en${filter}`, {
        headers: UA,
        signal: AbortSignal.timeout(8000),
        next: { revalidate: 86400 },
      });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as { features?: Feature[] };
    };
    let data = await find(TAGS[type].map((t) => `&osm_tag=${t}`).join(""));
    // Not tagged as we'd expect (a hotel mapped as its restaurant): any restaurant, hotel or sight.
    if (!data.features?.length) data = await find("&osm_tag=amenity&osm_tag=tourism&osm_tag=leisure");
    const seen = new Set<string>();
    const hits: VenueHit[] = (data.features ?? [])
      .filter((f) => f.properties.name)
      .map((f) => {
        const p = f.properties;
        const town = p.city ?? p.town ?? p.village ?? p.locality ?? p.district ?? p.state ?? null;
        return {
          name: p.name!,
          area: [town, p.country].filter(Boolean).join(", ") || null,
          country: p.country ?? null,
          kind: KIND[p.osm_value ?? ""] ?? (type === "hotels" ? "Hotel" : "Restaurant"),
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
          osm: p.osm_type && p.osm_id ? `${p.osm_type}${p.osm_id}` : null,
        };
      })
      .filter((h) => {
        const key = `${h.name}|${h.area}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 6);
    const out = json(hits);
    out.headers.set("Cache-Control", "private, max-age=3600");
    return out;
  } catch {
    return fail("Search is busy. Try again in a moment.", 502);
  }
});

/** Its website, from OpenStreetMap. */
async function websiteOf(osm: string | null): Promise<string | null> {
  if (!osm || !/^[NWR]\d+$/.test(osm)) return null;
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/lookup?osm_ids=${osm}&format=jsonv2&extratags=1`, { headers: UA, signal: AbortSignal.timeout(6000) });
    const [hit] = (await res.json()) as { extratags?: Record<string, string> }[];
    const site = hit?.extratags?.website ?? hit?.extratags?.["contact:website"] ?? null;
    return site && /^https?:\/\//.test(site) ? site : site ? `https://${site}` : null;
  } catch {
    return null;
  }
}

/** Save a restaurant or hotel picked from the search results. */
export const POST = authed(async (user, req) => {
  await recordAdd(user.id, "search");
  const type = typeOf(req);
  const v = await body<VenueHit>(req);
  const name = typeof v.name === "string" ? v.name.trim().slice(0, 200) : "";
  const lat = Number(v.lat);
  const lon = Number(v.lon);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return fail("Pick one from the list.");
  const area = typeof v.area === "string" ? v.area.slice(0, 200) : null;
  const country = typeof v.country === "string" ? v.country.slice(0, 100) : null;
  const website = await websiteOf(typeof v.osm === "string" ? v.osm : null);
  const image = (await websitePhoto(website ?? undefined)) ?? (await photoOf(name, country, lat, lon, { venue: true }));
  const like = await addLike(user.id, {
    // Its own website when it has one; otherwise it on Google Maps.
    url: website ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, area].filter(Boolean).join(", "))}`,
    title: name,
    image,
    images: image ? [image] : [],
    description: null,
    site: website ? new URL(website).hostname.replace(/^www\./, "") : "Google Maps",
    category: type === "hotels" ? "Places" : "Dining",
    kind: typeof v.kind === "string" ? v.kind.slice(0, 40) : type === "hotels" ? "Hotel" : "Restaurant",
    brand: null,
    location: area,
    price: null,
  });
  return json(like);
});
