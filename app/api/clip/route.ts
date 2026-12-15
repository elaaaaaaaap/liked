import { timingSafeEqual } from "node:crypto";
import { addLike, clipToken } from "@/lib/server/data";
import { authed, body, fail, json } from "@/lib/server/http";
import { parsePage } from "@/lib/unfurl";

const MAX_HTML = 1_500_000;

/**
 * Saves the page someone is looking at, sent by their "Add to Liked" button.
 * Their own browser already loaded the page, so shops that block our server still work.
 */
export const POST = authed(async (user, req) => {
  const { token, url, html } = await body<{ token: string; url: string; html: string }>(req);
  const expected = Buffer.from(await clipToken(user.id));
  const given = Buffer.from(typeof token === "string" ? token : "");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return fail("This button belongs to another account. Get a new one from your Liked page.", 403);
  }
  let page: URL;
  try {
    page = new URL(String(url));
  } catch {
    return fail("That page has no address we can save.");
  }
  if (page.protocol !== "http:" && page.protocol !== "https:") return fail("Only web pages can be saved.");
  if (typeof html !== "string" || html.length > MAX_HTML) return fail("That page was too big to read.");
  return json(await addLike(user.id, parsePage(html, page)));
});
