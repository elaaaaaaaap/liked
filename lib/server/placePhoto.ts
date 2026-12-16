import "server-only";

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

/** A photo of the place: the lead photo of its Wikipedia article, else a photo from Wikimedia Commons. */
export async function photoOf(name: string, country: string | null, lat: number, lon: number): Promise<string | null> {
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
      pages.find((p) => plain(p.title).startsWith(want) && isPhoto(p.thumbnail?.source));
    if (match) return match.thumbnail!.source;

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

