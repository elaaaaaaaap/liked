import type { Category } from "./types";

/**
 * What the sorter scores. Perfume, Styling, Podcasts and Music are told apart here,
 * then filed as sections of Beauty, Fashion and Audio (see categorize below).
 */
type Cat = Category | "Stays" | "Restaurants" | "Fashion" | "Jewelry" | "Perfume" | "Styling" | "Podcasts" | "Music";

export interface PageSignals {
  host: string;
  path: string;
  title: string;
  description: string | null;
  site: string | null;
  ogType: string | null;
  ldTypes: string[];
  breadcrumbs: string[];
  keywords: string | null;
  ldLocation: string | null;
  person: string | null;
}

interface RawResult {
  category: Cat;
  alsoIn?: Cat[];
  kind: string | null;
  brand: string | null;
  location: string | null;
}

interface Result {
  category: Category;
  alsoIn?: Category[];
  kind: string | null;
  brand: string | null;
  location: string | null;
}

/** Sites that are (almost) always about one thing. Matched against the end of the hostname. */
const DOMAINS: Partial<Record<Exclude<Cat, "Other">, string[]>> = {
  Recipes: ["cooking.nytimes.com", "bonappetit.com", "seriouseats.com", "bbcgoodfood.com", "smittenkitchen.com", "allrecipes.com", "epicurious.com", "food52.com", "thekitchn.com", "ottolenghi.co.uk", "deliciousmagazine.co.uk", "halfbakedharvest.com", "minimalistbaker.com", "cookieandkate.com", "budgetbytes.com", "jamieoliver.com", "nigella.com", "foodnetwork.com", "delish.com", "simplyrecipes.com", "recipetineats.com", "davidlebovitz.com", "alisoneroman.com", "nytcooking.com", "olivemagazine.com", "waitrose.com/ecom/recipes"],
  Art: ["artsy.net", "artnet.com", "saatchiart.com", "artfinder.com", "singulart.com", "christies.com", "sothebys.com", "phillips.com", "bonhams.com", "tate.org.uk", "moma.org", "metmuseum.org", "guggenheim.org", "whitney.org", "gagosian.com", "whitecube.com", "hauserwirth.com", "davidzwirner.com", "pacegallery.com", "lissongallery.com", "victoria-miro.com", "serpentinegalleries.org", "royalacademy.org.uk", "nationalgallery.org.uk", "louvre.fr", "centrepompidou.fr", "partnershipeditions.com", "uprisetart.com", "uprise.art", "kingandmcgaw.com", "eyestorm.com", "avantarte.com", "1stdibs.com/art", "wikiart.org"],
  Music: ["open.spotify.com", "spotify.link", "music.apple.com", "soundcloud.com", "bandcamp.com", "tidal.com", "deezer.com", "music.youtube.com", "music.amazon.com"],
  Podcasts: ["podcasts.apple.com", "open.spotify.com/show", "open.spotify.com/episode", "pocketcasts.com", "pca.st", "overcast.fm", "podcasts.google.com", "castbox.fm", "podbean.com", "acast.com", "shows.acast.com", "simplecast.com", "buzzsprout.com", "transistor.fm", "podchaser.com", "listennotes.com"],
  Wellness: ["moonjuice.com", "ritual.com", "drinkag1.com", "athleticgreens.com", "seed.com", "wildnutrition.com", "hum.com", "humnutrition.com", "thenueco.com", "artah.co", "symprove.com", "vitalproteins.com", "bioniq.com", "therabody.com", "hyperice.com", "ouraring.com", "whoop.com", "eightsleep.com", "classpass.com", "barrys.com", "psyclelondon.com", "1rebel.com", "equinox.com", "aloyoga.com/pages/alo-moves", "calm.com", "headspace.com", "drstolbergs.com", "doctorstolberg.com", "lumity.co.uk", "furtherfood.com", "beekeepersnaturals.com", "sakara.com", "thirdspace.london", "akt.com", "frame.co.uk", "bodyism.com", "sunlighten.com", "highersauna.com"],
  Brands: [],
  People: ["linkedin.com/in", "imdb.com/name"],
  Wine: ["vivino.com", "wine-searcher.com", "nakedwines.com", "nakedwines.co.uk", "majestic.co.uk", "laithwaites.co.uk", "bbr.com", "thewinesociety.com", "wine.com", "winelibrary.com", "drinksandco.co.uk", "uvinum.co.uk", "theperfectcellar.com", "noblerot.co.uk", "dreamwines.com", "lescaves.co.uk", "buonvino.co.uk", "flatiron-wines.com", "kermitlynch.com", "winc.com", "primalwine.com", "wineaccess.com"],
  Pantry: ["breville.com", "smeg.com", "kitchenaid.com", "delonghi.com", "nespresso.com", "ocado.com", "waitrose.com", "sainsburys.co.uk", "tesco.com", "wholefoodsmarket.com", "traderjoes.com", "erewhonmarket.com", "thrivemarket.com", "goldbelly.com", "fortnumandmason.com", "eataly.com", "nealsyarddairy.co.uk", "brindisa.com", "souschef.co.uk", "graza.co", "brightland.co", "fishwife.com", "omsom.com", "flybyjing.com", "diasporaco.com", "momofuku.com", "fly-by-jing.com", "mouth.com", "frenchyscafe.com", "laurelandoak.com", "pollen-bakery.com", "drinkolipop.com", "drinkpoppi.com", "partakefoods.com", "sightglasscoffee.com", "bluebottlecoffee.com", "workshopcoffee.com", "squaremilecoffee.com", "postcardteas.com", "jingtea.com", "rococochocolates.com", "pump-street.com", "pumpstreetchocolate.com", "valrhona.com", "laduree.com", "laduree.fr"],
  "Film & TV": ["imdb.com", "letterboxd.com", "boxd.it", "netflix.com", "rottentomatoes.com", "themoviedb.org", "mubi.com", "primevideo.com", "disneyplus.com", "max.com", "hbo.com", "tv.apple.com", "hulu.com", "criterion.com", "justwatch.com", "a24films.com"],
  Books: ["openlibrary.org", "goodreads.com", "thestorygraph.com", "app.thestorygraph.com", "bookshop.org", "uk.bookshop.org", "waterstones.com", "penguinrandomhouse.com", "penguin.co.uk", "barnesandnoble.com", "books.google.com", "blackwells.co.uk", "faber.co.uk", "harpercollins.com", "simonandschuster.com", "audible.com", "audible.co.uk"],
  Kids: ["jojomamanbebe.co.uk", "jojomamanbebe.com", "bonpoint.com", "smallable.com", "mamasandpapas.com", "littlegreenradicals.co.uk", "polarnopyret.co.uk", "polarnopyret.com", "petitbateau.co.uk", "petit-bateau.us", "jacadi.com", "jacadi.co.uk", "konges-slojd.com", "lovevery.com", "maisonette.com", "pottery-barn-kids.com", "potterybarnkids.com", "babyshop.com", "alexandalexa.com", "stokke.com", "bugaboo.com"],
  Gifts: ["notonthehighstreet.com", "uncommongoods.com", "giftory.com"],
  Styling: ["pinterest.com", "pinterest.co.uk", "pin.it"],
  Photos: ["unsplash.com", "flickr.com", "vsco.co", "500px.com", "glass.photo"],
  Stays: ["airbnb.com", "airbnb.co.uk", "airbnb.fr", "airbnb.it", "airbnb.es", "airbnb.de", "airbnb.com.au", "airbnb.ca", "abnb.me", "kidandcoe.com", "onefinestay.com", "sonder.com", "homesandvillasbymarriott.com", "lecollectionist.com", "thethinkingtraveller.com", "boutique-homes.com", "uniquehomestays.com", "hipcamp.com", "booking.com", "hotels.com", "mrandmrssmith.com", "tablethotels.com", "expedia.com", "expedia.co.uk", "marriott.com", "hilton.com", "hyatt.com", "fourseasons.com", "aman.com", "rosewoodhotels.com", "ihg.com", "all.accor.com", "belmond.com", "designhotels.com", "slh.com", "relaischateaux.com", "aubergeresorts.com", "sixsenses.com", "mandarinoriental.com", "peninsula.com", "edition-hotels.com", "thehoxton.com", "acehotel.com", "airbnb.com", "airbnb.co.uk", "vrbo.com", "plumguide.com", "theaces.com", "kayak.com"],
  Restaurants: ["opentable.com", "opentable.co.uk", "resy.com", "thefork.com", "thefork.co.uk", "sevenrooms.com", "exploretock.com", "theinfatuation.com", "eater.com", "yelp.com", "quandoo.com", "designmynight.com"],
  Places: ["atlasobscura.com", "maps.google.com", "goo.gl", "maps.app.goo.gl", "maps.apple.com", "tripadvisor.com", "tripadvisor.co.uk", "timeout.com", "visitlondon.com"],
  Beauty: ["sephora.com", "sephora.co.uk", "ulta.com", "cultbeauty.co.uk", "cultbeauty.com", "spacenk.com", "lookfantastic.com", "glossier.com", "charlottetilbury.com", "fentybeauty.com", "rarebeauty.com", "rhodeskin.com", "theordinary.com", "deciem.com", "aesop.com", "drunkelephant.com", "laneige.com", "kiehls.com", "lancome.com", "narscosmetics.com", "maccosmetics.com", "esteelauder.com", "clinique.com", "tatcha.com", "summerfridays.com", "olaplex.com", "dyson.com", "victoriabeckhambeauty.com", "patmcgrath.com", "hourglasscosmetics.com", "ilia.com", "merit.com", "westman-atelier.com", "beautypie.com", "boots.com", "feelunique.com", "dermstore.com", "glowrecipe.com", "lagunabeauty.com", "augustinusbader.com"],
  Perfume: ["fragrantica.com", "byredo.com", "diptyqueparis.com", "lelabofragrances.com", "jomalone.com", "jomalone.co.uk", "creedfragrances.com", "creedboutique.com", "parfums-de-marly.com", "bykilian.com", "fredericmalle.com", "franciskurkdjian.com", "essentialparfums.com", "maisonmargiela-fragrances.com", "penhaligons.com", "floraperfumes.com", "ormondejayne.com", "perfumesociety.org", "basenotes.com", "theperfumeshop.com", "xerjoff.com", "initio-parfums.com", "phlur.com", "dsandDurga.com", "dsanddurga.com", "goldfieldandbanks.com", "abelodor.com", "glossierfragrance.com", "escentric.com"],
  Jewelry: ["tiffany.com", "tiffany.co.uk", "cartier.com", "vancleefarpels.com", "bulgari.com", "mejuri.com", "monicavinader.com", "catbirdnyc.com", "missoma.com", "astleyclarke.com", "pandora.net", "swarovski.com", "messika.com", "chopard.com", "graff.com", "sophiebuhai.com", "anitako.com", "jennifermeyer.com", "aurate.com", "ana-luisa.com", "laurenrubinski.com", "boodles.com", "davidyurman.com", "alighieri.co.uk", "completedworks.com", "rolex.com", "omegawatches.com"],
  Fashion: ["net-a-porter.com", "mytheresa.com", "farfetch.com", "ssense.com", "matchesfashion.com", "matches.com", "zara.com", "hm.com", "cos.com", "arket.com", "mango.com", "thereformation.com", "everlane.com", "toteme-studio.com", "theory.com", "aritzia.com", "revolve.com", "fwrd.com", "shopbop.com", "nordstrom.com", "saksfifthavenue.com", "bergdorfgoodman.com", "selfridges.com", "harveynichols.com", "uniqlo.com", "nike.com", "adidas.com", "adidas.co.uk", "newbalance.com", "newbalance.co.uk", "gucci.com", "prada.com", "miumiu.com", "louisvuitton.com", "hermes.com", "celine.com", "bottegaveneta.com", "ysl.com", "loewe.com", "khaite.com", "jacquemus.com", "ganni.com", "sezane.com", "rouje.com", "shopdoen.com", "lululemon.com", "aloyoga.com", "skims.com", "vinted.com", "vinted.co.uk", "depop.com", "therealreal.com", "vestiairecollective.com", "poshmark.com", "asos.com", "zalando.co.uk", "endclothing.com", "mrporter.com", "theoutnet.com", "jcrew.com", "madewell.com", "stories.com", "massimodutti.com", "reiss.com", "allsaints.com", "acnestudios.com", "thefrankieshop.com", "agolde.com", "levi.com", "converse.com", "vans.com", "drmartens.com", "manoloblahnik.com", "jimmychoo.com", "aquazzura.com", "gianvitorossi.com", "therow.com", "staud.clothing", "faithfullthebrand.com", "realisationpar.com", "maje.com", "sandro-paris.com", "balenciaga.com", "valentino.com", "versace.com", "fendi.com", "dior.com", "chanel.com", "burberry.com", "ralphlauren.com", "polene-paris.com", "aspinaloflondon.com", "freepeople.com", "urbanoutfitters.com", "hollandcooper.com", "boden.com", "jigsaw-online.com", "me-and-em.com", "whistles.com", "kitri.co", "mou-online.com"],
  Home: ["ikea.com", "westelm.com", "westelm.co.uk", "potterybarn.com", "cb2.com", "crateandbarrel.com", "rh.com", "conranshop.co.uk", "hay.com", "hay.dk", "fermliving.com", "audocph.com", "muuto.com", "vitra.com", "soho-home.com", "sohohome.com", "loafsofa.com", "loaf.com", "habitat.co.uk", "johnlewis.com", "zarahome.com", "hm.com/home", "hayneedle.com", "jonathanadler.com", "anthropologie.com", "heals.com", "made.com", "maisonsdumonde.com", "skandium.com", "matilda-goad.com", "matildagoad.com", "lagervelt.com", "astier-de-villatte.com"],
};

