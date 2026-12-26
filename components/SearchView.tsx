"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CommentsDialog } from "./CommentsDialog";
import { LinkCard } from "./LinkCard";
import { CATEGORIES, type Category, type Like } from "@/lib/types";

const ALPHABETICAL = [...CATEGORIES].filter((c) => c !== "Other").sort((a, b) => a.localeCompare(b));

interface Result {
  like: Like;
  user: { username: string; name: string; avatarV: number | null };
  rank?: { score: number; place: number; of: number; group: string };
}

/** Search what the people you follow have liked: pick a category, type a word, or both. */
export function SearchView({ savedUrls }: { savedUrls: string[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<Category | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(() => new Set(savedUrls));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [commenting, setCommenting] = useState<Like | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const words = q.trim();
    if (!words && !cat) {
      setResults(null);
      return;
    }
    const n = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const params = new URLSearchParams();
      if (words) params.set("q", words);
      if (cat) params.set("category", cat);
      const res = await fetch(`/api/search?${params}`, { cache: "no-store" }).catch(() => null);
      const list: Result[] = res?.ok ? await res.json() : [];
      if (n !== seq.current) return;
      setResults(list);
      setLoading(false);
      if (list.length) {
        const c = await fetch("/api/comments/counts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: list.map((r) => r.like.id) }) })
          .then((r) => (r.ok ? r.json() : {}))
          .catch(() => ({}));
        if (n === seq.current) setCounts(c);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, cat]);

  async function save(id: string, url: string) {
    setSaved((s) => new Set(s).add(url));
    const res = await fetch("/api/likes/save-from", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!res?.ok)
      setSaved((s) => {
        const next = new Set(s);
        next.delete(url);
        return next;
      });
  }

  async function unsave(url: string) {
    setSaved((s) => {
      const next = new Set(s);
      next.delete(url);
      return next;
    });
    await fetch("/api/likes/save-from", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) }).catch(() => null);
  }

  const people = results ? new Set(results.map((r) => r.user.username)).size : 0;

  // Best match (when you've typed something), newest first, or highest score first (unranked things after, newest first).
  const [sort, setSort] = useState<"match" | "recent" | "ranked">("match");
  const order = sort === "match" && !q.trim() ? "recent" : sort;
  const sorted =
    !results || order === "match"
      ? results
      : [...results].sort((a, b) =>
          order === "ranked" ? (b.rank?.score ?? -1) - (a.rank?.score ?? -1) || b.like.addedAt - a.like.addedAt : b.like.addedAt - a.like.addedAt,
        );

  return (
    <div className="search-page">
      <h1 className="view-title">Discover</h1>
      <p className="search-sub">Everything the people you follow have liked.</p>
      <input
        className="search-input"
        type="search"
        placeholder="Search boots, London, a brand…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />
      <div className="chips search-cats" role="group" aria-label="Categories">
        {ALPHABETICAL.map((c) => (
          <button key={c} type="button" className={`chip ${cat === c ? "is-on" : ""}`} aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {c}
          </button>
        ))}
      </div>

      {results === null ? (
        <p className="search-hint">Type something or pick a category.</p>
      ) : loading && !results.length ? (
        <p className="search-hint">Searching…</p>
      ) : !results.length ? (
        <p className="search-hint">Nothing yet from the people you follow.</p>
      ) : (
        <>
          <div className="search-bar">
            <p className="search-count">
              {results.length === 200 ? "200+" : results.length} {results.length === 1 ? "thing" : "things"} from {people} {people === 1 ? "person" : "people"}
            </p>
            <select className="sort" value={order} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
              {q.trim() && <option value="match">Best match</option>}
              <option value="recent">Most recent</option>
              <option value="ranked">Highest ranked</option>
            </select>
          </div>
          <div className="grid">
            {sorted!.map(({ like, user, rank }) => (
              <div key={like.id} className="search-result">
                <Link className="search-owner" href={`/${user.username}`}>
                  {user.name}
                </Link>
                <LinkCard
                  like={like}
                  hearted={saved.has(like.url)}
                  onHeart={() => (saved.has(like.url) ? unsave(like.url) : save(like.id, like.url))}
                  onComments={() => setCommenting(like)}
                  commentCount={counts[like.id] ?? 0}
                  rank={rank}
                />
              </div>
            ))}
          </div>
        </>
      )}
      {commenting && (
        <CommentsDialog
          likeId={commenting.id}
          title={commenting.title}
          onClose={() => setCommenting(null)}
          onCount={(n) => setCounts((c) => ({ ...c, [commenting.id]: n }))}
        />
      )}
    </div>
  );
}
