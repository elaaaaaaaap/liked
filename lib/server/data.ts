import "server-only";
import { variants } from "@/lib/searchWords";
import { uncropped } from "@/lib/imageUrl";
import type { FeedPost } from "@/lib/feed";
import { DEFAULT_VISIBILITY, isVenue, rankGroup, rankGroupLabel, rankedIn, rankScores, sectionsOf, type Visibility } from "@/lib/types";
import { listVisibility } from "@/lib/types";
export { listVisibility };
import { randomBytes, randomUUID } from "node:crypto";
import { CATEGORIES, type Category, type Like, type LinkPreview } from "../types";
import { one, query } from "./db";
import type { User } from "./auth";

export type Relation = "self" | "following" | "requested" | "none";

export interface Person extends User {
  relation: Relation;
  followsYou: boolean;
  /** You've picked them as family: they see your Family lists. */
  inFamily: boolean;
}

const LIKE_COLUMNS = "id, url, title, image, images, description, site, category, kind, brand, location, price, created_at, deleted_at, done_at, also_in, note, rank_pos, hidden, own_photos, visibility, saved_from_username";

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
    deletedAt: r.deleted_at ? new Date(r.deleted_at as string).getTime() : null,
    doneAt: r.done_at ? new Date(r.done_at as string).getTime() : null,
    alsoIn: parseCategories(r.also_in, r.category),
    note: (r.note as string) || null,
    rankPos: r.rank_pos == null ? null : Number(r.rank_pos),
    hidden: !!r.hidden,
    visibility: r.visibility === "private" || r.visibility === "family" || r.visibility === "public" ? (r.visibility as Visibility) : null,
    photos: parsePhotoIds(r.own_photos),
    savedFrom: (r.saved_from_username as string) || null,
  };
}

