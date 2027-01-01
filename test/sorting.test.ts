import { test } from "node:test";
import assert from "node:assert/strict";
import { categorize } from "../lib/categorize";
import { subsectionOf } from "../lib/types";

const base = { ogType: null, ldTypes: [] as string[], breadcrumbs: [] as string[], keywords: null, ldLocation: null, person: null };

// Everyday things family members save: [host, path, title, description, site, expected list, expected section or null]
const CASES: [string, string, string, string | null, string | null, string, string | null][] = [
  ["carluccihairdressing.co.uk", "/", "Carlucci Hairdressing, Women and Men, Richmond", "Carlucci hairdressing is one of Richmond upon Thames top unisex hairdressers. Affordable hair treatments such as highlights, Wella & Organic.", "Carlucci Hairdressing | Women & Mens Hairdresser in Richmond, London", "Wellness", "Salons & spas"],
  ["blueandcobarbers.com", "/", "Blue & Co Barbers", "Traditional barbershop in Soho. Cuts, fades and hot towel shaves.", "Blue & Co Barbers", "Wellness", "Salons & spas"],
  ["nailsinc.london", "/salon", "Nail salon in Notting Hill", "Gel manicures and pedicures.", null, "Wellness", "Salons & spas"],
  ["thebathhouse.com", "/", "The Bathhouse", "Sauna, cold plunge and massage in Brooklyn.", null, "Wellness", "Salons & spas"],
  ["youtube.com", "/watch", "20 Min Full Body Pilates Workout", null, "YouTube", "Wellness", "Workouts"],
  ["amazon.com", "/dp/B00", "Breville BES870XL Barista Express Espresso Machine", null, "Amazon", "Pantry", "Appliances"],
  ["smeg.com", "/kettles/klf03", "Smeg 50s Style Kettle", null, "Smeg", "Pantry", "Appliances"],
  ["drinkcraft.com", "/products/instant", "Craft Instant Espresso", "Instant coffee, small batch.", null, "Pantry", null],
  ["fritolay.com", "/cheetos-puffs", "Cheetos Puffs", "Cheesy snack.", null, "Pantry", null],
  ["nobelrot.co.uk", "/mayfair", "Noble Rot Mayfair — Restaurant & Wine Bar", "Book a table. Our menu changes daily.", "Noble Rot", "Dining", "Restaurants"],
  ["compositioncoffee.com", "/", "Composition Coffee", "Specialty coffee shop and café in West Palm Beach.", null, "Dining", "Cafés"],
  ["ecodelmare.it", "/en/", "Eco del Mare", "Beach, restaurant and rooms. Book your stay at our boutique hotel.", null, "Places", "Stays"],
  ["hotelilpellicano.com", "/", "Hotel Il Pellicano", "Rooms and suites on the Tuscan coast.", null, "Places", "Stays"],
  ["mejuri.com", "/shop/products/dome-ring", "Dôme Ring | Mejuri", null, "Mejuri", "Closet", "Jewelry"],
  ["toteme-studio.com", "/products/scarf-jacket", "Scarf jacket black", null, "TOTEME", "Closet", "Coats & jackets"],
  ["byredo.com", "/gypsy-water-eau-de-parfum-100ml", "Gypsy Water Eau de Parfum 100ml", null, "Byredo", "Beauty", "Perfume"],
  ["theordinary.com", "/niacinamide", "Niacinamide 10% + Zinc 1% serum", null, "The Ordinary", "Beauty", "Beauty"],
  ["podcasts.apple.com", "/us/podcast/x/id1", "The Diary of a CEO", null, null, "Audio", "Podcasts"],
  ["open.spotify.com", "/playlist/abc", "sunday morning", "Playlist · Ela · 40 items", "Spotify", "Audio", "Music"],
  ["pinterest.com", "/pin/123", "Autumn outfit", null, "Pinterest", "Closet", "Styling"],
  ["goodreads.com", "/book/show/1", "Tomorrow, and Tomorrow, and Tomorrow by Gabrielle Zevin", null, "Goodreads", "Books", null],
  ["vitra.com", "/eames-lounge-chair", "Eames Lounge Chair", "Iconic armchair.", "Vitra", "Home", null],
  ["equinox.com", "/clubs/london", "Equinox Kensington gym", "Luxury gym and fitness club.", null, "Wellness", null],
  ["tate.org.uk", "/visit/tate-modern", "Tate Modern", "Museum of modern art. Free entry.", null, "Places", "Culture"],
  ["airbnb.com", "/rooms/123", "Cabin in Lansing · ★4.9 · 2 bedrooms", null, "Airbnb", "Places", "Stays"],
  // Classes and studios, gym kit (Dec 27 audit)
  ["fuzehouse.com", "/", "Classes", null, "Classes", "Wellness", "Workouts"],
  ["clevelandyoga.com", "/", "Cleveland Yoga", "Hot yoga and vinyasa classes in Cleveland. New student intro offer.", null, "Wellness", "Workouts"],
  ["corepoweryoga.com", "/", "Yoga Classes, Yoga Sculpt & Hot Yoga Near You", null, "CorePower Yoga", "Wellness", "Workouts"],
  ["barrys.com", "/london", "Barry's London — The Best Workout in the World", "Book a class at our Soho studio.", null, "Wellness", "Workouts"],
  ["amazon.com", "/dp/B0X", "Ader Chrome Dumbbell, Sold as Pairs (Chrome, 10 lb)", null, "Amazon", "Wellness", "Workouts"],
  ["manduka.com", "/products/prolite-yoga-mat", "PROlite Yoga Mat 4.7mm", null, "Manduka", "Wellness", "Workouts"],
  // Clothes that never say "pants" on their own
  ["marcelhemp.com", "/products/womens-hemp-cargo-sweatpants", "Womens Hemp Cargo Sweatpants", "Womens hemp cargo sweatpants made from hemp and organic cotton. Straight-leg, mid-low rise, comfy fit with pockets and a drawstring.", "Hemp Clothing | Marcel Hemp | Santa Barbara CA", "Closet", "Trousers & jeans"],
  ["mou-online.com", "/products/eskimo-18", "Eskimo 18", null, "Mou", "Closet", null],
  // Home bits
  ["moziwash.com", "/collections/detergents", "Detergents", "Gentle laundry detergent for delicates.", "Mozi Wash", "Home", null],
  ["thesoftivory.co.kr", "/product/cushion", "Textured leaf cushion case (olive)", null, null, "Home", null],
  // People's profiles
  ["tiktok.com", "/@nataliaspotts", "Natalia (@nataliaspotts) on TikTok", "Watch the latest videos.", "TikTok", "People", null],
  // Things that must NOT become classes
  ["britishairways.com", "/first", "First Class lounges at Heathrow", "Relax before your flight.", "British Airways", "Other", null],
  ["masterclass.com", "/classes/x", "Gordon Ramsay Teaches Cooking", null, "MasterClass", "Other", null],
  // Names that look like something else
  ["leftonfriday.com", "/products/retreat-suit", "Retreat Suit", null, "Left On Friday", "Closet", null],
  ["samelosangeles.com", "/products/ruched-chiffon-dress", "Ruched Chiffon Dress (Chocolate Brown)", null, "SAME", "Closet", "Dresses & skirts"],
  ["ruadh.com", "/products/henderson", "The Henderson Workwear Jacket in Tan Cotton Canvas", null, "Ruadh", "Closet", "Coats & jackets"],
  ["etsy.com", "/listing/1/custom-leather-journal", "Custom leather journal", null, "Etsy", "Gifts", null],
  ["saunabox.com", "/products/red-light", "Red Light Therapy Shower Panel, IP65, 660/850nm", null, "SaunaBox", "Wellness", null],
  ["sixsenses.com", "/en/resorts/ibiza", "Six Senses Ibiza — swim-up suites and spa", "Book your stay.", null, "Places", "Stays"],
  ["risingstarcoffee.com", "/shop/coffee", "Buy Coffee Online", "Freshly roasted coffee beans delivered.", null, "Pantry", "Coffee"],
  // Art classes vs workout classes
  ["claystudio.co", "/classes/wheel", "Beginners Wheel Throwing — 6 week pottery course", "Learn to throw on the wheel at our East London pottery studio.", null, "Art", "Classes"],
  ["eventbrite.com", "/e/life-drawing", "Life Drawing at The Old Church", "A relaxed life drawing class with live model.", "Eventbrite", "Art", "Classes"],
  ["triyoga.co.uk", "/classes", "Yoga Classes in London", "Vinyasa, yin and hot yoga classes. Intro offer.", "triyoga", "Wellness", "Workouts"],
  // Recipes
  ["cooking.nytimes.com", "/recipes/1024-marcella-hazans-tomato-sauce", "Marcella Hazan's Tomato Sauce Recipe", "Tomatoes, butter and an onion.", "NYT Cooking", "Recipes", null],
  ["bonappetit.com", "/recipe/crispy-rice-salad", "Crispy Rice Salad", "Serves 4. Prep time 20 minutes.", "Bon Appétit", "Recipes", null],
  ["ottolenghi.co.uk", "/recipes/roasted-aubergine", "Roasted aubergine with saffron yoghurt", null, "Ottolenghi", "Recipes", null],
  ["somebakery.com", "/blog/olive-oil-cake", "The best olive oil cake recipe", "Preheat the oven to 180C.", null, "Recipes", null],
  // …but food to buy stays in Pantry
  ["graza.co", "/products/sizzle", "Sizzle — olive oil for cooking", "Our everyday cooking oil. Use it in any recipe.", "Graza", "Pantry", null],
];

