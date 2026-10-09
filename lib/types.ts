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
}
