export const CATEGORIES = [
  "Fashion",
  "Beauty",
  "Perfume",
  "Jewelry",
  "Home",
  "Music",
  "Film & TV",
  "Books",
  "Hotels",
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
  Music: { label: "Listened", todo: "To listen", color: "#a06a1b" },
  Hotels: { label: "Been", todo: "To visit", color: "#a3542f" },
  Restaurants: { label: "Been", todo: "To visit", color: "#a3542f" },
  Places: { label: "Been", todo: "To visit", color: "#a3542f" },
  Other: { label: "Done", todo: "To do", color: "#5f5f5f" },
};
