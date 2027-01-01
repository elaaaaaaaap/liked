export const CATEGORIES = [
  "Closet",
  "Beauty",
  "Home",
  "Kids",
  "Gifts",
  "Brands",
  "Art",
  "Photos",
  "People",
  "Pantry",
  "Wine",
  "Wellness",
  "Film & TV",
  "Audio",
  "Books",
  "Places",
  "Dining",
  "Other",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** What the server can tell about a link. */
export interface LinkPreview {
  url: string;
  title: string;
  image: string | null;
  /** Up to four photos; three or more are shown as a collage. */
  images: string[];
  description: string | null;
  site: string | null;
  category: Category;
  /** What the thing is, e.g. "Shoes", "Hotel", "Album". */
  kind: string | null;
  /** Brand, artist, author or director. */
  brand: string | null;
  /** City / country for hotels, restaurants and places. */
  location: string | null;
  price: string | null;
  /** Other lists it also belongs to (an artist is in Art and in People). */
  alsoIn?: Category[];
}

/** A saved like. */
export interface Like extends LinkPreview {
  id: string;
  addedAt: number;
  /** When it was moved to Recently deleted. */
  deletedAt?: number | null;
  /** When it was ticked as read / been / own. */
  doneAt?: number | null;
  /** A public note, shown under the brand. */
  note?: string | null;
  /** Other categories it also shows up in. */
  alsoIn?: Category[];
  /** Kept off your profile: only you see it. */
  hidden?: boolean;
  /** Who can see this one thing, overriding its list; null means the same as the list. */
  visibility?: Visibility | null;
  /** Your own photos (ids), shown instead of the shop's picture; swipe through them. */
  photos?: string[];
  /** Saved from someone: the username of whoever found it first. */
  savedFrom?: string | null;
  /** Its place in the category's ranking; higher is better. */
  rankPos?: number | null;
  /** Only sent when ticking or unticking. */
  done?: boolean;
}

/** Sections inside Closet (clothes, shoes, bags, jewelry…), worked out from a like's kind. */
export const FASHION_SECTIONS = [
  "Tops",
  "Knitwear",
  "Dresses & skirts",
  "Trousers & jeans",
  "Coats & jackets",
  "Shoes",
  "Bags",
  "Accessories",
  "Jewelry",
  "Lingerie & swim",
  "Styling",
  "Other",
] as const;

export type FashionSection = (typeof FASHION_SECTIONS)[number];

const SECTION_OF_KIND: Record<string, FashionSection> = {
  top: "Tops",
  knitwear: "Knitwear",
  dress: "Dresses & skirts",
  skirt: "Dresses & skirts",
  jeans: "Trousers & jeans",
  pants: "Trousers & jeans",
  shorts: "Trousers & jeans",
  coat: "Coats & jackets",
  jacket: "Coats & jackets",
  suit: "Coats & jackets",
  shoes: "Shoes",
  bag: "Bags",
  sunglasses: "Accessories",
  hat: "Accessories",
  scarf: "Accessories",
  belt: "Accessories",
  gloves: "Accessories",
  swimwear: "Lingerie & swim",
  lingerie: "Lingerie & swim",
  styling: "Styling",
  jewelry: "Jewelry",
  jewellery: "Jewelry",
  earrings: "Jewelry",
  necklace: "Jewelry",
  bracelet: "Jewelry",
  ring: "Jewelry",
  watch: "Jewelry",
  brooch: "Jewelry",
  anklet: "Jewelry",
  outfit: "Styling",
  look: "Styling",
};

/** Which Fashion section a like belongs in; also accepts a section name typed as its kind. */
export function fashionSection(kind: string | null): FashionSection {
  const k = (kind ?? "").trim().toLowerCase();
  if (!k) return "Other";
  const direct = FASHION_SECTIONS.find((s) => s.toLowerCase() === k);
  return direct ?? SECTION_OF_KIND[k] ?? "Other";
}

/** What a tick means in each category, and its badge colour. */
export const DONE_LABEL: Record<Category, { label: string; todo: string; color: string }> = {
  Closet: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Beauty: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Home: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Books: { label: "Read", todo: "To read", color: "#3d5a80" },
  "Film & TV": { label: "Watched", todo: "To watch", color: "#6b4a73" },
  Pantry: { label: "Tried", todo: "To try", color: "#8a6d1f" },
  Kids: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Gifts: { label: "Given", todo: "To give", color: "#9c3d54" },
  Photos: { label: "Done", todo: "To do", color: "#5f5f5f" },
  Brands: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  People: { label: "Met", todo: "To meet", color: "#5f5f5f" },
  Wine: { label: "Tried", todo: "To try", color: "#7a2e3a" },
  Wellness: { label: "Tried", todo: "To try", color: "#4d7a70" },
  Art: { label: "Seen", todo: "To see", color: "#9c3d54" },
  Audio: { label: "Listened", todo: "To listen", color: "#a06a1b" },
  Places: { label: "Been", todo: "To visit", color: "#a3542f" },
  Dining: { label: "Been", todo: "To visit", color: "#a3542f" },
  Other: { label: "Done", todo: "To do", color: "#5f5f5f" },
};

/**
 * What a like is ranked against, Beli-style: its own category,
 * or for fashion its section (tops against tops, shoes against shoes).
 */
export function rankGroup(l: Pick<Like, "category" | "kind"> & { title?: string; description?: string | null }): string {
  // Always named with its list, so a section called "Other" in Closet is never the same group as Pantry's or the Other list.
  if (l.category === "Other") {
    // The Other list is a mix of unrelated things: only the same type of thing is ranked together, and something with
    // no type stands alone (a workout class is never weighed against sweatpants).
    const kind = l.kind?.trim().toLowerCase();
    return kind ? `Other › ${kind}` : `Other › ${(l.title ?? "").trim().toLowerCase()}`;
  }
  const section = subsectionOf(l);
  return section ? `${l.category} › ${section}` : l.category;
}

/** How a ranking group reads on screen: "Bags", "Workouts", "other Closet things". */
export function rankGroupLabel(group: string, kind?: string | null): string {
  const [category, section] = group.split(" › ");
  if (!section) return category;
  if (category === "Other") return kind?.trim() || "Other";
  return section === "Other" ? `other ${category} things` : section;
}

/** Ranked likes in a group, best first. */
export function rankedIn<T extends Like>(likes: T[], group: string): T[] {
  return likes.filter((l) => rankGroup(l) === group && l.rankPos != null && !l.deletedAt).sort((a, b) => b.rankPos! - a.rankPos!);
}

/** Score out of 10 from a place in the ranking: the best is 10.0, the last 5.0. */
export function scoreAt(index: number, count: number): number {
  if (count <= 1) return 10;
  return Math.round((10 - (5 * index) / (count - 1)) * 10) / 10;
}

/**
 * Scores and places for a ranked list (best first): 10 at the top down to 5 at the bottom, evenly spaced. Things ranked
 * "too close to call" share one rank position, so they share a score (the average of their places) and a place
 * ("joint #1").
 */
export function rankScores<T extends { rankPos?: number | null }>(list: T[]): { score: number; place: number }[] {
  const out: { score: number; place: number }[] = [];
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (j + 1 < list.length && list[j + 1].rankPos != null && list[j + 1].rankPos === list[i].rankPos) j++;
    const avg = Math.round((Array.from({ length: j - i + 1 }, (_, k) => scoreAt(i + k, list.length)).reduce((a, b) => a + b, 0) / (j - i + 1)) * 10) / 10;
    for (let k = i; k <= j; k++) out.push({ score: avg, place: i + 1 });
    i = j + 1;
  }
  return out;
}