const LD_TYPES: Record<string, Cat> = {
  Person: "People",
  Recipe: "Recipes",
  Hotel: "Stays",
  LodgingBusiness: "Stays",
  Resort: "Stays",
  BedAndBreakfast: "Stays",
  Hostel: "Stays",
  VacationRental: "Stays",
  Motel: "Stays",
  Restaurant: "Restaurants",
  FoodEstablishment: "Restaurants",
  CafeOrCoffeeShop: "Restaurants",
  BarOrPub: "Restaurants",
  Bakery: "Restaurants",
  Winery: "Restaurants",
  Movie: "Film & TV",
  TVSeries: "Film & TV",
  TVSeason: "Film & TV",
  TVEpisode: "Film & TV",
  Book: "Books",
  PodcastSeries: "Podcasts",
  PodcastEpisode: "Podcasts",
  VisualArtwork: "Art",
  Painting: "Art",
  Photograph: "Art",
  Sculpture: "Art",
  ExhibitionEvent: "Art",
  MusicRecording: "Music",
  MusicAlbum: "Music",
  MusicGroup: "Music",
  MusicPlaylist: "Music",
  TouristAttraction: "Places",
  Museum: "Places",
  LandmarksOrHistoricalBuildings: "Places",
  Park: "Places",
  Beach: "Places",
  ArtGallery: "Places",
};

