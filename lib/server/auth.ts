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
const RESERVED = new Set(["api", "welcome", "login", "signup", "logout", "people", "settings", "about", "help", "admin", "liked", "everything", "_next", "clip", "add", "button", "deleted", "backup"]);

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

export async function signUp(username: string, name: string, password: string): Promise<User> {
  const u = validateUsername(username);
  if (!u) throw new AuthError("Usernames are 3–24 letters, numbers, dots or underscores.");
  if (password.length < 8) throw new AuthError("Use at least 8 characters for your password.");
  if (await one("select 1 from users where username = $1", [u])) throw new AuthError("That username is taken.");
  const user: User = { id: randomUUID(), username: u, name: name.trim().slice(0, 60) || u };
  await query("insert into users (id, username, name, password_hash) values ($1, $2, $3, $4)", [user.id, user.username, user.name, await hashPassword(password)]);
  await startSession(user.id);
  return user;
}

export async function logIn(username: string, password: string): Promise<User> {
  const u = username.trim().toLowerCase().replace(/^@/, "");
  const row = await one<User & { password_hash: string }>("select id, username, name, avatar_v as \"avatarV\", password_hash from users where username = $1", [u]);
  if (!row || !(await verifyPassword(password, row.password_hash))) throw new AuthError("Wrong username or password.");
  await startSession(row.id);
  return { id: row.id, username: row.username, name: row.name };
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
