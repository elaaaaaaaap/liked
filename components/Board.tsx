"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  DONE_LABEL,
  FASHION_SECTIONS,
  fashionSection,
  isTv,
  sectionsOf,
  sectionsFor,
  subsectionOf,
  hasTick,
  rankGroup,
  rankGroupLabel,
  rankScores,
  kindForSection,
  listVisibility as listVisibilityOf,
  rankedIn,
  scoreAt,
  type Category,
  type FashionSection,
  type Like,
  type Visibility,
  ARTIST_TYPES,
  DEFAULT_VISIBILITY,
  VISIBILITY_LABEL,
} from "@/lib/types";
import { RankDialog } from "./RankDialog";
import { PostComposer } from "./PostComposer";
import { CommentsDialog } from "./CommentsDialog";
import { VisibilityPicker } from "./VisibilityPicker";
import { resizeJpeg } from "@/lib/resize";
import { LinkCard, LoadingCard } from "./LinkCard";
import { type Rates, usdLabel, usdValue } from "@/lib/price";
import { Sidebar, type Viewer } from "./Sidebar";

type View = "All" | Category | "Deleted";

interface Props {
  initialLikes: Like[];
  viewer: Viewer | null;
  /** Your own page: who can see each list. */
  visibility?: Record<string, Visibility>;
  /** On someone else's page: links the viewer has already saved (filled hearts). */
  viewerSaved?: string[];
  /** Whose likes these are; null when they're the viewer's own. */
  owner: { username: string; name: string } | null;
  header?: React.ReactNode;
}

/** In Edit, categories are listed A to Z so they're easy to find. */
const ALPHABETICAL = [...CATEGORIES].sort((a, b) => a.localeCompare(b));