const OG_TYPES: [RegExp, Cat, string | null][] = [
  [/^music\.song/, "Music", "Song"],
  [/^music\.album/, "Music", "Album"],
  [/^music\.playlist/, "Music", "Playlist"],
  [/^music\.(musician|radio)/, "Music", "Artist"],
  [/^video\.movie/, "Film & TV", "Film"],
  [/^video\.(tv_show|episode)/, "Film & TV", "Series"],
  [/^books?\b/, "Books", "Book"],
  [/^restaurant/, "Restaurants", "Restaurant"],
  [/hotel/, "Stays", "Hotel"],
];

/**
 * What the thing is, per category. The first entry of each pair is what we display;
 * the rest are words that suggest it. Earlier entries win when several match.
 */
const KINDS: Partial<Record<Cat, [string, string[]][]>> = {
  Gifts: [
    ["Stationery", ["journal", "notebook", "stationery", "planner", "diary", "notecards", "greeting card", "fountain pen"]],
    ["Gift card", ["gift card", "gift voucher", "e-gift"]],
  ],
  Fashion: [
    ["Shoes", ["shoe", "sneaker", "trainer", "boot", "bootie", "bottillon", "bottine", "flip flop", "flip-flop", "slide", "ankle boot", "heel", "pump", "loafer", "sandal", "mule", "slingback", "ballet flat", "ballerina", "flats", "espadrille", "slipper", "clog", "platform", "derby", "oxford shoe", "kitten heel", "stiletto", "footwear"]],
    ["Bag", ["bag", "tote", "clutch", "handbag", "crossbody", "cross-body", "purse", "shoulder bag", "backpack", "hobo", "pouch", "satchel", "wallet"]],
    ["Sunglasses", ["sunglasses", "eyewear"]],
    ["Dress", ["dress", "gown", "midi dress", "maxi dress", "slip dress"]],
    ["Jeans", ["jean", "jeans", "denim"]],
    ["Coat", ["coat", "trench", "trenchcoat", "overcoat", "parka", "puffer", "duster", "raincoat", "shearling"]],
    ["Jacket", ["jacket", "blazer", "bomber", "gilet", "shacket", "kimono", "windbreaker"]],
    ["Knitwear", ["sweater", "jumper", "cardigan", "knit", "knitted", "knitwear", "turtleneck", "rollneck", "roll-neck", "crewneck", "pullover", "cashmere", "mohair"]],
    ["Skirt", ["skirt", "miniskirt", "skort", "sarong"]],
    ["Pants", ["pant", "pants", "trousers", "trouser", "leggings", "joggers", "palazzo", "capri", "track pant", "sweatpant", "trackpant", "sweats", "cargo pant", "cargos", "chinos", "flares", "culottes"]],
    ["Swimwear", ["bikini", "swimsuit", "swimwear", "one-piece", "swim", "bikini bottom", "bikini top", "reversible bottom", "boardshort"]],
    ["Lingerie", ["bra", "bralette", "thong", "lingerie", "briefs", "underwear", "pyjama", "pajama", "nightdress", "slip", "sleep"]],
    ["Top", ["top", "blouse", "shirt", "tee", "t-shirt", "long sleeve", "longsleeve", "baby tee", "button up", "button-up", "camisole", "cami", "tank", "bodysuit", "polo", "sweatshirt", "hoodie", "corset"]],
    ["Shorts", ["short", "shorts"]],
    ["Suit", ["suit", "tuxedo"]],
    ["Hat", ["hat", "cap", "beanie", "beret"]],
    ["Scarf", ["scarf", "shawl"]],
    ["Belt", ["belt"]],
    ["Gloves", ["gloves"]],
  ],
  Beauty: [
    ["Lipstick", ["lipstick", "lip colour", "lip color"]],
    ["Lip", ["lip gloss", "lip balm", "lip oil", "lip liner", "lip tint", "lip treatment", "lip mask", "lip"]],
    ["Mascara", ["mascara"]],
    ["Eyeliner", ["eyeliner", "eye liner", "kohl"]],
    ["Eyeshadow", ["eyeshadow", "eye shadow", "eye palette"]],
    ["Brows", ["brow"]],
    ["Foundation", ["foundation", "skin tint", "tinted moisturiser", "tinted moisturizer", "bb cream", "cc cream"]],
    ["Concealer", ["concealer"]],
    ["Blush", ["blush", "blusher"]],
    ["Bronzer", ["bronzer", "contour"]],
    ["Highlighter", ["highlighter", "illuminator"]],
    ["Powder", ["powder", "setting spray"]],
    ["Sunscreen", ["sunscreen", "spf", "sun cream"]],
    ["Serum", ["serum", "essence", "ampoule", "retinol", "vitamin c"]],
    ["Cleanser", ["cleanser", "cleansing", "face wash", "micellar"]],
    ["Toner", ["toner", "exfoliant", "peel"]],
    ["Face mask", ["face mask", "sheet mask", "mask"]],
    ["Eye cream", ["eye cream"]],
    ["Moisturizer", ["moisturizer", "moisturiser", "face cream", "face oil", "night cream", "day cream"]],
    ["Hair", ["shampoo", "conditioner", "hair oil", "hair mask", "hair", "styler", "dryer", "airwrap", "straightener"]],
    ["Nails", ["nail polish", "nail", "manicure"]],
    ["Body", ["body lotion", "body oil", "body wash", "shower gel", "body cream", "hand cream", "deodorant", "scrub"]],
    ["Brushes", ["brush", "sponge"]],
  ],
  Perfume: [
    ["Candle", ["candle"]],
    ["Eau de Parfum", ["eau de parfum", "edp"]],
    ["Eau de Toilette", ["eau de toilette", "edt"]],
    ["Extrait", ["extrait"]],
    ["Cologne", ["cologne"]],
    ["Body mist", ["body mist", "hair mist"]],
    ["Perfume", ["perfume", "parfum", "fragrance", "scent"]],
  ],
  Jewelry: [
    ["Earrings", ["earring", "earrings", "hoops", "hoop", "studs", "stud", "ear cuff", "huggie", "huggies"]],
    ["Necklace", ["necklace", "chain", "choker", "pendant", "locket", "lariat"]],
    ["Bracelet", ["bracelet", "bangle", "cuff"]],
    ["Ring", ["ring", "signet", "band", "solitaire"]],
    ["Watch", ["watch", "timepiece", "chronograph"]],
    ["Brooch", ["brooch", "pin"]],
    ["Anklet", ["anklet"]],
  ],
  Home: [
    ["Appliance", ["vacuum", "dishwasher", "washing machine", "tumble dryer", "air purifier", "humidifier", "fan heater"]],
    ["Candle", ["candle"]],
    ["Sofa", ["sofa", "couch", "sectional", "loveseat"]],
    ["Chair", ["chair", "armchair", "stool", "bench"]],
    ["Table", ["table", "desk", "sideboard", "console"]],
    ["Bed", ["bed", "headboard"]],
    ["Lighting", ["lamp", "light", "pendant", "chandelier", "sconce", "lighting"]],
    ["Vase", ["vase", "planter", "pot"]],
    ["Rug", ["rug", "carpet"]],
    ["Bedding", ["bedding", "duvet", "sheet", "pillowcase", "linen", "throw", "blanket"]],
    ["Cushion", ["cushion", "pillow"]],
    ["Mirror", ["mirror"]],
    ["Tableware", ["plate", "bowl", "glass", "glassware", "tableware", "mug", "cup", "carafe", "cutlery", "dinnerware", "ceramic"]],
    ["Art", ["print", "poster", "artwork", "painting"]],
    ["Storage", ["shelf", "shelving", "bookcase", "cabinet", "basket"]],
    ["Cleaning", ["detergent", "laundry", "fabric softener", "washing up liquid", "dish soap", "stain remover", "cleaning spray", "surface cleaner"]],
  ],
  Art: [
    ["Exhibition", ["exhibition", "show", "retrospective"]],
    ["Print", ["print", "edition", "lithograph", "screenprint", "giclée", "giclee", "poster"]],
    ["Painting", ["painting", "oil on canvas", "acrylic on canvas", "watercolour", "watercolor"]],
    ["Photograph", ["photograph", "photography"]],
    ["Sculpture", ["sculpture", "ceramic sculpture"]],
    ["Class", ["pottery class", "ceramics class", "pottery course", "ceramics course", "wheel throwing", "life drawing", "drawing class", "painting class", "art class", "art workshop", "pottery workshop", "ceramics workshop", "printmaking workshop", "watercolour class", "watercolor class"]],
    ["Artwork", ["artwork", "artist", "on canvas", "canvas print"]],
  ],
  Music: [
    ["Playlist", ["playlist", "mix"]],
    ["Album", ["album", "ep", "lp", "vinyl", "record"]],
    ["Song", ["song", "single", "track"]],
    ["Artist", ["artist", "band"]],
  ],
  Podcasts: [
    ["Episode", ["episode"]],
    ["Podcast", ["podcast", "show"]],
  ],
  Wellness: [
    ["Salon", ["hairdresser", "hairdressers", "hairdressing", "hair salon", "salon", "barber", "barbers", "barbershop", "nail salon", "manicure", "pedicure", "blow dry", "blowout", "brow bar", "lash bar", "waxing", "beauty salon"]],
    ["Workout", ["workout", "work out", "exercise", "hiit", "full body", "abs", "glutes", "pilates workout", "yoga flow", "home workout", "strength training", "stretching routine", "stretch routine", "cardio", "mobility"]],
    ["Supplement", ["supplement", "vitamin", "magnesium", "collagen", "probiotic", "adaptogen", "capsules", "greens powder", "electrolytes"]],
    ["Tea", ["herbal tea", "tea", "tisane", "infusion"]],
    ["Equipment", ["dumbbell", "kettlebell", "yoga mat", "exercise mat", "resistance band", "foam roller", "ankle weights", "jump rope", "skipping rope", "pilates ring", "yoga block", "weight plate"]],
    ["Class", ["pilates", "yoga", "reformer", "barre", "spin class", "hiit", "membership", "studio", "fitness class", "workout class", "fitness studio", "gym", "bootcamp", "lagree", "sculpt class", "boxing class", "cycling class"]],
    ["Spa", ["spa", "sauna", "massage", "facial", "bathhouse", "cold plunge", "treatment"]],
    ["Device", ["massage gun", "red light", "red light therapy", "light therapy", "wearable", "tracker", "sleep mask", "acupressure", "infrared"]],
    ["App", ["meditation app", "meditation", "breathwork"]],
  ],
  Wine: [
    ["Orange wine", ["orange wine", "skin contact"]],
    ["Rosé", ["rosé", "rose wine"]],
    ["Sparkling", ["champagne", "prosecco", "cava", "crémant", "cremant", "sparkling", "pét-nat", "pet nat"]],
    ["White wine", ["white wine", "chardonnay", "sauvignon blanc", "riesling", "chenin", "albariño", "pinot grigio", "chablis", "sancerre"]],
    ["Red wine", ["red wine", "pinot noir", "cabernet", "merlot", "syrah", "shiraz", "malbec", "grenache", "nebbiolo", "barolo", "rioja", "chianti", "beaujolais", "gamay"]],
    ["Wine", ["wine", "vineyard", "domaine", "château", "chateau"]],
  ],
  Pantry: [
    ["Coffee machine", ["espresso machine", "coffee machine", "coffee maker", "bean to cup", "nespresso"]],
    ["Appliance", ["kettle", "toaster", "blender", "grinder", "air fryer", "stand mixer", "juicer", "milk frother", "frother", "microwave", "kitchen appliance"]],
    ["Snack", ["snack", "snacks", "chips", "crisps", "puffs", "cheetos", "doritos", "pringles", "takis", "popcorn", "pretzel", "pretzels", "crackers", "cookies", "biscuits", "oreo", "oreos", "candy", "sweets", "gummy", "gummies", "chocolate bar", "kitkat", "kit kat", "m&ms", "skittles", "haribo", "trail mix", "granola bar", "jerky"]],
    ["Olive oil", ["olive oil", "extra virgin"]],
    ["Coffee", ["coffee", "espresso", "beans"]],
    ["Tea", ["tea", "matcha", "chai"]],
    ["Chocolate", ["chocolate", "cacao", "cocoa"]],
    ["Sauce", ["sauce", "chili crisp", "chilli crisp", "hot sauce", "condiment", "dressing", "vinegar"]],
    ["Spices", ["spice", "seasoning", "salt", "pepper"]],
    ["Pasta", ["pasta", "noodles"]],
    ["Snacks", ["snack", "crisps", "chips", "crackers", "cookies", "biscuits"]],
    ["Drinks", ["soda", "juice", "kombucha", "wine", "drink"]],
    ["Tinned fish", ["tinned fish", "canned fish", "sardines", "anchovies"]],
  ],
  "Film & TV": [
    ["Series", ["tv series", "series", "season", "miniseries", "tv show", "episode"]],
    ["Documentary", ["documentary"]],
    ["Film", ["film", "movie"]],
  ],
  Books: [
    ["Audiobook", ["audiobook"]],
    ["Book", ["book", "novel", "paperback", "hardcover", "hardback", "memoir", "poetry"]],
  ],
  Stays: [
    ["Resort", ["resort"]],
    ["Villa", ["villa"]],
    ["Apartment", ["apartment", "flat", "loft"]],
    ["Cabin", ["cabin", "cottage", "chalet"]],
    ["B&B", ["b&b", "bed and breakfast", "guesthouse", "guest house"]],
    ["Hotel", ["hotel", "suites", "inn", "lodge", "stay"]],
  ],
  Restaurants: [
    // "Restaurant & Wine Bar" is a restaurant; "Café & bakery" a café.
    ["Restaurant", ["restaurant", "bistro", "brasserie", "trattoria", "osteria", "eatery", "tasting menu"]],
    ["Café", ["café", "cafe", "coffee shop", "coffee house", "coffee"]],
    ["Bakery", ["bakery", "boulangerie", "patisserie", "pâtisserie"]],
    ["Bar", ["cocktail bar", "wine bar", "bar", "pub"]],
    ["Restaurant", ["dining", "kitchen"]],
  ],
  Places: [
    ["Museum", ["museum"]],
    ["Gallery", ["gallery"]],
    ["Beach", ["beach"]],
    ["Park", ["park", "garden", "gardens"]],
    ["Shop", ["shop", "store", "boutique"]],
  ],
};

