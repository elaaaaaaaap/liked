# Liked.

Everything you like, in one place. Paste a link — shoes, a hotel, a song, a perfume —
and Liked pulls its photo, name and details, works out what it is, and files it under
the right category.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # categorisation tests
```

## How it works

- `app/page.tsx` — the whole interface: sidebar of categories, paste bar, grid of cards,
  edit dialog. You can also paste a link anywhere on the page.
- `app/api/unfurl/route.ts` — takes a link, returns a preview.
- `lib/unfurl.ts` — fetches the page (refusing private/internal addresses) and reads its
  Open Graph tags, schema.org JSON-LD, title and breadcrumbs. If a site blocks us, it
  still saves the link using words from the URL.
- `lib/categorize.ts` — decides the category (Fashion, Beauty, Perfume, Jewelry, Home,
  Music, Film & TV, Books, Hotels, Restaurants, Places), the kind of thing ("Shoes",
  "Ring", "Hotel", "Song"), the brand/artist/author, and the city for places. Uses
  known websites, structured data and keywords. Add sites or words there to teach it.
- `lib/store.ts` — likes are saved in the browser (localStorage) for now.

## Deploy

It's a standard Next.js app — import the repo into Vercel and it works as is.