for (const [host, path, title, description, site, list, section] of CASES) {
  test(`${title} → ${list}${section ? ` › ${section}` : ""}`, () => {
    const r = categorize({ ...base, host, path, title, description, site });
    assert.equal(r.category, list);
    if (section) assert.equal(subsectionOf({ category: r.category, kind: r.kind, title, description }), section);
  });
}

test("a machine Liked sorts itself also shows in Home; a coffee machine is in Coffee and Appliances", async () => {
  const { sectionsFor } = await import("../lib/types");
  const r = categorize({ ...base, host: "amazon.com", path: "/dp/B00", title: "Breville Barista Express Espresso Machine", description: null, site: "Amazon" });
  assert.deepEqual(r.alsoIn, ["Home"]);
  assert.deepEqual(sectionsFor({ category: r.category, kind: r.kind }), ["Coffee", "Appliances"]);
});

test("ranking groups never mix lists: Closet's leftovers, Pantry's and the Other list are three groups", async () => {
  const { rankGroup } = await import("../lib/types");
  const closet = rankGroup({ category: "Closet", kind: null });
  const pantry = rankGroup({ category: "Pantry", kind: null });
  const other = rankGroup({ category: "Other", kind: null, title: "workout class" });
  assert.equal(new Set([closet, pantry, other]).size, 3);
  // In the Other list, only the same type of thing is ranked together.
  assert.notEqual(rankGroup({ category: "Other", kind: null, title: "Phone case" }), rankGroup({ category: "Other", kind: null, title: "Detergents" }));
  assert.equal(rankGroup({ category: "Other", kind: "Phone case", title: "a" }), rankGroup({ category: "Other", kind: "phone case", title: "b" }));
});

