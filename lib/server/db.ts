import "server-only";

type Params = unknown[];
type Runner = (text: string, params: Params) => Promise<Record<string, unknown>[]>;

const SCHEMA = `
create table if not exists users (
  id text primary key,
  username text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists likes (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  url text not null,
  title text not null,
  image text,
  description text,
  site text,
  category text not null,
  kind text,
  brand text,
  location text,
  price text,
  created_at timestamptz not null default now(),
  unique (user_id, url)
);
alter table likes add column if not exists images text;
alter table likes add column if not exists deleted_at timestamptz;
alter table likes add column if not exists done_at timestamptz;
alter table likes add column if not exists also_in text;
alter table likes add column if not exists note text;
alter table likes add column if not exists rank_pos double precision;
alter table likes add column if not exists hidden boolean not null default false;
alter table users add column if not exists category_visibility text;
alter table users add column if not exists bio text;
alter table users add column if not exists instagram text;
alter table users add column if not exists tiktok text;
alter table likes add column if not exists own_photos text;
create table if not exists photos (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  data text not null,
  created_at timestamptz not null default now()
);
alter table users add column if not exists clip_token text;
alter table users add column if not exists avatar text;
alter table users add column if not exists avatar_v double precision;
alter table users add column if not exists email text;
create unique index if not exists users_email on users (lower(email)) where email is not null;
create table if not exists notifications (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  actor_id text not null references users(id) on delete cascade,
  type text not null,
  like_id text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user on notifications (user_id, created_at desc);
create table if not exists comments (
  id text primary key,
  like_id text not null references likes(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_like on comments (like_id, created_at);
create table if not exists family_members (
  owner_id text not null references users(id) on delete cascade,
  member_id text not null references users(id) on delete cascade,
  primary key (owner_id, member_id)
);
create table if not exists login_failures (
  account text not null,
  at timestamptz not null
);
create index if not exists login_failures_account on login_failures (account, at);
create table if not exists password_resets (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists likes_user_created on likes (user_id, created_at desc);
create table if not exists follows (
  follower_id text not null references users(id) on delete cascade,
  following_id text not null references users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id)
);
create index if not exists follows_following on follows (following_id, status);
alter table users add column if not exists welcome_pending boolean not null default false;
-- Who can see one thing, overriding its list ("private" / "family" / "public"; null = same as the list).
alter table likes add column if not exists visibility text;
-- Saved from someone's feed or list: who found it first (kept through saves of saves), and their username for showing.
alter table likes add column if not exists saved_from text;
alter table likes add column if not exists saved_from_username text;
-- Instagram posts: already has the full picture (not the square preview crop).
alter table likes add column if not exists ig_full boolean;
-- People whose photo-only posts are shared anyway (Ela's dad only posts photos).
alter table users add column if not exists photos_public boolean not null default false;
-- A photo sent by the iPhone shortcut, waiting for whoever opens its link (signed in) to claim it.
alter table photos add column if not exists claimable boolean not null default false;
-- Which one-time data changes have run (see MIGRATIONS).
create table if not exists migrations (name text primary key, ran_at timestamptz not null default now());
-- Each minute someone had Liked open on screen (for time spent and times of day in Insights).
create table if not exists activity (
  user_id text not null references users(id) on delete cascade,
  minute timestamptz not null,
  primary key (user_id, minute)
);
alter table users add column if not exists timezone text;
-- Each time someone adds something, and how: share (phone Share button), button (computer bookmark),
-- paste (a link in the add bar), search (books, films, places), photo (camera button), heart (someone else's), import.
create table if not exists add_events (
  user_id text not null references users(id) on delete cascade,
  via text not null,
  created_at timestamptz not null default now()
);
create index if not exists add_events_at on add_events (created_at);
-- One row per person per day they opened Liked (for the founder's Insights).
create table if not exists visits (
  user_id text not null references users(id) on delete cascade,
  day date not null default current_date,
  primary key (user_id, day)
);
`;


/**
 * One-time data changes, run in order, each exactly once (recorded in the migrations table).
 * Never edit or reorder a step that has shipped: add a new one.
 */