/** A rank position that sits between two neighbours (either may be missing). */
export function positionBetween(better: number | null, worse: number | null): number {
  if (better == null && worse == null) return 0;
  if (better == null) return worse! + 1;
  if (worse == null) return better - 1;
  return (better + worse) / 2;
}

/** Categories with no tick (no "seen / to see"): everything in them is simply liked. */
export const NO_TICK: readonly Category[] = ["Art", "Photos", "Brands", "People"];
export const hasTick = (c: Category) => !NO_TICK.includes(c);

/** Film & TV splits into films and TV, the way Fashion splits into sections. */
export const FILM_SECTIONS = ["Films", "TV"] as const;
export const isTv = (kind: string | null) => /\b(tv|show|series|season|docuseries|miniseries)\b/i.test(kind ?? "");

/** The sections a category is split into, if any. */
export function sectionsOf(category: Category | string): readonly string[] | null {
  return category === "Closet"
    ? FASHION_SECTIONS
    : category === "Film & TV"
      ? FILM_SECTIONS
      : category === "Art"
        ? ART_SECTIONS
        : category === "Places"
            ? PLACE_SECTIONS
            : category === "Dining"
              ? DINING_SECTIONS
          : category === "Pantry"
          ? PANTRY_SECTIONS
          : category === "Beauty"
          ? BEAUTY_SECTIONS
          : category === "Audio"
            ? AUDIO_SECTIONS
            : category === "Wellness"
              ? WELLNESS_SECTIONS
              : null;
}

