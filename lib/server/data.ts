import "server-only";
import { randomUUID } from "node:crypto";
import { CATEGORIES, type Category, type Like, type LinkPreview } from "../types";
import { one, query } from "./db";
import type { User } from "./auth";

export type Relation = "self" | "following" | "requested" | "none";

export interface Person extends User {
  relation: Relation;
  followsYou: boolean;
}

const LIKE_COLUMNS = "id, url, title, image, images, description, site, category, kind, brand, location, price, created_at";

function toLike(r: Record<string, unknown>): Like {
  return {
    id: r.id as string,
    url: r.url as string,
    title: r.title as string,
    image: (r.image as string) ?? null,
    images: parseImages(r.images, r.image),
    description: (r.description as string) ?? null,
    site: (r.site as string) ?? null,
    category: (CATEGORIES as readonly string[]).includes(r.category as string) ? (r.category as Category) : "Other",
    kind: (r.kind as string) ?? null,
    brand: (r.brand as string) ?? null,
    location: (r.location as string) ?? null,
    price: (r.price as string) ?? null,
    addedAt: new Date(r.created_at as string).getTime(),
  };
}

function parseImages(raw: unknown, image: unknown): string[] {
  try {
    const list = JSON.parse(String(raw ?? "[]"));
    if (Array.isArray(list) && list.length) return list.filter((x) => typeof x === "string");
  } catch {
    /* fall through */
  }
  return typeof image === "string" && image ? [image] : [];
}

export async function likesFor(userId: string): Promise<Like[]> {
  const rows = await query(`select ${LIKE_COLUMNS} from likes where user_id = $1 order by created_at desc`, [userId]);
  return rows.map(toLike);
}

export async function addLike(userId: string, p: LinkPreview): Promise<Like> {
  const row = await one(
    `insert into likes (id, user_id, url, title, image, images, description, site, category, kind, brand, location, price)
     values ($1, $2, $3, $4, $5, $13, $6, $7, $8, $9, $10, $11, $12)
     on conflict (user_id, url) do update set created_at = now()
     returning ${LIKE_COLUMNS}`,
    [randomUUID(), userId, p.url, p.title, p.image, p.description, p.site, p.category, p.kind, p.brand, p.location, p.price, JSON.stringify(p.images ?? [])],
  );
  return toLike(row!);
}

const EDITABLE = ["title", "image", "category", "kind", "brand", "location", "price"] as const;

export async function updateLike(userId: string, id: string, patch: Partial<Like>): Promise<Like | null> {
  const sets: string[] = [];
  const params: unknown[] = [id, userId];
  for (const key of EDITABLE) {
    if (!(key in patch)) continue;
    let value = patch[key];
    if (key === "category" && !(CATEGORIES as readonly string[]).includes(value as string)) continue;
    if (key === "title" && !value) continue;
    if (typeof value === "string") value = value.slice(0, 2000);
    params.push(value ?? null);
    sets.push(`${key} = $${params.length}`);
  }
  // A hand-picked photo replaces the collage.
  if ("image" in patch) {
    params.push(JSON.stringify(patch.image ? [patch.image] : []));
    sets.push(`images = $${params.length}`);
  }
  if (sets.length === 0) return null;
  const row = await one(`update likes set ${sets.join(", ")} where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`, params);
  return row ? toLike(row) : null;
}

export async function deleteLike(userId: string, id: string) {
  await query("delete from likes where id = $1 and user_id = $2", [id, userId]);
}

export function userByUsername(username: string) {
  return one<User>("select id, username, name from users where username = $1", [username.toLowerCase()]);
}

export async function relation(viewerId: string | null, targetId: string): Promise<Relation> {
  if (!viewerId) return "none";
  if (viewerId === targetId) return "self";
  const row = await one<{ status: string }>("select status from follows where follower_id = $1 and following_id = $2", [viewerId, targetId]);
  return row?.status === "accepted" ? "following" : row ? "requested" : "none";
}

/** You see someone's likes only if it's you, or they accepted your follow request. */
export async function canView(viewerId: string | null, targetId: string) {
  const r = await relation(viewerId, targetId);
  return r === "self" || r === "following";
}

export async function counts(userId: string) {
  const row = await one<{ likes: number; followers: number; following: number }>(
    `select
       (select count(*)::int from likes where user_id = $1) as likes,
       (select count(*)::int from follows where following_id = $1 and status = 'accepted') as followers,
       (select count(*)::int from follows where follower_id = $1 and status = 'accepted') as following`,
    [userId],
  );
  return row ?? { likes: 0, followers: 0, following: 0 };
}

export async function pendingRequestCount(userId: string) {
  const row = await one<{ n: number }>("select count(*)::int as n from follows where following_id = $1 and status = 'pending'", [userId]);
  return row?.n ?? 0;
}

export async function requestFollow(viewerId: string, targetId: string) {
  if (viewerId === targetId) return;
  await query("insert into follows (follower_id, following_id, status) values ($1, $2, 'pending') on conflict do nothing", [viewerId, targetId]);
}

/** Unfollow, or cancel a request you sent. */
export async function unfollow(viewerId: string, targetId: string) {
  await query("delete from follows where follower_id = $1 and following_id = $2", [viewerId, targetId]);
}

export async function acceptRequest(viewerId: string, followerId: string) {
  await query("update follows set status = 'accepted' where follower_id = $1 and following_id = $2", [followerId, viewerId]);
}

/** Decline a request, or remove someone who already follows you. */
export async function removeFollower(viewerId: string, followerId: string) {
  await query("delete from follows where follower_id = $1 and following_id = $2", [followerId, viewerId]);
}

const PERSON = (viewer: string) => `
  u.id, u.username, u.name,
  case when u.id = '${viewer}' then 'self'
       when mine.status = 'accepted' then 'following'
       when mine.status = 'pending' then 'requested'
       else 'none' end as relation,
  coalesce(theirs.status = 'accepted', false) as "followsYou"
  from users u
  left join follows mine on mine.follower_id = '${viewer}' and mine.following_id = u.id
  left join follows theirs on theirs.follower_id = u.id and theirs.following_id = '${viewer}'`;

function safeId(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("bad id");
  return id;
}

export async function searchPeople(viewerId: string, q: string): Promise<Person[]> {
  const term = q.trim().toLowerCase().replace(/^@/, "").replace(/[%_\\]/g, "");
  if (!term) return [];
  return query<Person>(
    `select ${PERSON(safeId(viewerId))} where (u.username like $1 or lower(u.name) like $1) and u.id <> $2 order by u.username limit 20`,
    [`%${term}%`, viewerId],
  );
}

export async function people(viewerId: string) {
  const v = safeId(viewerId);
  const [requests, following, followers] = await Promise.all([
    query<Person>(`select ${PERSON(v)} join follows f on f.follower_id = u.id and f.following_id = $1 and f.status = 'pending' order by f.created_at desc`, [v]),
    query<Person>(`select ${PERSON(v)} where mine.status in ('accepted', 'pending') order by u.username`, []),
    query<Person>(`select ${PERSON(v)} where theirs.status = 'accepted' order by u.username`, []),
  ]);
  return { requests, following, followers };
}