const MIGRATIONS: [string, string][] = [
  ["2026-12-hotels-to-stays", `
    update likes set category = 'Stays' where category = 'Hotels';
    update likes set also_in = replace(also_in, '"Hotels"', '"Stays"') where also_in like '%"Hotels"%';`],
  ["2026-12-26-paul-photos-public", `
    update users set photos_public = true
      where lower(replace(replace(replace(name, ' ', ''), '.', ''), '_', '')) = 'paulp'
         or lower(replace(replace(username, '.', ''), '_', '')) = 'paulp';`],
  ["2026-12-26-beauty-closet-audio", `
    update likes set category = 'Beauty',
      kind = case when kind ~* '(perfume|parfum|toilette|extrait|cologne|fragrance|body mist|scent)' then kind else 'Perfume' end
      where category = 'Perfume';
    update likes set category = 'Closet', kind = 'Styling' where category = 'Styling';
    update likes set category = 'Audio', kind = case when kind ~* '(podcast|episode)' then kind else 'Podcast' end where category = 'Podcasts';
    update likes set also_in = replace(replace(replace(also_in, '"Perfume"', '"Beauty"'), '"Styling"', '"Closet"'), '"Podcasts"', '"Audio"')
      where also_in ~ '"(Perfume|Styling|Podcasts)"';
    update likes set kind = 'Beauty brand' where category = 'Brands' and kind = 'Perfume brand';
    update likes set category = 'Closet' where category = 'Fashion';
    update likes set category = 'Closet', kind = coalesce(nullif(kind, ''), 'Jewelry') where category = 'Jewelry';
    update likes set kind = 'Fashion brand' where category = 'Brands' and kind = 'Jewelry brand';
    update likes set also_in = replace(replace(replace(also_in, '"Fashion"', '"Closet"'), '"Jewelry"', '"Closet"'), '"Closet","Closet"', '"Closet"')
      where also_in ~ '"(Fashion|Jewelry)"';
    update users set category_visibility = replace(category_visibility::text, '"Fashion"', '"Closet"') where category_visibility::text like '%"Fashion"%';`],
  ["2026-12-26-restaurants-to-dining", `
    update likes set category = 'Dining' where category = 'Restaurants';
    update likes set also_in = replace(also_in, '"Restaurants"', '"Dining"') where also_in like '%"Restaurants"%';
    update users set category_visibility = replace(category_visibility::text, '"Restaurants"', '"Dining"') where category_visibility::text like '%"Restaurants"%';`],
  ["2026-12-26-stays-into-places", `
    update likes set category = 'Places',
      kind = case when kind ~* '(hotel|motel|b&b|bed and breakfast|guest ?house|hostel|inn|lodge|resort|villa|cabin|cottage|chalet|airbnb|apartment|flat|loft|home|house|farm ?stay|agriturismo|masseria|riad|ryokan|retreat|camp|glamping|tent|yurt|treehouse|stay)' then kind else 'Hotel' end
      where category = 'Stays';
    update likes set also_in = replace(also_in, '"Stays"', '"Places"') where also_in like '%"Stays"%';`],
  // For a while restaurants, cafés and bars were folded into Places: they belong in Dining.
  ["2026-12-26-dining-again", `
    update likes set category = 'Dining'
      where category = 'Places'
        and (kind ~* '(caf[eé]|coffee|bakery|pastry|patisserie|tea ?room|juice|ice cream|gelato|dessert|cocktail|tavern|izakaya|speakeasy|lounge|nightclub|brewery|restaurant|bistro|trattoria|osteria|pizzeria|diner|eatery|brasserie|sushi|ramen|taqueria|steakhouse)' or kind ~* '(^|[^a-z])(bars?|pubs?)([^a-z]|$)');`],
  // The first places repair matched "Funny Bar" to one in China; it's on Essex St, New York.
  ["2026-12-26-fix-funny-bar", `
    update likes set location = 'New York, United States' where title = 'Funny Bar' and location = 'Chaoyang District, China';`],
  // Kitchen machines: Pantry › Appliances (coffee machines also in Coffee), and in Home too.
  ["2026-12-26-kitchen-appliances", `
    update likes set category = 'Pantry', kind = 'Coffee machine', also_in = '["Home"]'
      where deleted_at is null and category in ('Pantry', 'Home') and title ~* '(espresso|coffee) (machine|maker)';`],
  ["2026-12-26-everyone-follows-founder", `
    insert into follows (follower_id, following_id, status)
      select u.id, e.id, 'accepted' from users u join users e on e.username = 'ela' where u.id <> e.id
      on conflict (follower_id, following_id) do nothing;`],
  // Saved before short Maps links were followed properly: a West Palm Beach restaurant that landed in Oklahoma City.
  ["2026-12-26-blue-door-west-palm-beach", `
    update likes set location = 'West Palm Beach, United States', kind = 'Restaurant', category = 'Dining'
      where url like '%maps.app.goo.gl/HzZFHYX3Qh2YPtTw7%' and title ilike '%blue door%';`],
  // Dec 27 sorting audit: things that fell into Other (or Closet's leftovers) under the old rules. A ranking made in the
  // wrong group means nothing in the new one, so those are cleared to be ranked again.
  ["2026-12-27-sorting-audit", `
    update likes set category = 'Wellness', kind = 'Class', rank_pos = null
      where deleted_at is null and category = 'Other' and url ~* '^https?://(www\\.)?fuzehouse\\.com';
    update likes set kind = 'Pants', rank_pos = null
      where deleted_at is null and category = 'Closet' and coalesce(kind, '') = '' and title ~* 'sweat ?pants?|track ?pants?|joggers|cargo pants?';
    update likes set category = 'Wellness', kind = 'Equipment', rank_pos = null
      where deleted_at is null and category = 'Other' and title ~* 'dumbbell|kettlebell|yoga mat|resistance band|foam roller';
    update likes set category = 'Closet', kind = 'Shoes', rank_pos = null
      where deleted_at is null and category = 'Other' and url ~* '^https?://(www\\.)?mou-online\\.com';
    update likes set category = 'Home', kind = 'Cleaning', rank_pos = null
      where deleted_at is null and category = 'Other' and title ~* 'detergent|laundry';
    update likes set category = 'Home', kind = 'Cushion', rank_pos = null
      where deleted_at is null and category = 'Other' and title ~* 'cushion|pillow ?case';
    update likes set category = 'People', kind = null, rank_pos = null
      where deleted_at is null and category = 'Other' and title ~* '\\(@[a-z0-9_.]+\\) *(on|•|·|\\|) *(tiktok|instagram)';`],
  // "Saved from @ela": things saved before Liked kept track, worked out from the "saved your like" notifications.
  ["2026-12-28-saved-from", `
    update likes mine set saved_from = n.user_id
      from notifications n join likes src on src.id = n.like_id
      where n.type = 'saved' and mine.user_id = n.actor_id and mine.url = src.url and mine.saved_from is null
        and mine.user_id <> n.user_id and mine.created_at >= n.created_at - interval '5 minutes';
    update likes set saved_from_username = u.username from users u where u.id = likes.saved_from and likes.saved_from_username is null;`],
  // The credit goes to whoever found it first, not just whose copy it was saved from (a save of a save, or one
  // pasted in rather than saved with the heart): the earliest person who had the same thing before you, among people
  // you follow. Only for things you got after them.
  ["2026-12-28-saved-from-first-finder", `
    update likes mine set saved_from = (
        select o.user_id from likes o
         where o.url = mine.url and o.user_id <> mine.user_id and o.deleted_at is null and o.created_at < mine.created_at
           and o.saved_from is null
           and (o.user_id = mine.saved_from or o.user_id in (select following_id from follows where follower_id = mine.user_id and status = 'accepted'))
         order by o.created_at asc limit 1)
      where mine.deleted_at is null
        and exists (
          select 1 from likes o
           where o.url = mine.url and o.user_id <> mine.user_id and o.deleted_at is null and o.created_at < mine.created_at
             and o.saved_from is null
             and (o.user_id = mine.saved_from or o.user_id in (select following_id from follows where follower_id = mine.user_id and status = 'accepted')));
    -- Saves of saves: follow the chain back to its start (a few links deep is plenty in a family).
    update likes mine set saved_from = src.saved_from from likes src
      where src.user_id = mine.saved_from and src.url = mine.url and src.saved_from is not null and src.saved_from <> mine.user_id;
    update likes mine set saved_from = src.saved_from from likes src
      where src.user_id = mine.saved_from and src.url = mine.url and src.saved_from is not null and src.saved_from <> mine.user_id;
    update likes mine set saved_from = src.saved_from from likes src
      where src.user_id = mine.saved_from and src.url = mine.url and src.saved_from is not null and src.saved_from <> mine.user_id;
    update likes mine set saved_from = src.saved_from from likes src
      where src.user_id = mine.saved_from and src.url = mine.url and src.saved_from is not null and src.saved_from <> mine.user_id;
    update likes set saved_from_username = u.username from users u where u.id = likes.saved_from;`],
  // Art now has a Classes section: Ela asked for her latest (a class) to go there.
  ["2026-12-29-art-classes-ela-latest", `
    update likes set category = 'Art', kind = 'Class', rank_pos = null
      where id = (
        select l.id from likes l join users u on u.id = l.user_id
         where u.username = 'ela' and l.deleted_at is null and l.created_at > now() - interval '3 days'
           and (l.title || ' ' || l.url || ' ' || coalesce(l.description, '')) ~* '(class|course|workshop|lesson|pottery|ceramic|wheel|life drawing|atelier)'
         order by l.created_at desc limit 1);`],
  // Max ranked his two books "too close to call" before ties were kept: make them a tie (only if he has exactly two).
  ["2027-01-01-max-books-tie", `
    update likes set rank_pos = (
        select max(b.rank_pos) from likes b where b.user_id = likes.user_id and b.category = 'Books' and b.rank_pos is not null and b.deleted_at is null)
      where category = 'Books' and rank_pos is not null and deleted_at is null
        and user_id in (
          select u.id from users u
           where (lower(u.username) like 'max%' or lower(u.name) like 'max%')
             and (select count(*) from likes b where b.user_id = u.id and b.category = 'Books' and b.rank_pos is not null and b.deleted_at is null) = 2);`],
];

