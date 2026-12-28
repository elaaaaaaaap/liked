import "server-only";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { one, query } from "./db";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "liked_session";
const SESSION_DAYS = 60;

export interface User {
  id: string;
  username: string;
  name: string;
  /** Changes whenever the profile photo does; null when there isn't one. */
  avatarV?: number | null;
}

/** Words that can't be usernames because they are pages. */
const RESERVED = new Set(["api", "feed", "search", "discover", "insights", "notifications", "invite", "join", "share", "reset", "new", "add-button", "manifest.webmanifest", "welcome", "login", "signup", "logout", "people", "settings", "about", "help", "admin", "liked", "everything", "_next", "clip", "add", "button", "deleted", "backup"]);

export function validateUsername(raw: string): string | null {
  const u = raw.trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9._]{3,24}$/.test(u)) return null;
  if (RESERVED.has(u) || /^[._]|[._]$/.test(u)) return null;
  return u;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt:${salt.toString("base64")}:${key.toString("base64")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [hashToken(token), userId, expires]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanEmail(raw: unknown): string | null {
  const e = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return e.length <= 254 && EMAIL.test(e) ? e : null;
}

/** Liked's founder: every new member follows her and gets a welcome from her. */
export const FOUNDER = "ela";

export async function signUp(username: string, name: string, password: string, rawEmail: unknown, invitedBy?: string): Promise<User> {
  const u = validateUsername(username);
  if (!u) throw new AuthError("Usernames are 3–24 letters, numbers, dots or underscores.");
  const email = cleanEmail(rawEmail);
  if (!email) throw new AuthError("Add your email, so you can reset your password if you forget it.");
  if (password.length < 8) throw new AuthError("Use at least 8 characters for your password.");
  if (await one("select 1 from users where username = $1", [u])) throw new AuthError("That username is taken.");
  if (await one("select 1 from users where lower(email) = $1", [email])) throw new AuthError("There’s already an account with that email. Try signing in.");
  const user: User = { id: randomUUID(), username: u, name: name.trim().slice(0, 60) || u };
  await query("insert into users (id, username, name, password_hash, email) values ($1, $2, $3, $4, $5)", [user.id, user.username, user.name, await hashPassword(password), email]);
  // Joined from someone's invite link: you follow them straight away (they invited you, so no request),
  // and they get a notification. Following you back is up to them.
  const inviter = invitedBy ? await one<{ id: string }>("select id from users where username = $1", [invitedBy.toLowerCase()]) : null;
  if (inviter && inviter.id !== user.id) {
    await query(
      "insert into follows (follower_id, following_id, status) values ($1, $2, 'accepted') on conflict (follower_id, following_id) do update set status = 'accepted'",
      [user.id, inviter.id],
    );
    await query("insert into notifications (id, user_id, actor_id, type) values ($1, $2, $3, 'joined')", [randomUUID(), inviter.id, user.id]);
  }
  // Everyone follows the founder too, and she hears about every new member.
  const founder = await one<{ id: string }>("select id from users where username = $1", [FOUNDER]);
  if (founder && founder.id !== user.id) {
    await query(
      "insert into follows (follower_id, following_id, status) values ($1, $2, 'accepted') on conflict (follower_id, following_id) do update set status = 'accepted'",
      [user.id, founder.id],
    );
    if (founder.id !== inviter?.id) await query("insert into notifications (id, user_id, actor_id, type) values ($1, $2, $3, 'joined')", [randomUUID(), founder.id, user.id]);
  }
  await startSession(user.id);
  return user;
}

export async function setEmail(userId: string, rawEmail: unknown) {
  const email = cleanEmail(rawEmail);
  if (!email) throw new AuthError("That doesn’t look like an email address.");
  const taken = await one<{ id: string }>("select id from users where lower(email) = $1", [email]);
  if (taken && taken.id !== userId) throw new AuthError("Another account already uses that email.");
  await query("update users set email = $2 where id = $1", [userId, email]);
  return email;
}

/** Starts a password reset: returns a one-time token (valid for an hour) and where to send it. */
export async function startReset(rawEmail: unknown): Promise<{ token: string; email: string; name: string } | null> {
  const email = cleanEmail(rawEmail);
  if (!email) return null;
  const user = await one<{ id: string; name: string }>("select id, name from users where lower(email) = $1", [email]);
  if (!user) return null;
  const token = randomBytes(32).toString("base64url");
  await query("delete from password_resets where user_id = $1 or expires_at < now()", [user.id]);
  await query("insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [hashToken(token), user.id]);
  return { token, email, name: user.name };
}

export async function finishReset(token: string, password: string): Promise<User> {
  if (password.length < 8) throw new AuthError("Use at least 8 characters for your password.");
  const row = await one<User>(
    "select u.id, u.username, u.name from password_resets r join users u on u.id = r.user_id where r.token_hash = $1 and r.expires_at > now()",
    [hashToken(token)],
  );
  if (!row) throw new AuthError("That reset link has expired. Ask for a new one.");
  await query("update users set password_hash = $2 where id = $1", [row.id, await hashPassword(password)]);
  await query("delete from password_resets where user_id = $1", [row.id]);
  await query("delete from sessions where user_id = $1", [row.id]);
  await startSession(row.id);
  return row;
}

export async function logIn(username: string, password: string): Promise<User> {
  const u = username.trim().toLowerCase().replace(/^@/, "");
  // Sign in with your username or your email.
  const row = await one<User & { password_hash: string }>(
    "select id, username, name, avatar_v as \"avatarV\", password_hash from users where username = $1 or lower(email) = $1",
    [u],
  );
  // Ten wrong passwords for an account in 15 minutes and it waits, so nobody can keep guessing.
  const recent = await one<{ n: number }>("select count(*)::int as n from login_failures where account = $1 and at > now() - interval '15 minutes'", [u]);
  if ((recent?.n ?? 0) >= 10) throw new AuthError("Too many tries. Wait 15 minutes, or reset your password.");
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    await query("insert into login_failures (account, at) values ($1, now())", [u]);
    throw new AuthError("Wrong username or password.");
  }
  await query("delete from login_failures where account = $1 or at < now() - interval '1 day'", [u]);
  await startSession(row.id);
  return { id: row.id, username: row.username, name: row.name, avatarV: row.avatarV };
}

export async function logOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query("delete from sessions where token_hash = $1", [hashToken(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return one<User>(
    "select u.id, u.username, u.name, u.avatar_v as \"avatarV\" from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()",
    [hashToken(token)],
  );
}

export class AuthError extends Error {}

/** Your profile details: name, a little about you, and your Instagram and TikTok handles. */
export interface ProfileDetails {
  name: string;
  bio: string | null;
  instagram: string | null;
  tiktok: string | null;
}

const handle = (raw: unknown) => {
  // Accepts "@name", "name" or a full profile link.
  const s = typeof raw === "string" ? raw.trim() : "";
  const m = s.match(/(?:instagram\.com|tiktok\.com)\/@?([A-Za-z0-9._]{1,30})/) ?? s.match(/^@?([A-Za-z0-9._]{1,30})$/);
  return m ? m[1] : null;
};

export async function updateProfile(userId: string, p: Partial<ProfileDetails>) {
  const name = typeof p.name === "string" ? p.name.trim().slice(0, 60) : undefined;
  const bio = typeof p.bio === "string" ? p.bio.trim().slice(0, 300) || null : undefined;
  if (typeof p.instagram === "string" && p.instagram.trim() && !handle(p.instagram)) throw new AuthError("That doesn’t look like an Instagram handle.");
  if (typeof p.tiktok === "string" && p.tiktok.trim() && !handle(p.tiktok)) throw new AuthError("That doesn’t look like a TikTok handle.");
  await query(
    `update users set
       name = coalesce($2, name),
       bio = case when $3::boolean then $4 else bio end,
       instagram = case when $5::boolean then $6 else instagram end,
       tiktok = case when $7::boolean then $8 else tiktok end
     where id = $1`,
    [userId, name || null, bio !== undefined, bio ?? null, p.instagram !== undefined, handle(p.instagram), p.tiktok !== undefined, handle(p.tiktok)],
  );
}

export async function profileDetails(userId: string): Promise<ProfileDetails> {
  return (
    (await one<ProfileDetails>("select name, bio, instagram, tiktok from users where id = $1", [userId])) ?? { name: "", bio: null, instagram: null, tiktok: null }
  );
}

export async function changeUsername(userId: string, raw: string) {
  const u = validateUsername(raw);
  if (!u) throw new AuthError("Usernames are 3–24 letters, numbers, dots or underscores, and can’t start or end with a dot.");
  const taken = await one<{ id: string }>("select id from users where username = $1", [u]);
  if (taken && taken.id !== userId) throw new AuthError("That username is taken.");
  await query("update users set username = $2 where id = $1", [userId, u]);
  // "From @…" tags on other people's saves follow the new name.
  await query("update likes set saved_from_username = $2 where saved_from = $1", [userId, u]);
  return u;
}

/** Deletes the account and everything in it (likes, photos, follows, notifications). Needs the password. */
export async function deleteAccount(userId: string, password: string) {
  const row = await one<{ password_hash: string }>("select password_hash from users where id = $1", [userId]);
  if (!row || !(await verifyPassword(password, row.password_hash))) throw new AuthError("That password isn’t right.");
  await query("update likes set saved_from = null, saved_from_username = null where saved_from = $1", [userId]);
  await query("delete from users where id = $1", [userId]);
}

/** The founder helps someone back in: sets a new password on their account (found by email or username). */
export async function founderResetPassword(byUserId: string, who: unknown, password: unknown): Promise<string> {
  const by = await one<{ username: string }>("select username from users where id = $1", [byUserId]);
  if (by?.username !== FOUNDER) throw new AuthError("Only Liked's founder can do this.");
  const key = String(who ?? "").trim().toLowerCase().replace(/^@/, "");
  if (typeof password !== "string" || password.length < 8) throw new AuthError("Use at least 8 characters for the password.");
  const user = await one<{ id: string; username: string; email: string | null }>("select id, username, email from users where lower(email) = $1 or username = $1", [key]);
  if (!user) throw new AuthError("No account with that email or username.");
  await query("update users set password_hash = $2 where id = $1", [user.id, await hashPassword(password)]);
  await query("delete from login_failures where account = any(string_to_array($1, ','))", [[user.username, (user.email ?? "").toLowerCase(), key].join(",")]).catch(() => null);
  return user.username;
}
