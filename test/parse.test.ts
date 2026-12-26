import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePage } from "../lib/unfurl";

const page = (head: string) => `<!doctype html><html><head>${head}</head><body></body></html>`;
const og = (props: Record<string, string>) =>
  Object.entries(props)
    .map(([k, v]) => `<meta property="${k}" content="${v}">`)
    .join("");
const ld = (obj: unknown) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

test("hotel with JSON-LD address", () => {
  const p = parsePage(
    page(
      og({ "og:title": "The Connaught | Luxury Hotel in Mayfair", "og:image": "/img/hero.jpg", "og:site_name": "The Connaught" }) +
        ld({ "@context": "https://schema.org", "@type": "Hotel", name: "The Connaught", address: { "@type": "PostalAddress", addressLocality: "London", addressCountry: "GB" } }),
    ),
    new URL("https://www.the-connaught.co.uk/"),
  );
  assert.equal(p.category, "Stays");
  assert.equal(p.kind, "Hotel");
  assert.equal(p.location, "London, GB");
  assert.equal(p.image, "https://www.the-connaught.co.uk/img/hero.jpg");
  assert.equal(p.title, "Luxury Hotel in Mayfair");
});

test("hotel with only a title finds the city", () => {
  const p = parsePage(page("<title>Hotel Il Pellicano – Porto Ercole, Tuscany</title>"), new URL("https://hotelilpellicano.com/"));
  assert.equal(p.category, "Stays");
  assert.equal(p.location, "Tuscany");
});

test("shoes on a multi-brand retailer", () => {
  const p = parsePage(
    page(
      og({ "og:title": "Leather ballet flats | MIU MIU | NET-A-PORTER", "og:type": "product", "og:image": "https://cache.net-a-porter.com/1.jpg", "og:site_name": "NET-A-PORTER" }) +
        ld({ "@type": "Product", name: "Leather ballet flats", brand: { "@type": "Brand", name: "MIU MIU" }, offers: { price: "850", priceCurrency: "GBP" } }),
    ),
    new URL("https://www.net-a-porter.com/en-gb/shop/product/miu-miu/shoes/flat-shoes/leather-ballet-flats/1647597307624668"),
  );
  assert.equal(p.category, "Closet");
  assert.equal(p.kind, "Shoes");
  assert.equal(p.brand, "MIU MIU");
  assert.equal(p.price, "£850");
  assert.equal(p.title, "Leather ballet flats");
});

test("unknown brand site still spots a dress", () => {
  const p = parsePage(page(og({ "og:title": "The Juliette Midi Dress - Ivory", "og:type": "product" })), new URL("https://somesmalllabel.com/products/juliette"));
  assert.equal(p.category, "Closet");
  assert.equal(p.kind, "Dress");
});

test("perfume beats beauty", () => {
  const p = parsePage(
    page(og({ "og:title": "Gypsy Water Eau de Parfum 100ml", "og:description": "Notes of bergamot, juniper and vanilla." })),
    new URL("https://www.sephora.com/product/gypsy-water"),
  );
  assert.equal(p.category, "Beauty");
  assert.equal(p.kind, "Eau de Parfum");
});

test("spotify song", () => {
  const p = parsePage(
    page(
      og({ "og:title": "Espresso", "og:type": "music.song", "og:description": "Listen to Espresso on Spotify. Song · Sabrina Carpenter · 2024", "og:site_name": "Spotify" }) +
        `<meta name="music:musician_description" content="Sabrina Carpenter">`,
    ),
    new URL("https://open.spotify.com/track/2qSkIjg1o9h3YT9RAgYN75"),
  );
  assert.equal(p.category, "Audio");
  assert.equal(p.kind, "Song");
  assert.equal(p.brand, "Sabrina Carpenter");
});

test("imdb film", () => {
  const p = parsePage(
    page(og({ "og:title": "Past Lives (2023) ⭐ 7.8 | Drama, Romance", "og:type": "video.movie" }) + ld({ "@type": "Movie", name: "Past Lives", director: [{ "@type": "Person", name: "Celine Song" }] })),
    new URL("https://www.imdb.com/title/tt13238346/"),
  );
  assert.equal(p.category, "Film & TV");
  assert.equal(p.kind, "Film");
  assert.equal(p.brand, "Celine Song");
  assert.equal(p.title, "Past Lives (2023)");
});

test("book by author", () => {
  const p = parsePage(page("<title>Tomorrow, and Tomorrow, and Tomorrow by Gabrielle Zevin | Goodreads</title>"), new URL("https://www.goodreads.com/book/show/58490567"));
  assert.equal(p.category, "Books");
  assert.equal(p.brand, "Gabrielle Zevin");
});

