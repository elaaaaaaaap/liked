import { categorize } from "@/lib/categorize";
import { FOUNDER } from "@/lib/server/auth";
import { listVisibility, parseVisibility } from "@/lib/server/data";
import { query } from "@/lib/server/db";
import { authed, fail, json } from "@/lib/server/http";

/**
 * Founder only: how everyone's shared items are sorted (list, type, ranking), to audit the sorting rules.
 * Private and hidden items are left out.
 */
export const GET = authed(async (user, req) => {
  if (user.username !== FOUNDER) return fail("Only Liked's founder can do this.", 403);
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  const rows = await query<{ id: string; owner: string; title: string; category: string; kind: string | null; also_in: string | null; url: string; site: string | null; rank_pos: number | null; created_at: string; description: string | null; vis: string | null; visibility: string | null }>(
    `select l.id, u.username as owner, l.title, l.category, l.kind, l.also_in, l.url, l.site, l.rank_pos, l.created_at, l.description, l.visibility, u.category_visibility as vis
       from likes l join users u on u.id = l.user_id
      where l.deleted_at is null and not coalesce(l.hidden, false) and coalesce(l.visibility, '') <> 'private'
        and ($1 = '' or lower(l.title) like '%' || $1 || '%')
      order by l.created_at desc`,
    [q.replace(/[%_\\]/g, "")],
  ).then((all) => all.filter((r) => !!r.visibility || listVisibility(r, parseVisibility(r.vis)) !== "private"));
  // ?check=1: run today's rules on each item's name, link and site, and list the ones that would now be sorted differently.
  if (new URL(req.url).searchParams.get("check")) {
    const diff = [];
    for (const r of rows) {
      let u: URL | null = null;
      try {
        u = new URL(r.url);
      } catch {}
      if (!u || u.hostname.endsWith(".invalid")) continue;
      const now = categorize({ host: u.hostname.replace(/^www\./, ""), path: u.pathname, title: r.title, description: null, site: r.site, ogType: null, ldTypes: [], breadcrumbs: [], keywords: null, ldLocation: null, person: null });
      if (now.category !== "Other" && now.category !== r.category) diff.push({ title: r.title, host: u.hostname, saved: `${r.category}/${r.kind ?? ""}`, rules: `${now.category}/${now.kind ?? ""}` });
    }
    return json({ checked: rows.length, diff });
  }
  return json({
    items: rows.map((r) => {
      let host = "";
      try {
        host = new URL(r.url).hostname.replace(/^www\./, "");
      } catch {}
      return { id: r.id, owner: r.owner, title: r.title, category: r.category, kind: r.kind, alsoIn: r.also_in, host, site: r.site, ranked: r.rank_pos != null, added: r.created_at };
    }),
  });
});