/** Runs the data changes that haven't run yet. */
async function migrate(run: Runner) {
  const done = new Set((await run("select name from migrations", [])).map((r) => r.name as string));
  for (const [name, sql] of MIGRATIONS) {
    if (done.has(name)) continue;
    for (const statement of sql.split(/;\s*$/m).map((x) => x.trim()).filter(Boolean)) await run(statement, []);
    await run("insert into migrations (name) values ($1) on conflict do nothing", [name]);
  }
}

const globalForDb = globalThis as unknown as { likedDb?: Promise<Runner> };

async function connect(): Promise<Runner> {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  let run: Runner;
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20 });
    run = async (text, params) => [...(await sql.unsafe(text, params as never[]))];
    await sql.unsafe(SCHEMA);
    await migrate(run);
  } else if (process.env.VERCEL) {
    throw new Error("No database connected. Add a Postgres database (e.g. Neon) to the Vercel project.");
  } else {
    // Local development: an embedded Postgres stored in .data/
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(process.env.PGLITE_DIR ?? ".data/pglite");
    run = async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows;
    await db.exec(SCHEMA);
    await migrate(run);
  }
  return run;
}

function runner(): Promise<Runner> {
  globalForDb.likedDb ??= connect().catch((e) => {
    globalForDb.likedDb = undefined;
    throw e;
  });
  return globalForDb.likedDb;
}

export async function query<T = Record<string, unknown>>(text: string, params: Params = []): Promise<T[]> {
  return (await (await runner())(text, params)) as T[];
}

export async function one<T = Record<string, unknown>>(text: string, params: Params = []): Promise<T | null> {
  return (await query<T>(text, params))[0] ?? null;
}

/** For tests: run any data changes that haven't run yet. */
export async function migrateNow() {
  await migrate(await runner());
}