/** Art splits into artworks (pieces, prints, shows), artists (people) and classes (pottery, life drawing, workshops). */
export const ART_SECTIONS = ["Artworks", "Artists", "Classes"] as const;
export const isArtClass = (kind: string | null) => /class|course|workshop|lesson/i.test(kind ?? "");
export const ARTIST_TYPES = ["Artist", "Painter", "Ceramicist", "Sculptor", "Photographer", "Illustrator", "Printmaker", "Textile artist", "Muralist", "Filmmaker", "Designer"];
export const isArtist = (kind: string | null) => !!kind && ARTIST_TYPES.some((t) => t.toLowerCase() === kind.toLowerCase());

/**
 * Places splits into countries, cities & towns, stays, culture (museums, theatres…), nature (beaches, parks,
 * viewpoints) and stores, each ranked on its own. Restaurants, cafés and bars have their own list, Dining.
 */
export const PLACE_SECTIONS = ["Countries", "Cities & towns", "Stays", "Culture", "Nature", "Stores"] as const;
export type PlaceSection = (typeof PLACE_SECTIONS)[number];
export const STAY_KIND = /hotel|motel|b&b|bed and breakfast|guest ?house|hostel|inn\b|lodge|resort|villa|cabin|cottage|chalet|airbnb|apartment|flat\b|loft|home\b|house\b|farm ?stay|agriturismo|masseria|riad|ryokan|retreat|camp|glamping|tent|yurt|treehouse|stay/;
/** A place to eat or drink (it belongs in Dining). */
export const FOOD_KIND = /caf[eé]|coffee|bakery|pastry|patisserie|pâtisserie|tea ?room|tea house|juice|ice cream|gelato|dessert|\bbars?\b|\bpub\b|cocktail|tavern|izakaya|speakeasy|lounge|nightclub|brewery|restaurant|bistro|trattoria|osteria|pizzeria|diner|eatery|brasserie|sushi|ramen|taqueria|steakhouse|food/;
export function placeSection(kind: string | null, words = ""): PlaceSection {
  const k = (kind ?? "").toLowerCase();
  // No clear type ("Place"): read its name and description ("Eco del Mare · rooms, suites, book your stay" is a stay).
  if (!k || k === "place") {
    const w = words.toLowerCase();
    if (/\b(hotel|resort|rooms|suites|book your stay|your stay|accommodation|guest ?house|b&b|villa|lodge|check-in|airbnb|boutique hotel|stay with us)\b/.test(w)) return "Stays";
    if (/\b(museum|gallery|theatre|theater|opera)\b/.test(w)) return "Culture";
    if (/\b(beach|playa|plage|praia|spiaggia|park|lake|national park|viewpoint|waterfall)\b/.test(w)) return "Nature";
    if (/\b(shop|store|boutique)\b/.test(w)) return "Stores";
    return "Cities & towns";
  }
  if (/^(country|countries)$/.test(k)) return "Countries";
  if (STAY_KIND.test(k)) return "Stays";
  if (/museum|gallery|theat|opera|cinema|concert|church|cathedral|temple|mosque|palace|castle|monument|ruins|historic|library|sight|landmark|exhibition/.test(k)) return "Culture";
  if (k === "island" || k === "islands") return "Cities & towns";
  if (/beach|playa|plage|praia|spiaggia|bay|park|lake|mountain|peak|volcano|viewpoint|waterfall|forest|garden|cove|cliff|river|trail|nature|reserve/.test(k)) return "Nature";
  if (/shop|store|boutique|market|concept store|bookshop|bookstore/.test(k)) return "Stores";
  return "Cities & towns";
}

