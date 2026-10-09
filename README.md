# Liked.

Everything you like, in one place. Paste a link — shoes, a hotel, a song, a perfume —
and Liked pulls its photo, name and details, works out what it is, and files it under
the right category. People have accounts and can follow each other; your likes are
private and only people whose follow request you accepted can see them.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000 — uses a built-in local database in .data/
npm test        # categorization tests
```

## Deploy (Vercel)

1. Import the repo into Vercel.
2. In the project's **Storage** tab, add a **Neon** Postgres database (free plan) and
   connect it to the project. That sets `DATABASE_URL`; tables are created automatically.
3. Redeploy.

## How it works

- `lib/unfurl.ts` — fetches the page (refusing private/internal addresses) and reads its
  Open Graph tags, schema.org JSON-LD, title and breadcrumbs — the same tags Apple's
  Messages previews use. If a shop blocks servers, it asks Microlink's free API, and if
  that fails too it still saves the link using words from the URL.
- `lib/categorize.ts` — picks the category, the kind of thing ("Shoes", "Ring", "Hotel",
  "Song"), the brand/artist/author and the city, using known websites, structured data
  and keywords. Add sites or words there to teach it.
- `lib/server/` — database (Postgres, or embedded PGlite locally), username/password
  accounts with session cookies, likes and follows.
- `app/api/image` — if a shop blocks its photos from showing elsewhere, cards retry
  through this.
- Pages: `/` your likes, `/[username]` someone's profile (private unless you follow them),
  `/people` search, follow requests, followers, `/welcome` sign in.
