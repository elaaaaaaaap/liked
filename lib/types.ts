export const CATEGORIES = [
  "Fashion",
  "Beauty",
  "Perfume",
  "Jewelry",
  "Home",
  "Kids",
  "Gifts",
  "Styling",
  "Brands",
  "Art",
  "Photos",
  "People",
  "Pantry",
  "Wine",
  "Wellness",
  "Film & TV",
  "Podcasts",
  "Books",
  "Stays",
  "Restaurants",
  "Places",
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
  /** Your own photos (ids), shown instead of the shop's picture; swipe through them. */
  photos?: string[];
  /** Its place in the category's ranking; higher is better. */
  rankPos?: number | null;
  /** Only sent when ticking or unticking. */
  done?: boolean;
}

/** Sections inside Fashion, worked out from a like's kind. */
export const FASHION_SECTIONS = [
  "Tops",
  "Knitwear",
  "Dresses & skirts",
  "Trousers & jeans",
  "Coats & jackets",
  "Shoes",
  "Bags",
  "Accessories",
  "Lingerie & swim",
  "Other fashion",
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
};

/** Which Fashion section a like belongs in; also accepts a section name typed as its kind. */
export function fashionSection(kind: string | null): FashionSection {
  const k = (kind ?? "").trim().toLowerCase();
  if (!k) return "Other fashion";
  const direct = FASHION_SECTIONS.find((s) => s.toLowerCase() === k);
  return direct ?? SECTION_OF_KIND[k] ?? "Other fashion";
}

/** What a tick means in each category, and its badge colour. */
export const DONE_LABEL: Record<Category, { label: string; todo: string; color: string }> = {
  Fashion: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Jewelry: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Beauty: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Perfume: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Home: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Books: { label: "Read", todo: "To read", color: "#3d5a80" },
  "Film & TV": { label: "Watched", todo: "To watch", color: "#6b4a73" },
  Pantry: { label: "Tried", todo: "To try", color: "#8a6d1f" },
  Kids: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  Gifts: { label: "Given", todo: "To give", color: "#9c3d54" },
  Styling: { label: "Worn", todo: "To try", color: "#5f5f5f" },
  Photos: { label: "Done", todo: "To do", color: "#5f5f5f" },
  Brands: { label: "Own", todo: "Wishlist", color: "#4f6b52" },
  People: { label: "Met", todo: "To meet", color: "#5f5f5f" },
  Wine: { label: "Tried", todo: "To try", color: "#7a2e3a" },
  Wellness: { label: "Tried", todo: "To try", color: "#4d7a70" },
  Art: { label: "Seen", todo: "To see", color: "#9c3d54" },
  Podcasts: { label: "Listened", todo: "To listen", color: "#a06a1b" },
  Stays: { label: "Been", todo: "To visit", color: "#a3542f" },
  Restaurants: { label: "Been", todo: "To visit", color: "#a3542f" },
  Places: { label: "Been", todo: "To visit", color: "#a3542f" },
  Other: { label: "Done", todo: "To do", color: "#5f5f5f" },
};

/**
 * What a like is ranked against, Beli-style: its own category,
 * or for fashion its section (tops against tops, shoes against shoes).
 */
export function rankGroup(l: Pick<Like, "category" | "kind">): string {
  return subsectionOf(l) ?? l.category;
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

/** A rank position that sits between two neighbours (either may be missing). */
export function positionBetween(better: number | null, worse: number | null): number {
  if (better == null && worse == null) return 0;
  if (better == null) return worse! + 1;
  if (worse == null) return better - 1;
  return (better + worse) / 2;
}

/** Categories with no tick (no "seen / to see"): everything in them is simply liked. */
export const NO_TICK: readonly Category[] = ["Art", "Photos", "Styling", "Brands", "People"];
export const hasTick = (c: Category) => !NO_TICK.includes(c);

/** Film & TV splits into films and TV, the way Fashion splits into sections. */
export const FILM_SECTIONS = ["Films", "TV"] as const;
export const isTv = (kind: string | null) => /\b(tv|show|series|season|docuseries|miniseries)\b/i.test(kind ?? "");

/** The sections a category is split into, if any. */
export function sectionsOf(category: Category | string): readonly string[] | null {
  return category === "Fashion" ? FASHION_SECTIONS : category === "Film & TV" ? FILM_SECTIONS : category === "Art" ? ART_SECTIONS : null;
}

/** Art splits into artists (people) and artworks (pieces, prints, shows). */
export const ART_SECTIONS = ["Artworks", "Artists"] as const;
export const ARTIST_TYPES = ["Artist", "Painter", "Ceramicist", "Sculptor", "Photographer", "Illustrator", "Printmaker", "Textile artist", "Muralist", "Filmmaker", "Designer"];
export const isArtist = (kind: string | null) => !!kind && ARTIST_TYPES.some((t) => t.toLowerCase() === kind.toLowerCase());

/** Which section of its category a like is in (tops, shoes… films, TV); null when the category has none. */
export function subsectionOf(l: Pick<Like, "category" | "kind">, category: Category | string = l.category): string | null {
  if (category === "Fashion") return fashionSection(l.kind);
  if (category === "Film & TV") return isTv(l.kind) ? "TV" : "Films";
  if (category === "Art") return isArtist(l.kind) ? "Artists" : "Artworks";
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