/** Extra words that hint at a category without naming a specific kind. */
/**
 * Words that give a page away even when it never names the thing ("double-face sheepskin", "dm to order").
 * Each counts a little; several together tip the balance.
 */
const CLUES: Partial<Record<Cat, string[]>> = {
  Fashion: [
    "sheepskin", "shearling", "leather", "suede", "cashmere", "merino", "wool", "alpaca", "mohair", "cotton", "organic cotton", "linen", "silk",
    "satin", "denim", "jersey", "knit", "knitted", "crochet", "tweed", "poplin", "viscose", "nylon", "faux fur", "size guide", "size chart",
    "sizes", "true to size", "fits true", "the model is", "model wears", "model is wearing", "composition", "care instructions", "dry clean",
    "machine wash", "lining", "fastening", "zip fastening", "drawstring", "waistband", "sleeve", "collar", "hem", "inseam", "heel height",
    "sole", "insole", "restock", "restocked", "new collection", "collection", "pieces", "styles", "sold out", "pre-order", "preorder",
    "new in", "dm to order", "dm to place an order", "drop", "lookbook", "ss26", "fw26", "aw26", "ss27", "runway", "vintage", "transeasonal", "wardrobe",
  ],
  Jewelry: ["sterling silver", "925", "18k", "14k", "gold vermeil", "vermeil", "gold plated", "gold-plated", "carat", "karat", "gemstone", "pearl", "diamond", "zirconia", "hypoallergenic"],
  Beauty: ["spf", "serum", "moisturiser", "moisturizer", "cleanser", "toner", "retinol", "niacinamide", "hyaluronic", "dermatologist", "non-comedogenic", "lashes", "brows", "foundation", "concealer", "lipstick"],
  Pantry: [
    "dessert", "frozen dessert", "ice cream", "gelato", "sorbet", "plant based", "plant-based", "vegan", "gluten free", "gluten-free", "snack",
    "baked", "bakery", "pastry", "chocolate", "candy", "sweets", "sauce", "condiment", "spice", "coffee", "espresso", "matcha", "tea",
    "flavour", "flavor", "cuisine", "organic", "small batch", "jar", "tin", "pantry", "grocery",
  ],
  Recipes: ["recipe", "ingredients", "method", "serves", "prep time", "cook time", "total time", "tablespoon", "teaspoon", "preheat", "oven"],
  Home: ["sofa", "armchair", "cushion", "throw", "duvet", "bedding", "rug", "lamp", "candle", "vase", "ceramic", "stoneware", "tableware", "glassware", "homeware", "interior", "furniture"],
  Kids: ["baby", "babies", "toddler", "newborn", "kids", "children", "nursery", "months", "years old"],
  Wellness: ["supplement", "vitamin", "magnesium", "protein", "electrolyte", "gut", "sleep", "sauna", "massage", "meditation", "pilates", "yoga", "therapy", "recovery"],
  Art: ["artist", "artwork", "edition of", "giclée", "giclee", "on canvas", "oil on", "acrylic on", "gallery", "exhibition", "print run", "signed and numbered"],
  Stays: ["rooms", "suites", "check-in", "check in", "guests", "bedroom", "boutique hotel", "hotel", "villa", "retreat", "book your stay", "your stay", "stay with us", "nights", "accommodation", "resort", "lodge", "surf camp", "guesthouse", "guest house", "pool", "breakfast", "bed and breakfast"],
  Restaurants: ["menu", "reservations", "reserve a table", "book a table", "dinner", "lunch", "brunch", "chef", "tasting menu", "wine list", "cocktails"],
  Books: ["paperback", "hardcover", "hardback", "isbn", "novel", "memoir", "author of", "pages", "publisher"],
};