test("a section's privacy overrides its list's; in two sections, the more private wins", async () => {
  const { listVisibility } = await import("../lib/types");
  const ring = { category: "Closet", kind: "Ring", title: "Gold ring" };
  const dress = { category: "Closet", kind: "Dress", title: "Silk dress" };
  const vis = { Closet: "public", "Closet › Jewelry": "private" } as const;
  assert.equal(listVisibility(ring, { ...vis }), "private");
  assert.equal(listVisibility(dress, { ...vis }), "public");
  assert.equal(listVisibility(ring, { Closet: "family" }), "family");
  // A coffee machine sits in Coffee and Appliances: hiding either hides it.
  const machine = { category: "Pantry", kind: "Coffee machine", title: "Breville Barista Express" };
  assert.equal(listVisibility(machine, { Pantry: "public", "Pantry › Appliances": "private" }), "private");
  assert.equal(listVisibility(machine, { Pantry: "public", "Pantry › Coffee": "family" }), "family");
});

test("too close to call: tied things share a score and a place", async () => {
  const { rankScores } = await import("../lib/types");
  // Two books, tied: both 10 and joint #1 (not 10 and 5).
  assert.deepEqual(rankScores([{ rankPos: 3 }, { rankPos: 3 }]), [{ score: 10, place: 1 }, { score: 10, place: 1 }]);
  // Untied, nothing changes: 10, 7.5, 5.
  assert.deepEqual(rankScores([{ rankPos: 3 }, { rankPos: 2 }, { rankPos: 1 }]).map((s) => s.score), [10, 7.5, 5]);
  // A tie in the middle of four.
  assert.deepEqual(rankScores([{ rankPos: 9 }, { rankPos: 5 }, { rankPos: 5 }, { rankPos: 1 }]), [
    { score: 10, place: 1 }, { score: 8.3, place: 2 }, { score: 8.3, place: 2 }, { score: 5, place: 4 },
  ]);
});
