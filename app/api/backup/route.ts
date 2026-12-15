import { allLikesFor } from "@/lib/server/data";
import { authed } from "@/lib/server/http";

const COLUMNS = ["title", "brand", "price", "category", "kind", "location", "url", "image", "site", "added", "removed"] as const;

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  // A leading = + - @ would run as a formula in Excel or Sheets.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Download every like, including ones in Recently deleted. ?format=csv for a spreadsheet. */
export const GET = authed(async (user, req) => {
  const likes = await allLikesFor(user.id);
  const date = new Date().toISOString().slice(0, 10);
  const name = `liked-backup-${user.username}-${date}`;
  const rows = likes.map((l) => ({
    title: l.title,
    brand: l.brand,
    price: l.price,
    category: l.category,
    kind: l.kind,
    location: l.location,
    url: l.url,
    image: l.image,
    site: l.site,
    added: new Date(l.addedAt).toISOString(),
    removed: l.deletedAt ? new Date(l.deletedAt).toISOString() : null,
  }));

  if (new URL(req.url).searchParams.get("format") === "csv") {
    const csv = [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(","))].join("\r\n");
    return new Response("﻿" + csv, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" },
    });
  }
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), username: user.username, likes: rows }, null, 2), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}.json"`, "Cache-Control": "no-store" },
  });
});
