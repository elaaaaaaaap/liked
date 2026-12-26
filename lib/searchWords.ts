/**
 * What one typed word should also find: singular/plural ("boots" → boot, boots),
 * and a few everyday names for the same thing ("trainers" → sneakers).
 */
const SAME: string[][] = [
  ["boot", "bootie", "bottine"],
  ["sneaker", "trainer"],
  ["heel", "stiletto", "slingback"],
  ["jumper", "sweater", "pullover"],
  ["trouser", "pant", "slacks"],
  ["jean", "denim"],
  ["sunglass", "sunnies"],
  ["perfume", "fragrance", "parfum", "cologne"],
  ["moisturiser", "moisturizer"],
  ["sofa", "couch"],
  ["rug", "carpet"],
  ["film", "movie"],
  ["cafe", "café"],
  ["nyc", "new york"],
  ["la", "los angeles"],
];

/** Broad words also find everything under them ("shoes" finds boots), never the other way round. */
const UNDER: Record<string, string[]> = {
  shoe: ["footwear", "sneaker", "trainer", "boot", "bootie", "loafer", "sandal", "mule", "heel", "clog", "slingback", "espadrille", "slipper", "ballet flat"],
  bag: ["tote", "clutch", "handbag", "purse", "crossbody", "satchel", "backpack", "pouch"],
  knitwear: ["sweater", "jumper", "cardigan", "knit"],
  coat: ["trench", "parka", "puffer", "overcoat"],
  jacket: ["blazer", "bomber"],
  dress: ["gown"],
  swimwear: ["swimsuit", "bikini"],
  earring: ["hoops"],
  necklace: ["pendant"],
  jewellery: ["jewelry", "ring", "necklace", "earring", "bracelet"],
  jewelry: ["jewellery", "ring", "necklace", "earring", "bracelet"],
  hotel: ["resort", "lodge", "villa", "guesthouse"],
  restaurant: ["bistro", "trattoria", "brasserie"],
};

/** "boots" → "boot", "dresses" → "dress", "glasses" → "glass". Leaves short words alone. */
export function singular(w: string): string {
  if (w.length <= 3) return w;
  if (/(ss|us|is)$/.test(w)) return w;
  if (/(ches|shes|sses|xes|zes)$/.test(w)) return w.slice(0, -2);
  if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + "y";
  if (w.endsWith("s")) return w.slice(0, -1);
  return w;
}

/** Every form of one typed word worth looking for. Each is matched as part of a word ("boot" also finds "boots"). */
export function variants(word: string): string[] {
  const w = word.toLowerCase().trim();
  const base = singular(w);
  const out = new Set<string>();
  // A two-letter word ("la") on its own would match half the alphabet: use its long form only.
  if (base.length >= 3) out.add(base);
  for (const group of SAME) if (group.includes(base) || group.includes(w)) group.filter((g) => g.length >= 3).forEach((g) => out.add(g));
  for (const g of UNDER[base] ?? []) out.add(g);
  if (!out.size) out.add(w);
  return [...out];
}