function parsePhotoIds(raw: unknown): string[] {
  try {
    const list = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function parseCategories(raw: unknown, primary: unknown): Category[] {
  try {
    const list = JSON.parse(String(raw ?? "[]"));
    if (Array.isArray(list)) return [...new Set(list)].filter((c): c is Category => (CATEGORIES as readonly string[]).includes(c) && c !== primary);
  } catch {
    /* none */
  }
  return [];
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

/** Someone's likes. Others don't see the ones they hid from their profile. */
export async function likesFor(userId: string, { includeHidden = true, categories }: { includeHidden?: boolean; categories?: string[] } = {}): Promise<Like[]> {
  if (categories && !categories.length) return [];
  const rows = await query(
    `select ${LIKE_COLUMNS} from likes where user_id = $1 and deleted_at is null ${includeHidden ? "" : "and not hidden"}
     ${categories ? "and category = any(string_to_array($2::text, '|'))" : ""} order by created_at desc`,
    categories ? [userId, categories.join("|")] : [userId],
  );
  return rows.map(toLike);
}

// Who can see each list. Stored per person as {"Gifts": "private", "Fashion": "public"}; anything unset is "family".

const VIS = new Set(["private", "family", "public"]);

export function parseVisibility(raw: unknown): Record<string, Visibility> {
  try {
    const v = JSON.parse(String(raw ?? "{}"));
    return Object.fromEntries(Object.entries(v ?? {}).filter(([, x]) => VIS.has(x as string))) as Record<string, Visibility>;
  } catch {
    return {};
  }
}

export async function visibilityOf(userId: string): Promise<Record<string, Visibility>> {
  return parseVisibility((await one<{ v: string | null }>("select category_visibility as v from users where id = $1", [userId]))?.v);
}

/**
 * Who can see one of your lists ("Closet"), or one section of it ("Closet › Jewelry").
 * A section set to null goes back to following its list.
 */
export async function setVisibility(userId: string, key: string, visibility: Visibility | null) {
  const [category, section] = key.split(" › ");
  if (!(CATEGORIES as readonly string[]).includes(category)) throw new Error("bad visibility");
  if (section !== undefined && !sectionsOf(category)?.includes(section)) throw new Error("bad visibility");
  if (visibility === null ? section === undefined : !VIS.has(visibility)) throw new Error("bad visibility");
  const now = await visibilityOf(userId);
  if (visibility === null) delete now[key];
  else now[key] = visibility;
  await query("update users set category_visibility = $2 where id = $1", [userId, JSON.stringify(now)]);
  return now;
}


/** A photo you uploaded with no link: it stays yours until you add a link (so Liked doesn't turn into Pinterest). */
export const isPhotoOnly = (url: string) => /\/api\/photo\/[0-9a-f-]{36}/i.test(url);

/** Who can see someone's things: their list settings, their family, and whether their photo-only posts are shared. */
export interface Audience {
  vis: Record<string, Visibility>;
  follower: boolean;
  family: boolean;
  photosPublic: boolean;
}

export async function audienceOf(ownerId: string, viewerId: string | null): Promise<Audience> {
  const rel = viewerId ? await relation(viewerId, ownerId) : "none";
  const [vis, family, owner] = await Promise.all([
    visibilityOf(ownerId),
    isFamily(ownerId, viewerId),
    one<{ photos_public: boolean }>("select photos_public from users where id = $1", [ownerId]),
  ]);
  return { vis, follower: rel === "following", family, photosPublic: !!owner?.photos_public };
}

/** Can this person see this one thing? Its own setting wins over its section's, which wins over its list's. */
export function canSeeItem(l: { category: string; url: string; hidden?: unknown; visibility?: unknown; kind?: unknown; title?: unknown; description?: unknown }, a: Audience): boolean {
  if (!a.follower || l.hidden) return false;
  if (isPhotoOnly(l.url) && !a.photosPublic) return false;
  const own = l.visibility === "private" || l.visibility === "family" || l.visibility === "public" ? (l.visibility as Visibility) : null;
  const v = own ?? listVisibility(l, a.vis);
  return v === "public" || (v === "family" && a.family);
}

/** Someone's likes as a viewer may see them: everything for themselves, otherwise only what they share with you. */
export async function likesVisibleTo(ownerId: string, viewerId: string | null): Promise<Like[]> {
  if (viewerId === ownerId) return likesFor(ownerId);
  const a = await audienceOf(ownerId, viewerId);
  if (!a.follower) return [];
  return (await likesFor(ownerId, { includeHidden: false })).filter((l) => canSeeItem(l, a));
}

export async function isFamily(ownerId: string, memberId: string | null) {
  if (!memberId) return false;
  return !!(await one("select 1 from family_members where owner_id = $1 and member_id = $2", [ownerId, memberId]));
}

/** Add someone who follows you to your family (they see your Family lists), or take them off. */
export async function setFamily(ownerId: string, memberId: string, on: boolean) {
  if (ownerId === memberId) return;
  if (on) await query("insert into family_members (owner_id, member_id) values ($1, $2) on conflict do nothing", [ownerId, memberId]);
  else await query("delete from family_members where owner_id = $1 and member_id = $2", [ownerId, memberId]);
}


/** Removed likes, newest removal first. They stay until deleted forever. */
export async function deletedLikesFor(userId: string): Promise<Like[]> {
  const rows = await query(`select ${LIKE_COLUMNS} from likes where user_id = $1 and deleted_at is not null order by deleted_at desc`, [userId]);
  return rows.map(toLike);
}

/** Everything, removed or not, for the backup download. */
export async function allLikesFor(userId: string): Promise<Like[]> {
  const rows = await query(`select ${LIKE_COLUMNS} from likes where user_id = $1 order by created_at desc`, [userId]);
  return rows.map(toLike);
}

export async function addLike(userId: string, p: LinkPreview): Promise<Like> {
  p = { ...p, image: uncropped(p.image), images: (p.images ?? []).map((x) => uncropped(x) ?? x) };
  const row = await one(
    `insert into likes (id, user_id, url, title, image, images, description, site, category, kind, brand, location, price, also_in)
     values ($1, $2, $3, $4, $5, $13, $6, $7, $8, $9, $10, $11, $12, $14)
     on conflict (user_id, url) do update set
       created_at = now(),
       deleted_at = null,
       -- Saving again fills in what a blocked shop hid the first time; edits to filled-in items stay.
       title = case when likes.image is null then excluded.title else likes.title end,
       brand = case when likes.image is null then coalesce(excluded.brand, likes.brand) else likes.brand end,
       image = coalesce(likes.image, excluded.image),
       images = case when likes.image is null then excluded.images else likes.images end,
       price = coalesce(likes.price, excluded.price),
       description = coalesce(likes.description, excluded.description)
     returning ${LIKE_COLUMNS}`,
    [randomUUID(), userId, p.url, p.title, p.image, p.description, p.site, p.category, p.kind, p.brand, p.location, p.price, JSON.stringify(p.images ?? []), p.alsoIn?.length ? JSON.stringify(p.alsoIn) : null],
  );
  return toLike(row!);
}

const EDITABLE = ["title", "image", "category", "kind", "brand", "location", "price", "note"] as const;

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
  // Extra categories it also shows up in.
  if ("alsoIn" in patch) {
    const list = Array.isArray(patch.alsoIn) ? patch.alsoIn.filter((c) => (CATEGORIES as readonly string[]).includes(c)) : [];
    params.push(JSON.stringify([...new Set(list)]));
    sets.push(`also_in = $${params.length}`);
  }
  // A new or changed link (a photo you uploaded can get one later).
  if (typeof patch.url === "string" && /^https?:\/\/\S+$/i.test(patch.url.trim())) {
    params.push(patch.url.trim().slice(0, 2000));
    sets.push(`url = $${params.length}`);
  }
  if ("hidden" in patch) sets.push(patch.hidden ? "hidden = true" : "hidden = false");
  if ("visibility" in patch) {
    const v = patch.visibility;
    params.push(v === "private" || v === "family" || v === "public" ? v : null);
    sets.push(`visibility = $${params.length}`);
  }
  // Ticked: read, been, own…
  if ("done" in patch) sets.push(patch.done ? "done_at = coalesce(done_at, now())" : "done_at = null, rank_pos = null");
  // Where it sits in its category's ranking (higher is better).
  if ("rankPos" in patch && patch.done !== false) {
    const pos = patch.rankPos;
    params.push(typeof pos === "number" && Number.isFinite(pos) ? pos : null);
    sets.push(`rank_pos = $${params.length}`);
  }
  if (sets.length === 0) return null;
  try {
    const row = await one(`update likes set ${sets.join(", ")} where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`, params);
    return row ? toLike(row) : null;
  } catch (e) {
    if (/unique|duplicate/i.test(String((e as Error)?.message))) throw new DuplicateLink();
    throw e;
  }
}

/** You already have something saved with that link. */
export class DuplicateLink extends Error {}

const cleanIds = (ids: unknown): string[] =>
  Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9-]{1,64}$/.test(x)).slice(0, 2000) : [];

