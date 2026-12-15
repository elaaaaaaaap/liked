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