export function Board({ initialLikes, viewer, owner, header, viewerSaved, visibility }: Props) {
  const editable = owner === null;
  const [hearts, setHearts] = useState(() => new Set(viewerSaved ?? []));
  // Comments: how many each like has, and which one's comments are open.
  const [commentCount, setCommentCount] = useState<Record<string, number>>({});
  const [commenting, setCommenting] = useState<Like | null>(null);
  // Arriving from a notification (/?item=…&comments=1): show that thing, and open its comments.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("item");
    if (!id) return;
    const l = initialLikes.find((x) => x.id === id);
    if (!l) return;
    setView("All");
    setTimeout(() => {
      const el = document.getElementById(`like-${id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.classList.add("is-highlighted");
      setTimeout(() => el?.classList.remove("is-highlighted"), 2600);
    }, 150);
    if (params.get("comments")) setCommenting(l);
    // From the score on one of your feed posts: ask the questions again.
    if (params.get("rerank") && editable) setRankQueue([l.id]);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!viewer) return;
    fetch("/api/comments/counts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: initialLikes.map((l) => l.id) }) })
      .then((r) => (r.ok ? r.json() : {}))
      .then((m: Record<string, number>) => setCommentCount(m))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function heart(l: Like) {
    // Liked already: tapping again un-likes it.
    if (hearts.has(l.url)) {
      setHearts((h) => {
        const n = new Set(h);
        n.delete(l.url);
        return n;
      });
      await fetch("/api/likes/save-from", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: l.url }) }).catch(() => null);
      return;
    }
    setHearts((h) => new Set(h).add(l.url));
    const res = await fetch("/api/likes/save-from", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: l.id }) }).catch(() => null);
    if (!res?.ok)
      setHearts((h) => {
        const n = new Set(h);
        n.delete(l.url);
        return n;
      });
  }
  const [likes, setLikes] = useState(initialLikes);
  const [view, setViewState] = useState<View>("All");
  const [section, setSection] = useState<string | null>(null);
  // Inside Places, what the add bar searches: places to stay, places to eat and drink, or towns and spots.
  const placeMode: "place" | "restaurant" | "hotel" | null =
    view === "Dining" ? "restaurant" : view !== "Places" ? null : section === "Stays" ? "hotel" : "place";
  const setView = (v: View) => {
    setViewState(v);
    setSection(null);
    setSelected(new Set());
    setConfirmPurge(false);
  };
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Like | null>(null);
  const [deleted, setDeleted] = useState<Like[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [query, setQuery] = useState("");
  const [rates, setRates] = useState<Rates | null>(null);
  useEffect(() => {
    fetch("/api/rates")
      .then((r) => r.json())
      .then((r: Rates) => setRates(r))
      .catch(() => {});
  }, []);
  const [sort, setSort] = useState<"recent" | "low" | "high" | "ranked">(
    "recent",
  );
  // Likes waiting to be ranked, first one is being ranked now.
  const [rankQueue, setRankQueue] = useState<string[]>([]);
  // Instagram posts saved before Liked kept full pictures: swap the square preview crops for them, in the background.
  useEffect(() => {
    if (!editable || !initialLikes.some((l) => /instagram\.com\/(.+\/)?(p|reel|reels|tv)\//i.test(l.url))) return;
    const key = "liked:instagram-full";
    try {
      if (localStorage.getItem(key) === "done") return;
    } catch {
      /* no storage: just run it */
    }
    (async () => {
      let total = 0;
      for (let i = 0; i < 40; i++) {
        const res = await fetch("/api/me/instagram-photos", { method: "POST" }).catch(() => null);
        if (!res?.ok) return;
        const out = (await res.json()) as { updated: number; more: boolean };
        total += out.updated;
        if (!out.more) break;
      }
      try {
        localStorage.setItem(key, "done");
      } catch {}
      if (!total) return;
      const fresh = await fetch("/api/likes", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (Array.isArray(fresh)) setLikes(fresh);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);

  // Places: quietly swap old Wikipedia pictures for better ones in the background, at most once a day per device.
  useEffect(() => {
    if (!editable || (view !== "Places" && view !== "Dining")) return;
    // (Renamed when the photo finder improves, so everyone gets a fresh pass straight away.)
    const key = "liked:nicer-photos-2";
    try {
      if (localStorage.getItem(key) === new Date().toDateString()) return;
      localStorage.setItem(key, new Date().toDateString());
    } catch {
      /* no storage: just run it */
    }
    (async () => {
      let after = "";
      let total = 0;
      for (let i = 0; i < 30; i++) {
        const res = await fetch("/api/me/nicer-photos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ after }) }).catch(() => null);
        if (!res?.ok) break;
        const out = (await res.json()) as { updated: number; next: string | null };
        total += out.updated;
        if (!out.next) break;
        after = out.next;
      }
      if (!total) return;
      const fresh = await fetch("/api/likes", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (Array.isArray(fresh)) setLikes(fresh);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, editable]);
  const [doneFilter, setDoneFilter] = useState<"all" | "done" | "todo">("all");
  const [toast, setToast] = useState<{
    text: string;
    undo?: () => void;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editable) return;
    fetch("/api/likes/deleted")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Like[]) => setDeleted(list))
      .catch(() => {});
  }, [editable]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
    setConfirmPurge(false);
  }

  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopSelecting();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting]);

  function toggle(id: string) {
    setConfirmPurge(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function batch(action: "delete" | "restore" | "purge", ids: string[]) {
    const res = await fetch("/api/likes/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ids }),
    });
    if (!res.ok) throw new Error("Couldn’t do that. Please try again.");
  }

  const plural = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

  async function removeMany(ids: string[]) {
    if (!ids.length) return;
    const set = new Set(ids);
    const moving = likes
      .filter((l) => set.has(l.id))
      .map((l) => ({ ...l, deletedAt: Date.now() }));
    setLikes((prev) => prev.filter((l) => !set.has(l.id)));
    setDeleted((prev) => [...moving, ...prev]);
    stopSelecting();
    try {
      await batch("delete", ids);
      setToast({
        text: `Moved ${plural(ids.length)} to Recently deleted`,
        undo: () => restoreMany(ids),
      });
    } catch (e) {
      setLikes((prev) =>
        [...moving, ...prev].sort((a, b) => b.addedAt - a.addedAt),
      );
      setDeleted((prev) => prev.filter((l) => !set.has(l.id)));
      setToast({ text: e instanceof Error ? e.message : "Couldn’t delete." });
    }
  }

  async function restoreMany(ids: string[]) {
    if (!ids.length) return;
    const set = new Set(ids);
    const back = deletedRef.current
      .filter((l) => set.has(l.id))
      .map((l) => ({ ...l, deletedAt: null }));
    setDeleted((prev) => prev.filter((l) => !set.has(l.id)));
    setLikes((prev) =>
      [...back, ...prev.filter((l) => !set.has(l.id))].sort(
        (a, b) => b.addedAt - a.addedAt,
      ),
    );
    stopSelecting();
    try {
      await batch("restore", ids);
      setToast({ text: `Restored ${plural(ids.length)}` });
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : "Couldn’t restore." });
    }
  }

  async function purgeMany(ids: string[]) {
    if (!ids.length) return;
    const set = new Set(ids);
    setDeleted((prev) => prev.filter((l) => !set.has(l.id)));
    stopSelecting();
    try {
      await batch("purge", ids);
      setToast({ text: `Deleted ${plural(ids.length)} forever` });
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : "Couldn’t delete." });
    }
  }

  // restoreMany can run from an Undo created before the deleted list updated.
  const deletedRef = useRef(deleted);
  deletedRef.current = deleted;

  const counts = useMemo(() => {
    const m = new Map<Category, number>();
    for (const l of likes)
      for (const c of cats(l)) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [likes]);

  // Fashion's sections (tops, shoes…) and Film & TV's (films, TV).
  const sections = view !== "All" && view !== "Deleted" ? sectionsOf(view) : null;
  const sectionCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (view === "All" || view === "Deleted" || !sectionsOf(view)) return m;
    for (const l of likes)
      if (cats(l).includes(view)) {
        for (const s of sectionsFor(l, view)) m.set(s, (m.get(s) ?? 0) + 1);
      }
    return m;
  }, [likes, view]);

  // Score out of 10 and place for every ranked like, within its own category.
  const scores = useMemo(() => {
    const m = new Map<
      string,
      { score: number; place: number; of: number; group: string }
    >();
    for (const group of new Set(
      likes.filter((l) => l.rankPos != null).map(rankGroup),
    )) {
      const list = rankedIn(likes, group);
      const scores = rankScores(list);
      list.forEach((l, i) =>
        m.set(l.id, {
          ...scores[i],
          of: list.length,
          group: rankGroupLabel(group, l.kind),
        }),
      );
    }
    return m;
  }, [likes]);
  const rankable = view !== "All" && view !== "Deleted";
  const unranked = rankable
    ? likes.filter(
        (l) =>
          l.category === view &&
          (l.doneAt || !hasTick(view)) &&
          l.rankPos == null &&
          (!section || sectionsFor(l, view).includes(section)),
      )
    : [];
  const sortBy = sort === "ranked" && view === "Deleted" ? "recent" : sort;

  const inView =
    view === "Deleted"
      ? deleted
      : view === "All"
        ? likes
        : likes.filter((l) => cats(l).includes(view));
  const inSection =
    sections && section
      ? inView.filter((l) => sectionsFor(l, view).includes(section))
      : inView;
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = inSection.filter((l) => {
    const ticks = view === "All" || view === "Deleted" || hasTick(view);
    if (ticks && doneFilter === "done" && !l.doneAt) return false;
    if (ticks && doneFilter === "todo" && l.doneAt) return false;
    if (!terms.length) return true;
    const hay = [
      l.title,
      l.brand,
      l.kind,
      l.site,
      l.location,
      l.category,
      l.price,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
  const shown =
    sortBy === "recent"
      ? filtered
      : sortBy === "ranked"
        ? [...filtered].sort((a, b) => {
            // Ranked first, highest score at the top; then the rest, most recent first.
            const ra = scores.get(a.id);
            const rb = scores.get(b.id);
            if (ra && rb) return rb.score - ra.score || ra.place - rb.place;
            if (ra) return -1;
            if (rb) return 1;
            return b.addedAt - a.addedAt;
          })
        : [...filtered].sort((a, b) => {
            const pa = usdValue(a.price, rates);
            const pb = usdValue(b.price, rates);
            if (pa === null && pb === null) return 0;
            if (pa === null) return 1; // no price: always last
            if (pb === null) return -1;
            return sortBy === "low" ? pa - pb : pb - pa;
          });
  const doneWord =
    view !== "All" && view !== "Deleted" ? DONE_LABEL[view].label : "Ticked";
  const todoWord =
    view !== "All" && view !== "Deleted" ? DONE_LABEL[view].todo : "Not ticked";

  async function toggleDone(l: Like) {
    const done = !l.doneAt;
    setLikes((prev) =>
      prev.map((x) =>
        x.id === l.id
          ? {
              ...x,
              doneAt: done ? Date.now() : null,
              rankPos: done ? x.rankPos : null,
            }
          : x,
      ),
    );
    // Ticking something rankable asks where it goes, Beli-style.
    if (done) setRankQueue((q) => (q.includes(l.id) ? q : [...q, l.id]));
    if (!done) setRankQueue((q) => q.filter((id) => id !== l.id));
    const res = await fetch(`/api/likes/${l.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
    }).catch(() => null);
    if (!res?.ok) {
      setLikes((prev) =>
        prev.map((x) =>
          x.id === l.id ? { ...x, doneAt: l.doneAt, rankPos: l.rankPos } : x,
        ),
      );
      setRankQueue((q) => q.filter((id) => id !== l.id));
      setToast({ text: "Couldn’t save that tick. Please try again." });
    }
  }

  async function like(raw: string) {
    const link = raw.trim();
    if (!link || pending || !editable) return;
    setPending(link);
    setError(null);
    try {
      const res = await fetch("/api/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      const data = (await res.json()) as Like | { error: string };
      if ("error" in data) throw new Error(data.error);
      setLikes((prev) => [data, ...prev.filter((l) => l.id !== data.id)]);
      if (view !== "All" && view !== data.category) setView(data.category);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setPending(null);
    }
  }

  async function save(id: string, patch: Partial<Like>) {
    const res = await fetch(`/api/likes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const updated = (await res.json()) as Like;
      setLikes((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } else {
      const out = (await res.json().catch(() => ({}))) as { error?: string };
      setError(out.error ?? "Couldn’t save that change.");
    }
  }

  async function placeRanked(
    l: Like,
    rankPos: number,
    index: number,
    of: number,
  ) {
    setRankQueue((q) => q.filter((id) => id !== l.id));
    setLikes((prev) =>
      prev.map((x) => (x.id === l.id ? { ...x, rankPos } : x)),
    );
    // Its score among the rest once placed (a tie shares its neighbour's).
    const placed = rankedIn(likes.map((x) => (x.id === l.id ? { ...x, rankPos } : x)), rankGroup(l));
    const at = placed.findIndex((x) => x.id === l.id);
    const mine = rankScores(placed)[at] ?? { score: scoreAt(index, of), place: index + 1 };
    const tied = placed.some((x, i) => i !== at && x.rankPos === rankPos);
    setToast({
      text: `${l.title} is ${tied ? "joint " : ""}#${mine.place} of ${placed.length} · ${mine.score.toFixed(1)}`,
    });
    const res = await fetch(`/api/likes/${l.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rankPos }),
    }).catch(() => null);
    if (!res?.ok) {
      setLikes((prev) =>
        prev.map((x) => (x.id === l.id ? { ...x, rankPos: l.rankPos } : x)),
      );
      setToast({ text: "Couldn’t save that ranking. Please try again." });
    }
  }

  const ranking = likes.find((l) => l.id === rankQueue[0]) ?? null;
  const rankingAgainst = ranking
    ? rankedIn(likes, rankGroup(ranking)).filter((l) => l.id !== ranking.id)
    : [];
  // The first one ranked in a category needs no questions.
  useEffect(() => {
    if (ranking && rankingAgainst.length === 0) placeRanked(ranking, 0, 0, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranking?.id, rankingAgainst.length]);

  function remove(id: string) {
    removeMany([id]);
  }

  // Paste a link anywhere on the page to like it.
  useEffect(() => {
    if (!editable) return;
    function onPaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, dialog")) return;
      const text = e.clipboardData?.getData("text")?.trim();
      if (text && /^(https?:\/\/|www\.)\S+$/i.test(text)) {
        e.preventDefault();
        like(text);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <div className="shell">
      <Sidebar viewer={viewer}>
        <nav className="nav">
          <NavItem
            label="Everything"
            count={likes.length}
            active={view === "All"}
            onClick={() => setView("All")}
            always
          />
          <div className="nav-rule" />
          {/* Most-liked lists first; on your own page the empty ones follow, lighter. */}
          {[
            ...CATEGORIES.filter((c) => counts.has(c)).sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)),
            ...(editable ? CATEGORIES.filter((c) => !counts.has(c) && c !== "Other") : []),
          ].map((c) => (
            <NavItem
              key={c}
              label={c}
              count={counts.get(c) ?? 0}
              active={view === c}
              onClick={() => setView(c)}
            />
          ))}
          {editable && (
            <>
              <div className="nav-rule" />
              <NavItem
                label="Recently deleted"
                count={deleted.length}
                active={view === "Deleted"}
                onClick={() => setView("Deleted")}
                always
              />
            </>
          )}
        </nav>
      </Sidebar>

      <main className="main">
        {/* Inside a category, phones show just your name and photo (see .head-compact). */}
        {header && <div className={view === "All" ? undefined : "head-compact"}>{header}</div>}
        {editable && (
          <>
            <PostComposer
              key={`${view}-${placeMode ?? ""}`}
              title={null}
              startMode={view === "Books" ? "book" : view === "Film & TV" ? "film" : placeMode ?? "link"}
              fixed={view !== "All" && view !== "Deleted"}
              only={view === "Places" ? ["place", "hotel"] : undefined}
              pending={pending}
              onPosted={(l) => {
                if (!l) return;
                setLikes((prev) => [l, ...prev.filter((x) => x.id !== l.id)]);
                if (view !== "All" && view !== "Deleted" && l.category !== view && !(l.alsoIn ?? []).includes(view)) setView("All");
              }}
            />
            {error && <p className="paste-note is-error">{error}</p>}
          </>
        )}

        <header className="view-head">
          <h1 className="view-title">
            {view === "All"
              ? owner
                ? `${owner.name}’s likes`
                : "Everything"
              : view === "Deleted"
                ? "Recently deleted"
                : (section ?? view)}
          </h1>
          <span className="view-count">{shown.length || ""}</span>
          {editable && view !== "All" && view !== "Deleted" && (
            section && sections?.includes(section) ? (
              <VisibilityPicker
                key={`${view} › ${section}`}
                category={`${view} › ${section}`}
                initial={visibility?.[`${view} › ${section}`] ?? null}
                inherited={visibility?.[view] ?? DEFAULT_VISIBILITY}
                onChange={(v) => {
                  if (!visibility) return;
                  if (v) visibility[`${view} › ${section}`] = v;
                  else delete visibility[`${view} › ${section}`];
                }}
              />
            ) : (
              <VisibilityPicker key={view} category={view} initial={visibility?.[view] ?? DEFAULT_VISIBILITY} onChange={(v) => visibility && v && (visibility[view] = v)} />
            )
          )}
          {editable && shown.length > 0 && (
            <button
              className="text-button view-action"
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            >
              {selecting ? "Done" : "Select"}
            </button>
          )}
        </header>
        {view !== "Deleted" && (inView.length > 0 || query) && (
          <div className="toolbar">
            <input
              className="search"
              type="search"
              placeholder={`Search ${view === "All" ? "everything" : view.toLowerCase()}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search"
            />
            <select
              className="sort"
              value={sortBy}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              aria-label="Sort by"
            >
              <option value="recent">Most recent</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
              <option value="ranked">My ranking</option>
            </select>
            {editable && unranked.length > 0 && (
              <button
                className="text-button rank-start"
                onClick={() => setRankQueue(unranked.map((l) => l.id))}
              >
                Rank {unranked.length}
                {hasTick(view as Category)
                  ? ` ${DONE_LABEL[view as Category].label.toLowerCase()}`
                  : ""}
              </button>
            )}
            {(view === "All" || hasTick(view as Category)) && (
              <div className="seg" role="group" aria-label="Show">
                {(["all", "done", "todo"] as const).map((f) => (
                  <button
                    key={f}
                    className={`seg-item ${doneFilter === f ? "is-active" : ""}`}
                    aria-pressed={doneFilter === f}
                    onClick={() => setDoneFilter(f)}
                  >
                    {f === "all" ? "All" : f === "done" ? doneWord : todoWord}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {view === "Deleted" && (
          <p className="view-note">
            Removed items stay here until you delete them forever. Select some
            to restore them.
          </p>
        )}

        {sections && sectionCounts.size > 0 && (
          <nav className="subnav" aria-label={`${view} sections`}>
            <button
              className={`subnav-item ${section === null ? "is-active" : ""}`}
              aria-pressed={section === null}
              onClick={() => setSection(null)}
            >
              {view === "Closet" ? "All closet" : "All"}
              <span className="subnav-count">{inView.length}</span>
            </button>
            {sections.filter((s) => sectionCounts.has(s)).map((s) => (
              <button
                key={s}
                className={`subnav-item ${section === s ? "is-active" : ""}`}
                aria-pressed={section === s}
                onClick={() => setSection(s)}
              >
                {s}
                <span className="subnav-count">{sectionCounts.get(s)}</span>
              </button>
            ))}
          </nav>
        )}

        {shown.length === 0 && !pending && inSection.length > 0 ? (
          <div className="empty">
            <p className="empty-title">No matches.</p>
            <button
              className="text-button"
              onClick={() => {
                setQuery("");
                setDoneFilter("all");
              }}
            >
              Clear search
            </button>
          </div>
        ) : shown.length === 0 && !pending ? (
          <Empty
            view={view}
            editable={editable}
            onStart={() => inputRef.current?.focus()}
          />
        ) : (
          <section className="grid">
            {pending && <LoadingCard />}
            {shown.map((l) => (
              <LinkCard
                key={l.id}
                like={l}
                onEdit={
                  editable && view !== "Deleted" && !selecting
                    ? () => setEditing(l)
                    : undefined
                }
                onDelete={
                  editable && view !== "Deleted" && !selecting
                    ? () => removeMany([l.id])
                    : undefined
                }
                onToggleDone={
                  editable && view !== "Deleted" && !selecting
                    ? () => toggleDone(l)
                    : undefined
                }
                onHeart={!editable && viewer ? () => heart(l) : undefined}
                onComments={viewer && view !== "Deleted" ? () => setCommenting(l) : undefined}
                commentCount={commentCount[l.id] ?? 0}
                photosPublic={!!viewer?.photosPublic}
                hearted={hearts.has(l.url)}
                onSaveNote={
                  editable && view !== "Deleted"
                    ? (note) => save(l.id, { note })
                    : undefined
                }
                priceLabel={usdLabel(l.price, rates)}
                rank={scores.get(l.id)}
                onRerank={
                  editable && view !== "Deleted" && !selecting
                    ? () =>
                        setRankQueue((q) => [
                          l.id,
                          ...q.filter((id) => id !== l.id),
                        ])
                    : undefined
                }
                selectable={selecting}
                selected={selected.has(l.id)}
                onToggle={() => toggle(l.id)}
              />
            ))}
          </section>
        )}
      </main>

      {selecting && (
        <div className="selectbar" role="toolbar" aria-label="Selected items">
          <span className="selectbar-count">
            {selected.size
              ? `${selected.size} selected`
              : "Tap items to select"}
          </span>
          <button
            className="text-button"
            onClick={() => {
              setConfirmPurge(false);
              setSelected(
                selected.size === shown.length
                  ? new Set()
                  : new Set(shown.map((l) => l.id)),
              );
            }}
          >
            {selected.size === shown.length
              ? "Clear"
              : `Select all ${shown.length}`}
          </button>
          <span className="spacer" />
          {view === "Deleted" ? (
            <>
              <button
                className="outline-button small"
                disabled={!selected.size}
                onClick={() => restoreMany([...selected])}
              >
                Restore
              </button>
              <button
                className={`solid-button small ${confirmPurge ? "is-danger" : ""}`}
                disabled={!selected.size}
                onClick={() =>
                  confirmPurge
                    ? purgeMany([...selected])
                    : setConfirmPurge(true)
                }
              >
                {confirmPurge
                  ? `Really delete ${selected.size} forever?`
                  : "Delete forever"}
              </button>
            </>
          ) : (
            <button
              className="solid-button small"
              disabled={!selected.size}
              onClick={() => removeMany([...selected])}
            >
              Delete{selected.size ? ` ${selected.size}` : ""}
            </button>
          )}
          <button className="text-button" onClick={stopSelecting}>
            Cancel
          </button>
        </div>
      )}

      {toast && !selecting && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              className="text-button"
              onClick={() => {
                const undo = toast.undo!;
                setToast(null);
                undo();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {commenting && (
        <CommentsDialog
          likeId={commenting.id}
          title={commenting.title}
          onClose={() => setCommenting(null)}
          onCount={(n) => setCommentCount((m) => ({ ...m, [commenting.id]: n }))}
        />
      )}

      {ranking && rankingAgainst.length > 0 && (
        <RankDialog
          key={ranking.id}
          subject={ranking}
          ranked={rankingAgainst}
          left={rankQueue.length - 1}
          onPlace={(pos, index) =>
            placeRanked(ranking, pos, index, rankingAgainst.length + 1)
          }
          onSkip={() => setRankQueue((q) => q.slice(1))}
          onClose={() => setRankQueue([])}
        />
      )}

      {editing && (
        <EditDialog
          like={editing}
          listVisibility={listVisibilityOf(editing, visibility ?? {})}
          photosPublic={!!viewer?.photosPublic}
          onClose={() => setEditing(null)}
          onUpdated={(l) =>
            setLikes((prev) => prev.map((x) => (x.id === l.id ? l : x)))
          }
          onSave={(patch) => {
            // A new main category starts a new ranking.
            const moved =
              rankGroup({
                category: patch.category ?? editing.category,
                kind: patch.kind ?? null,
              }) !== rankGroup(editing);
            save(editing.id, moved ? { ...patch, rankPos: null } : patch);
            setEditing(null);
          }}
          onDelete={() => {
            remove(editing.id);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

/** Every category a like shows up in. */
const cats = (l: Like): Category[] => [
  l.category,
  ...(l.alsoIn ?? []).filter((c) => c !== l.category),
];

function NavItem({
  label,
  count,
  active,
  always,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  always?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`nav-item ${active ? "is-active" : ""} ${count === 0 && !always ? "is-empty" : ""}`}
      onClick={onClick}
    >
      <span>{label}</span>
      {count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

function Empty({
  view,
  editable,
  onStart,
}: {
  view: View;
  editable: boolean;
  onStart: () => void;
}) {
  if (view === "Deleted") {
    return (
      <div className="empty">
        <p className="empty-title">Nothing here.</p>
        <p className="empty-text">
          Things you delete wait here, so you can put them back.
        </p>
      </div>
    );
  }
  if (!editable) {
    return (
      <div className="empty">
        <p className="empty-title">
          {view === "All"
            ? "Nothing liked yet."
            : `No ${view.toLowerCase()} yet.`}
        </p>
      </div>
    );
  }
  return (
    <div className="empty">
      <p className="empty-title">
        {view === "All"
          ? "Nothing liked yet."
          : `No ${view.toLowerCase()} yet.`}
      </p>
      <p className="empty-text">
        Paste a link above — or anywhere on this page — and it will appear here
        with its photo, name and details.
      </p>
      <button className="text-button" onClick={onStart}>
        Paste your first link
      </button>
    </div>
  );
}

function EditDialog({
  like,
  listVisibility,
  photosPublic,
  onClose,
  onSave,
  onDelete,
  onUpdated,
}: {
  like: Like;
  /** Who sees this item's list, for "Same as list". */
  listVisibility: Visibility;
  /** Photo-only posts are shared for this person. */
  photosPublic: boolean;
  onClose: () => void;
  onSave: (patch: Partial<Like>) => void;
  onDelete: () => void;
  /** Photos are saved straight away, not on Save. */
  onUpdated: (like: Like) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(like);
  // Your own photo's address isn't a real link: start empty so you can add one.
  const ownPhotoLink = /\/api\/photo\//.test(like.url);
  const [link, setLink] = useState(ownPhotoLink ? "" : like.url);
  // Who sees this one thing: same as its list, or its own setting. "Hidden" things count as private.
  // Starts on its own setting, or what its list or section gives it. Left untouched, it keeps following the list.
  const [who, setWho] = useState<Visibility>(like.hidden ? "private" : (like.visibility ?? listVisibility));
  const photoOnly = ownPhotoLink && !link.trim() && !photosPublic;
  const [photos, setPhotos] = useState(like.photos ?? []);
  const [uploading, setUploading] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.showModal(), []);

  async function addPhotos(files: FileList) {
    setPhotoError(null);
    for (const file of [...files].slice(0, 10 - photos.length)) {
      setUploading((n) => n + 1);
      try {
        const image = await resizeJpeg(file);
        const res = await fetch(`/api/likes/${like.id}/photos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image }),
        });
        const data = (await res.json()) as Like & { error?: string };
        if (!res.ok) throw new Error(data.error);
        setPhotos(data.photos ?? []);
        onUpdated(data);
      } catch (e) {
        setPhotoError(
          e instanceof Error && e.message
            ? e.message
            : "Couldn’t add that photo. Try a JPEG or PNG.",
        );
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  const [dragging, setDragging] = useState<string | null>(null);
  /** Moves a photo one place earlier or later; the first is the cover. */
  function movePhoto(i: number, by: -1 | 1) {
    const next = [...photos];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    keepPhotos(next);
  }

  async function keepPhotos(next: string[]) {
    setPhotos(next);
    const res = await fetch(`/api/likes/${like.id}/photos`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photos: next }),
    });
    if (res.ok) onUpdated((await res.json()) as Like);
  }

  const field = (key: "title", label: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        value={draft[key] ?? ""}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form
        className="dialog-body"
        onSubmit={(e) => {
          e.preventDefault();
          const l = link.trim();
          const url = /^https?:\/\/\S+$/i.test(l) ? l : l && !/\s/.test(l) && l.includes(".") ? `https://${l}` : like.url;
          onSave({ ...draft, title: draft.title || like.title, url, hidden: false, visibility: !like.hidden && !like.visibility && who === listVisibility ? null : who });
        }}
      >
        <h2 className="dialog-title">Edit</h2>
        {field("title", "Name")}
        <label className="field">
          <span>Link</span>
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder={ownPhotoLink ? "Add a link (optional)" : "https://…"} autoCapitalize="none" spellCheck={false} />
        </label>
        <div className="field">
          <span>Categories</span>
          <div className="chips" role="group" aria-label="Categories">
            {ALPHABETICAL.map((c) => {
              const chosen = cats(draft);
              const on = chosen.includes(c);
              return (
                <button
                  type="button"
                  key={c}
                  className={`chip ${on ? "is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    if (!on)
                      return setDraft({
                        ...draft,
                        alsoIn: [...(draft.alsoIn ?? []), c],
                      });
                    const rest = chosen.filter((x) => x !== c);
                    if (!rest.length) return; // keep at least one
                    setDraft({
                      ...draft,
                      category: rest[0],
                      alsoIn: rest.slice(1),
                    });
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
        {cats(draft).includes("Art") && (
          <label className="field">
            <span>Tag (shown above the name)</span>
            <input
              list="art-tags"
              value={draft.kind ?? ""}
              placeholder="Painter, Ceramicist, Print, Exhibition…"
              onChange={(e) => setDraft({ ...draft, kind: e.target.value || null })}
            />
            <datalist id="art-tags">
              {[...ARTIST_TYPES, "Artwork", "Painting", "Print", "Photograph", "Sculpture", "Exhibition"].map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <small className="field-hint">An artist’s tag (Painter, Ceramicist…) files them under Artists.</small>
          </label>
        )}
        {cats(draft).includes("Film & TV") && (
          <label className="field">
            <span>Film or TV</span>
            <select value={isTv(draft.kind) ? "TV show" : "Film"} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
              <option>Film</option>
              <option>TV show</option>
            </select>
          </label>
        )}
        {cats(draft).includes("Closet") && (
          <label className="field">
            <span>Section</span>
            <select
              value={fashionSection(draft.kind)}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  kind:
                    fashionSection(draft.kind) === e.target.value
                      ? draft.kind
                      : e.target.value,
                })
              }
            >
              {FASHION_SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {(["Places", "Dining", "Pantry", "Beauty", "Audio", "Wellness", "Art"] as const).filter((c) => cats(draft).includes(c)).map((c) => {
          const current = subsectionOf(draft, c);
          return (
            <label className="field" key={c}>
              <span>{c} section</span>
              <select
                value={current ?? ""}
                onChange={(e) => e.target.value !== current && setDraft({ ...draft, kind: kindForSection(c, e.target.value, draft.kind) })}
              >
                {(sectionsOf(c) ?? []).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          );
        })}
        <div className="field">
          <span>Your photos</span>
          <div className="own-photos">
            {photos.map((id, i) => (
              <span
                key={id}
                className={`own-photo ${dragging === id ? "is-dragging" : ""}`}
                draggable={photos.length > 1}
                onDragStart={(e) => {
                  setDragging(id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (!dragging || dragging === id) return;
                  e.preventDefault();
                  // Shows the new order while dragging; it's saved on drop.
                  setPhotos((now) => {
                    const rest = now.filter((x) => x !== dragging);
                    rest.splice(rest.indexOf(id) + (now.indexOf(dragging) < now.indexOf(id) ? 1 : 0), 0, dragging);
                    return rest;
                  });
                }}
                onDrop={(e) => e.preventDefault()}
                onDragEnd={() => {
                  setDragging(null);
                  keepPhotos(photos);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/photo/${id}`} alt="" draggable={false} />
                {photos.length > 1 && (
                  <span className="own-photo-bar">
                    <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => movePhoto(i, -1)}>
                      ‹
                    </button>
                    <span>{i === 0 ? "Cover" : i + 1}</span>
                    <button type="button" aria-label="Move later" disabled={i === photos.length - 1} onClick={() => movePhoto(i, 1)}>
                      ›
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  className="own-photo-remove"
                  aria-label="Remove photo"
                  onClick={() => keepPhotos(photos.filter((x) => x !== id))}
                >
                  ×
                </button>
              </span>
            ))}
            {Array.from({ length: uploading }, (_, i) => (
              <span key={`up${i}`} className="own-photo is-loading" />
            ))}
            {photos.length + uploading < 10 && (
              <button
                type="button"
                className="own-photo-add"
                onClick={() => fileRef.current?.click()}
              >
                + Add
              </button>
            )}
          </div>
          <small className="field-hint">
            {photoError ??
              (photos.length
                ? photos.length > 1
                  ? "The first photo is the cover. Use the arrows (or drag) to change the order."
                  : "Your photo shows instead of the shop’s picture. Add more to swipe through."
                : "Use your own pictures as the cover. Add a few to swipe through.")}
          </small>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) addPhotos(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        <label className="field">
          <span>Note (public)</span>
          <textarea
            rows={2}
            maxLength={500}
            value={draft.note ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, note: e.target.value || null })
            }
          />
        </label>
        <div className="field">
          <span>Who can see this</span>
          <div className="seg" role="radiogroup" aria-label="Who can see this">
            {(["private", "family", "public"] as const).map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={who === o}
                className={`seg-item ${who === o ? "is-active" : ""}`}
                onClick={() => setWho(o)}
              >
                {VISIBILITY_LABEL[o].label}
              </button>
            ))}
          </div>
          <small className="muted">
            {photoOnly && who !== "private"
              ? "Photos without a link stay private. Add a link above to share it."
              : VISIBILITY_LABEL[who].hint}
          </small>
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="text-button danger"
            onClick={onDelete}
          >
            Remove
          </button>
          <span className="spacer" />
          <button type="button" className="text-button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="solid-button">
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