/** Moves likes to Recently deleted. */
export async function deleteLikes(userId: string, ids: unknown) {
  const list = cleanIds(ids);
  if (list.length) await query("update likes set deleted_at = now() where user_id = $1 and id = any(string_to_array($2::text, ',')) and deleted_at is null", [userId, list.join(",")]);
}

export async function restoreLikes(userId: string, ids: unknown) {
  const list = cleanIds(ids);
  if (list.length) await query("update likes set deleted_at = null where user_id = $1 and id = any(string_to_array($2::text, ','))", [userId, list.join(",")]);
}

/** Gone for good: only likes already in Recently deleted. */
export async function purgeLikes(userId: string, ids: unknown) {
  const list = cleanIds(ids);
  if (list.length) await query("delete from likes where user_id = $1 and id = any(string_to_array($2::text, ',')) and deleted_at is not null", [userId, list.join(",")]);
}

export async function deleteLike(userId: string, id: string) {
  await deleteLikes(userId, [id]);
}

/** Whose "Add to Liked" button this is. */
export async function userByClipToken(token: string): Promise<User | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  return one<User>("select id, username, name from users where clip_token = $1", [token]);
}

/** The secret that goes inside someone's "Add to Liked" button. */
export async function clipToken(userId: string): Promise<string> {
  const row = await one<{ clip_token: string | null }>("select clip_token from users where id = $1", [userId]);
  if (row?.clip_token) return row.clip_token;
  const token = randomBytes(18).toString("base64url");
  await query("update users set clip_token = $2 where id = $1 and clip_token is null", [userId, token]);
  return (await one<{ clip_token: string }>("select clip_token from users where id = $1", [userId]))!.clip_token;
}

export function userByUsername(username: string) {
  return one<User & { bio: string | null; instagram: string | null; tiktok: string | null }>(
    "select id, username, name, avatar_v as \"avatarV\", bio, instagram, tiktok from users where username = $1",
    [username.toLowerCase()],
  );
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
       (select count(*)::int from likes where user_id = $1 and deleted_at is null and not hidden) as likes,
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
  const rows = await query("update follows set status = 'accepted' where follower_id = $1 and following_id = $2 and status = 'pending' returning follower_id", [followerId, viewerId]);
  if (rows.length) await notify(followerId, viewerId, "accepted");
}

/** Decline a request, or remove someone who already follows you. */
export async function removeFollower(viewerId: string, followerId: string) {
  await query("delete from follows where follower_id = $1 and following_id = $2", [followerId, viewerId]);
  await setFamily(viewerId, followerId, false);
}