/** A restaurant, café, bar or place to stay: its photo comes from its own website, never a search of its name. */
export const isVenue = (kind: string | null) => STAY_KIND.test((kind ?? "").toLowerCase()) || FOOD_KIND.test((kind ?? "").toLowerCase());

/** Dining splits into restaurants, cafés and bars, each ranked on its own. */
export const DINING_SECTIONS = ["Restaurants", "Cafés", "Bars"] as const;
export function diningSection(kind: string | null): (typeof DINING_SECTIONS)[number] {
  const k = (kind ?? "").toLowerCase();
  if (/caf[eé]|coffee|bakery|pastry|patisserie|pâtisserie|tea ?room|tea house|juice|ice cream|gelato|dessert/.test(k)) return "Cafés";
  if (/\bbars?\b|\bpub\b|cocktail|tavern|izakaya|speakeasy|lounge|nightclub|brewery/.test(k)) return "Bars";
  return "Restaurants";
}

/** Pantry splits into coffee, tea, snacks, kitchen appliances and everything else. */
export const PANTRY_SECTIONS = ["Coffee", "Tea", "Snacks", "Appliances", "Other"] as const;
export const isCoffeeMachine = (kind: string | null) => /coffee machine|espresso machine|coffee maker/i.test(kind ?? "");
export function pantrySection(kind: string | null): (typeof PANTRY_SECTIONS)[number] {
  const k = (kind ?? "").toLowerCase();
  if (/appliance|machine|maker|kettle|toaster|blender|grinder|air fryer|mixer|juicer|frother/.test(k)) return "Appliances";
  if (/coffee|espresso/.test(k)) return "Coffee";
  if (/\btea\b|matcha|chai/.test(k)) return "Tea";
  if (/snack|chips|crisps|sweets|candy|chocolate|cookie|biscuit/.test(k)) return "Snacks";
  return "Other";
}

/** Beauty splits into beauty products and perfume. */
export const BEAUTY_SECTIONS = ["Beauty", "Perfume"] as const;
export const isPerfume = (kind: string | null) => /perfume|parfum|toilette|extrait|cologne|fragrance|body mist|scent/i.test(kind ?? "");

/** Audio splits into music (songs, albums, playlists) and podcasts. */
export const AUDIO_SECTIONS = ["Music", "Podcasts"] as const;
export const isPodcast = (kind: string | null) => /podcast|episode/i.test(kind ?? "");

/** Wellness splits into workouts (videos and classes to follow), salons & spas, and everything else. */
export const WELLNESS_SECTIONS = ["Wellness", "Workouts", "Salons & spas"] as const;
export const isSalon = (kind: string | null) => /salon|spa\b|barber|hair|nail|massage|sauna|bath|facial|lash|brow|wax/i.test(kind ?? "");
// Workouts: videos and routines, classes and studios you go to, and the kit you train with.
export const isWorkout = (kind: string | null) => /workout|exercise|training|class|studio|gym|fitness|equipment/i.test(kind ?? "");

