import "server-only";

const UA = { "User-Agent": "Liked (liked-two.vercel.app)" };

const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "’")
    .replace(/&nbsp;/g, " ")
    .replace(/\[\d+\]/g, "")
    .replace(/\s*\(\[source\][^)]*\)\s*$/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// Long blurbs cut at a sentence, about a paragraph or two.
function trim(text: string | null | undefined, max = 900): string | null {
  if (!text) return null;
  const t = plain(text);
  if (t.length < 40) return null;
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"));
  return (end > 300 ? cut.slice(0, end + 1) : cut.trimEnd() + "…").trim();
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(7000) });
  return res.ok ? res.json() : null;
}

/** Open Library's description of a work (the source of Liked's book search). */
async function openLibrary(url: string): Promise<string | null> {
  const id = url.match(/openlibrary\.org\/works\/(OL\w+W)/)?.[1];
  if (!id) return null;
  const d = await getJson(`https://openlibrary.org/works/${id}.json`);
  return trim(typeof d?.description === "string" ? d.description : d?.description?.value);
}

/** Google Books' description, by title and author. */
async function googleBooks(title: string, author: string | null): Promise<string | null> {
  const q = `intitle:${title}${author ? ` inauthor:${author.split(",")[0]}` : ""}`;
  const d = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5&printType=books&langRestrict=en`);
  const items: { volumeInfo?: { description?: string } }[] = d?.items ?? [];
  // The longest of the first few: editions often have a one-line blurb.
  return trim(items.map((i) => i.volumeInfo?.description ?? "").sort((a, b) => b.length - a.length)[0]);
}

/** Wikipedia's summary of the first of these pages that exists and is about the right kind of thing. */
async function wikipedia(titles: string[], about: RegExp): Promise<string | null> {
  for (const t of titles) {
    const d = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t.replace(/ /g, "_"))}?redirect=true`).catch(() => null);
    if (d?.type === "standard" && typeof d.extract === "string" && about.test(d.extract)) return trim(d.extract);
  }
  return null;
}

/** TVmaze's summary of a show. */
async function tvmaze(title: string): Promise<string | null> {
  const d = await getJson(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}`).catch(() => null);
  return trim(d?.summary);
}

/** A short summary of a book, film or show: what it's about. Null when none of the sources has one. */
export async function summaryOf(l: { category: string; kind: string | null; title: string; brand: string | null; url: string; description: string | null }): Promise<string | null> {
  const title = l.title.replace(/\s*\((?:19|20)\d\d\)\s*$/, "").trim();
  const year = l.title.match(/\(((?:19|20)\d\d)\)\s*$/)?.[1];
  try {
    if (l.category === "Books") {
      return (
        (await openLibrary(l.url)) ??
        (await googleBooks(title, l.brand)) ??
        (await wikipedia([`${title} (novel)`, `${title} (book)`, title], /\b(novel|book|memoir|collection|non-fiction|nonfiction|essays?|poetry)\b/i)) ??
        trim(l.description)
      );
    }
    if (l.category === "Film & TV") {
      const show = /show|series/i.test(l.kind ?? "");
      if (show) return (await tvmaze(title)) ?? (await wikipedia([`${title} (TV series)`, title], /\b(series|show|sitcom|drama)\b/i)) ?? trim(l.description);
      return (
        (await wikipedia([...(year ? [`${title} (${year} film)`] : []), `${title} (film)`, title], /\bfilm\b/i)) ??
        (await tvmaze(title)) ??
        trim(l.description)
      );
    }
  } catch {
    /* no summary */
  }
  return trim(l.description);
}