const PERSON = (viewer: string) => `
  u.id, u.username, u.name, u.avatar_v as "avatarV",
  case when u.id = '${viewer}' then 'self'
       when mine.status = 'accepted' then 'following'
       when mine.status = 'pending' then 'requested'
       else 'none' end as relation,
  coalesce(theirs.status = 'accepted', false) as "followsYou",
  exists (select 1 from family_members fm where fm.owner_id = '${viewer}' and fm.member_id = u.id) as "inFamily"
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

/** Who follows someone, or who they follow (accepted only), as seen by the viewer: you first, then people you follow, then the rest. */
export async function followList(personId: string, viewerId: string, which: "followers" | "following"): Promise<Person[]> {
  const v = safeId(viewerId);
  const join = which === "followers" ? "f.follower_id = u.id and f.following_id = $1" : "f.following_id = u.id and f.follower_id = $1";
  return query<Person>(
    `select ${PERSON(v)} join follows f on ${join} and f.status = 'accepted'
     order by (u.id = '${v}') desc, coalesce(mine.status = 'accepted', false) desc, lower(u.name)`,
    [personId],
  );
}

const AVATAR = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** Saves a profile photo (already resized in the browser), or removes it with null. */
export async function setAvatar(userId: string, dataUrl: string | null) {
  if (dataUrl !== null && (!AVATAR.test(dataUrl) || dataUrl.length > 400_000)) throw new Error("bad avatar");
  const row = await one<{ v: number | null }>(
    "update users set avatar = $2, avatar_v = case when $2::text is null then null else extract(epoch from clock_timestamp()) * 1000 end where id = $1 returning avatar_v as v",
    [userId, dataUrl],
  );
  return row?.v ?? null;
}

export async function avatarOf(username: string) {
  return (await one<{ avatar: string | null }>("select avatar from users where username = $1", [username.toLowerCase()]))?.avatar ?? null;
}

const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** Adds one of your own photos to a like (resized in the browser first). */
export async function addPhoto(userId: string, likeId: string, dataUrl: string): Promise<Like | null> {
  if (!PHOTO.test(dataUrl) || dataUrl.length > 1_500_000) throw new Error("bad photo");
  const like = await one<{ own_photos: string | null }>("select own_photos from likes where id = $1 and user_id = $2", [likeId, userId]);
  if (!like) return null;
  const ids = parsePhotoIds(like.own_photos);
  if (ids.length >= 10) throw new Error("too many photos");
  const id = randomUUID();
  await query("insert into photos (id, user_id, data) values ($1, $2, $3)", [id, userId, dataUrl]);
  const row = await one(`update likes set own_photos = $3 where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`, [likeId, userId, JSON.stringify([...ids, id])]);
  return row ? toLike(row) : null;
}

/** Removes or reorders your photos on a like: pass the ids to keep, in order. */
export async function setPhotos(userId: string, likeId: string, keep: unknown, { adopt = false } = {}): Promise<Like | null> {
  const like = await one<{ own_photos: string | null }>("select own_photos from likes where id = $1 and user_id = $2", [likeId, userId]);
  if (!like) return null;
  // adopt: attach photos already saved with savePhoto (the shortcut's upload).
  const current = adopt && Array.isArray(keep) ? [...parsePhotoIds(like.own_photos), ...keep.filter((x): x is string => typeof x === "string")] : parsePhotoIds(like.own_photos);
  const next = Array.isArray(keep) ? keep.filter((x): x is string => typeof x === "string" && current.includes(x)) : [];
  const gone = current.filter((x) => !next.includes(x));
  if (gone.length) await query("delete from photos where user_id = $1 and id = any(string_to_array($2::text, ','))", [userId, gone.join(",")]);
  const row = await one(`update likes set own_photos = $3 where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`, [likeId, userId, JSON.stringify(next)]);
  return row ? toLike(row) : null;
}

export async function photoData(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (await one<{ data: string }>("select data from photos where id = $1", [id]))?.data ?? null;
}

/** Keeps a copy of a picture (for sites whose picture links expire). Returns its id. */
export async function savePhoto(userId: string, dataUrl: string): Promise<string> {
  if (!PHOTO.test(dataUrl) || dataUrl.length > 1_500_000) throw new Error("bad photo");
  const id = randomUUID();
  await query("insert into photos (id, user_id, data) values ($1, $2, $3)", [id, userId, dataUrl]);
  return id;
}

/** People whose likes you can see: you, and everyone who accepted your follow. */
const VISIBLE_TO = `(l.user_id = $1 or l.user_id in (select following_id from follows where follower_id = $1 and status = 'accepted'))`;

/**
 * The feed: what you and the people you follow added or ticked, newest first.
 * Lots added at once (a Goodreads import) becomes one post you can swipe through.
 */
export async function feedFor(viewerId: string, before?: number): Promise<{ posts: FeedPost[]; next: number | null }> {
  const rows = await query<Record<string, unknown>>(
    `select ${LIKE_COLUMNS.split(", ").map((c) => `l.${c}`).join(", ")}, l.user_id, u.username, u.name as user_name, u.avatar_v,
       extract(epoch from greatest(l.created_at, coalesce(l.done_at, l.created_at))) * 1000 as at,
       (l.done_at is not null and l.done_at > l.created_at + interval '2 minutes') as ticked_later
     from likes l join users u on u.id = l.user_id
     where l.deleted_at is null and not l.hidden and ${VISIBLE_TO}
       and greatest(l.created_at, coalesce(l.done_at, l.created_at)) < to_timestamp($2 / 1000.0)
     order by at desc
     limit 300`,
    [viewerId, before ?? Date.now() + 60_000],
  );
  if (!rows.length) return { posts: [], next: null };

  // Scores, from each person's own rankings (counted the same way as on their page).
  const owners = [...new Set(rows.map((r) => r.user_id as string))];
  const ranks = await ranksFor(owners, viewerId);

  // Nobody else sees what's in someone's private lists.
  const audience = new Map<string, Audience>();
  for (const owner of owners) if (owner !== viewerId) audience.set(owner, await audienceOf(owner, viewerId));
  // Your own posts show only if someone else could see them too: things only you can see stay off the feed.
  if (owners.includes(viewerId)) {
    const me = await one<{ photos_public: boolean }>("select photos_public from users where id = $1", [viewerId]);
    audience.set(viewerId, { vis: await visibilityOf(viewerId), follower: true, family: true, photosPublic: !!me?.photos_public });
  }
  // 1. Everything one person added (or ticked) within an hour of their latest goes in one bucket.
  type Item = { like: Like & { score: number | null }; at: number };
  type Bucket = { user: FeedPost["user"]; userId: string; action: FeedPost["action"]; newest: number; items: Item[] };
  const buckets: Bucket[] = [];
  const open = new Map<string, Bucket>();
  for (const r of rows) {
    if (!canSeeItem(r as { category: string; url: string; visibility?: unknown }, audience.get(r.user_id as string)!)) continue;
    const like = { ...toLike(r), score: ranks.get(r.id as string)?.score ?? null };
    const at = Number(r.at);
    const action = r.ticked_later ? "ticked" : "added";
    const k = `${r.user_id}|${action}`;
    let b = open.get(k);
    if (!b || b.newest - at >= 60 * 60_000 || b.items.length >= 120) {
      b = {
        user: { username: r.username as string, name: r.user_name as string, avatarV: r.avatar_v == null ? null : Number(r.avatar_v) },
        userId: r.user_id as string,
        action,
        newest: at,
        items: [],
      };
      open.set(k, b);
      buckets.push(b);
    }
    b.items.push({ like, at });
  }

  // 2. One post per bucket: everything added within the hour, whatever list it's in, to swipe through together.
  const all: FeedPost[] = buckets.map((b) => ({
    key: `${b.userId}-${b.items[0].like.id}-${b.action}`,
    user: b.user,
    action: b.action,
    at: b.items[0].at,
    likes: b.items.map((i) => i.like),
  }));
  all.sort((a, b) => b.at - a.at);

  // 3. A page of 20 posts. The next page starts below the oldest thing shown; posts that
  //    overlap that point come on this page too, so nothing is skipped or shown twice.
  const atOf = new Map<string, number>();
  for (const b of buckets) for (const it of b.items) atOf.set(it.like.id, it.at);
  const oldest = (p: FeedPost) => Math.min(...p.likes.map((l) => atOf.get(l.id) ?? p.at));
  let take = Math.min(20, all.length);
  let cursor = take ? Math.min(...all.slice(0, take).map(oldest)) : 0;
  while (take < all.length && all[take].at >= cursor) {
    cursor = Math.min(cursor, oldest(all[take]));
    take++;
  }
  const posts = all.slice(0, take);
  const last = cursor;
  const counts = await commentCounts(posts.flatMap((p) => p.likes.map((l) => l.id)));
  for (const p of posts) for (const l of p.likes) l.comments = counts[l.id] ?? 0;
  const more = rows.length === 300 || take < all.length;
  return { posts, next: more ? last : null };
}

/** Saves a copy of something from the feed into your own Liked. */
export async function saveFromFeed(viewerId: string, likeId: string): Promise<Like | null> {
  const row = await one<Record<string, unknown>>(
    `select ${LIKE_COLUMNS}, user_id, saved_from from likes where id = $1 and deleted_at is null and not hidden`,
    [likeId],
  );
  if (!row) return null;
  const owner = row.user_id as string;
  // Only from lists you're allowed to see.
  if (owner !== viewerId && !canSeeItem(row as { category: string; url: string; visibility?: unknown }, await audienceOf(owner, viewerId))) return null;
  const l = toLike(row);
  if (owner !== viewerId) await notify(owner, viewerId, "saved", likeId);
  // Already yours (you found it yourself)? Then nobody else gets the credit.
  const hadIt = await one("select 1 from likes where user_id = $1 and url = $2 and deleted_at is null", [viewerId, l.url]);
  const added = await addLike(viewerId, {
    url: l.url,
    title: l.title,
    image: l.image,
    images: l.images ?? [],
    description: l.description ?? null,
    site: l.site,
    category: l.category,
    kind: l.kind,
    brand: l.brand,
    location: l.location,
    price: l.price,
  });
  // "From @ela": the credit goes to whoever found it first, through saves of saves (never to yourself). Their copy may
  // not say (they pasted the link in): then it's the earliest person they follow who had it before them.
  const before = await one<{ user_id: string }>(
    `select o.user_id from likes o
      where o.url = $1 and o.user_id <> $2 and o.user_id <> $3 and o.deleted_at is null and o.saved_from is null
        and o.created_at < (select created_at from likes where id = $4)
        and o.user_id in (select following_id from follows where follower_id = $2 and status = 'accepted')
      order by o.created_at asc limit 1`,
    [l.url, owner, viewerId, likeId],
  );
  const finder = (row.saved_from as string | null) ?? before?.user_id ?? owner;
  const credited =
    !hadIt && finder !== viewerId
      ? await one(
          `update likes set saved_from = $3, saved_from_username = (select username from users where id = $3)
            where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`,
          [added.id, viewerId, finder],
        )
      : null;
  const saved = credited ? toLike(credited) : added;
  // Their own photos come too: copied into your account, so they stay if they delete theirs.
  const theirs = parsePhotoIds(row.own_photos as string | null);
  if (!saved || !theirs.length || (saved.photos?.length ?? 0) > 0) return saved;
  const copies: string[] = [];
  for (const id of theirs.slice(0, 10)) {
    const data = await photoData(id);
    if (!data) continue;
    const copy = randomUUID();
    await query("insert into photos (id, user_id, data) values ($1, $2, $3)", [copy, viewerId, data]);
    copies.push(copy);
  }
  if (!copies.length) return saved;
  const row2 = await one(`update likes set own_photos = $3 where id = $1 and user_id = $2 returning ${LIKE_COLUMNS}`, [saved.id, viewerId, JSON.stringify(copies)]);
  return row2 ? toLike(row2) : saved;
}

export async function hasEmail(userId: string) {
  return !!(await one<{ email: string | null }>("select email from users where id = $1", [userId]))?.email;
}

// Notifications: someone joined from your invite, accepted your request, or saved one of your likes.

export type NotificationType = "joined" | "accepted" | "saved" | "commented" | "mentioned";

export async function notify(userId: string, actorId: string, type: NotificationType, likeId: string | null = null) {
  if (userId === actorId) return;
  // Saving the same thing twice doesn't notify twice; several comments in a row make one unread notification.
  if (type === "saved" && (await one("select 1 from notifications where user_id = $1 and actor_id = $2 and like_id = $3 and type = 'saved'", [userId, actorId, likeId]))) return;
  if ((type === "commented" || type === "mentioned") && (await one("select 1 from notifications where user_id = $1 and actor_id = $2 and like_id = $3 and type = $4 and read_at is null", [userId, actorId, likeId, type]))) return;
  await query("insert into notifications (id, user_id, actor_id, type, like_id) values ($1, $2, $3, $4, $5)", [randomUUID(), userId, actorId, type, likeId]);
}

export interface Notification {
  id: string;
  type: NotificationType;
  at: number;
  read: boolean;
  actor: { username: string; name: string; avatarV: number | null; relation: Relation };
  like: { id: string; title: string; image: string | null; url: string; owner: string } | null;
}

export async function notificationsFor(userId: string): Promise<Notification[]> {
  const v = safeId(userId);
  const rows = await query<Record<string, unknown>>(
    `select n.id, n.type, extract(epoch from n.created_at) * 1000 as at, n.read_at is not null as read,
            a.username, a.name, a.avatar_v,
            case when mine.status = 'accepted' then 'following' when mine.status = 'pending' then 'requested' else 'none' end as relation,
            l.id as like_id, l.title as like_title, l.image as like_image, l.url as like_url, o.username as like_owner
     from notifications n
     join users a on a.id = n.actor_id
     left join follows mine on mine.follower_id = $1 and mine.following_id = a.id
     left join likes l on l.id = n.like_id and l.deleted_at is null
     left join users o on o.id = l.user_id
     where n.user_id = $1
     order by n.created_at desc
     limit 60`,
    [v],
  );
  return rows.map((r) => ({
    id: r.id as string,
    type: r.type as NotificationType,
    at: Number(r.at),
    read: !!r.read,
    actor: { username: r.username as string, name: r.name as string, avatarV: r.avatar_v == null ? null : Number(r.avatar_v), relation: r.relation as Relation },
    like: r.like_id ? { id: r.like_id as string, title: r.like_title as string, image: (r.like_image as string) ?? null, url: r.like_url as string, owner: r.like_owner as string } : null,
  }));
}

export async function unreadNotifications(userId: string) {
  return (await one<{ n: number }>("select count(*)::int as n from notifications where user_id = $1 and read_at is null", [userId]))?.n ?? 0;
}

export async function markNotificationsRead(userId: string) {
  await query("update notifications set read_at = now() where user_id = $1 and read_at is null", [userId]);
}

/** The links you've already saved, so other people's cards can show a filled heart. */
export async function savedUrls(userId: string): Promise<string[]> {
  return (await query<{ url: string }>("select url from likes where user_id = $1 and deleted_at is null", [userId])).map((r) => r.url);
}

export async function likeById(userId: string, id: string): Promise<Like | null> {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) return null;
  const row = await one(`select ${LIKE_COLUMNS} from likes where id = $1 and user_id = $2 and deleted_at is null`, [id, userId]);
  return row ? toLike(row) : null;
}

// Comments on likes. You can comment on anything you're allowed to see; the owner gets a notification.

export interface Comment {
  id: string;
  body: string;
  at: number;
  author: { username: string; name: string; avatarV: number | null };
  /** You wrote it, or it's on your like: you can delete it. */
  canDelete: boolean;
}

async function canSeeLike(viewerId: string, likeId: string): Promise<{ owner: string } | null> {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(likeId)) return null;
  const row = await one<{ user_id: string; category: string; hidden: boolean; url: string; visibility: string | null; kind: string | null; title: string; description: string | null }>(
    "select user_id, category, hidden, url, visibility, kind, title, description from likes where id = $1 and deleted_at is null",
    [likeId],
  );
  if (!row) return null;
  if (row.user_id === viewerId) return { owner: row.user_id };
  if (!canSeeItem(row, await audienceOf(row.user_id, viewerId))) return null;
  return { owner: row.user_id };
}

export async function commentsFor(viewerId: string, likeId: string): Promise<Comment[] | null> {
  const like = await canSeeLike(viewerId, likeId);
  if (!like) return null;
  const rows = await query<Record<string, unknown>>(
    `select c.id, c.body, extract(epoch from c.created_at) * 1000 as at, c.user_id, u.username, u.name, u.avatar_v
     from comments c join users u on u.id = c.user_id where c.like_id = $1 order by c.created_at asc limit 200`,
    [likeId],
  );
  return rows.map((r) => ({
    id: r.id as string,
    body: r.body as string,
    at: Number(r.at),
    author: { username: r.username as string, name: r.name as string, avatarV: r.avatar_v == null ? null : Number(r.avatar_v) },
    canDelete: r.user_id === viewerId || like.owner === viewerId,
  }));
}

export async function addComment(viewerId: string, likeId: string, raw: string): Promise<boolean> {
  const body = raw.trim().slice(0, 1000);
  if (!body) return false;
  const like = await canSeeLike(viewerId, likeId);
  if (!like) return false;
  await query("insert into comments (id, like_id, user_id, body) values ($1, $2, $3, $4)", [randomUUID(), likeId, viewerId, body]);
  await notify(like.owner, viewerId, "commented", likeId);
  // @tags: each person tagged hears about it, if they can see the thing (a tag never shows anyone a private like).
  // The owner already gets "commented".
  const tagged = [...new Set([...body.matchAll(/(?:^|[^\w@])@([a-z0-9_.]{2,30})/gi)].map((m) => m[1].toLowerCase().replace(/\.+$/, "")))].slice(0, 10);
  for (const username of tagged) {
    const person = await one<{ id: string }>("select id from users where lower(username) = $1", [username]);
    if (!person || person.id === like.owner || person.id === viewerId) continue;
    if (await canSeeLike(person.id, likeId)) await notify(person.id, viewerId, "mentioned", likeId);
  }
  return true;
}

export async function deleteComment(viewerId: string, commentId: string) {
  await query(
    "delete from comments c using likes l where c.id = $1 and l.id = c.like_id and (c.user_id = $2 or l.user_id = $2)",
    [commentId, viewerId],
  );
}

/** How many comments each like has (for the counts on cards and posts). */
export async function commentCounts(likeIds: string[]): Promise<Record<string, number>> {
  const ids = likeIds.filter((x) => /^[A-Za-z0-9-]{1,64}$/.test(x)).slice(0, 2000);
  if (!ids.length) return {};
  const rows = await query<{ like_id: string; n: number }>(
    "select like_id, count(*)::int as n from comments where like_id = any(string_to_array($1::text, ',')) group by like_id",
    [ids.join(",")],
  );
  return Object.fromEntries(rows.map((r) => [r.like_id, r.n]));
}

export interface SearchResult {
  like: Like;
  user: { username: string; name: string; avatarV: number | null };
  /** Their score for it, from their own ranking (shown on the card). */
  rank?: { score: number; place: number; of: number; group: string };
}

/**
 * Search the likes of the people you follow (never your own): by category, by words
 * ("boots", "London"), or both. Every word has to match somewhere: the name, brand, place,
 * type, shop, description or note. Private lists stay private.
 */
export async function searchFollowing(viewerId: string, q: string, category?: string | null): Promise<SearchResult[]> {
  const words = q.toLowerCase().split(/\s+/).map((w) => w.replace(/[%_\\]/g, "")).filter(Boolean).slice(0, 6);
  if (!words.length && !category) return [];
  const params: unknown[] = [viewerId];
  const conds: string[] = [];
  const scores: string[] = [];
  const field = (col: string, n: number) => `lower(coalesce(${col},'')) like any($${n}::text[])`;
  for (const w of words) {
    params.push(variants(w).map((v) => `%${v}%`));
    const n = params.length;
    // Every word has to match somewhere…
    conds.push(
      `(${["l.title", "l.brand", "l.location", "l.kind", "l.site", "l.description", "l.note", "l.category", "l.url"].map((c) => field(c, n)).join(" or ")})`,
    );
    // …and the better the place it matches, the higher it comes.
    scores.push(`(case when ${field("l.title", n)} then 6 when ${field("l.kind", n)} or ${field("l.brand", n)} or ${field("l.location", n)} then 4 when ${field("l.url", n)} then 3 else 1 end)`);
  }
  if (category) {
    params.push(category);
    conds.push(`(l.category = $${params.length} or coalesce(l.also_in,'') like '%"' || $${params.length} || '"%')`);
  }
  const rows = await query<Record<string, unknown>>(
    `select ${LIKE_COLUMNS.split(", ").map((c) => `l.${c}`).join(", ")}, l.user_id, u.username, u.name as user_name, u.avatar_v
     from likes l join users u on u.id = l.user_id
     where l.deleted_at is null and not l.hidden and l.user_id <> $1
       and l.user_id in (select following_id from follows where follower_id = $1 and status = 'accepted')
       and ${conds.join(" and ")}
     order by ${scores.length ? scores.join(" + ") + " desc," : ""} l.created_at desc
     limit 600`,
    params as never[],
  );
  const vis = new Map<string, Audience>();
  const out: SearchResult[] = [];
  for (const r of rows) {
    const owner = r.user_id as string;
    if (!vis.has(owner)) vis.set(owner, await audienceOf(owner, viewerId));
    if (!canSeeItem(r as { category: string; url: string; visibility?: unknown }, vis.get(owner)!)) continue;
    out.push({ like: toLike(r), user: { username: r.username as string, name: r.user_name as string, avatarV: r.avatar_v == null ? null : Number(r.avatar_v) } });
    if (out.length === 200) break;
  }
  // Each person's score for what they've ranked (counted the same way as on their page).
  const shown = new Set(out.map((r) => r.like.id));
  const ranks = await ranksFor([...new Set(rows.filter((r) => shown.has(r.id as string)).map((r) => r.user_id as string))], viewerId);
  for (const r of out) r.rank = ranks.get(r.like.id);
  return out;
}

/**
 * Nicer photos for Places, a few at a time (`after` continues a pass). Towns, culture and nature get a
 * well-rated Commons photo; restaurants, cafés, bars and stays get their own website's photo, or none
 * rather than a wrong one. Never touches your own photos, or a shop's or Google's picture.
 */
export async function nicerPlacePhotos(userId: string, after = ""): Promise<{ updated: number; next: string | null }> {
  const { prettyPhotoOf } = await import("./placePhoto");
  const { websitePhoto, venueWebsitePhoto } = await import("./google");
  const rows = await query<{ id: string; title: string; location: string | null; image: string | null; url: string; kind: string | null }>(
    `select id, title, location, image, url, kind from likes
     where user_id = $1 and category in ('Places', 'Dining') and deleted_at is null and id > $2
       and (own_photos is null or own_photos = '' or own_photos = '[]')
       and (image is null or image like '%wikimedia.org%')
     order by id limit 6`,
    [userId, after],
  );
  let updated = 0;
  for (const r of rows) {
    let src: string | null;
    if (isVenue(r.kind)) {
      // Its own website: the link itself, or (for a Google Maps link) the website OpenStreetMap lists for it.
      src = /^https?:\/\//.test(r.url) && !/google\.|goo\.gl|beliapp|apple\.com\/maps|airbnb\./.test(r.url) ? await websitePhoto(r.url) : await venueWebsitePhoto(r.title, r.location);
      if (!src && !r.image) continue; // nothing to fix
    } else {
      src = await prettyPhotoOf(r.title.split(",")[0].trim(), r.location?.split(",").pop()?.trim() || null);
      if (!src) continue;
    }
    if (src === r.image) continue;
    await query("update likes set image = $2, images = $3 where id = $1 and user_id = $4", [r.id, src, JSON.stringify(src ? [src] : []), userId]);
    updated++;
  }
  return { updated, next: rows.length === 6 ? rows[rows.length - 1].id : null };
}

/** Keeps a photo from the shortcut until someone signed in opens its link. Returns its id (the claim code). */
export async function savePendingPhoto(uploaderId: string, dataUrl: string): Promise<string> {
  const id = await savePhoto(uploaderId, dataUrl);
  await query("update photos set claimable = true where id = $1", [id]);
  return id;
}

/**
 * The person whose phone shared the photo opens its link: it becomes their like, whoever's shortcut sent it
 * (so a shortcut shared around the family puts everyone's photos in their own account). Works once, within a day.
 */
export async function claimPhoto(userId: string, photoId: string, origin: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return null;
  const photo = await one<{ id: string }>(
    "update photos set user_id = $2, claimable = false where id = $1 and claimable and created_at > now() - interval '1 day' returning id",
    [photoId, userId],
  );
  if (!photo) return null;
  const like = await addLike(userId, {
    url: `${origin}/api/photo/${photoId}`,
    title: "New photo",
    image: null,
    images: [],
    description: null,
    site: "Your photo",
    category: "Other",
    kind: null,
    brand: null,
    location: null,
    price: null,
  });
  await setPhotos(userId, like.id, [photoId], { adopt: true });
  return like.id;
}

/** Un-like something you'd saved from someone else: your copy goes to Recently deleted. */
export async function unsaveUrl(userId: string, url: string) {
  if (typeof url !== "string" || !url) return;
  await query("update likes set deleted_at = now() where user_id = $1 and url = $2 and deleted_at is null", [userId, url.slice(0, 2000)]);
}

/**
 * Founder only, once: fix places saved from Google Maps with their address in the name ("Noble Rot · 5 Trebeck St")
 * or no clear type, for everyone. A few at a time; `after` continues.
 */
export async function repairGooglePlaces(after = ""): Promise<{ fixed: string[]; next: string | null }> {
  const { retypePlace } = await import("./google");
  const rows = await query<{ id: string; title: string; kind: string | null; location: string | null }>(
    `select id, title, kind, location from likes
     where category in ('Places', 'Dining') and deleted_at is null and id > $1
       and site in ('Google Maps', 'Google Hotels')
       and (title like '% · %' or kind is null or kind = '' or kind = 'Place' or location is null)
     order by id limit 5`,
    [after],
  );
  const fixed: string[] = [];
  for (const r of rows) {
    const fix = await retypePlace(r.title, r.kind, r.location).catch(() => null);
    if (!fix) continue;
    await query("update likes set title = $2, kind = $3, location = coalesce(location, $4), category = $5 where id = $1", [r.id, fix.title.slice(0, 300), fix.kind, fix.location, fix.category]);
    fixed.push(`${fix.title} → ${fix.kind ?? "?"}${fix.location ? ` (${fix.location})` : ""}`);
  }
  return { fixed, next: rows.length === 5 ? rows[rows.length - 1].id : null };
}

export type AddedVia = "share" | "button" | "paste" | "search" | "photo" | "heart" | "import";

/** Notes how someone added something (for Insights). Never stops the save if it fails. */
export async function recordAdd(userId: string, via: AddedVia) {
  await query("insert into add_events (user_id, via) values ($1, $2)", [userId, via]).catch(() => null);
}

/** Someone has Liked open on screen this minute (sent about once a minute while they look at it). */
export async function recordActive(userId: string, timezone: unknown) {
  await query("insert into activity (user_id, minute) values ($1, date_trunc('minute', now())) on conflict do nothing", [userId]);
  if (typeof timezone === "string" && timezone.length <= 64) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone }); // only real time zones
      await query("update users set timezone = $2 where id = $1 and timezone is distinct from $2", [userId, timezone]);
    } catch {
      /* not a time zone */
    }
  }
}

export type Rank = { score: number; place: number; of: number; group: string };

/**
 * Scores out of 10 for what people have ranked, the same everywhere: on their page, in the feed and in Discover.
 * For someone else's things, only what the viewer is allowed to see counts (like on their page); your own count in full.
 */
export async function ranksFor(owners: string[], viewerId: string): Promise<Map<string, Rank>> {
  const out = new Map<string, Rank>();
  if (!owners.length) return out;
  const ranked = await query<Record<string, unknown>>(
    `select ${LIKE_COLUMNS}, user_id from likes where user_id = any(string_to_array($1::text, ',')) and rank_pos is not null and deleted_at is null`,
    [owners.join(",")],
  );
  for (const owner of owners) {
    let mine = ranked.filter((r) => r.user_id === owner).map(toLike);
    if (owner !== viewerId) {
      const a = await audienceOf(owner, viewerId);
      mine = mine.filter((l) => canSeeItem(l, a));
    }
    for (const group of new Set(mine.map(rankGroup))) {
      const list = rankedIn(mine, group);
      const scores = rankScores(list);
      list.forEach((l, i) => out.set(l.id, { ...scores[i], of: list.length, group: rankGroupLabel(group, l.kind) }));
    }
  }
  return out;
}

/** What a book, film or show is about, for anyone who can see it: kept once found. */
export async function likeSummary(viewerId: string, likeId: string): Promise<{ title: string; by: string | null; summary: string | null } | null> {
  if (!(await canSeeLike(viewerId, likeId))) return null;
  const l = await one<{ category: string; kind: string | null; title: string; brand: string | null; url: string; description: string | null; summary: string | null }>(
    "select category, kind, title, brand, url, description, summary from likes where id = $1",
    [likeId],
  );
  if (!l || (l.category !== "Books" && l.category !== "Film & TV")) return null;
  let summary = l.summary;
  if (!summary) {
    const { summaryOf } = await import("./summary");
    summary = await summaryOf(l);
    // Kept for next time, and for everyone's copy of the same thing.
    if (summary) await query("update likes set summary = $2 where url = $1 and summary is null", [l.url, summary]);
  }
  return { title: l.title, by: l.brand, summary };
}