const HINTS: Partial<Record<Cat, string[]>> = {
  Fashion: ["clothing", "womenswear", "menswear", "ready-to-wear", "outfit", "apparel", "fashion", "accessories", "designer"],
  Beauty: ["skincare", "skin care", "makeup", "make-up", "cosmetics", "beauty", "complexion", "haircare"],
  Perfume: ["notes of", "top notes", "base notes", "heart notes", "eau de", "fragrances", "perfumery", "parfums"],
  Jewelry: ["jewelry", "jewellery", "fine jewelry", "fine jewellery", "diamond", "18k", "14k", "gold vermeil", "sterling silver", "carat", "pearl", "sapphire", "emerald"],
  Home: ["furniture", "homeware", "homewares", "interiors", "home decor", "home décor", "living room", "bedroom", "kitchen"],
  Art: ["artist", "gallery", "exhibition", "edition of", "signed", "on canvas", "curated", "artwork"],
  Podcasts: ["podcast", "episode", "listen", "hosted by", "subscribe"],
  Wellness: ["wellness", "wellbeing", "well-being", "supplement", "nutrition", "gut health", "sleep", "stress", "mindfulness", "recovery", "holistic"],
  Wine: ["wine", "vineyard", "winery", "tasting notes", "grape", "abv", "domaine", "appellation", "natural wine"],
  Pantry: ["pantry", "ingredients", "grocery", "groceries", "gourmet", "nutrition", "allergens", "best before", "store in a cool"],
  "Film & TV": ["trailer", "directed by", "starring", "cast", "streaming", "watch now", "cinema"],
  Books: ["author", "isbn", "publisher", "pages", "read", "chapter", "fiction", "non-fiction"],
  Stays: ["rooms", "suites", "check-in", "check in", "book direct", "nightly", "per night", "accommodation", "boutique hotel", "spa", "guests"],
  Restaurants: ["menu", "reservations", "book a table", "chef", "michelin", "cuisine", "brunch", "lunch", "dinner", "wine list", "small plates"],
  Places: ["opening hours", "admission", "tickets", "visit", "exhibition", "landmark"],
};