/** Which section of its category a like is in (tops, shoes… films, TV); null when the category has none. */
export function subsectionOf(l: Pick<Like, "category" | "kind"> & { title?: string; description?: string | null }, category: Category | string = l.category): string | null {
  if (category === "Closet") return fashionSection(l.kind);
  if (category === "Film & TV") return isTv(l.kind) ? "TV" : "Films";
  if (category === "Art") return isArtist(l.kind) ? "Artists" : isArtClass(l.kind) ? "Classes" : "Artworks";
  if (category === "Places") return placeSection(l.kind, `${l.title ?? ""} ${l.description ?? ""}`);
  if (category === "Dining") return diningSection(l.kind);
  if (category === "Pantry") return pantrySection(l.kind);
  if (category === "Beauty") return isPerfume(l.kind) ? "Perfume" : "Beauty";
  if (category === "Audio") return isPodcast(l.kind) ? "Podcasts" : "Music";
  if (category === "Wellness") return isWorkout(l.kind) ? "Workouts" : isSalon(l.kind) ? "Salons & spas" : "Wellness";
  return null;
}

/** Who can see a list: only you, the followers you've picked as family, or all your followers. */
export type Visibility = "private" | "family" | "public";
export const DEFAULT_VISIBILITY: Visibility = "public";
export const VISIBILITY_LABEL: Record<Visibility, { label: string; hint: string }> = {
  private: { label: "Private", hint: "Only you" },
  family: { label: "Family", hint: "Only the followers you’ve picked as family (People page)" },
  public: { label: "Public", hint: "All your followers" },
};

/** Every section of a list a like shows in: usually one, but a coffee machine is in Coffee and in Appliances. */
export function sectionsFor(l: Pick<Like, "category" | "kind"> & { title?: string; description?: string | null }, category: Category | string = l.category): string[] {
  const main = subsectionOf(l, category);
  if (!main) return [];
  if (category === "Pantry" && isCoffeeMachine(l.kind)) return ["Coffee", "Appliances"];
  return [main];
}

const STRICT: Record<Visibility, number> = { private: 0, family: 1, public: 2 };

/**
 * Who can see an item through its list: its section's setting if that has one ("Closet › Jewelry"; the most private,
 * if it's in two sections), otherwise its list's.
 */
export function listVisibility(l: { category: string; kind?: unknown; title?: unknown; description?: unknown }, vis: Record<string, Visibility>): Visibility {
  const own = sectionsFor({ category: l.category as Category, kind: (l.kind as string) ?? null, title: (l.title as string) ?? "", description: (l.description as string) ?? null })
    .map((s) => vis[`${l.category} › ${s}`])
    .filter((v): v is Visibility => !!v);
  if (own.length) return own.reduce((a, b) => (STRICT[b] < STRICT[a] ? b : a));
  return vis[l.category] ?? DEFAULT_VISIBILITY;
}

// Picking a section sets the type: Perfume / Podcast / Workout / Café…, or null for the plain list.
const KIND_OF_SECTION: Record<string, string | null> = { Perfume: "Perfume", Podcasts: "Podcast", Workouts: "Workout", Music: "Music", Beauty: null, Wellness: null, Restaurants: "Restaurant", "Cafés": "Café", Bars: "Bar", Countries: "Country", "Cities & towns": "Town", Stays: "Hotel", Culture: "Museum", Nature: "Nature", Stores: "Store", "Salons & spas": "Salon", Coffee: "Coffee", Tea: "Tea", Snacks: "Snack", Appliances: "Appliance", Artworks: null, Artists: "Artist", Classes: "Class", Other: null };

/** The type that puts something in a section ("Closet", "Shoes" → "Shoes"), keeping its own type if it's already there. */
export function kindForSection(category: Category, section: string, current: string | null): string | null {
  if (subsectionOf({ category, kind: current }) === section) return current;
  if (category === "Closet") return section === "Other" ? null : section;
  return section in KIND_OF_SECTION ? KIND_OF_SECTION[section] : null;
}
