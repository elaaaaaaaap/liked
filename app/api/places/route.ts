import { addLike, recordAdd } from "@/lib/server/data";
import { photoOf } from "@/lib/server/placePhoto";
import { authed, body, fail, json } from "@/lib/server/http";

/** A town, city, island or spot found by name, from Photon (OpenStreetMap; free, no key). */
export interface PlaceHit {
  name: string;
  /** Region and country, e.g. "Tuscany, Italy". */
  area: string | null;
  country: string | null;
  kind: string;
  lat: number;
  lon: number;
}

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    country?: string;
    state?: string;
    county?: string;
    city?: string;
    osm_key?: string;
    osm_value?: string;
    type?: string;
  };
}

const KIND: Record<string, string> = {
  city: "City",
  town: "Town",
  village: "Village",
  hamlet: "Village",
  island: "Island",
  islet: "Island",
  archipelago: "Islands",
  suburb: "Neighbourhood",
  neighbourhood: "Neighbourhood",
  quarter: "Neighbourhood",
  locality: "Place",
  region: "Region",
  state: "Region",
  province: "Region",
  county: "Region",
  country: "Country",
  beach: "Beach",
  bay: "Bay",
  peak: "Mountain",
  volcano: "Mountain",
  lake: "Lake",
  national_park: "Park",
  park: "Park",
  museum: "Museum",
  attraction: "Sight",
  viewpoint: "Viewpoint",
};

// Places people travel to first; street addresses and shops last.
const RANK: Record<string, number> = { place: 0, natural: 1, boundary: 2, tourism: 2, leisure: 3, historic: 3 };

export const GET = authed(async (_user, req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return json([]);
  try {
    let hits = await search(q);
    // Photon misses accents ("deia" for Deià); OpenStreetMap's own search doesn't.
    const first = plain(q.split(/[\s,]+/)[0]);
    if (!hits.some((h) => plain(h.name).startsWith(first))) {
      const more = await nominatim(q).catch(() => []);
      hits = [...more, ...hits.filter((h) => !more.some((m) => m.name === h.name && m.area === h.area))];
    }
    // "deia mallorca": search the name alone, then keep the ones in that area.
    const words = q.split(/\s+/);
    for (let cut = words.length - 1; !hits.length && cut >= 1; cut--) {
      const rest = plain(words.slice(cut).join(" "));
      const alts = [rest, ...(ALIASES[rest]?.split(" ") ?? [])];
      hits = (await search(words.slice(0, cut).join(" "), 20)).filter((h) => alts.some((a) => plain(`${h.area} ${h.country}`).includes(a)));
    }
    const out = json(hits.slice(0, 6));
    out.headers.set("Cache-Control", "private, max-age=3600");
    return out;
  } catch {
    return fail("Place search is busy. Try again in a moment.", 502);
  }
});

interface NominatimHit {
  name?: string;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
  addresstype?: string;
  address?: { state?: string; county?: string; island?: string; country?: string };
}

async function nominatim(q: string): Promise<PlaceHit[]> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=6&accept-language=en`, {
    headers: UA,
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 86400 },
  });
  if (!res.ok) return [];
  const list = (await res.json()) as NominatimHit[];
  return list
    .filter((h) => h.name && (RANK[h.category ?? ""] ?? 9) < 9)
    .map((h) => {
      const a = h.address ?? {};
      const region = [a.island, a.state, a.county].find((x) => x && x !== h.name) ?? null;
      return {
        name: h.name!,
        area: [region, a.country !== h.name ? a.country : null].filter(Boolean).join(", ") || null,
        country: a.country ?? null,
        kind: KIND[h.addresstype ?? ""] ?? KIND[h.type ?? ""] ?? "Place",
        lat: Number(h.lat),
        lon: Number(h.lon),
      };
    });
}

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Some islands and towns have local names English search misses (Mallorca = Majorca).
const ALIASES: Record<string, string> = {
  mallorca: "majorca balearic",
  majorca: "mallorca balearic",
  ibiza: "balearic",
  menorca: "balearic",
  sicily: "sicilia",
  sardinia: "sardegna",
  tuscany: "toscana",
  puglia: "apulia",
  amalfi: "campania",
  capri: "campania",
  crete: "kriti",
  corsica: "corse",
  provence: "provence-alpes",
  bali: "indonesia",
  uk: "united kingdom",
  usa: "united states",
  us: "united states",
};

async function search(q: string, limit = 10): Promise<PlaceHit[]> {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en`, {
      headers: UA,
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const seen = new Set<string>();
    return (data.features ?? [])
      .filter((f) => f.properties.name && (RANK[f.properties.osm_key ?? ""] ?? 9) < 9)
      .sort((a, b) => (RANK[a.properties.osm_key ?? ""] ?? 9) - (RANK[b.properties.osm_key ?? ""] ?? 9))
      .map((f) => {
        const p = f.properties;
        const region = [p.state, p.county].find((x) => x && x !== p.name) ?? null;
        return {
          name: p.name!,
          area: [region, p.country !== p.name ? p.country : null].filter(Boolean).join(", ") || null,
          country: p.country ?? null,
          kind: KIND[p.osm_value ?? ""] ?? KIND[p.type ?? ""] ?? "Place",
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
        };
      })
      .filter((h) => {
        const key = `${h.name}|${h.area}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
}

/** Save a place picked from the search results. */
export const POST = authed(async (user, req) => {
  await recordAdd(user.id, "search");
  const p = await body<PlaceHit>(req);
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 200) : "";
  const lat = Number(p.lat);
  const lon = Number(p.lon);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return fail("Pick a place from the list.");
  const area = typeof p.area === "string" ? p.area.slice(0, 200) : null;
  const country = typeof p.country === "string" ? p.country.slice(0, 100) : null;
  const kind = typeof p.kind === "string" ? p.kind.slice(0, 40) : "Place";
  const image = await photoOf(name, country, lat, lon, { pretty: true });
  const like = await addLike(user.id, {
    url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, area].filter(Boolean).join(", "))}`,
    title: name,
    image,
    images: image ? [image] : [],
    description: null,
    site: "Google Maps",
    category: "Places",
    kind,
    brand: null,
    location: area,
    price: null,
  });
  return json(like);
});
