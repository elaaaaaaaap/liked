import "server-only";

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

const QUALITY = {
  "Category:Featured pictures on Wikimedia Commons": 12,
  "Category:Quality images": 8,
  "Category:Valued images sorted by promotion date": 4,
};
const UGLY = /map|flag|coat[_ ]of[_ ]arms|logo|locator|wappen|plan|diagram|stamp|sign|plaque|interior|inside|museum|statue|bust|grave|tomb|document|poster|ticket|bus|train|car[_ .-]|tram|ship|boat[_ ]|aircraft|portrait|insect|bird|flower|night[_ ]?sky|screenshot|svg/i;
const PRETTY = /view|panorama|beach|coast|sunset|sunrise|skyline|harbou?r|bay|landscape|aerial|from[_ ]above|cliff|lake|mountain|old[_ ]town|village|island|waterfall|bridge|street/i;

/**
 * A good-looking photo of a town, city, island or spot: the best of Wikimedia Commons'
 * Featured and Quality pictures for that name (wide landscape shots, no maps, flags or museum objects).
 * Without one, the lead photo of its Wikipedia article; null when neither has one.
 */
export async function prettyPhotoOf(name: string, country: string | null): Promise<string | null> {
  try {
    // The name alone: file names rarely include the country.
    void country;
    const q = `"${name.replace(/"/g, "")}" filetype:bitmap`;
    const data = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch=${encodeURIComponent(q)}` +
        `&prop=imageinfo|categories&iiprop=url|size&iiurlwidth=1400&cllimit=max&clcategories=${encodeURIComponent(Object.keys(QUALITY).join("|"))}`,
      { headers: UA, signal: AbortSignal.timeout(7000) },
    ).then((r) => r.json());
    const files = Object.values(
      (data?.query?.pages ?? {}) as Record<string, { title: string; index: number; categories?: { title: string }[]; imageinfo?: { thumburl?: string; width?: number; height?: number }[] }>,
    );
    const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const want = plain(name).split(/[\s,]+/)[0];
    let best: { src: string; score: number } | null = null;
    for (const f of files) {
      const info = f.imageinfo?.[0];
      if (!info?.thumburl || !info.width || !info.height) continue;
      if (UGLY.test(f.title)) continue;
      const rated = Math.max(0, ...(f.categories ?? []).map((c) => QUALITY[c.title as keyof typeof QUALITY] ?? 0));
      if (!rated) continue; // only photos people on Commons have rated as good
      const ratio = info.width / info.height;
      let score = rated - f.index / 10;
      score += ratio >= 1.25 && ratio <= 2.4 ? 4 : ratio < 1 ? -4 : 0;
      if (PRETTY.test(f.title)) score += 3;
      if (plain(f.title).includes(want)) score += 2;
      if (info.width >= 2500) score += 1;
      if (!best || score > best.score) best = { src: info.thumburl, score };
    }
    return best?.src ?? (await wikipediaPhoto(name));
  } catch {
    return wikipediaPhoto(name).catch(() => null);
  }
}

/**
 * The lead photo of the place's Wikipedia article, for places Commons has no rated photos of (a small surf town like
 * El Zonte). No maps, flags or crests.
 */
async function wikipediaPhoto(name: string): Promise<string | null> {
  const data = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=thumbnail&pithumbsize=1400&redirects=1&titles=${encodeURIComponent(name)}`,
    { headers: UA, signal: AbortSignal.timeout(6000) },
  ).then((r) => r.json());
  const page = Object.values((data?.query?.pages ?? {}) as Record<string, { thumbnail?: { source?: string; width?: number; height?: number } }>)[0];
  const t = page?.thumbnail;
  if (!t?.source || !/\.(jpe?g|png|webp)$/i.test(t.source.split("?")[0])) return null;
  if (/map|flag|coat[_ ]of[_ ]arms|logo|locator|wappen|seal|svg/i.test(decodeURIComponent(t.source))) return null;
  return t.source;
}

/** A photo of the place: a well-rated Commons photo when asked for, else the lead photo of its Wikipedia article, else any Commons photo. */
export async function photoOf(name: string, country: string | null, lat: number, lon: number, opts: { pretty?: boolean; venue?: boolean } = {}): Promise<string | null> {
  if (opts.pretty) {
    const pretty = await prettyPhotoOf(name, country);
    if (pretty) return pretty;
  }
  const isPhoto = (u: unknown): u is string => typeof u === "string" && /\.(jpe?g|png|webp)$/i.test(u.split("?")[0]) && !/map|flag|coat_of_arms|logo|locator|wappen/i.test(u);
  try {
    // Articles near the spot, best match by name first.
    const near = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=10000&ggslimit=20&prop=pageimages|info&piprop=thumbnail&pithumbsize=1200&pilicense=any`,
      { headers: UA, signal: AbortSignal.timeout(6000) },
    ).then((r) => r.json());
    const pages = Object.values((near?.query?.pages ?? {}) as Record<string, { title: string; index?: number; thumbnail?: { source: string } }>);
    const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const want = plain(name);
    const match =
      pages.find((p) => plain(p.title) === want && isPhoto(p.thumbnail?.source)) ??
      (opts.venue ? undefined : pages.find((p) => plain(p.title).startsWith(want) && isPhoto(p.thumbnail?.source)));
    if (match) return match.thumbnail!.source;
    // A restaurant, café, bar or hotel: only a Wikipedia article about that very place.
    // Searching its name finds the wrong things ("Fish Cheeks" → a chipmunk).
    if (opts.venue) return null;

    // Search by name (bigger places have their article centre further away).
    const byName = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent([name, country].filter(Boolean).join(" "))}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=1200&pilicense=any`,
      { headers: UA, signal: AbortSignal.timeout(6000) },
    ).then((r) => r.json());
    const found = Object.values((byName?.query?.pages ?? {}) as Record<string, { title: string; index: number; thumbnail?: { source: string } }>)
      .sort((a, b) => a.index - b.index)
      .find((p) => plain(p.title).startsWith(want) && isPhoto(p.thumbnail?.source));
    if (found) return found.thumbnail!.source;

    // Otherwise, a photo from Wikimedia Commons.
    const commons = await fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${name} ${country ?? ""} filetype:bitmap`)}&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=1200`,
      { headers: UA, signal: AbortSignal.timeout(6000) },
    ).then((r) => r.json());
    const files = Object.values((commons?.query?.pages ?? {}) as Record<string, { index: number; imageinfo?: { thumburl?: string; url?: string }[] }>).sort((a, b) => a.index - b.index);
    for (const f of files) {
      const src = f.imageinfo?.[0]?.thumburl;
      if (isPhoto(f.imageinfo?.[0]?.url) && src) return src;
    }
  } catch {
    /* no photo */
  }
  return null;
}