const CITIES = [
  "London", "Paris", "New York", "Los Angeles", "Milan", "Rome", "Florence", "Venice", "Naples", "Amalfi", "Positano", "Capri", "Lake Como", "Sicily", "Puglia", "Tuscany", "Madrid", "Barcelona", "Ibiza", "Mallorca", "Lisbon", "Porto", "Comporta", "Copenhagen", "Stockholm", "Oslo", "Amsterdam", "Berlin", "Munich", "Vienna", "Prague", "Zurich", "Geneva", "St. Moritz", "Gstaad", "Athens", "Mykonos", "Santorini", "Crete", "Istanbul", "Dubai", "Marrakech", "Cape Town", "Tokyo", "Kyoto", "Osaka", "Seoul", "Hong Kong", "Singapore", "Bangkok", "Bali", "Sydney", "Melbourne", "Mexico City", "Tulum", "Miami", "San Francisco", "Chicago", "Austin", "Nashville", "Hamptons", "Aspen", "Napa", "Big Sur", "Palm Springs", "Toronto", "Montreal", "Buenos Aires", "Rio de Janeiro", "São Paulo", "Edinburgh", "Dublin", "Cotswolds", "Bath", "Oxford", "Cornwall", "Brighton", "Manchester", "Nice", "Cannes", "Saint-Tropez", "St Tropez", "Provence", "Monaco", "Bordeaux", "Biarritz", "Antibes", "Maldives", "Mauritius", "Seychelles", "Tulum", "Cabo", "Hawaii", "Maui", "St Barts", "St. Barths", "Barbados", "Jamaica", "Bahamas",
];