test("jewelry", async () => {
  const p = parsePage(page(og({ "og:title": "Dôme Ring | Mejuri", "og:type": "product" })), new URL("https://mejuri.com/shop/products/dome-ring"));
  assert.equal(p.category, "Closet");
  assert.equal((await import("../lib/types")).subsectionOf(p), "Jewelry");
  assert.equal(p.kind, "Ring");
  assert.equal(p.title, "Dôme Ring");
});

test("restaurant", () => {
  const p = parsePage(
    page(og({ "og:title": "Brat", "og:description": "Restaurant in Shoreditch, London. Book a table." })),
    new URL("https://www.bratrestaurant.com/"),
  );
  assert.equal(p.category, "Restaurants");
  assert.equal(p.location, "London");
});

test("unreachable site falls back to the URL", () => {
  const p = parsePage("", new URL("https://www.byredo.com/us_en/gypsy-water-eau-de-parfum-100ml"));
  assert.equal(p.title, "Gypsy Water Eau De Parfum 100ml");
  assert.equal(p.category, "Beauty");
});

test("an artist's own site goes to Art, tagged with what they do", async () => {
  const { parsePage } = await import("../lib/unfurl");
  const p = parsePage(
    `<html><head><title>Maya Hart — Painter</title><meta name="description" content="Maya Hart is a painter based in Margate, working in oil on linen."></head><body></body></html>`,
    new URL("https://mayahart.studio/"),
  );
  assert.equal(p.category, "Art");
  assert.equal(p.kind, "Painter");
});

test("an artist is filed in Art and People; a shop's home page is a brand", async () => {
  const { parsePage } = await import("../lib/unfurl");
  const artist = parsePage(
    `<html><head><title>Maya Hart — Painter</title><meta name="description" content="Maya Hart is a painter based in Margate."></head></html>`,
    new URL("https://mayahart.studio/"),
  );
  assert.deepEqual(artist.alsoIn, ["People"]);
  const brand = parsePage(
    `<html><head><title>Toteme</title><meta name="description" content="Toteme. Shop women's clothing, coats, knitwear and bags."></head></html>`,
    new URL("https://toteme.com/"),
  );
  assert.equal(brand.category, "Brands");
});

test("pages that never name the thing are still sorted by their clues", async () => {
  const { categorize } = await import("../lib/categorize");
  const base = { ogType: null, ldTypes: [], breadcrumbs: [], keywords: null, ldLocation: null, person: null };
  const boot = categorize({ ...base, host: "mou-online.com", path: "/en-us/shoponline/eskimo-18", title: "Eskimo 18", description: "Handcrafted in warm double-face sheepskin.", site: "Mou | Official website" });
  assert.equal(boot.category, "Closet");
  assert.equal(boot.brand, "Mou");
  const food = categorize({ ...base, host: "beku.com", path: "/", title: "Beku", description: "We are a plant based frozen dessert company.", site: "Beku" });
  assert.equal(food.category, "Pantry");
});

test("search finds other forms of a word", async () => {
  const { variants } = await import("../lib/searchWords");
  assert.deepEqual(variants("boots"), ["boot", "bootie", "bottine"]);
  assert.ok(variants("shoes").includes("boot"));
  assert.ok(!variants("boots").includes("sneaker"));
  assert.deepEqual(variants("la"), ["los angeles"]);
});

test("new homes: styling in Closet, podcasts in Audio, workout videos in Wellness", async () => {
  const { categorize } = await import("../lib/categorize");
  const { subsectionOf } = await import("../lib/types");
  const base = { ogType: null, ldTypes: [], breadcrumbs: [], keywords: null, ldLocation: null, person: null, site: null };
  const pin = categorize({ ...base, host: "pinterest.com", path: "/pin/123", title: "Autumn outfit", description: null });
  assert.equal(pin.category, "Closet");
  assert.equal(subsectionOf(pin), "Styling");
  const pod = categorize({ ...base, host: "podcasts.apple.com", path: "/us/podcast/x/id1", title: "The Diary of a CEO", description: null });
  assert.equal(pod.category, "Audio");
  assert.equal(subsectionOf(pod), "Podcasts");
  const yt = categorize({ ...base, host: "www.youtube.com", path: "/watch", title: "20 Min Full Body Pilates Workout", description: null });
  assert.equal(yt.category, "Wellness");
  assert.equal(subsectionOf(yt), "Workouts");
  const playlist = categorize({ ...base, host: "open.spotify.com", path: "/playlist/abc", title: "sunday morning", description: "Playlist · Ela · 40 items", ogType: "music.playlist" });
  assert.equal(playlist.category, "Audio");
  assert.equal(subsectionOf(playlist), "Music");
});
