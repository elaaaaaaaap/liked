import "server-only";
import { query } from "./db";
import { DEFAULT_VISIBILITY } from "@/lib/types";

export interface Insights {
  totals: { label: string; value: number; week: number | null; note?: string }[];
  active: { today: number; week: number; month: number };
  days: { day: string; likes: number; visitors: number; joined: number; minutes: number }[];
  time: { weekMinutes: number; perPersonDay: number; perVisitDay: number };
  hours: { hour: number; minutes: number }[];
  ways: { name: string; month: number; all: number }[];
  categories: { name: string; count: number }[];
  sources: { name: string; count: number }[];
  people: { name: string; username: string; joined: string; likes: number; likesWeek: number; lastVisit: string | null; followers: number; comments: number; minutesWeek: number; usualTime: string | null; favouriteWay: string | null }[];
  recent: { who: string; title: string; category: string; at: string }[];
}

const n = (x: unknown) => Number(x ?? 0);

/** How a like was added, in words. */
export const WAY: Record<string, string> = {
  share: "Share button on phone",
  button: "Liked button on computer",
  paste: "Pasting a link",
  search: "Searching (books, films, places)",
  photo: "Camera button",
  heart: "Hearting someone’s like",
  import: "Importing",
};

/** 0 → "midnight", 9 → "9am", 13 → "1pm" */
export function hourLabel(h: number): string {
  if (h === 0) return "midnight";
  if (h === 12) return "noon";
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

/** How the app is doing, for its founder: people, activity, what gets saved and how. Private things stay private. */
export async function insights(): Promise<Insights> {
  const [t] = await query<Record<string, unknown>>(`
    select
      (select count(*) from users) as users,
      (select count(*) from users where created_at > now() - interval '7 days') as users_week,
      (select count(*) from likes where deleted_at is null) as likes,
      (select count(*) from likes where deleted_at is null and created_at > now() - interval '7 days') as likes_week,
      (select count(*) from likes where deleted_at is null and done_at is not null) as ticked,
      (select count(*) from likes where deleted_at is null and rank_pos is not null) as ranked,
      (select count(*) from comments) as comments,
      (select count(*) from comments where created_at > now() - interval '7 days') as comments_week,
      (select count(*) from notifications where type = 'saved') as saves,
      (select count(*) from notifications where type = 'saved' and created_at > now() - interval '7 days') as saves_week,
      (select count(*) from follows where status = 'accepted') as follows,
      (select count(*) from likes where deleted_at is null and url like '%/api/photo/%') as photos,
      (select count(distinct user_id) from visits where day = current_date) as active_today,
      (select count(distinct user_id) from visits where day > current_date - 7) as active_week,
      (select count(distinct user_id) from visits where day > current_date - 30) as active_month`);

  const days = await query<{ day: string; likes: unknown; visitors: unknown; joined: unknown }>(`
    select to_char(d, 'YYYY-MM-DD') as day,
      (select count(*) from likes where deleted_at is null and created_at::date = d) as likes,
      (select count(*) from visits where day = d) as visitors,
      (select count(*) from activity where minute::date = d) as minutes,
      (select count(*) from users where created_at::date = d) as joined
    from generate_series(current_date - 29, current_date, interval '1 day') as g(d0), lateral (select g.d0::date as d) x
    order by d`);

  const categories = await query<{ name: string; count: unknown }>(
    "select category as name, count(*) as count from likes where deleted_at is null group by category order by count(*) desc",
  );

  const sources = await query<{ name: string; count: unknown }>(`
    select case
        when url like '%/api/photo/%' then 'Photo upload'
        when site in ('Google Maps', 'Google Hotels') then 'Google Maps'
        when url ~* 'instagram\\.com' then 'Instagram'
        when url ~* 'pinterest\\.|pin\\.it' then 'Pinterest'
        when url ~* 'airbnb\\.' then 'Airbnb'
        when url ~* 'openlibrary\\.org|goodreads\\.com' then 'Books (search or Goodreads)'
        when url ~* 'imdb\\.com' then 'Films & TV (search)'
        when url ~* 'beliapp' then 'Beli'
        else 'Website link' end as name,
      count(*) as count
    from likes where deleted_at is null group by 1 order by 2 desc`);

  const people = await query<Record<string, unknown>>(`
    select u.name, u.username, to_char(u.created_at, 'DD Mon YYYY') as joined,
      (select count(*) from likes l where l.user_id = u.id and l.deleted_at is null) as likes,
      (select count(*) from likes l where l.user_id = u.id and l.deleted_at is null and l.created_at > now() - interval '7 days') as likes_week,
      (select to_char(max(day), 'DD Mon') from visits v where v.user_id = u.id) as last_visit,
      (select count(*) from follows f where f.following_id = u.id and f.status = 'accepted') as followers,
      (select count(*) from comments c where c.user_id = u.id) as comments,
      (select count(*) from activity a where a.user_id = u.id and a.minute > now() - interval '7 days') as minutes_week,
      (select extract(hour from a.minute at time zone coalesce(u.timezone, 'UTC')) from activity a where a.user_id = u.id and a.minute > now() - interval '30 days'
        group by 1 order by count(*) desc limit 1) as usual_hour,
      (select via from add_events e where e.user_id = u.id group by via order by count(*) desc limit 1) as favourite_way
    from users u order by u.created_at`);

  // Time in the app: minutes Liked was on someone's screen.
  const [tm] = await query<Record<string, unknown>>(`
    select
      (select count(*) from activity where minute > now() - interval '7 days') as week_minutes,
      (select count(distinct (user_id, minute::date)) from activity where minute > now() - interval '7 days') as person_days,
      (select count(distinct (user_id, minute::date)) from activity) as all_person_days,
      (select count(*) from activity) as all_minutes`);
  // When: each minute counted at that person's own local hour.
  const hourRows = await query<{ hour: unknown; minutes: unknown }>(`
    select extract(hour from a.minute at time zone coalesce(u.timezone, 'UTC'))::int as hour, count(*) as minutes
    from activity a join users u on u.id = a.user_id
    where a.minute > now() - interval '30 days'
    group by 1`);
  const byHour = new Map(hourRows.map((h) => [n(h.hour), n(h.minutes)]));
  // How things get added.
  const wayRows = await query<{ via: string; month: unknown; all: unknown }>(`
    select via, count(*) filter (where created_at > now() - interval '30 days') as month, count(*) as all
    from add_events group by via order by count(*) desc`);

  // Recent activity: only what the person shares with their followers (never private things or photo-only posts).
  const recentRows = await query<Record<string, unknown>>(`
    select u.name as who, u.category_visibility as vis, u.photos_public, l.title, l.category, l.url, l.visibility, to_char(l.created_at, 'DD Mon, HH24:MI') as at
    from likes l join users u on u.id = l.user_id
    where l.deleted_at is null and not l.hidden and coalesce(l.visibility, '') <> 'private'
    order by l.created_at desc limit 80`);
  const recent = recentRows
    .filter((r) => {
      if (String(r.url).includes("/api/photo/") && !r.photos_public) return false;
      if (r.visibility) return true; // family or public, set on the item
      let vis: Record<string, string> = {};
      try {
        vis = JSON.parse(String(r.vis ?? "{}"));
      } catch {
        /* defaults */
      }
      return (vis[String(r.category)] ?? DEFAULT_VISIBILITY) !== "private";
    })
    .slice(0, 15)
    .map((r) => ({ who: String(r.who), title: String(r.title).slice(0, 80), category: String(r.category), at: String(r.at) }));

  return {
    totals: [
      { label: "People", value: n(t.users), week: n(t.users_week) },
      { label: "Likes saved", value: n(t.likes), week: n(t.likes_week) },
      { label: "Hearts on others’ likes", value: n(t.saves), week: n(t.saves_week) },
      { label: "Comments", value: n(t.comments), week: n(t.comments_week) },
      { label: "Follows", value: n(t.follows), week: null },
      { label: "Ticked (own, been, read…)", value: n(t.ticked), week: null },
      { label: "Ranked", value: n(t.ranked), week: null },
      { label: "Photos uploaded", value: n(t.photos), week: null },
    ],
    active: { today: n(t.active_today), week: n(t.active_week), month: n(t.active_month) },
    days: days.map((d) => ({ day: d.day, likes: n(d.likes), visitors: n(d.visitors), joined: n(d.joined), minutes: n((d as Record<string, unknown>).minutes) })),
    time: {
      weekMinutes: n(tm.week_minutes),
      perPersonDay: n(tm.person_days) ? Math.round(n(tm.week_minutes) / n(tm.person_days)) : 0,
      perVisitDay: n(tm.all_person_days) ? Math.round(n(tm.all_minutes) / n(tm.all_person_days)) : 0,
    },
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, minutes: byHour.get(hour) ?? 0 })),
    ways: wayRows.map((w) => ({ name: WAY[w.via] ?? w.via, month: n(w.month), all: n(w.all) })),
    categories: categories.map((c) => ({ name: c.name, count: n(c.count) })),
    sources: sources.map((s) => ({ name: s.name, count: n(s.count) })),
    people: people.map((p) => ({
      name: String(p.name),
      username: String(p.username),
      joined: String(p.joined),
      likes: n(p.likes),
      likesWeek: n(p.likes_week),
      lastVisit: (p.last_visit as string | null) ?? null,
      followers: n(p.followers),
      comments: n(p.comments),
      minutesWeek: n(p.minutes_week),
      usualTime: p.usual_hour == null ? null : hourLabel(n(p.usual_hour)),
      favouriteWay: p.favourite_way ? WAY[String(p.favourite_way)] ?? String(p.favourite_way) : null,
    })),
    recent,
  };
}