const HOST_WORDS: [RegExp, Cat][] = [
  [/hotel|resort/, "Stays"],
  [/restaurant|bistro|trattoria|brasserie|cafe/, "Restaurants"],
  [/parfum|perfume|fragrance/, "Perfume"],
  [/jewel/, "Jewelry"],
  [/beauty|cosmetic|skincare/, "Beauty"],
  [/books/, "Books"],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (w: string) => new RegExp(`(^|[^\\p{L}])${escape(w)}(e?s)?(?=$|[^\\p{L}])`, "iu");
const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const has = (text: string, w: string) => wordRe(w).test(text);

function hostMatches(host: string, path: string, domain: string): boolean {
  const [d, ...rest] = domain.toLowerCase().split("/");
  const hostOk = host === d || host.endsWith(`.${d}`);
  return hostOk && (rest.length === 0 || path.toLowerCase().startsWith(`/${rest.join("/")}`));
}

function score(s: PageSignals): RawResult {
  const host = s.host.toLowerCase();
  const title = s.title;
  const crumbs = s.breadcrumbs.join(" · ");
  const path = safeDecode(s.path).replace(/[-_/+]/g, " ");
  const desc = s.description ?? "";
  const body = [desc, s.keywords, crumbs, path, s.site].filter(Boolean).join(" \n ");

  // "Ruched Chiffon Dress (Chocolate Brown)", "Field Jacket in Olive": a colour named after a food isn't food.
  // Food and drink lists read the name without its colour.
  const FOOD_CATS: Cat[] = ["Pantry", "Wine", "Restaurants"];
  const plainTitle = title.replace(/\([^)]*\)/g, " ").replace(/\s+in\s+[\p{L} /&-]{2,30}$/u, " ").replace(/\s+[-–—|/]\s*(chocolate|coffee|espresso|mocha|caramel|cream|olive|honey|butter|cocoa|wine|burgundy|cherry|lemon|mint|sage|oat|vanilla|cinnamon|chestnut|truffle|plum|berry|peach|apricot)(\s+\p{L}+)?\s*$/iu, " ");
  const titleFor = (c: Cat) => (FOOD_CATS.includes(c) ? plainTitle : title);
  const score = new Map<Cat, number>();
  const add = (c: Cat, n: number) => score.set(c, (score.get(c) ?? 0) + n);
  let forcedKind: string | null = null;

  for (const [cat, domains] of Object.entries(DOMAINS) as [Cat, string[]][]) {
    if (domains.some((d) => hostMatches(host, s.path, d))) add(cat, 12);
  }
  for (const t of s.ldTypes) {
    const cat = LD_TYPES[t];
    if (cat) add(cat, 15);
  }
  if (s.ogType) {
    for (const [re, cat, kind] of OG_TYPES) {
      if (re.test(s.ogType)) {
        add(cat, 15);
        forcedKind ??= kind;
      }
    }
  }
  // "bratrestaurant.com", "hotelilpellicano.com", "maisonparfum.fr"
  for (const [re, cat] of HOST_WORDS) if (re.test(host)) add(cat, 4);

  const isProduct = s.ldTypes.includes("Product") || s.ogType === "product" || s.ogType === "og:product";
  // A recipe page: the path or name says so ("/recipes/…", "… recipe"), and it isn't something to buy.
  const recipeish = !isProduct && (/\/recipes?\//i.test(s.path) || /\brecipes?\b/i.test(s.title));

  for (const [cat, kinds] of Object.entries(KINDS) as [Cat, [string, string[]][]][]) {
    const t = titleFor(cat);
    for (const [, words] of kinds) {
      for (const w of words) {
        if (has(t, w)) add(cat, 4);
        if (crumbs && has(crumbs, w)) add(cat, 3);
        else if (has(desc, w)) add(cat, 2);
        else if (has(body, w)) add(cat, 1);
      }
    }
  }
  for (const [cat, words] of Object.entries(CLUES) as [Cat, string[]][]) {
    let n = 0;
    for (const w of words) if (has(titleFor(cat), w) || has(desc, w)) n += 3;
    else if (has(body, w)) n += 1;
    // Up to 4 points: enough to decide when nothing else does, never enough to overrule a shop or a page type.
    if (n) add(cat, Math.min(4, n));
  }
  for (const [cat, words] of Object.entries(HINTS) as [Cat, string[]][]) {
    for (const w of words) {
      if (has(title, w)) add(cat, 3);
      else if (has(body, w)) add(cat, 1);
    }
  }
  // Physical products belong to shopping categories; places and media are not "products".
  if (isProduct) {
    for (const c of ["Fashion", "Beauty", "Perfume", "Jewelry", "Home"] as Cat[]) {
      if (score.has(c)) add(c, 2);
    }
  }
  // Perfume pages mention "notes" and beauty words; a clear fragrance word should win.
  if (/\beau de (parfum|toilette)\b|\bparfum\b|\bfragrance\b|\bperfume\b/i.test(title)) add("Perfume", 6);

  // A place you go to be looked after: hairdressers, barbers, nail salons, spas (not a product sold "for salons").
  // A hotel's page (even one with a spa, a restaurant or a vineyard): rooms, suites, stays.
  // Clothes named after holidays: "Retreat Suit", "Resort Dress", "Villa Kaftan". (Not "swim" or "sleep": hotels say those too.)
  const garment = /\b(swimsuits?|suits?|bikinis?|dress(es)?|skirts?|trousers|pants|jackets?|coats?|shirts?|blouses?|sweaters?|jumpers?|cardigans?|shorts|kaftans?|sandals?|shoes?|bags?|totes?)\b/i.test(title);
  const hotelish = !isProduct && !garment && /\b(hotel|resort|rooms and suites|guest rooms|our rooms|book a room|suites|book your stay|your stay|stay with us|bungalows|villas|guest ?house|boutique hotel|accommodation|retreat|surf camp|manor house|country house)\b/i.test(`${title} \n ${desc}`);
  // Recipe pages (and pages marked up as a Recipe) go to Recipes, not Pantry or Dining.
  if (recipeish || s.ldTypes.includes("Recipe")) add("Recipes", 14);

  if (hotelish) add("Stays", 10);
  if (!isProduct && !hotelish && /\b(hairdressers?|hairdressing|hair salon|salon|barbers?|barbershop|nail salon|manicures?|pedicures?|blow ?dry|spa|bathhouse|hammam|massage)\b/i.test(`${title} \n ${s.site ?? ""} \n ${desc}`)) add("Wellness", 12);
  // A coffee shop's own page, not a bag of coffee.
  if (!isProduct && /\b(coffee shop|coffee house|café|cafe|espresso bar)\b/i.test(`${title} \n ${desc}`)) add("Restaurants", 8);
  // A museum's page.
  if (!isProduct && /\bmuseum\b/i.test(`${title} \n ${desc}`)) add("Places", 10);

  // A machine for the kitchen is a home thing, even when its name says "espresso" or "coffee".
  // A kitchen machine belongs with food and drink (Pantry › Appliances), and shows in Home too (see categorize).
  if (/\b(espresso machine|coffee machine|coffee maker|blender|toaster|kettle|grinder|air fryer|stand mixer|juicer|frother)\b/i.test(title)) add("Pantry", 12);

  // A workout video on YouTube, TikTok or Instagram.
  if (/(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)$/.test(host) && /\b(workout|work out|exercise|hiit|pilates|yoga flow|full[- ]body|abs|glutes|cardio|stretch(ing)?|mobility|strength training|reps|sets)\b/i.test(`${title} \n ${desc}`)) {
    add("Wellness", 14);
    forcedKind = "Workout";
  }

  // A studio or gym's page: "Classes", "Pilates & sculpt classes", "Book a class". Not a product (a yoga mat is Equipment).
  const fitness = /\b(workouts?|fitness|pilates|yoga|barre|spin|cycling|sculpt|lagree|reformer|boxing|hiit|bootcamp|strength|gym)\b/i;
  const classes = /\b(class(es)?|studios?|gym|memberships?|timetable|schedule|book a class|intro offer|first class free)\b/i;
  if (!isProduct && ((fitness.test(`${title} \n ${desc}`) && classes.test(`${title} \n ${desc} \n ${s.site ?? ""}`)) || /^\s*(classes|our classes|class schedule|timetable|book a class)\s*$/i.test(title))) {
    add("Wellness", 12);
    forcedKind = "Class";
  }

  // Someone's TikTok or Instagram profile: "Natalia (@nataliaspotts) on TikTok", "Ann (@ann) • Instagram photos and videos".
  if (/\(@[\w.]+\)\s*(on|•|·|\|)\s*(tiktok|instagram)/i.test(title)) add("People", 20);

  // An artist's own site (or their page on a gallery): "Jane Doe — Painter", "Ceramicist based in Lisbon".
  const role = artistRole(`${title} \n ${desc} \n ${s.keywords ?? ""}`);
  const notAProduct = !isProduct;
  const shallow = s.path.split("/").filter(Boolean).length <= 2;
  // Not on a shop or catalogue that already says what it is (a book's page naming its illustrator isn't an artist's site).
  const known = [...score.values()].some((v) => v >= 12);
  const isPerson = s.ldTypes.includes("Person");
  if (role && notAProduct && (isPerson || (!known && (shallow || score.has("Art"))))) {
    add("Art", 20);
    forcedKind = role;
  }

  let category: Cat = "Other";
  let best = 2; // need a little evidence before we commit
  for (const [c, n] of score) {
    if (n > best) {
      best = n;
      category = c;
    }
  }

  const kind =
    forcedKind && (OG_TYPES.some(([, c, k]) => k === forcedKind && c === category) || (category === "Art" && forcedKind === role) || (category === "Wellness" && (forcedKind === "Workout" || forcedKind === "Class")))
      ? forcedKind
      : findKind(category, title, crumbs, body);

  // A shop's own home page (not a product) is the brand itself: file it under Brands.
  const home = s.path.replace(/^\/(?:[a-z]{2}(?:[-_][a-z]{2})?|shop|home)\/?$/i, "/").replace(/\/+$/, "") === "";
  const travel = (score.get("Stays") ?? 0) + (score.get("Restaurants") ?? 0);
  if (home && !isProduct && travel < 3 && ["Fashion", "Beauty", "Perfume", "Jewelry", "Kids"].includes(category)) {
    return { category: "Brands", kind: `${category} brand`, brand: null, location: null };
  }

  return {
    category,
    // An artist is a person too.
    alsoIn: category === "Art" && role && kind === role ? ["People"] : undefined,
    kind,
    brand: findBrand(category, s),
    location: ["Stays", "Restaurants", "Places"].includes(category) ? findLocation(s) : null,
  };
}

function findKind(category: Cat, title: string, crumbs: string, body: string): string | null {
  const kinds = KINDS[category];
  if (!kinds) return null;
  for (const text of [title, crumbs, body]) {
    if (!text) continue;
    for (const [label, words] of kinds) {
      if (words.some((w) => has(text, w))) return label;
    }
  }
  return DEFAULT_KIND[category] ?? null;
}

const DEFAULT_KIND: Partial<Record<Cat, string>> = {
  Stays: "Hotel",
  Restaurants: "Restaurant",
  Books: "Book",
  Perfume: "Perfume",
  Music: "Music",
  Podcasts: "Podcast",
};

function findBrand(category: Cat, s: PageSignals): string | null {
  if (s.person && !/^https?:/.test(s.person)) return s.person;
  // "Song · Artist" or "Title by Author"
  const by = s.title.match(/\bby\s+([^|·–—(]+?)(?:\s+on\s+[A-Z][\w ]+)?\s*(?:[|·–—(]|$)/);
  if (by && ["Books", "Film & TV"].includes(category)) return by[1].trim();
  if (/spotify|music\.apple|soundcloud|bandcamp/.test(s.host) && s.description) {
    const spotify = s.description.match(/·\s*([^·]+?)\s*·/);
    if (spotify) return spotify[1].trim();
  }
  if (["Fashion", "Beauty", "Perfume", "Jewelry", "Home", "Pantry", "Recipes", "Kids", "Wine", "Wellness", "Gifts"].includes(category)) return cleanSite(s.site);
  return null;
}

function findLocation(s: PageSignals): string | null {
  if (s.ldLocation) return s.ldLocation;
  const text = [s.title, s.description, safeDecode(s.path).replace(/[-_/]/g, " ")].filter(Boolean).join(" \n ");
  for (const city of CITIES) {
    if (has(text, city)) return city;
  }
  return null;
}

/** The kind of artist a page says someone is, if it says so ("painter", "ceramicist"…). */
const ROLES: [string, RegExp][] = [
  ["Painter", /\b(painter|paintings by)\b/i],
  ["Ceramicist", /\b(ceramicist|ceramic artist|potter)\b/i],
  ["Sculptor", /\bsculptor\b/i],
  ["Photographer", /\b(photographer|photo artist)\b/i],
  ["Illustrator", /\billustrator\b/i],
  ["Printmaker", /\bprintmaker\b/i],
  ["Textile artist", /\b(textile artist|weaver)\b/i],
  ["Muralist", /\bmuralist\b/i],
  ["Filmmaker", /\b(filmmaker|film maker|director of photography)\b/i],
  ["Designer", /\b(furniture designer|product designer|object designer)\b/i],
  ["Artist", /\b(visual artist|contemporary artist|multidisciplinary artist|artist based in|is an artist|an artist working)\b/i],
];

export function artistRole(text: string): string | null {
  for (const [role, re] of ROLES) if (re.test(text)) return role;
  return null;
}

/** "Mou | Official website" → "Mou"; "TOTEME Official Online Store" → "TOTEME". */
export function cleanSite(site: string | null): string | null {
  if (!site) return null;
  const out = site
    .replace(/\s*[|–—-]\s*(the\s+)?official\s+(web)?site.*$/i, "")
    .replace(/\s*[|–—-]?\s*official\s+(online\s+)?(store|shop|boutique|site|website)\b.*$/i, "")
    .replace(/\s*[|–—-]\s*(shop|store)\s+online.*$/i, "")
    .trim()
    // "Carlucci Hairdressing | Women & Mens Hairdresser in Richmond": the name before the tagline.
    .split(/\s+[|–—]\s+/)[0]
    .trim();
  return out || site;
}

/** Where each scored kind of thing lives: clothes, jewelry and styling in Closet, perfume in Beauty, podcasts and music in Audio. */
const HOME: Partial<Record<Cat, { category: Category; kind: (k: string | null) => string | null }>> = {
  Restaurants: { category: "Dining", kind: (k) => k ?? "Restaurant" },
  Stays: { category: "Places", kind: (k) => k ?? "Hotel" },
  Fashion: { category: "Closet", kind: (k) => k },
  Jewelry: { category: "Closet", kind: (k) => k ?? "Jewelry" },
  Perfume: { category: "Beauty", kind: (k) => (k && /perfume|parfum|toilette|extrait|cologne|mist|fragrance/i.test(k) ? k : "Perfume") },
  Styling: { category: "Closet", kind: () => "Styling" },
  Podcasts: { category: "Audio", kind: (k) => (k && /podcast|episode/i.test(k) ? k : "Podcast") },
  Music: { category: "Audio", kind: (k) => k ?? "Music" },
};

const homeOf = (c: Cat): Category => HOME[c]?.category ?? (c as Category);

export function categorize(s: PageSignals): Result {
  const r = score(s);
  const moved = HOME[r.category];
  const alsoIn = r.alsoIn?.map(homeOf);
  const kind = r.category === "Brands" ? ({ "Perfume brand": "Beauty brand", "Jewelry brand": "Fashion brand" } as Record<string, string>)[r.kind ?? ""] ?? r.kind : r.kind;
  // A kitchen appliance Liked sorted itself: in Pantry, and in Home too.
  if (r.category === "Pantry" && /^(Coffee machine|Appliance)$/.test(kind ?? "")) return { ...r, category: "Pantry", alsoIn: [...new Set([...(alsoIn ?? []), "Home" as Category])], kind };
  if (!moved) return { ...r, category: r.category as Category, alsoIn, kind };
  return { ...r, category: moved.category, alsoIn, kind: moved.kind(r.kind) };
}

/** Which of the sorter's own groups make up each list, best guess first. */
const PARTS: Partial<Record<Category, Cat[]>> = {
  Closet: ["Fashion", "Jewelry"],
  Beauty: ["Perfume", "Beauty"],
  Audio: ["Podcasts", "Music"],
  Places: ["Places", "Stays"],
  Dining: ["Restaurants"],
};

/**
 * What something is, from its name alone, once you've said which list it's in:
 * "silver hoops" in Closet → "Earrings" (so it lands in Jewelry), "Le Labo Santal" in Beauty → "Perfume".
 */
export function kindFor(category: Category, name: string): string | null {
  if (category === "Closet" && /\b(outfit|look|styling|ootd)\b/i.test(name)) return "Styling";
  for (const c of PARTS[category] ?? [category]) {
    for (const [label, words] of KINDS[c] ?? []) if (words.some((w) => has(name, w))) return HOME[c]?.kind(label) ?? label;
  }
  return null;
}

/** A best guess at the list for something named like this ("black loafers" → Closet), or null. */
export function guessCategory(name: string): Category | null {
  if (name.trim().length < 3) return null;
  const r = categorize({ host: "photo.invalid", path: "/photo/item", title: name, description: null, site: null, ogType: null, ldTypes: [], breadcrumbs: [], keywords: null, ldLocation: null, person: null });
  return r.category === "Other" ? null : r.category;
}
